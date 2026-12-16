// Testimonios de terapeutas (16/12): reglas compartidas entre la página /testimonio, el servidor y el panel. Tests: npm run test:testimonios
//
// QUÉ HACE
// 1. largo(): cuenta caracteres como la base (un emoji = 1), no como JavaScript (un emoji = 2). Así el contador de la
//    pantalla, el servidor y la base siempre dan el mismo número.
// 2. validar(texto, nombre): recorta espacios y devuelve el error de cada campo, en palabras.
// 3. mensajeError(codigo): traduce los errores de la base (testimonio_corto, demasiados_testimonios…) a mensajes amables.
// 4. limpiarNombre: vacío o solo espacios → null (anónimo).
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// 1. Texto vacío o solo espacios → se recorta y da "corto".
// 2. 50.000 caracteres pegados → "largo" en la pantalla, y el servidor corta el cuerpo a 10 KB antes de leerlo.
// 3. Emojis y acentos que cuentan distinto → largo() cuenta por caracteres reales (Array.from).
// 4. Saltos de línea → se respetan (solo se recortan los extremos).
// 5. HTML o <script> en el texto → acá no se toca: se guarda como texto y React lo muestra como texto (nunca se ejecuta).
// 6. Nombre con solo espacios → anónimo.
// 7. Nombre de 61 caracteres → error en el campo, sin borrar lo escrito.
// 8. Código de error desconocido o vacío → mensaje general "No pude guardarlo ahora".
// 9. Valores que no son texto (null, número, objeto) → se tratan como vacío.

export const TOPES_TESTIMONIO = { min: 10, max: 1200, nombre: 60 }
export const ESPERA_MINIMA_MS = 3000       // menos que esto desde que se abrió la página: es un bot
export const CUERPO_MAXIMO = 10 * 1024     // 10 KB
export const BORRADOR_TESTIMONIO = 'luma-testimonio-borrador'

const comoTexto = (v: unknown) => (typeof v === 'string' ? v : '')
export const largo = (s: string) => Array.from(s).length

export function limpiarNombre(v: unknown): string | null {
  const n = comoTexto(v).trim()
  return n ? n : null
}

export function validar(texto: unknown, nombre: unknown): { texto: string; nombre: string | null; errores: { texto?: string; nombre?: string } } {
  const t = comoTexto(texto).trim(), n = limpiarNombre(nombre)
  const errores: { texto?: string; nombre?: string } = {}
  if (largo(t) < TOPES_TESTIMONIO.min) errores.texto = `Contame un poquito más: mínimo ${TOPES_TESTIMONIO.min} caracteres.`
  else if (largo(t) > TOPES_TESTIMONIO.max) errores.texto = `Es un poco largo: el máximo es ${TOPES_TESTIMONIO.max} caracteres (tenés ${largo(t)}).`
  if (n && largo(n) > TOPES_TESTIMONIO.nombre) errores.nombre = `El nombre puede tener hasta ${TOPES_TESTIMONIO.nombre} caracteres.`
  return { texto: t, nombre: n, errores }
}

const MENSAJES: Record<string, string> = {
  testimonio_corto: `Contame un poquito más: mínimo ${TOPES_TESTIMONIO.min} caracteres.`,
  testimonio_largo: `Es un poco largo: el máximo es ${TOPES_TESTIMONIO.max} caracteres.`,
  nombre_largo: `El nombre puede tener hasta ${TOPES_TESTIMONIO.nombre} caracteres.`,
  demasiados_testimonios: 'Ya me mandaste testimonios hoy, gracias. Si querés sumar algo, escribime por Instagram.',
  demasiados_en_general: 'No pude guardarlo ahora. Probá de nuevo en un rato.',
  muy_rapido: 'Esperá un segundito y probá de nuevo.',
}
export const SIN_INTERNET = 'Parece que no hay internet. Tu texto sigue acá, probá de nuevo cuando vuelva.'
export const ERROR_GENERAL = 'No pude guardarlo ahora. Probá de nuevo en un rato.'

// busca el código dentro del mensaje de error de la base ("ERROR: demasiados_testimonios")
export function codigoDe(mensaje: unknown): string {
  const m = comoTexto(mensaje)
  return Object.keys(MENSAJES).find(k => m.includes(k)) || ''
}
export function mensajeError(codigo: unknown): string {
  return MENSAJES[comoTexto(codigo)] || ERROR_GENERAL
}
