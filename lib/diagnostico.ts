// Diagnóstico de la landing: "¿Qué le falta a tu consultorio para llenarse?"
// 8 preguntas de opción múltiple → cuál de las tres Lumas le sirve (Links, Básico o Premium).
// Todo lo que se promete en los resultados es lo que cada plan incluye hoy (ver los planes de la landing).

// Dónde se anota (en este navegador) que ya hizo el diagnóstico: así la landing no le vuelve a ofrecer el pop-up.
export const CLAVE_DIAGNOSTICO = 'luma-diagnostico'

export type IdPlan = 'links' | 'basico' | 'premium'

export type Opcion = { id: string; texto: string }
export type Pregunta = { id: string; texto: string; opciones: Opcion[] }
export type Respuestas = Record<string, string>

export const PREGUNTAS: Pregunta[] = [
  { id: 'oficio', texto: '¿A qué te dedicás?', opciones: [
    { id: 'tarot', texto: 'Tarot' }, { id: 'terapias', texto: 'Terapias (reiki, astrología, etc.)' },
    { id: 'coaching', texto: 'Coaching' }, { id: 'otra', texto: 'Otra cosa del bienestar' } ] },
  { id: 'tiempo', texto: '¿Hace cuánto atendés?', opciones: [
    { id: 'recien', texto: 'Recién empiezo' }, { id: 'menos1', texto: 'Menos de 1 año' },
    { id: 'de1a3', texto: '1 a 3 años' }, { id: 'mas3', texto: 'Más de 3 años' } ] },
  { id: 'consultas', texto: '¿Cuántas consultas hacés por semana?', opciones: [
    { id: 'ninguna', texto: 'Casi ninguna' }, { id: 'unoacinco', texto: '1 a 5' },
    { id: 'seisaquince', texto: '6 a 15' }, { id: 'masquince', texto: 'Más de 15' } ] },
  { id: 'turnos', texto: '¿Cómo llevás tus turnos hoy?', opciones: [
    { id: 'whatsapp', texto: 'Por WhatsApp o de memoria' }, { id: 'papel', texto: 'Agenda de papel o notas del celu' },
    { id: 'calendar', texto: 'Google Calendar o una planilla' }, { id: 'app', texto: 'Ya uso una app' } ] },
  { id: 'sesiones', texto: '¿Dónde anotás lo que pasó en cada sesión?', opciones: [
    { id: 'memoria', texto: 'En la memoria' }, { id: 'notas', texto: 'Notas sueltas en el celu' },
    { id: 'cuaderno', texto: 'En un cuaderno' }, { id: 'sistema', texto: 'Ya tengo un sistema' } ] },
  { id: 'ganancias', texto: '¿Cómo llevás lo que ganás?', opciones: [
    { id: 'nolollevo', texto: 'No lo llevo' }, { id: 'dememoria', texto: 'Lo calculo de memoria' },
    { id: 'planilla', texto: 'En una planilla' }, { id: 'exacto', texto: 'Sé exactamente cuánto' } ] },
  { id: 'cursos', texto: '¿Vendés o querés vender cursos, ebooks o talleres?', opciones: [
    { id: 'yavendo', texto: 'Ya vendo' }, { id: 'quiero', texto: 'Quiero empezar' },
    { id: 'masadelante', texto: 'Quizás más adelante' }, { id: 'no', texto: 'No' } ] },
  { id: 'instagram', texto: '¿A dónde mandás a la gente que te encuentra en Instagram?', opciones: [
    { id: 'bio', texto: 'Solo a mi bio' }, { id: 'linktree', texto: 'A un Linktree o similar' },
    { id: 'web', texto: 'A mi propia web' }, { id: 'nada', texto: 'A ningún lado todavía' } ] },
]

export type Hallazgo = { titulo: string; texto: string }
export type Resultado = {
  plan: IdPlan
  nombre: string        // "Luma Premium"
  frase: string         // la misma frase de la sección de planes de la landing
  precio: string        // "$28.000/mes" · "Gratis"
  prueba: string        // "7 días gratis, sin tarjeta" · "Gratis, sin tarjeta"
  boton: string
  href: string
  hallazgos: Hallazgo[]
}

const PUNTOS_DESORDEN: Record<string, Record<string, number>> = {
  turnos: { whatsapp: 2, papel: 2, calendar: 1, app: 0 },
  sesiones: { memoria: 2, notas: 2, cuaderno: 1, sistema: 0 },
  ganancias: { nolollevo: 2, dememoria: 2, planilla: 1, exacto: 0 },
}

export function desorden(r: Respuestas): number {
  return Object.entries(PUNTOS_DESORDEN).reduce((t, [k, m]) => t + (m[r[k]] ?? 0), 0)
}

// Premium: vende o quiere vender cursos. Links: casi no atiende, o atiende poco y ya está bastante ordenada. Básico: el resto.
export function planPara(r: Respuestas): IdPlan {
  if (r.cursos === 'yavendo' || r.cursos === 'quiero') return 'premium'
  if (r.consultas === 'ninguna') return 'links'
  if (r.consultas === 'unoacinco' && desorden(r) <= 3) return 'links'
  return 'basico'
}

const H = {
  turnos: (r: Respuestas): Hallazgo => ({
    titulo: r.turnos === 'papel' ? 'Tus turnos viven en el papel o en las notas del celu' : 'Tus turnos viven en WhatsApp o en tu memoria',
    texto: 'Con la agenda y la página donde reservan tus sesiones, tus consultantes eligen el horario y vos no coordinás nada.' }),
  sesiones: (r: Respuestas): Hallazgo => ({
    titulo: r.sesiones === 'memoria' ? 'Lo que pasó en cada sesión queda en tu memoria' : 'Lo que pasó en cada sesión queda en notas sueltas',
    texto: 'El historial de cada consultante guarda todo en un solo lugar, y solo lo ves vos.' }),
  ganancias: (): Hallazgo => ({
    titulo: 'Todavía no sabés bien cuánto ganás',
    texto: 'Cobros con Mercado Pago y finanzas: ves cuánto entró y de quién, sin hacer cuentas.' }),
  cursos: (r: Respuestas): Hallazgo => ({
    titulo: r.cursos === 'yavendo' ? 'Ya vendés lo que sabés' : 'Querés vender lo que sabés',
    texto: 'El Premium suma cursos con aula, exámenes y certificados automáticos, y también ebooks y archivos descargables, a la venta en tu misma página.' }),
  contenido: (): Hallazgo => ({
    titulo: 'Tu contenido de redes, ordenado',
    texto: 'El Premium suma documentos y guiones en A4 con PDF, un calendario para planificar reels y carruseles, y una pizarra libre para hacer brainstorming.' }),
  paginaGenerica: (): Hallazgo => ({
    titulo: 'Tu página, tuya',
    texto: 'Una página con tus servicios donde reservan, con 6 plantillas para que se vea como vos.' }),
}

function hallazgosLinks(r: Respuestas): Hallazgo[] {
  const bio: Hallazgo = r.instagram === 'web'
    ? { titulo: 'Ya tenés web, pero tu bio también cuenta', texto: 'Luma Links junta WhatsApp, Instagram y lo que ofrezcas en una sola página para la bio, con tu foto y tus plantillas.' }
    : r.instagram === 'linktree'
      ? { titulo: 'Tu Linktree puede verse mucho más tuyo', texto: 'Luma Links es una página como esa, pero con tu estilo: 6 plantillas, tu foto en el arco con estrellas y links sin límite.' }
      : { titulo: 'Quien te encuentra en Instagram necesita un lugar donde llegar', texto: 'Luma Links es una sola página con todos tus links (WhatsApp, Instagram, lo que ofrezcas) para poner en tu bio.' }
  return [
    bio,
    { titulo: 'Ves cuánta gente la visita', texto: 'Tenés números de visitas y clics, y de dónde vino cada persona.' },
    { titulo: 'Empezás gratis y crecés cuando quieras', texto: 'Cuando tengas más consultas, pasás a Luma y tu página se copia sola. No empezás de cero.' },
  ]
}

function elegir(prioridad: Hallazgo[], relleno: Hallazgo[], n: number): Hallazgo[] {
  const out = prioridad.slice(0, n)
  for (const h of relleno) { if (out.length >= n) break; if (!out.some(o => o.titulo === h.titulo)) out.push(h) }
  return out
}

export function calcularResultado(r: Respuestas): Resultado {
  const plan = planPara(r)
  const hayTurnos = r.turnos === 'whatsapp' || r.turnos === 'papel'
  const haySesiones = r.sesiones === 'memoria' || r.sesiones === 'notas'
  const hayGanancias = r.ganancias === 'nolollevo' || r.ganancias === 'dememoria'
  const dolores = [hayTurnos && H.turnos(r), haySesiones && H.sesiones(r), hayGanancias && H.ganancias()].filter(Boolean) as Hallazgo[]
  const relleno = [H.turnos(r), H.sesiones(r), H.ganancias(), H.paginaGenerica()]

  if (plan === 'links') return {
    plan, nombre: 'Luma Links', frase: 'Para la que recién arranca y quiere que la conozcan.', precio: 'Gratis', prueba: 'Gratis, sin tarjeta',
    boton: 'Crear mi Luma Links gratis', href: '/links/registro', hallazgos: hallazgosLinks(r) }
  if (plan === 'premium') return {
    plan, nombre: 'Luma Premium', frase: 'Para la terapeuta que además quiere vender lo que sabés.', precio: '$28.000/mes', prueba: '7 días gratis, sin tarjeta',
    boton: 'Empezar mis 7 días gratis', href: '/auth/register', hallazgos: elegir([H.cursos(r), H.contenido(), ...dolores], relleno, 3) }
  return {
    plan, nombre: 'Luma Básico', frase: 'Para la terapeuta que quiere organizarse de una vez.', precio: '$9.900/mes', prueba: '7 días gratis, sin tarjeta',
    boton: 'Empezar mis 7 días gratis', href: '/auth/register', hallazgos: elegir(dolores, relleno, 3) }
}
