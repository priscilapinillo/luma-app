// Dónde se ofrece un curso: suelto en la página, solo en la membresía, o las dos cosas.
// Lógica pura (sin React ni base) para poder probarla: npm run test:curso-visibilidad
//
// Cómo se guarda (una sola fuente de verdad para cada cosa):
//  · courses.visibilidad = 'publico' | 'membresia'  → si se vende suelto o no (SQL-curso-solo-membresia.sql)
//  · membresia_cursos                               → en qué membresías está (lo mismo que ya usa el editor de membresías)
//  · "Ambas" no es un valor aparte: es 'publico' + estar en al menos una membresía.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA:
//  · la base todavía no tiene la columna (SQL sin correr) → visibilidad undefined = 'publico', todo sigue como antes
//  · valor raro en la base → se toma como 'publico' (nunca se esconde un curso por un dato roto)
//  · "solo membresía" o "ambas" sin elegir ninguna membresía → no se puede confirmar (el curso quedaría sin nadie que lo vea)
//  · sin membresías creadas → esas dos opciones aparecen apagadas con la explicación
//  · descargables → no van en membresías (la membresía solo muestra cursos): no se ofrece la pregunta
//  · sacar un curso "solo membresía" de su última membresía → avisoHuerfano lo explica antes de confirmar
export type Visibilidad = 'publico' | 'membresia'
export type OpcionVenta = 'publico' | 'membresia' | 'ambas'

export const visibilidadValida = (v: unknown): Visibilidad => (v === 'membresia' ? 'membresia' : 'publico')
export const seVendeSuelto = (c: { visibilidad?: unknown } | null | undefined) => visibilidadValida(c?.visibilidad) === 'publico'

export const OPCIONES_VENTA: { id: OpcionVenta; titulo: string; texto: string }[] = [
  { id: 'publico', titulo: 'Para todo el público', texto: 'Se vende suelto en tu página.' },
  { id: 'membresia', titulo: 'Solo para la membresía', texto: 'No se vende suelto: no aparece en tu página y lo ven solo tus miembras.' },
  { id: 'ambas', titulo: 'Las dos cosas', texto: 'Se vende suelto en tu página y además lo tienen tus miembras.' },
]

// opción que corresponde a cómo está hoy el curso
export function opcionActual(visibilidad: unknown, cantMembresias: number): OpcionVenta {
  if (visibilidadValida(visibilidad) === 'membresia') return 'membresia'
  return cantMembresias > 0 ? 'ambas' : 'publico'
}

// qué hay que guardar para una opción. null = falta elegir membresía (no se puede confirmar)
export function aplicarOpcion(op: OpcionVenta, membresiasElegidas: string[]): { visibilidad: Visibilidad; membresias: string[] } | null {
  const ids = [...new Set(membresiasElegidas.filter(x => typeof x === 'string' && x))]
  if (op === 'publico') return { visibilidad: 'publico', membresias: [] }
  if (!ids.length) return null
  return { visibilidad: op === 'membresia' ? 'membresia' : 'publico', membresias: ids }
}

// "Solo para la membresía" en la tarjeta del curso o en el editor
export function textoVenta(visibilidad: unknown, cantMembresias: number): string {
  const op = opcionActual(visibilidad, cantMembresias)
  if (op === 'membresia') return cantMembresias === 1 ? 'Solo para tu membresía' : cantMembresias > 1 ? `Solo para tus ${cantMembresias} membresías` : 'Solo para la membresía (todavía no está en ninguna)'
  if (op === 'ambas') return cantMembresias === 1 ? 'Se vende suelto y está en tu membresía' : `Se vende suelto y está en ${cantMembresias} membresías`
  return 'Para todo el público'
}

// al sacar un curso de una membresía: ¿queda sin nadie que lo pueda ver?
export function avisoHuerfano(visibilidad: unknown, cantMembresiasAntes: number): string | null {
  if (visibilidadValida(visibilidad) !== 'membresia' || cantMembresiasAntes > 1) return null
  return 'Este curso es solo para la membresía: si lo sacás, ninguna miembra nueva lo va a ver y tampoco se vende suelto. Las que ya lo empezaron lo siguen teniendo. Si querés venderlo, cambialo a «Para todo el público» en el curso.'
}
