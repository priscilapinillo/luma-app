// Wrapped Brujil · motor del cálculo. Funciones puras: mismos datos de entrada → mismo resultado, siempre.
// No lee la hora del sistema, no usa Math.random y no toca la red: todo entra por parámetro (por eso se testea fácil).
//
// QUÉ DEBE HACER, PASO A PASO
// 1. Ventana: decir si hoy (en Argentina) el Wrapped está abierto, según inicio/fin configurables (mín. 7 días).
// 2. Métricas: con las filas crudas de la base (sesiones, pizarras, documentos) calcular SOLO números agregados:
//    minutos, personas (conteo), top 3 servicios, hora bruja, ideas, pizarras, conexiones, guiones,
//    contenido planificado / publicado y semanas activas en el calendario.
// 3. Normalizar cada métrica a 0..1 contra todas las usuarias (percentiles) o, si son pocas, contra umbrales fijos.
// 4. Dos ejes (creatividad y ejecución) como promedio ponderado de esos scores → arquetipo.
// 5. Energía según la plantilla más usada (dominante + secundaria) → nombre final "El Mago de energía mística".
// 6. Estados del pop-up / widget (pendiente → visto → completado), que nunca retroceden.
//
// LAS FORMAS DE ROMPERSE Y CÓMO SE EVITAN
//  1-2. Doble toque / spam: el motor no tiene efectos; avanzar un estado dos veces da lo mismo (idempotente).
//  3-5. Carga, error, sin internet: no aplica acá (vive en la UI); el motor nunca tira excepciones con datos raros.
//  6. Sin datos o pocos: todas las métricas arrancan en 0, las bandas dan "nada" y el arquetipo cae en El Loco.
//  7. Datos de más: se recorren una vez (O(n)); top limitado a 3; minutos por sesión con tope de 10 h.
//  8. null / undefined / NaN / división por cero: `num()` limpia todo; las divisiones tienen denominador > 0.
//  9. Textos largos o vacíos: nombres de servicio recortados a 80 caracteres; vacío → "Sesión".
// 10. Plantilla rara o inexistente: se ignora; sin plantillas → Luna (la de Luma por defecto).
// 11. Pantallas: no aplica.
// 12. Sin permisos: no aplica (la API filtra por la usuaria antes de llamar acá).
// 13-14. Recarga / dos pestañas: `combinarEstados` toma siempre el más avanzado → nunca se pisa ni se duplica.
// 15-16. Fuentes / accesibilidad: no aplica.
// 17. Fecha y zona horaria: todo se calcula en días de Argentina (UTC-3) y la fecha de corte entra por parámetro;
//     el fin de la ventana es inclusivo hasta las 23:59:59.999, así cruzar la medianoche no corta antes de tiempo.
// 18. Fechas mal guardadas ("", "2026-13-40", null): se descartan sin romper.
// 19. Empates (dos servicios o dos horarios con la misma cantidad): desempate fijo y documentado → determinístico.
import {
  ARQUETIPOS, ENERGIAS, MIN_SESIONES_HORA_BRUJA, OFFSET_ARGENTINA_MIN, PESOS, PESO_MODO_OSCURO, PESO_USO_PLANTILLA,
  PLANTILLAS_IDS, REFERENCIA_ABSOLUTA, SUAVIZADO_TASA, UMBRAL_CARRO_CREATIVIDAD, UMBRAL_EJE_ALTO, UMBRAL_MUCHO,
  MIN_USUARIAS_PARA_PERCENTILES, VENTANA_MINIMA_DIAS, FINANZAS_MUCHO_ARS, FINANZAS_MUCHO_USD, CURSOS_MUCHAS_ALUMNAS,
  type ArquetipoId, type MetricaId, type PlantillaId,
} from './config.ts'

const DIA_MS = 86400000

// ── utilidades de limpieza ──────────────────────────────────────────────────────────────────────
/** Número finito y no negativo, o 0. */
export const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) && n > 0 ? n : 0
}
const RE_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/

/** "AAAA-MM-DD" válido (existe en el calendario) → [año, mes, día]; si no, null. */
export function partesFecha(s: unknown): [number, number, number] | null {
  const m = RE_FECHA.exec(String(s ?? '').slice(0, 10))
  if (!m) return null
  const y = +m[1], mo = +m[2], d = +m[3]
  const t = new Date(Date.UTC(y, mo - 1, d))
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null
  return [y, mo, d]
}

/** Día de Argentina (AAAA-MM-DD) que corresponde a un instante. */
export function fechaArgentina(ms: number): string {
  const d = new Date(ms + OFFSET_ARGENTINA_MIN * 60000)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

/** Instante en que empieza ese día en Argentina (00:00 AR = 03:00 UTC). */
export function inicioDiaArgentina(s: unknown): number | null {
  const p = partesFecha(s)
  if (!p) return null
  return Date.UTC(p[0], p[1] - 1, p[2]) - OFFSET_ARGENTINA_MIN * 60000
}

// ── 1. Ventana del Wrapped (feature flag) ───────────────────────────────────────────────────────
export type Ventana = { valida: boolean; activa: boolean; inicioMs: number; finMs: number; motivo: 'ok' | 'sin-fechas' | 'corta' | 'antes' | 'despues' }

export function estadoVentana(ahoraMs: number, inicio: unknown, fin: unknown): Ventana {
  const i = inicioDiaArgentina(inicio)
  const f0 = inicioDiaArgentina(fin)
  if (i === null || f0 === null) return { valida: false, activa: false, inicioMs: 0, finMs: 0, motivo: 'sin-fechas' }
  const f = f0 + DIA_MS - 1 // fin inclusivo: hasta las 23:59:59.999 de ese día
  if (f - i + 1 < VENTANA_MINIMA_DIAS * DIA_MS) return { valida: false, activa: false, inicioMs: i, finMs: f, motivo: 'corta' }
  if (!Number.isFinite(ahoraMs) || ahoraMs < i) return { valida: true, activa: false, inicioMs: i, finMs: f, motivo: 'antes' }
  if (ahoraMs > f) return { valida: true, activa: false, inicioMs: i, finMs: f, motivo: 'despues' }
  return { valida: true, activa: true, inicioMs: i, finMs: f, motivo: 'ok' }
}

/** Período que resume el Wrapped: del 1 de enero del año configurado hasta hoy (o el 31/12 si ya pasó). */
export function periodoResumen(ahoraMs: number, anioConfig: unknown, inicioVentana: unknown): { anio: number; desde: string; hasta: string } {
  let anio = Math.floor(Number(anioConfig))
  if (!(anio >= 2000 && anio <= 2100)) anio = partesFecha(inicioVentana)?.[0] ?? Number(fechaArgentina(ahoraMs).slice(0, 4))
  const fin = `${anio}-12-31`
  const hoy = fechaArgentina(ahoraMs)
  return { anio, desde: `${anio}-01-01`, hasta: hoy < fin ? hoy : fin }
}

// ── 2. Métricas ─────────────────────────────────────────────────────────────────────────────────
export type SesionCruda = {
  fecha?: string | null; hora?: string | null; duracion?: number | null
  servicio_nombre?: string | null; service_id?: string | null; patient_id?: string | null
  estado_sesion?: string | null; tipo_servicio?: string | null
  // para finanzas (solo se usan en calcularFinanzas)
  estado_pago?: string | null; precio?: number | null; sena?: number | null; moneda?: string | null; precio_usd?: number | null
}
export type PagoCursoCrudo = { monto?: number | null; monto_usd?: number | null; fecha?: string | null }
export type InscripcionCruda = { person_id?: string | null; estado?: string | null }
export type PizarraCruda = { plantilla?: string | null; datos?: unknown }
export type UsoPlantilla = { template?: string | null; modo?: string | null } | null | undefined

export type Metricas = {
  sesiones: number; minutos: number; personas: number
  topServicios: { nombre: string; cantidad: number }[]
  /** dia: 0 = lunes … 6 = domingo; hora: 0..23 (hora de Argentina, la que la profesional cargó) */
  horaBruja: { dia: number; hora: number; cantidad: number } | null
  ideas: number; pizarras: number; conexiones: number; guiones: number
  planificados: number; publicados: number; semanasActivas: number
  /** PRIVADO: solo se muestra en su tarjeta de finanzas. Nunca entra en lo que se comparte. */
  finanzas: Finanzas
  cursos: Cursos
}
export type Finanzas = {
  /** pesos cobrados desde que usa Luma: sesiones pagadas + señas + pagos de cursos */
  cobrado: number; cobradoSesiones: number; cobradoCursos: number
  /** dólares, siempre aparte (nunca se suman a los pesos) */
  usd: number
  /** mes con más pesos cobrados (AAAA-MM) */
  mejorMes: { mes: string; monto: number } | null
  sesionesCobradas: number
}
export type Cursos = { creados: number; publicados: number; alumnas: number; ventas: number }
export const FINANZAS_VACIAS: Finanzas = { cobrado: 0, cobradoSesiones: 0, cobradoCursos: 0, usd: 0, mejorMes: null, sesionesCobradas: 0 }
export const CURSOS_VACIOS: Cursos = { creados: 0, publicados: 0, alumnas: 0, ventas: 0 }
export const METRICAS_VACIAS: Metricas = {
  sesiones: 0, minutos: 0, personas: 0, topServicios: [], horaBruja: null,
  ideas: 0, pizarras: 0, conexiones: 0, guiones: 0, planificados: 0, publicados: 0, semanasActivas: 0,
  finanzas: FINANZAS_VACIAS, cursos: CURSOS_VACIOS,
}

const MAX_MIN_SESION = 600
const DURACION_DEFAULT = 60
const recortar = (s: unknown, max = 80) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const arr = <T = Record<string, unknown>>(v: unknown): (T | null | undefined)[] => (Array.isArray(v) ? v : [])
/** Lunes = 0 … domingo = 6, para una fecha válida. */
const diaSemana = (p: [number, number, number]) => (new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay() + 6) % 7
/** Número de semana (lunes a domingo) contado desde 1970: sirve para contar semanas distintas. */
const claveSemana = (p: [number, number, number]) => Math.floor((Date.UTC(p[0], p[1] - 1, p[2]) / DIA_MS + 3) / 7)

export function calcularMetricas(entrada: {
  sesiones?: SesionCruda[] | null
  pizarras?: PizarraCruda[] | null
  documentos?: number | null
  nombresServicios?: Record<string, string> | null
  periodo: { desde: string; hasta: string }
}): Metricas {
  const { desde, hasta } = entrada.periodo
  const dentro = (f: string) => f >= desde && f <= hasta
  const nombres = entrada.nombresServicios || {}

  // Sesiones: cuentan las no canceladas con fecha dentro del período (hasta hoy: el futuro todavía no se trabajó).
  let sesiones = 0, minutos = 0
  const personas = new Set<string>()
  const servicios = new Map<string, { nombre: string; cantidad: number }>()
  const horarios = new Map<number, number>()
  let conHorario = 0
  for (const s of arr<SesionCruda>(entrada.sesiones)) {
    if (!s || s.estado_sesion === 'cancelada') continue
    const p = partesFecha(s.fecha)
    if (!p) continue
    const f = String(s.fecha).slice(0, 10)
    if (!dentro(f)) continue
    sesiones++
    const dur = num(s.duracion)
    minutos += Math.min(MAX_MIN_SESION, dur > 0 ? dur : DURACION_DEFAULT)
    if (s.patient_id) personas.add(String(s.patient_id)) // solo para contar: nunca sale del servidor
    const id = s.service_id ? `id:${s.service_id}` : `n:${recortar(s.servicio_nombre).toLowerCase()}`
    const nombre = recortar((s.service_id && nombres[s.service_id]) || s.servicio_nombre) || 'Sesión'
    const prev = servicios.get(id)
    servicios.set(id, { nombre: prev?.nombre || nombre, cantidad: (prev?.cantidad || 0) + 1 })
    // hora bruja: solo sesiones en vivo con hora válida (las "entregas" no tienen un horario real)
    const h = /^(\d{1,2}):(\d{2})/.exec(String(s.hora || String(s.fecha).slice(11, 16) || ''))
    if (s.tipo_servicio !== 'entrega' && h && +h[1] < 24) {
      const clave = diaSemana(p) * 24 + +h[1]
      horarios.set(clave, (horarios.get(clave) || 0) + 1)
      conHorario++
    }
  }
  // Desempate fijo: más sesiones primero; si empatan, orden alfabético (es-AR).
  const topServicios = [...servicios.values()]
    .sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, 3)
  let horaBruja: Metricas['horaBruja'] = null
  if (conHorario >= MIN_SESIONES_HORA_BRUJA) {
    // Desempate fijo: el día más temprano de la semana y, dentro del día, la hora más temprana.
    let mejor = -1, cant = 0
    for (const [clave, c] of horarios) if (c > cant || (c === cant && clave < mejor)) { mejor = clave; cant = c }
    horaBruja = { dia: Math.floor(mejor / 24), hora: mejor % 24, cantidad: cant }
  }

  // Altar: pizarras libres (creatividad), Contenido (calendario) y Banco de ideas.
  let ideas = 0, pizarras = 0, conexiones = 0, planificados = 0, publicados = 0
  const semanas = new Set<number>()
  for (const pz of arr<PizarraCruda>(entrada.pizarras)) {
    if (!pz) continue
    const d = (pz.datos && typeof pz.datos === 'object') ? pz.datos as Record<string, unknown> : {}
    if (pz.plantilla === 'libre') {
      pizarras++
      conexiones += arr(d.piezas).length + arr(d.flechas).length
    } else if (pz.plantilla === 'planner') {
      for (const it of arr<{ fecha?: unknown; estado?: unknown }>(d.items)) {
        if (!it) continue
        ideas++ // cada pieza de Contenido empezó como una idea guardada
        const p = partesFecha(it.fecha)
        const f = p ? String(it.fecha).slice(0, 10) : null
        const enPeriodo = f !== null && dentro(f)
        const publicado = it.estado === 'publicado'
        // Planificado = tiene fecha en el período. Una pieza publicada sin fecha también cuenta como planificada,
        // así "publicados" nunca supera a "planificados".
        if (enPeriodo || (publicado && f === null)) planificados++
        if (publicado && (enPeriodo || f === null)) publicados++
        if (enPeriodo && p) semanas.add(claveSemana(p))
      }
    } else if (pz.plantilla === 'banco') {
      ideas += arr(d.items).filter(Boolean).length
    }
  }

  return {
    sesiones, minutos: Math.round(minutos), personas: personas.size, topServicios, horaBruja,
    ideas, pizarras, conexiones, guiones: Math.floor(num(entrada.documentos)),
    planificados, publicados, semanasActivas: semanas.size,
    finanzas: FINANZAS_VACIAS, cursos: CURSOS_VACIOS,
  }
}

// ── 2b. Finanzas (PRIVADAS) y cursos ────────────────────────────────────────────────────────────
// Mismas reglas que la pantalla de Finanzas de Luma (app/(app)/finances), para que los números coincidan:
// - las sesiones canceladas no cuentan;
// - pesos: sesiones "pagado" (precio) + "señado" (la seña, que ya se cobró) + pagos de cursos (monto);
// - dólares: sesiones en USD pagadas (precio_usd) + pagos de cursos en dólares (monto_usd), siempre aparte;
// - "desde que usás Luma": sin filtro de año. Lo cobrado es cobrado, aunque la sesión sea de una fecha futura.
// Cómo se rompe y se evita: montos null, texto o negativos → num() los deja en 0; fechas raras → no suman al
// "mejor mes" pero sí al total; moneda USD nunca se mezcla con pesos.
const MESES_TXT = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const nombreMes = (aaaamm: string) => {
  const m = /^(\d{4})-(\d{2})$/.exec(aaaamm)
  return m ? MESES_TXT[Number(m[2]) - 1] || '' : ''
}

export function calcularFinanzas(entrada: { sesiones?: SesionCruda[] | null; pagosCursos?: PagoCursoCrudo[] | null }): Finanzas {
  let cobradoSesiones = 0, cobradoCursos = 0, usd = 0, sesionesCobradas = 0
  const porMes = new Map<string, number>()
  const sumarMes = (fecha: unknown, monto: number) => {
    const f = String(fecha ?? '')
    const dia = /^\d{4}-\d{2}-\d{2}/.test(f) && f.length > 10 && /[zZ]|[+-]\d{2}/.test(f.slice(10)) ? fechaArgentina(Date.parse(f)) : f.slice(0, 10)
    if (!partesFecha(dia) || monto <= 0) return
    const mes = dia.slice(0, 7)
    porMes.set(mes, (porMes.get(mes) || 0) + monto)
  }
  for (const s of arr<SesionCruda>(entrada.sesiones)) {
    if (!s || s.estado_sesion === 'cancelada') continue
    if (s.moneda === 'USD') {
      if (s.estado_pago === 'pagado') usd += num(s.precio_usd)
      continue
    }
    const monto = s.estado_pago === 'pagado' ? num(s.precio) : s.estado_pago === 'señado' ? num(s.sena) : 0
    if (monto <= 0) continue
    cobradoSesiones += monto
    sesionesCobradas++
    sumarMes(s.fecha, monto)
  }
  for (const pg of arr<PagoCursoCrudo>(entrada.pagosCursos)) {
    if (!pg) continue
    usd += num(pg.monto_usd)
    const monto = num(pg.monto)
    if (monto <= 0) continue
    cobradoCursos += monto
    sumarMes(pg.fecha, monto)
  }
  // Desempate fijo del mejor mes: el más reciente.
  let mejorMes: Finanzas['mejorMes'] = null
  for (const [mes, monto] of porMes) if (!mejorMes || monto > mejorMes.monto || (monto === mejorMes.monto && mes > mejorMes.mes)) mejorMes = { mes, monto }
  const r = (n: number) => Math.round(n * 100) / 100
  return {
    cobrado: r(cobradoSesiones + cobradoCursos), cobradoSesiones: r(cobradoSesiones), cobradoCursos: r(cobradoCursos),
    usd: r(usd), mejorMes: mejorMes ? { mes: mejorMes.mes, monto: r(mejorMes.monto) } : null, sesionesCobradas,
  }
}

/** Cursos: creados, publicados, personas que aprendieron (inscripciones que tuvieron acceso) y ventas. */
export function calcularCursos(entrada: { cursos?: { estado?: string | null }[] | null; inscripciones?: InscripcionCruda[] | null; pagosCursos?: PagoCursoCrudo[] | null }): Cursos {
  const cursos = arr<{ estado?: string | null }>(entrada.cursos).filter(Boolean)
  const personas = new Set<string>()
  for (const i of arr<InscripcionCruda>(entrada.inscripciones)) {
    // "activa" = tiene acceso; "baja" = lo tuvo y terminó. Pendientes o canceladas sin pagar no cuentan.
    if (i?.person_id && (i.estado === 'activa' || i.estado === 'baja')) personas.add(String(i.person_id))
  }
  const ventas = arr<PagoCursoCrudo>(entrada.pagosCursos).filter(pg => pg && (num(pg.monto) > 0 || num(pg.monto_usd) > 0)).length
  return { creados: cursos.length, publicados: cursos.filter(c => c?.estado === 'publicado').length, alumnas: personas.size, ventas }
}

// ── 3. Normalización ────────────────────────────────────────────────────────────────────────────
/** Deciles de todas las usuarias: [p10, p20, …, p90] en orden creciente. Nunca incluye datos de una persona. */
export type Referencias = { n: number; deciles: Partial<Record<MetricaId, number[]>> } | null
export type Score = { valor: number; score: number; modo: 'percentil' | 'absoluto' }

export function usarPercentiles(refs: Referencias, id: MetricaId): number[] | null {
  if (!refs || !(refs.n >= MIN_USUARIAS_PARA_PERCENTILES)) return null
  const d = refs.deciles?.[id]
  if (!Array.isArray(d) || d.length !== 9 || !d.every(x => Number.isFinite(x))) return null
  return [...d].sort((a, b) => a - b)
}

export function normalizar(id: MetricaId, valor: number, refs: Referencias): Score {
  const v = num(valor)
  const d = usarPercentiles(refs, id)
  if (!d) {
    const ref = Math.max(1, num(REFERENCIA_ABSOLUTA[id]))
    return { valor: v, score: v <= 0 ? 0 : Math.min(1, Math.log1p(v) / Math.log1p(ref)), modo: 'absoluto' }
  }
  if (v <= 0) return { valor: v, score: 0, modo: 'percentil' }
  // Percentil interpolado entre deciles. Con empates (muchos ceros) toma el decil más alto que ya superó.
  let i = -1
  for (let k = 0; k < 9; k++) if (d[k] <= v) i = k
  let score: number
  if (i === -1) score = 0.1 * (d[0] > 0 ? v / d[0] : 1)
  else if (i === 8) score = 0.9 + 0.1 * Math.min(1, d[8] > 0 ? (v - d[8]) / d[8] : 1)
  else {
    const tramo = d[i + 1] - d[i]
    score = 0.1 * (i + 1) + (tramo > 0 ? 0.1 * (v - d[i]) / tramo : 0)
  }
  return { valor: v, score: Math.max(0, Math.min(1, score)), modo: 'percentil' }
}

export type Banda = 'mucho' | 'poco' | 'nada'
/** "nada" solo cuando el valor es 0. Cualquier valor positivo es "poco" o "mucho" (y los dos se celebran). */
export const banda = (s: Score): Banda => (s.valor <= 0 ? 'nada' : s.score >= UMBRAL_MUCHO ? 'mucho' : 'poco')

// ── 4. Ejes y arquetipo ─────────────────────────────────────────────────────────────────────────
export type Aporte = { id: string; valor: number; score: number; peso: number; aporte: number; modo: string }
function promedioPonderado(partes: { id: string; s: Score; peso: number }[]): { total: number; aportes: Aporte[] } {
  const suma = partes.reduce((a, p) => a + num(p.peso), 0) || 1
  const aportes = partes.map(p => ({ id: p.id, valor: p.s.valor, score: p.s.score, peso: num(p.peso) / suma, aporte: (num(p.peso) / suma) * p.s.score, modo: p.s.modo }))
  return { total: Math.min(1, aportes.reduce((a, x) => a + x.aporte, 0)), aportes }
}

export function calcularEjes(m: Metricas, refs: Referencias) {
  const pc = PESOS.creatividad, pe = PESOS.ejecucion
  const creatividad = promedioPonderado([
    { id: 'pizarras', s: normalizar('pizarras', m.pizarras, refs), peso: pc.pizarras },
    { id: 'ideas', s: normalizar('ideas', m.ideas, refs), peso: pc.ideas },
    { id: 'conexiones', s: normalizar('conexiones', m.conexiones, refs), peso: pc.conexiones },
  ])
  // tasa ya es 0..1; el suavizado evita que "1 de 1" valga lo mismo que "40 de 40"
  const tasa = m.publicados / (Math.max(m.planificados, m.publicados) + SUAVIZADO_TASA)
  const ejecucion = promedioPonderado([
    { id: 'publicados', s: normalizar('publicados', m.publicados, refs), peso: pe.publicados },
    { id: 'tasaPublicacion', s: { valor: tasa, score: Math.min(1, Math.max(0, tasa)), modo: 'absoluto' }, peso: pe.tasaPublicacion },
    { id: 'guiones', s: normalizar('guiones', m.guiones, refs), peso: pe.guiones },
    { id: 'semanasActivas', s: normalizar('semanasActivas', m.semanasActivas, refs), peso: pe.semanasActivas },
  ])
  return { creatividad, ejecucion }
}

export function elegirArquetipo(creatividad: number, ejecucion: number, pizarras: number): ArquetipoId {
  const altaC = creatividad >= UMBRAL_EJE_ALTO
  const altaE = ejecucion >= UMBRAL_EJE_ALTO
  if (altaC && altaE) return 'emperatriz'
  if (altaC) return 'mago'
  if (altaE && (pizarras <= 0 || creatividad <= UMBRAL_CARRO_CREATIVIDAD)) return 'carro'
  return 'loco'
}

// ── 5. Energía (plantilla dominante y secundaria) ───────────────────────────────────────────────
export const esPlantilla = (v: unknown): v is PlantillaId => PLANTILLAS_IDS.includes(v as PlantillaId)

export function calcularEnergia(usos: { paginaReservas?: UsoPlantilla; lumaLinks?: UsoPlantilla }) {
  const puntos: Record<PlantillaId, number> = { luna: 0, violeta: 0, tierra: 0, verde: 0, aura: 0, rosa: 0 }
  let modo: 'claro' | 'oscuro' = 'oscuro'
  let pesoModo = -1
  const sumar = (u: UsoPlantilla, peso: number) => {
    if (!u || !esPlantilla(u.template)) return
    puntos[u.template] += peso
    if (u.modo === 'oscuro' && u.template !== 'luna') puntos.luna += PESO_MODO_OSCURO
    if (peso > pesoModo && (u.modo === 'claro' || u.modo === 'oscuro')) { modo = u.modo; pesoModo = peso }
  }
  sumar(usos.paginaReservas, PESO_USO_PLANTILLA.paginaReservas)
  sumar(usos.lumaLinks, PESO_USO_PLANTILLA.lumaLinks)
  // Orden fijo de desempate: el de PLANTILLAS_IDS (Luna primero, la de Luma por defecto).
  const orden = [...PLANTILLAS_IDS].sort((a, b) => puntos[b] - puntos[a] || PLANTILLAS_IDS.indexOf(a) - PLANTILLAS_IDS.indexOf(b))
  const dominante = puntos[orden[0]] > 0 ? orden[0] : 'luna'
  const secundaria = orden.find(p => p !== dominante && puntos[p] > 0) || null
  return { dominante, secundaria, modo, puntos }
}

// ── 6. Estados del pop-up y del widget ──────────────────────────────────────────────────────────
export type EstadoWrapped = 'pendiente' | 'visto' | 'completado'
export const RANGO_ESTADO: Record<EstadoWrapped, number> = { pendiente: 1, visto: 2, completado: 3 }
export const esEstado = (v: unknown): v is EstadoWrapped => v === 'pendiente' || v === 'visto' || v === 'completado'

/** El más avanzado de los dos. Así dos pestañas, la base y el respaldo local nunca se pisan hacia atrás. */
export function combinarEstados(...estados: unknown[]): EstadoWrapped | null {
  let mejor: EstadoWrapped | null = null
  for (const e of estados) if (esEstado(e) && (!mejor || RANGO_ESTADO[e] > RANGO_ESTADO[mejor])) mejor = e
  return mejor
}

/**
 * Qué se muestra en el Inicio.
 * - Ventana cerrada → nada.
 * - Todavía cargando → nada (así no parpadea el pop-up).
 * - Primera vez (sin estado) → pop-up.
 * - No se pudo saber el estado (sin conexión) → no insistimos con el pop-up: queda el widget "pendiente".
 * - Con estado → widget con ese estado.
 */
export function decidirInicio(p: { ventanaActiva: boolean; cargando: boolean; estado: EstadoWrapped | null; sinConexion?: boolean }):
  { popup: boolean; widget: EstadoWrapped | null } {
  if (!p.ventanaActiva || p.cargando) return { popup: false, widget: null }
  if (p.estado) return { popup: false, widget: p.estado }
  if (p.sinConexion) return { popup: false, widget: 'pendiente' }
  return { popup: true, widget: null }
}

// ── Resumen completo (lo que devuelve la API) ───────────────────────────────────────────────────
export type Resumen = {
  anio: number
  nombre: string
  metricas: Metricas
  bandas: Record<'minutos' | 'personas' | 'servicios' | 'horaBruja' | 'ideas' | 'pizarras' | 'guiones' | 'calendario' | 'finanzas' | 'cursos', Banda>
  creatividad: number
  ejecucion: number
  arquetipo: ArquetipoId
  energia: { dominante: PlantillaId; secundaria: PlantillaId | null; modo: 'claro' | 'oscuro' }
  nombreFinal: string
  modoNormalizacion: 'percentil' | 'absoluto'
  desglose: { creatividad: Aporte[]; ejecucion: Aporte[]; puntosPlantillas: Record<string, number>; usuariasReferencia: number }
}

export function armarResumen(e: {
  anio: number; nombre?: string | null; metricas: Metricas; refs: Referencias
  usos: { paginaReservas?: UsoPlantilla; lumaLinks?: UsoPlantilla }
}): Resumen {
  const m = e.metricas, r = e.refs
  const { creatividad, ejecucion } = calcularEjes(m, r)
  const arquetipo = elegirArquetipo(creatividad.total, ejecucion.total, m.pizarras)
  const en = calcularEnergia(e.usos)
  const bServ: Banda = m.topServicios.length === 0 ? 'nada' : m.topServicios.length >= 3 ? 'mucho' : 'poco'
  const bCal = banda(normalizar('planificados', m.planificados, r))
  return {
    anio: e.anio,
    nombre: recortar(e.nombre, 40).split(' ')[0] || '',
    metricas: m,
    bandas: {
      minutos: banda(normalizar('minutos', m.minutos, r)),
      personas: banda(normalizar('personas', m.personas, r)),
      servicios: bServ,
      horaBruja: m.horaBruja ? 'mucho' : 'nada',
      ideas: banda(normalizar('ideas', m.ideas, r)),
      pizarras: banda(normalizar('pizarras', m.pizarras, r)),
      guiones: banda(normalizar('guiones', m.guiones, r)),
      // calendario "mucho" solo si además publicó: si planificó mucho y publicó poco se celebra el ritmo propio
      calendario: bCal === 'mucho' && m.publicados === 0 ? 'poco' : bCal,
      // finanzas: umbral fijo configurable (no se compara con otras: la plata de cada una es privada)
      finanzas: m.finanzas.cobrado <= 0 && m.finanzas.usd <= 0 ? 'nada' : m.finanzas.cobrado >= FINANZAS_MUCHO_ARS || m.finanzas.usd >= FINANZAS_MUCHO_USD ? 'mucho' : 'poco',
      cursos: m.cursos.creados <= 0 ? 'nada' : m.cursos.alumnas >= CURSOS_MUCHAS_ALUMNAS ? 'mucho' : 'poco',
    },
    creatividad: creatividad.total,
    ejecucion: ejecucion.total,
    arquetipo,
    energia: { dominante: en.dominante, secundaria: en.secundaria, modo: en.modo },
    nombreFinal: `${ARQUETIPOS[arquetipo].nombre} de energía ${ENERGIAS[en.dominante].adjetivo}`,
    modoNormalizacion: usarPercentiles(r, 'ideas') ? 'percentil' : 'absoluto',
    desglose: { creatividad: creatividad.aportes, ejecucion: ejecucion.aportes, puntosPlantillas: en.puntos, usuariasReferencia: r?.n || 0 },
  }
}
