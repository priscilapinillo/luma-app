// Cuaderno para crear un curso (Altar, Premium) · lógica pura: no toca la base ni la pantalla.
// Cada función recibe los datos y devuelve datos NUEVOS (nunca modifica los de entrada), así el autoguardado
// y deshacer/rehacer del Altar (useGuardado) funcionan igual que en las pizarras y documentos.
//
// LAS FORMAS DE ROMPERSE Y CÓMO SE EVITAN (las de los datos; las de pantalla están en CuadernoCurso.tsx)
// - Texto vacío, solo espacios, saltos raros o caracteres de control → limpiarTexto (nunca se guarda vacío).
// - Mucho texto → tope por campo (TOPES). La pantalla muestra contador y NO recorta en silencio: no deja escribir de más.
// - HTML o código pegado → se guarda como texto y React lo muestra como texto (nunca se interpreta).
// - Doble toque → las funciones son idempotentes donde importa (misma idea dos veces = una; misma versión = no suma;
//   duda del mismo día = actualiza la de hoy).
// - Datos viejos o rotos (de otra versión de Luma) → normalizar() completa lo que falte con valores seguros.
// - Nada se borra: tachar, bajar módulos o cambiar de tipo manda las cosas al cajón de descartados, de donde se restauran.
// - Fechas: el día de la duda es el de Argentina (lo pone la pantalla con fechaLocal del Altar).

export const TOPES = {
  idea: 200, objetivoParte: 140, rescatada: 100, rescatadas: 100, duda: 300, versiones: 30,
  modulos: 20, tituloModulo: 120, paraQuien: 300, temas: 400, nombre: 120, clasesPorModulo: 30, tituloClase: 120,
} as const

export type Version = { t: string; f: string }
export type VersionObjetivo = { curso: string; para: string; ensena: string; f: string }
export type Rescatada = { id: string; t: string }
export type Ref = { tipo: 'documento' | 'pizarra'; id: string }
/** Una clase: su título y su documento o pizarra del Altar (se crean adentro del curso, no sueltos en el Altar). */
/** En qué parte del proceso está cada clase (etiqueta que se cambia con un toque). "terminada" cuenta para el 100 %. */
export type EstadoClase = 'pendiente' | 'escribiendo' | 'guion' | 'grabado' | 'terminada'
export const ESTADOS_CLASE: { id: EstadoClase; nombre: string; fondo: string; texto: string }[] = [
  { id: 'pendiente', nombre: 'Por hacer', fondo: '#ECE7F2', texto: '#4C5580' },
  { id: 'escribiendo', nombre: 'Escribiendo', fondo: '#F6E4E2', texto: '#6E3433' },
  { id: 'guion', nombre: 'Guion listo', fondo: '#F7ECD3', texto: '#5A4416' },
  { id: 'grabado', nombre: 'Grabado', fondo: '#DFE5F2', texto: '#27344A' },
  { id: 'terminada', nombre: 'Terminada', fondo: '#E2EDE4', texto: '#284633' },
]
const esEstadoClase = (v: unknown): v is EstadoClase => ESTADOS_CLASE.some(e => e.id === v)
export type Clase = { id: string; titulo: string; ref: Ref | null; anteriores: Ref[]; estado: EstadoClase; tachada: boolean }
/** Un módulo agrupa clases. (`ref`/`anteriores` a nivel módulo quedan solo por compatibilidad: se pasan a "Clase 1".) */
export type Modulo = { id: string; titulo: string; ref: Ref | null; anteriores: Ref[]; clases: Clase[] }
export type Duda = { dia: string; humor: 0 | 1 | 2; nota: string }
export type Descartado = { id: string; tipo: 'idea' | 'modulo' | 'clase'; t: string; f: string; modulo?: Modulo; clase?: Clase; moduloId?: string; posicion?: number }
export type Formato = 'vivo' | 'audio' | 'video' | 'pdf'
export type DatosCuaderno = {
  etapa: number
  idea: Version[]
  pizarraId: string | null
  rescatadas: Rescatada[]
  objetivo: VersionObjetivo[]
  forma: { formatos: Formato[]; cantidad: number; paraQuien: string; temas: string }
  modulos: Modulo[]
  dudas: Duda[]
  descartados: Descartado[]
  /** id del curso de Luma Cursos creado desde el cuaderno (para no crearlo dos veces) */
  cursoId: string | null
}

export const FORMATOS: { id: Formato; nombre: string }[] = [
  { id: 'vivo', nombre: 'En vivo' }, { id: 'audio', nombre: 'Audio' }, { id: 'video', nombre: 'Video' }, { id: 'pdf', nombre: 'PDF' },
]
export const ESTACIONES = ['La chispa', 'Garabatear', 'El objetivo', 'La forma', 'Los módulos', 'Las dudas', 'El cierre'] as const

/** Frases acompañantes (fijas, escritas a mano: nada generado). Una lista por estación; "Otra frase" rota. */
export const FRASES: Record<number, string[]> = {
  1: ['Una idea no tiene que ser buena todavía. Solo tiene que existir.', 'Anotala antes de que se te escape.'],
  2: ['Tachar también es avanzar.', 'Lo desprolijo es donde aparecen las ideas.'],
  3: ['Una frase alcanza. Después la afinás.', 'Si hoy te suena rara, mañana la reescribís.'],
  4: ['Elegí lo que te dé ganas, no lo que “se debe”.', 'Todo esto se puede cambiar.'],
  5: ['Un módulo a la vez. El resto espera.', 'Cada módulo se abre en el formato que mejor lo cuenta.'],
  6: ['Que hoy dudes no significa que esté mal.', 'Dormirla un día no es abandonar.'],
  7: ['Llegaste hasta acá. Eso ya es mucho.', 'Lo podés convertir ahora o cuando estés lista.'],
}
export const HUMORES = ['Me encanta', 'Dudo', 'No me convence'] as const
export const RESPUESTA_HUMOR = [
  'Qué bueno. Anotalo: en los días difíciles te va a servir volver a leer esto.',
  'Es normal. Dudar es revisar, y revisar es parte de crear. Podés dejar tu duda anotada y seguir mañana.',
  'Hoy no la ves, y está bien. No se borra nada: dejala descansar o mirá tu cajón de descartados.',
]
export const MENSAJE_RACHA = 'Hace unos días que no te convence. Dormirla un día no es abandonar: tu curso te espera acá, tal cual lo dejaste.'

const nuevoId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36))

/** Limpia un texto: sin caracteres de control, espacios colapsados (respeta saltos de línea si `multilinea`), con tope. */
export function limpiarTexto(t: unknown, tope: number, multilinea = false): string {
  let s = String(t ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  s = multilinea ? s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ')
  return s.trim().slice(0, tope)
}

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])
const esRef = (r: unknown): r is Ref => !!r && typeof r === 'object' && ((r as Ref).tipo === 'documento' || (r as Ref).tipo === 'pizarra') && typeof (r as Ref).id === 'string'

/** Datos completos y seguros a partir de lo que haya en la base (cuaderno nuevo, viejo o roto). */
export function normalizar(d: unknown): DatosCuaderno {
  const x = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>
  const forma = (x.forma && typeof x.forma === 'object' ? x.forma : {}) as Record<string, unknown>
  const cant = Math.round(Number(forma.cantidad))
  return {
    etapa: Math.min(7, Math.max(1, Math.round(Number(x.etapa)) || 1)),
    idea: arr<Version>(x.idea).filter(v => v && typeof v.t === 'string'),
    pizarraId: typeof x.pizarraId === 'string' ? x.pizarraId : null,
    rescatadas: arr<Rescatada>(x.rescatadas).filter(r => r && typeof r.t === 'string' && r.id),
    objetivo: arr<VersionObjetivo>(x.objetivo).filter(v => v && typeof v === 'object'),
    forma: {
      formatos: arr<Formato>(forma.formatos).filter(f => FORMATOS.some(F => F.id === f)),
      cantidad: Number.isFinite(cant) ? Math.min(TOPES.modulos, Math.max(1, cant)) : 0,
      paraQuien: typeof forma.paraQuien === 'string' ? forma.paraQuien : '',
      temas: typeof forma.temas === 'string' ? forma.temas : '',
    },
    modulos: arr<Modulo>(x.modulos).filter(m => m && m.id).map(m => {
      const clases: Clase[] = arr<Clase>(m.clases).filter(c => c && c.id).map(c => ({
        id: String(c.id), titulo: typeof c.titulo === 'string' ? c.titulo : '', ref: esRef(c.ref) ? c.ref : null, anteriores: arr<Ref>(c.anteriores).filter(esRef),
        estado: esEstadoClase(c.estado) ? c.estado : 'pendiente', tachada: c.tachada === true,
      }))
      const refViejo = esRef(m.ref) ? m.ref : null
      const anterioresViejos = arr<Ref>(m.anteriores).filter(esRef)
      // cuadernos de antes (documento por módulo): ese documento pasa a ser la "Clase 1" (id fijo: nunca cambia entre lecturas)
      if (!clases.length && (refViejo || anterioresViejos.length)) clases.push({ id: `${m.id}-c1`, titulo: 'Clase 1', ref: refViejo, anteriores: anterioresViejos, estado: 'pendiente', tachada: false })
      return { id: String(m.id), titulo: typeof m.titulo === 'string' ? m.titulo : '', ref: null, anteriores: [], clases }
    }),
    dudas: arr<Duda>(x.dudas).filter(dd => dd && typeof dd.dia === 'string' && [0, 1, 2].includes(dd.humor)),
    descartados: arr<Descartado>(x.descartados).filter(dd => dd && dd.id),
    cursoId: typeof x.cursoId === 'string' ? x.cursoId : null,
  }
}

export const ideaActual = (d: DatosCuaderno) => d.idea[d.idea.length - 1]?.t || ''

/** Agrega una versión de un texto. Igual a la anterior o vacío → no cambia nada. Tope: se conserva la primera y las últimas. */
export function sumarVersion<T extends { f: string }>(lista: T[], nueva: T, igual: (a: T, b: T) => boolean): T[] {
  const ult = lista[lista.length - 1]
  if (ult && igual(ult, nueva)) return lista
  const salida = [...lista, nueva]
  if (salida.length > TOPES.versiones) return [salida[0], ...salida.slice(salida.length - (TOPES.versiones - 1))]
  return salida
}

export function guardarIdea(d: DatosCuaderno, texto: string, ahora: string): DatosCuaderno {
  const t = limpiarTexto(texto, TOPES.idea)
  if (!t) return d
  return { ...d, idea: sumarVersion(d.idea, { t, f: ahora }, (a, b) => a.t === b.t) }
}

/** Volver a una versión: crea una versión NUEVA con ese texto (nunca pisa ni borra las otras). */
export function volverAVersion(d: DatosCuaderno, indice: number, ahora: string): DatosCuaderno {
  const v = d.idea[indice]
  return v ? guardarIdea(d, v.t, ahora) : d
}

export function sumarRescatada(d: DatosCuaderno, texto: string): { datos: DatosCuaderno; motivo?: 'vacia' | 'repetida' | 'tope' } {
  const t = limpiarTexto(texto, TOPES.rescatada)
  if (!t) return { datos: d, motivo: 'vacia' }
  if (d.rescatadas.some(r => r.t.toLowerCase() === t.toLowerCase())) return { datos: d, motivo: 'repetida' }
  if (d.rescatadas.length >= TOPES.rescatadas) return { datos: d, motivo: 'tope' }
  return { datos: { ...d, rescatadas: [...d.rescatadas, { id: nuevoId(), t }] } }
}

export function editarRescatada(d: DatosCuaderno, id: string, texto: string): DatosCuaderno {
  const t = limpiarTexto(texto, TOPES.rescatada)
  if (!t || d.rescatadas.some(r => r.id !== id && r.t.toLowerCase() === t.toLowerCase())) return d
  return { ...d, rescatadas: d.rescatadas.map(r => (r.id === id ? { ...r, t } : r)) }
}

/** Tachar una idea: pasa al cajón de descartados (no se borra). */
export function tacharRescatada(d: DatosCuaderno, id: string, ahora: string): DatosCuaderno {
  const i = d.rescatadas.findIndex(r => r.id === id)
  if (i < 0) return d
  const r = d.rescatadas[i]
  return { ...d, rescatadas: d.rescatadas.filter(x => x.id !== id), descartados: [...d.descartados, { id: r.id, tipo: 'idea', t: r.t, f: ahora, posicion: i }] }
}

export function guardarObjetivo(d: DatosCuaderno, o: Omit<VersionObjetivo, 'f'>, ahora: string): DatosCuaderno {
  const v = { curso: limpiarTexto(o.curso, TOPES.objetivoParte), para: limpiarTexto(o.para, TOPES.objetivoParte), ensena: limpiarTexto(o.ensena, TOPES.objetivoParte), f: ahora }
  if (!v.curso && !v.para && !v.ensena) return d // se puede guardar incompleta, pero no del todo vacía
  return { ...d, objetivo: sumarVersion(d.objetivo, v, (a, b) => a.curso === b.curso && a.para === b.para && a.ensena === b.ensena) }
}

export function alternarFormato(d: DatosCuaderno, f: Formato): DatosCuaderno {
  const tiene = d.forma.formatos.includes(f)
  return { ...d, forma: { ...d.forma, formatos: tiene ? d.forma.formatos.filter(x => x !== f) : [...d.forma.formatos, f] } }
}

const vacio = (m: Modulo) => !m.ref && !m.titulo.trim() && m.anteriores.length === 0 && m.clases.every(c => !c.ref && !c.titulo.trim() && !c.anteriores.length)

/**
 * Cambiar la cantidad de módulos (1 a 20).
 * - Subir: suma módulos vacíos.
 * - Bajar: los módulos vacíos de más se quitan; los que tienen algo (título, documento o pizarra) NO se borran:
 *   `conContenido` dice cuáles, para que la pantalla pregunte antes; con `confirmar` van al cajón de descartados.
 */
export function cambiarCantidad(d: DatosCuaderno, n: number, ahora: string, confirmar = false): { datos: DatosCuaderno; conContenido: Modulo[] } {
  const cant = Math.min(TOPES.modulos, Math.max(1, Math.round(n) || 1))
  let modulos = [...d.modulos]
  while (modulos.length < cant) modulos.push({ id: nuevoId(), titulo: '', ref: null, anteriores: [], clases: [] })
  const sobran = modulos.slice(cant)
  const conContenido = sobran.filter(m => !vacio(m))
  if (conContenido.length && !confirmar) return { datos: d, conContenido }
  modulos = modulos.slice(0, cant)
  const descartados = [...d.descartados, ...conContenido.map((m, k) => ({ id: m.id, tipo: 'modulo' as const, t: m.titulo || 'Módulo sin título', f: ahora, modulo: m, posicion: cant + k }))]
  return { datos: { ...d, modulos, descartados, forma: { ...d.forma, cantidad: cant } }, conContenido: [] }
}

export function moverModulo(d: DatosCuaderno, id: string, delta: -1 | 1): DatosCuaderno {
  const i = d.modulos.findIndex(m => m.id === id), j = i + delta
  if (i < 0 || j < 0 || j >= d.modulos.length) return d
  const modulos = [...d.modulos];
  [modulos[i], modulos[j]] = [modulos[j], modulos[i]]
  return { ...d, modulos }
}

export function tituloModulo(d: DatosCuaderno, id: string, titulo: string): DatosCuaderno {
  return { ...d, modulos: d.modulos.map(m => (m.id === id ? { ...m, titulo: limpiarTexto(titulo, TOPES.tituloModulo) } : m)) }
}

// ── Clases (dentro de cada módulo) ─────────────────────────────────────────────────────────────
const conModulo = (d: DatosCuaderno, moduloId: string, f: (m: Modulo) => Modulo): DatosCuaderno =>
  ({ ...d, modulos: d.modulos.map(m => (m.id === moduloId ? f(m) : m)) })

export function sumarClase(d: DatosCuaderno, moduloId: string): { datos: DatosCuaderno; motivo?: 'tope' } {
  const m = d.modulos.find(x => x.id === moduloId)
  if (!m) return { datos: d }
  if (m.clases.length >= TOPES.clasesPorModulo) return { datos: d, motivo: 'tope' }
  return { datos: conModulo(d, moduloId, x => ({ ...x, clases: [...x.clases, { id: nuevoId(), titulo: '', ref: null, anteriores: [], estado: 'pendiente', tachada: false }] })) }
}
export function tituloClase(d: DatosCuaderno, moduloId: string, claseId: string, titulo: string, limpiar = true): DatosCuaderno {
  const t = limpiar ? limpiarTexto(titulo, TOPES.tituloClase) : titulo.slice(0, TOPES.tituloClase)
  return conModulo(d, moduloId, m => ({ ...m, clases: m.clases.map(c => (c.id === claseId ? { ...c, titulo: t } : c)) }))
}
export function moverClase(d: DatosCuaderno, moduloId: string, claseId: string, delta: -1 | 1): DatosCuaderno {
  const m = d.modulos.find(x => x.id === moduloId)
  const i = m ? m.clases.findIndex(c => c.id === claseId) : -1, j = i + delta
  if (!m || i < 0 || j < 0 || j >= m.clases.length) return d
  const clases = [...m.clases];
  [clases[i], clases[j]] = [clases[j], clases[i]]
  return conModulo(d, moduloId, x => ({ ...x, clases }))
}
/** Sacar una clase: va al cajón de descartados (no se borra su documento ni su pizarra). */
export function descartarClase(d: DatosCuaderno, moduloId: string, claseId: string, ahora: string): DatosCuaderno {
  const m = d.modulos.find(x => x.id === moduloId)
  const i = m ? m.clases.findIndex(c => c.id === claseId) : -1
  if (!m || i < 0) return d
  const c = m.clases[i]
  const vaciaDelTodo = !c.ref && !c.titulo.trim() && !c.anteriores.length
  const sin = conModulo(d, moduloId, x => ({ ...x, clases: x.clases.filter(y => y.id !== claseId) }))
  if (vaciaDelTodo) return sin // una clase vacía no hace falta guardarla en el cajón
  return { ...sin, descartados: [...sin.descartados, { id: c.id, tipo: 'clase', t: c.titulo || 'Clase sin título', f: ahora, clase: c, moduloId, posicion: i }] }
}
/** Cambiar la etiqueta de una clase (Por hacer, Escribiendo, Guion listo, Grabado, Terminada). */
export function estadoClase(d: DatosCuaderno, moduloId: string, claseId: string, estado: EstadoClase): DatosCuaderno {
  if (!esEstadoClase(estado)) return d
  return conModulo(d, moduloId, m => ({ ...m, clases: m.clases.map(c => (c.id === claseId ? { ...c, estado } : c)) }))
}
/** Tachar o destachar una clase (queda a la vista, tachada; no se borra nada). */
export function tacharClase(d: DatosCuaderno, moduloId: string, claseId: string): DatosCuaderno {
  return conModulo(d, moduloId, m => ({ ...m, clases: m.clases.map(c => (c.id === claseId ? { ...c, tachada: !c.tachada } : c)) }))
}
/**
 * Avance del curso: clases terminadas sobre clases que cuentan. Las tachadas no cuentan (se dejaron de lado).
 * Sin clases → 0 %, nunca NaN.
 */
export function progreso(modulos: Modulo[]): { total: number; terminadas: number; pct: number } {
  const cuentan = modulos.flatMap(m => m.clases).filter(c => !c.tachada)
  const terminadas = cuentan.filter(c => c.estado === 'terminada').length
  return { total: cuentan.length, terminadas, pct: cuentan.length ? Math.round((terminadas / cuentan.length) * 100) : 0 }
}

/** Todos los documentos y pizarras que usa el cuaderno (para que no aparezcan sueltos en la lista del Altar). */
export function idsDelCuaderno(d: DatosCuaderno): Set<string> {
  const s = new Set<string>()
  if (d.pizarraId) s.add(d.pizarraId)
  const sumar = (c: { ref: Ref | null; anteriores: Ref[] }) => { if (c.ref) s.add(c.ref.id); c.anteriores.forEach(a => s.add(a.id)) }
  for (const m of d.modulos) { sumar(m); m.clases.forEach(sumar) }
  for (const x of d.descartados) { if (x.modulo) { sumar(x.modulo); x.modulo.clases?.forEach(sumar) } if (x.clase) sumar(x.clase) }
  return s
}

/** Enlaza un documento o pizarra recién creado a una clase. Si ya tenía otro, el anterior queda como "versión anterior". */
export function enlazarClase(d: DatosCuaderno, moduloId: string, claseId: string, ref: Ref): DatosCuaderno {
  const usado = d.modulos.some(m => m.clases.some(c => c.id !== claseId && c.ref?.id === ref.id))
  if (usado) return d // un documento o pizarra va en una sola clase
  return conModulo(d, moduloId, m => ({ ...m, clases: m.clases.map(c => (c.id !== claseId ? c : c.ref?.id === ref.id ? c : { ...c, ref, anteriores: c.ref ? [...c.anteriores, c.ref] : c.anteriores })) }))
}
/** El documento o pizarra de una clase se borró para siempre: la clase vuelve a "Sin empezar". */
export function soltarClase(d: DatosCuaderno, moduloId: string, claseId: string): DatosCuaderno {
  return conModulo(d, moduloId, m => ({ ...m, clases: m.clases.map(c => (c.id === claseId ? { ...c, ref: null } : c)) }))
}

/** Un registro por día: tocar de nuevo actualiza el de hoy. */
export function registrarDuda(d: DatosCuaderno, dia: string, humor: 0 | 1 | 2, nota?: string): DatosCuaderno {
  const previa = d.dudas.find(x => x.dia === dia)
  const fila: Duda = { dia, humor, nota: nota === undefined ? previa?.nota || '' : limpiarTexto(nota, TOPES.duda, true) }
  const dudas = previa ? d.dudas.map(x => (x.dia === dia ? fila : x)) : [...d.dudas, fila].slice(-120)
  return { ...d, dudas }
}

/** Cuántos días seguidos (hasta hoy o el último registro) dijo "No me convence". */
export function rachaNoConvence(d: DatosCuaderno): number {
  const orden = [...d.dudas].sort((a, b) => a.dia.localeCompare(b.dia))
  let n = 0
  for (let i = orden.length - 1; i >= 0; i--) {
    if (orden[i].humor !== 2) break
    if (i < orden.length - 1) {
      const dias = (Date.parse(orden[i + 1].dia) - Date.parse(orden[i].dia)) / 86400000
      if (dias !== 1) break
    }
    n++
  }
  return n
}

/** Restaurar del cajón: vuelve a su lugar de origen (la idea a su lista, el módulo a su posición). */
export function restaurar(d: DatosCuaderno, id: string): DatosCuaderno {
  const x = d.descartados.find(y => y.id === id)
  if (!x) return d
  const descartados = d.descartados.filter(y => y.id !== id)
  if (x.tipo === 'idea') {
    if (d.rescatadas.some(r => r.t.toLowerCase() === x.t.toLowerCase()) || d.rescatadas.length >= TOPES.rescatadas) return { ...d, descartados }
    const rescatadas = [...d.rescatadas]
    rescatadas.splice(Math.min(x.posicion ?? rescatadas.length, rescatadas.length), 0, { id: x.id, t: x.t })
    return { ...d, rescatadas, descartados }
  }
  if (x.tipo === 'clase') {
    const m = d.modulos.find(y => y.id === x.moduloId) || d.modulos[0]
    if (!x.clase || !m || m.clases.length >= TOPES.clasesPorModulo) return d
    const clases = [...m.clases]
    clases.splice(Math.min(x.posicion ?? clases.length, clases.length), 0, x.clase)
    return { ...conModulo(d, m.id, y => ({ ...y, clases })), descartados }
  }
  if (!x.modulo || d.modulos.length >= TOPES.modulos) return d
  const modulos = [...d.modulos]
  modulos.splice(Math.min(x.posicion ?? modulos.length, modulos.length), 0, x.modulo)
  return { ...d, modulos, descartados, forma: { ...d.forma, cantidad: modulos.length } }
}

/** Datos de un cuaderno nuevo. */
export const cuadernoNuevo = (): DatosCuaderno => normalizar({})

/** Errores de la base → mensaje claro (mismo estilo que mensajeAltar). */
export function mensajeCuaderno(e: unknown): { texto: string; tipo: 'limite' | 'plan' | 'red' | 'grande' | 'otro' | 'lectura' } {
  const m = String((e as { message?: string })?.message || e || '')
  if (m.includes('cuaderno_limite_cuadernos')) return { texto: 'Llegaste a 20 cuadernos. Mandá alguno a la papelera para empezar otro.', tipo: 'limite' }
  if (m.includes('cuaderno_limite_modulos')) return { texto: 'Un curso puede tener hasta 20 módulos.', tipo: 'limite' }
  if (m.includes('cuaderno_muy_grande')) return { texto: 'Este cuaderno llegó a su tamaño máximo. Pasá algunas cosas al cajón o empezá otro.', tipo: 'grande' }
  if (m.includes('cuaderno_enlace')) return { texto: 'Ese documento o pizarra no se pudo enlazar. Probá crear uno nuevo desde el módulo.', tipo: 'otro' }
  if (/row-level security|permission|42501/i.test(m)) return { texto: 'El cuaderno es de Premium. Tus cuadernos quedan guardados y vuelven con Premium.', tipo: 'plan' }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { texto: 'Sin conexión: se guarda cuando vuelva.', tipo: 'red' }
  return { texto: 'No se pudo guardar. Probá de nuevo.', tipo: 'otro' }
}
