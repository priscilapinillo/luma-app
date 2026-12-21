// «Acomodar el mes» (botón aleatorio del calendario de Contenido). Lógica pura: npm run test:acomodar
//
// QUÉ HACE, PASO A PASO
// 1. Toma el mes que se está mirando, desde hoy en adelante (los días que ya pasaron no se tocan).
// 2. Lo parte en semanas de lunes a domingo. Cada semana recibe el ritmo de la estrategia (piezas por semana y reparto
//    Atraer / Cultivar / Convertir). Las semanas cortas (principio o fin de mes, o la semana de hoy) reciben la parte proporcional.
// 3. Lo que YA tiene fecha queda fijo: cuenta para la semana (descuenta de su etapa) y su día se evita si hay otros libres.
// 4. Ordena las etapas de la semana para que nunca vayan dos iguales seguidas y ninguna pase de 2 por semana
//    (con ritmos de más de 6 por semana el tope sube a lo justo: redondeo para arriba de ritmo / 3).
// 5. Rota los pilares: no repite pilar en piezas seguidas y no pasa de 2 del mismo pilar por semana.
// 6. Cada lugar se llena con una idea sin fecha de esa etapa (primero si coincide el pilar). Si no hay, crea un
//    «lugar para llenar» (pieza marcada con lugar: true) con su etapa y pilar.
// 7. Hay ORDENES (5) formas de repartir los días y el orden de etapas. Cada toque usa otra y otra rotación de ideas y pilares.
// 8. No guarda nada: devuelve una propuesta. Recién al tocar Guardar la pantalla la aplica (y se puede deshacer).
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITAN
// · Ritmo 0, NaN o negativo → no acomoda y lo avisa (la pantalla pide el ritmo antes).   · Ritmo enorme → tope 14 por semana.
// · Reparto que no suma el ritmo → se escala proporcional; reparto vacío → parejo entre las 3 etapas.
// · Reparto que concentra (ej. 3 de convertir en 3) → se recorta al tope por semana y el sobrante va a las otras etapas.
// · Mes que ya pasó → propuesta vacía con aviso.          · Semana con 1 o 2 días del mes → recibe 0, 1 o 2 según proporción.
// · Semana ya llena con lo agendado → no agrega nada.      · Sin pilares → lugares sin pilar.   · 1 solo pilar → se repite (no hay otro).
// · Sin ideas → todo lugares.                               · Pocas ideas → ideas primero, el resto lugares.
// · Límite de piezas del plan → crea hasta el límite y avisa cuántos lugares no entraron.
// · Ideas publicadas o con fecha → nunca se mueven.         · Pilar archivado → no entra en la rotación.
// · Fechas rotas en los datos → normalizarContenido ya las dejó en null.   · Cruce de mes/zona horaria → todo con "AAAA-MM-DD" local.
// · Tocar muchas veces → cada llamada es pura (no acumula): la propuesta siempre sale del calendario guardado.
import { nuevoId } from './altar.ts'
import { EMBUDO, pilaresActivos, fechaValida, type DatosContenido, type PiezaContenido, type Embudo, type Formato } from './contenidoAltar.ts'

export const ORDENES = 5
export const TOPE_RITMO = 14
export type RitmoMes = { porSemana: number; reparto: Record<Embudo, number> }
export type Propuesta = {
  datos: DatosContenido
  orden: number          // 0..ORDENES-1
  agendadas: string[]    // ideas sin fecha que recibieron un día
  nuevas: string[]       // lugares para llenar creados
  sinLugar: number       // lugares que no entraron por el límite del plan
  aviso: string | null
}

const ETAPAS: Embudo[] = ['atraer', 'cultivar', 'convertir']
const nombreEtapa = (e: Embudo) => EMBUDO.find(x => x.id === e)!.nombre
const f2 = (n: number) => String(n).padStart(2, '0')
const fechaDe = (d: Date) => `${d.getFullYear()}-${f2(d.getMonth() + 1)}-${f2(d.getDate())}`

/** Tope de piezas de una misma etapa por semana: 2, o lo justo si el ritmo es alto. */
export const topeEtapa = (n: number) => Math.max(2, Math.ceil(n / 3))

/** Reparto de una semana de n piezas: respeta el de la estrategia, escalado si no cierra, y recortado al tope. */
export function repartoSemana(n: number, base: Record<Embudo, number>): Record<Embudo, number> {
  const out: Record<Embudo, number> = { atraer: 0, cultivar: 0, convertir: 0 }
  if (n <= 0) return out
  const limpio = ETAPAS.map(e => Math.max(0, Number(base[e]) || 0))
  const suma = limpio.reduce((a, b) => a + b, 0)
  if (suma === 0) {
    ETAPAS.forEach((e, k) => { out[e] = Math.floor(n / 3) + (k < n % 3 ? 1 : 0) })
  } else {
    // mayor resto: así 1/1/1 escalado a 4 da 2/1/1 y nunca se pierde ni sobra una pieza
    const exacto = limpio.map(x => x * n / suma)
    const piso = exacto.map(Math.floor)
    let falta = n - piso.reduce((a, b) => a + b, 0)
    const orden = exacto.map((x, k) => ({ k, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r || a.k - b.k)
    for (const { k } of orden) { if (falta <= 0) break; piso[k]++; falta-- }
    ETAPAS.forEach((e, k) => { out[e] = piso[k] })
  }
  // tope por etapa: lo que sobra pasa a la etapa con menos
  const tope = topeEtapa(n)
  for (const e of ETAPAS) {
    while (out[e] > tope) {
      const destino = ETAPAS.filter(x => x !== e && out[x] < tope).sort((a, b) => out[a] - out[b])[0]
      if (!destino) break
      out[e]--; out[destino]++
    }
  }
  return out
}

/** Ordena las etapas para que no queden dos iguales seguidas (empezando por la preferida de este orden). */
export function ordenEtapas(cuenta: Record<Embudo, number>, giro: number, previa: Embudo | null = null): Embudo[] {
  const resto = { ...cuenta }
  const pref = ETAPAS.map((_, k) => ETAPAS[(k + giro) % 3])
  const out: Embudo[] = []
  let ant = previa
  const total = ETAPAS.reduce((a, e) => a + resto[e], 0)
  for (let i = 0; i < total; i++) {
    const cands = pref.filter(e => resto[e] > 0).sort((a, b) => resto[b] - resto[a] || pref.indexOf(a) - pref.indexOf(b))
    const e = cands.find(x => x !== ant) ?? cands[0]
    out.push(e); resto[e]--; ant = e
  }
  return out
}

/** Reparte m lugares en la lista de días libres, espaciados, con un corrimiento que cambia según el orden. */
function elegirDias(libres: string[], m: number, corrimiento: number): string[] {
  if (m <= 0 || libres.length === 0) return []
  if (m >= libres.length) return Array.from({ length: m }, (_, k) => libres[k % libres.length]).sort()
  const paso = libres.length / m
  const out: string[] = []
  for (let k = 0; k < m; k++) out.push(libres[Math.min(libres.length - 1, Math.floor(k * paso + corrimiento * paso))])
  return [...new Set(out)].length === m ? out : libres.filter((_, k) => k % Math.ceil(paso) === 0).slice(0, m)
}

function mezclar<T>(xs: T[], azar: () => number): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

export function acomodarMes(c: DatosContenido, o: {
  anio: number; mes0: number; ritmo: RitmoMes; hoy: string; orden: number; limite: number; azar?: () => number
}): Propuesta {
  const azar = o.azar ?? Math.random
  const orden = ((Math.floor(o.orden) % ORDENES) + ORDENES) % ORDENES
  const vacia = (aviso: string | null): Propuesta => ({ datos: c, orden, agendadas: [], nuevas: [], sinLugar: 0, aviso })
  const n = Math.min(TOPE_RITMO, Math.floor(Number(o.ritmo?.porSemana) || 0))
  if (n <= 0) return vacia('Primero contame cuántas piezas podés hacer por semana.')
  if (!fechaValida(o.hoy)) return vacia('No se pudo leer la fecha de hoy.')

  // días del mes desde hoy
  const dias: string[] = []
  const ult = new Date(o.anio, o.mes0 + 1, 0).getDate()
  for (let d = 1; d <= ult; d++) { const f = fechaDe(new Date(o.anio, o.mes0, d)); if (f >= o.hoy) dias.push(f) }
  if (dias.length === 0) return vacia('Este mes ya pasó: andá a un mes que venga.')

  // semanas lunes a domingo
  const semanas = new Map<string, string[]>()
  for (const f of dias) {
    const x = new Date(f + 'T12:00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
    const k = fechaDe(x); semanas.set(k, [...(semanas.get(k) || []), f])
  }

  const pilares = pilaresActivos(c).map(p => p.id)
  const formatos: Formato[] = c.preferidos?.formatos?.length ? c.preferidos.formatos : ['reel', 'carrusel', 'historia']
  // ideas disponibles: sin fecha y sin publicar; mezcladas para que cada toque use otras
  const ideas = mezclar(c.items.filter(i => !i.fecha && i.estado !== 'publicado'), azar)
  const usadas = new Set<string>()
  const cambios = new Map<string, string>() // id idea → fecha
  const nuevas: PiezaContenido[] = []
  let cupo = Math.max(0, o.limite - c.items.length), sinLugar = 0
  let giroPilar = pilares.length ? Math.floor(azar() * pilares.length) : 0
  let pilarAnt: string | undefined, etapaAnt: Embudo | null = null

  let w = 0
  for (const [lunes, diasSemana] of semanas) {
    // semana completa: las 7 fechas (para contar lo ya agendado aunque caiga en días pasados o del mes de al lado)
    const todas = Array.from({ length: 7 }, (_, k) => { const x = new Date(lunes + 'T12:00:00'); x.setDate(x.getDate() + k); return fechaDe(x) })
    const fijas = c.items.filter(i => i.fecha && todas.includes(i.fecha))
    const cuota = diasSemana.length === 7 ? n : Math.round(n * diasSemana.length / 7)
    const cuenta = repartoSemana(n, o.ritmo.reparto)
    // escalar a la cuota de la semana corta conservando la proporción
    const base = cuota === n ? cuenta : repartoSemana(cuota, cuenta)
    const usoPilar = new Map<string, number>()
    for (const f of fijas) {
      if (f.pilar) usoPilar.set(f.pilar, (usoPilar.get(f.pilar) || 0) + 1)
      const e = f.embudo && base[f.embudo] > 0 ? f.embudo : ETAPAS.filter(x => base[x] > 0).sort((a, b) => base[b] - base[a])[0]
      if (e) base[e]--
    }
    const m = ETAPAS.reduce((a, e) => a + base[e], 0)
    if (m > 0) {
      const ocupados = new Set(fijas.map(f => f.fecha))
      const libres = diasSemana.filter(f => !ocupados.has(f))
      const lista = libres.length >= m ? libres : diasSemana
      const fechas = elegirDias(lista, m, ((orden * 0.37 + w * 0.23) % 1) * 0.999)
      const etapas = ordenEtapas(base, orden + w, etapaAnt)
      etapas.forEach((etapa, k) => {
        const fecha = fechas[k] ?? fechas[fechas.length - 1]
        // pilar: el siguiente en la rotación que no se repita seguido ni pase de 2 en la semana
        let pilar: string | undefined
        if (pilares.length) {
          for (let t = 0; t < pilares.length; t++) {
            const p = pilares[(giroPilar + t) % pilares.length]
            if ((usoPilar.get(p) || 0) >= 2 && pilares.length > 1) continue
            if (p === pilarAnt && pilares.length > 1) continue
            pilar = p; giroPilar = (giroPilar + t + 1) % pilares.length; break
          }
          pilar ??= pilares[giroPilar++ % pilares.length]
        }
        const idea = ideas.find(i => !usadas.has(i.id) && i.embudo === etapa && i.pilar === pilar)
          ?? ideas.find(i => !usadas.has(i.id) && i.embudo === etapa && (!i.pilar || !pilar || (usoPilar.get(i.pilar) || 0) < 2))
        let pilarFinal = pilar
        if (idea) {
          usadas.add(idea.id); cambios.set(idea.id, fecha); pilarFinal = idea.pilar ?? pilar
        } else if (cupo > 0) {
          cupo--
          nuevas.push({
            id: nuevoId(), titulo: `Pieza para ${nombreEtapa(etapa).toLowerCase()}`, fecha, estado: 'idea', embudo: etapa,
            formato: formatos[(nuevas.length + orden) % formatos.length], ...(pilar ? { pilar } : {}), lugar: true,
          } as PiezaContenido)
        } else sinLugar++
        if (pilarFinal) usoPilar.set(pilarFinal, (usoPilar.get(pilarFinal) || 0) + 1)
        pilarAnt = pilarFinal; etapaAnt = etapa
      })
    }
    w++
  }

  const datos: DatosContenido = {
    ...c,
    items: [...c.items.map(i => cambios.has(i.id) ? { ...i, fecha: cambios.get(i.id)! } : i), ...nuevas],
  }
  const total = cambios.size + nuevas.length
  const aviso = total === 0 && sinLugar === 0 ? 'Este mes ya está completo con tu ritmo: no hay lugares para sumar.'
    : sinLugar > 0 ? `${sinLugar === 1 ? 'Un lugar no entró' : `${sinLugar} lugares no entraron`} por el límite de piezas de tu plan.` : null
  return { datos, orden, agendadas: [...cambios.keys()], nuevas: nuevas.map(x => x.id), sinLugar, aviso }
}
