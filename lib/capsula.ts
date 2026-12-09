// Cápsula del tiempo · TODAS las fechas y reglas en un solo lugar. Lógica pura (sin base, sin red):
// la hora entra siempre por parámetro y la pone el SERVIDOR (lib/capsulaServidor.ts), nunca el reloj del celu.
//
// QUÉ DEBE HACER
// - Decir en qué momento estamos: antes (no existe), creación (1 al 15 de enero), guardada (cerrada hasta diciembre)
//   o apertura (desde el 1 de diciembre).
// - Definir las 12 consignas, sus topes y cómo se limpian las respuestas.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - Reloj del celu adelantado: nunca se usa; la hora viene del servidor.
// - Cruce de medianoche / zona horaria: las fechas son instantes absolutos con -03:00 (Argentina).
// - Respuestas raras (otro tipo, números gigantes, texto de más, código): limpiarRespuestas las deja en texto seguro y con tope.
// - Consignas de foto: solo la 1 y la 2, máximo 2 fotos por cápsula.
//
// Este archivo NO se importa desde nada que se mande al navegador antes del 1/01 (solo desde rutas del servidor y desde
// la pantalla de la cápsula, que el servidor no deja cargar antes de tiempo).

export const ANIO_CAPSULA = 2027
export const FECHAS_CAPSULA = {
  apertura: Date.parse('2027-01-01T00:00:00-03:00'),   // aparece y se puede armar
  finCreacion: Date.parse('2027-01-15T23:59:59-03:00'), // última hora para armarla; después se cierra sola
  lectura: Date.parse('2027-12-01T00:00:00-03:00'),     // se abre
}
export const AVISOS_ANTES_DEL_CIERRE_DIAS = [3, 1]

export type FaseCapsula = 'antes' | 'creacion' | 'guardada' | 'apertura'
export function faseCapsula(ahoraMs: number): FaseCapsula {
  if (!Number.isFinite(ahoraMs) || ahoraMs < FECHAS_CAPSULA.apertura) return 'antes'
  if (ahoraMs <= FECHAS_CAPSULA.finCreacion) return 'creacion'
  if (ahoraMs < FECHAS_CAPSULA.lectura) return 'guardada'
  return 'apertura'
}

export type TipoConsigna = 'foto' | 'texto' | 'carta' | 'numeros'
export type Consigna = { n: number; titulo: string; ayuda: string; tipo: TipoConsigna; ejemplo?: string; tope: number }
export const CONSIGNAS: Consigna[] = [
  { n: 1, titulo: 'Captura de tu perfil de Instagram', ayuda: 'Una captura de pantalla de tu perfil hoy. Dentro de un año vas a ver cuánto cambió.', tipo: 'foto', tope: 0 },
  { n: 2, titulo: 'Tu espacio de trabajo', ayuda: 'Una foto de dónde trabajás, o de vos trabajando.', tipo: 'foto', tope: 0 },
  { n: 3, titulo: 'Tu servicio estrella: ¿cuánto vale hoy?', ayuda: 'El precio de lo que más vendés, tal cual hoy.', tipo: 'texto', ejemplo: 'Mi lectura completa sale $…', tope: 200 },
  { n: 4, titulo: '¿Cuántas sesiones das en una semana?', ayuda: 'Un número alcanza.', tipo: 'texto', ejemplo: '… por semana', tope: 120 },
  { n: 5, titulo: '¿Qué es lo que más te cuesta de tu trabajo hoy?', ayuda: 'Escribilo sin filtro: nadie lo va a leer hasta diciembre.', tipo: 'texto', tope: 1000 },
  { n: 6, titulo: '¿Qué es lo que más disfrutás?', ayuda: 'Lo que te da energía.', tipo: 'texto', tope: 1000 },
  { n: 7, titulo: 'Algo que hoy sentís que todavía no podés hacer', ayuda: 'Aunque suene grande o poco realista.', tipo: 'texto', tope: 1000 },
  { n: 8, titulo: 'Una meta con un número', ayuda: 'Pensá en tres números para dentro de un año.', tipo: 'numeros', tope: 40 },
  { n: 9, titulo: 'Algo que quieras dejar de hacer', ayuda: 'Una costumbre, una tarea, un hábito.', tipo: 'texto', tope: 1000 },
  { n: 10, titulo: 'Cartita: ¿qué esperás tener o ser en 12 meses?', ayuda: 'Escribilo como si ya lo hubieras logrado.', tipo: 'carta', ejemplo: 'Querida yo del futuro…', tope: 3000 },
  { n: 11, titulo: 'Cartita: ¿cómo es un día de trabajo hoy?', ayuda: 'De la mañana a la noche, tal cual es.', tipo: 'carta', tope: 3000 },
  { n: 12, titulo: 'Cartita final para vos dentro de un año', ayuda: 'Lo último que quieras decirte.', tipo: 'carta', ejemplo: 'Querida yo del futuro…', tope: 4000 },
]
export const METAS = [
  { id: 'seguidores', nombre: 'Seguidores' },
  { id: 'ingresos', nombre: 'Ingresos por mes' },
  { id: 'consultas', nombre: 'Consultas por mes' },
] as const
export const MAX_FOTOS = 2
export const FOTO_MAX_BYTES = 5 * 1024 * 1024
export const FOTO_TIPOS = ['image/jpeg', 'image/png', 'image/webp']

/** Respuestas: { "3": "texto", "8": { seguidores, ingresos, consultas } }. Las fotos van aparte (rutas). */
export type Respuestas = Record<string, string | Record<string, string>>

const limpiar = (t: unknown, tope: number, multilinea: boolean) => {
  let s = String(t ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  s = multilinea ? s.replace(/[ \t]+/g, ' ').replace(/\n{4,}/g, '\n\n\n') : s.replace(/\s+/g, ' ')
  return s.trim().slice(0, tope)
}

/** Deja solo consignas válidas, con texto limpio y con tope. Nunca tira error. */
export function limpiarRespuestas(r: unknown): Respuestas {
  const x = r && typeof r === 'object' ? (r as Record<string, unknown>) : {}
  const out: Respuestas = {}
  for (const c of CONSIGNAS) {
    if (c.tipo === 'foto') continue
    const v = x[String(c.n)]
    if (c.tipo === 'numeros') {
      const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
      const m: Record<string, string> = {}
      for (const meta of METAS) { const t = limpiar(o[meta.id], c.tope, false); if (t) m[meta.id] = t }
      if (Object.keys(m).length) out[String(c.n)] = m
    } else {
      const t = limpiar(v, c.tope, c.tipo === 'carta' || c.tope > 200)
      if (t) out[String(c.n)] = t
    }
  }
  return out
}

/** Cuántas consignas tienen algo (fotos incluidas). */
export function contestadas(r: Respuestas, fotos: (string | null)[]): Set<number> {
  const s = new Set<number>()
  for (const c of CONSIGNAS) {
    if (c.tipo === 'foto') { if (fotos[c.n - 1]) s.add(c.n) }
    else if (r[String(c.n)]) s.add(c.n)
  }
  return s
}

/** Días que faltan (calendario de Argentina, redondeado hacia arriba) para el cierre. */
export const diasParaCierre = (ahoraMs: number) => Math.ceil((FECHAS_CAPSULA.finCreacion - ahoraMs) / 86400000)
