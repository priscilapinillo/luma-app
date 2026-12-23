// Tarjetas de regalo: lógica pura (sin base ni pantalla). La usan Regalos (panel), la página /regalo/[clave]
// y sus tests (npm run test:regalos).
//
// QUÉ HACE
// · Textos por defecto (título, cartita y las 3 cartas) que la terapeuta puede cambiar.
// · Limpia lo que escribe (largo máximo, vacíos → texto por defecto, siempre 3 cartas).
// · Estado de un regalo: disponible, reservado (alguien lo está usando), usado, vencido o archivado.
// · Qué regala en palabras, el link a la página de reservas con el cupón puesto y la fecha de vencimiento.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// 1. Cartas null, no lista, más de 3 o con números → siempre 3 textos (los que falten, los de Luma).
// 2. Textos larguísimos o con espacios de más → se recortan (60 nombres, 80 título, 600 cartita, 140 cada carta).
// 3. Nombres vacíos → los textos se arman sin ellos ("Un regalo para vos"), nunca "para undefined".
// 4. Porcentaje raro (NaN, 0, 150) → se acota a 5–100.
// 5. Servicio borrado → "una sesión" a secas.
// 6. Vencimiento: el día entero vale (hasta las 23:59 de Argentina), igual que los cupones.
// 7. Fin de mes ("1 mes" desde el 31) → cae en el último día del mes siguiente, no salta dos meses.
// 8. Uso reservado que ya expiró → cuenta como disponible otra vez (nadie lo terminó de usar).
// 9. Slug o código con caracteres raros → se codifican en el link.
// 10. Zona horaria del navegador distinta → las fechas se calculan en hora de Argentina.

export type TipoRegalo = 'servicio' | 'porcentaje'
export type EstadoRegalo = 'disponible' | 'reservado' | 'usado' | 'vencido' | 'archivado'

export const TITULO_DEFAULT = 'Un regalo para vos'
export const MENSAJE_DEFAULT = 'Quiero regalarte un momento para vos. Que sea un espacio para frenar, escucharte y volver a tu centro.'
export const CARTAS_DEFAULT = [
  'Lo que soltaste ya hizo lugar. Dejá que llegue lo nuevo.',
  'Tu intuición ya te respondió. Animate a escucharla.',
  'Tu luz vuelve cada vez que te elegís. Seguí por ahí.',
]
export const LARGOS = { nombre: 60, titulo: 80, mensaje: 600, carta: 140 }

const limpio = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

export function limpiarCartas(v: unknown): string[] {
  const lista = Array.isArray(v) ? v : []
  return [0, 1, 2].map(i => limpio(lista[i], LARGOS.carta) || CARTAS_DEFAULT[i])
}

export function limpiarTextos(t: { de?: unknown; para?: unknown; titulo?: unknown; mensaje?: unknown; cartas?: unknown }) {
  return {
    de: limpio(t.de, LARGOS.nombre),
    para: limpio(t.para, LARGOS.nombre),
    titulo: limpio(t.titulo, LARGOS.titulo) || TITULO_DEFAULT,
    // la cartita respeta los saltos de línea que escribió (solo se recortan los espacios de los costados)
    mensaje: String(t.mensaje ?? '').replace(/[ \t]+/g, ' ').trim().slice(0, LARGOS.mensaje) || MENSAJE_DEFAULT,
    cartas: limpiarCartas(t.cartas),
  }
}

export const acotarPorcentaje = (p: unknown) => Math.min(100, Math.max(5, Math.round(Number(p) || 0) || 5))

/** "Una sesión de Lectura de tarot" · "30% de descuento en la sesión que elijas" */
export function queRegala(tipo: TipoRegalo, porcentaje: number, servicio?: string | null): string {
  if (tipo === 'servicio') return servicio?.trim() ? `Una sesión de ${servicio.trim()}` : 'Una sesión'
  return `${acotarPorcentaje(porcentaje)}% de descuento en la sesión que elijas`
}

// ── fechas (hora de Argentina) ──
export function hoyAR(ahora = Date.now()): string {
  return new Date(ahora - 3 * 3600000).toISOString().slice(0, 10)
}
/** Suma meses a una fecha AAAA-MM-DD. Si el día no existe en el mes de llegada, usa el último. */
export function sumarMesesFecha(ymd: string, meses: number): string {
  const [a, m, d] = ymd.split('-').map(Number)
  const destino = new Date(Date.UTC(a, m - 1 + meses, 1))
  const ultimo = new Date(Date.UTC(destino.getUTCFullYear(), destino.getUTCMonth() + 1, 0)).getUTCDate()
  destino.setUTCDate(Math.min(d, ultimo))
  return destino.toISOString().slice(0, 10)
}
export const OPCIONES_VENCE = [
  { id: '1', nombre: '1 mes', meses: 1 },
  { id: '3', nombre: '3 meses', meses: 3 },
  { id: '6', nombre: '6 meses', meses: 6 },
  { id: 'no', nombre: 'Sin vencimiento', meses: 0 },
] as const
export function fechaVence(opcion: string, ahora = Date.now()): string | null {
  const o = OPCIONES_VENCE.find(x => x.id === opcion)
  if (!o || !o.meses) return null
  return sumarMesesFecha(hoyAR(ahora), o.meses)
}
export function fechaLarga(ymd?: string | null): string {
  if (!ymd) return ''
  const d = new Date(String(ymd).slice(0, 10) + 'T12:00:00Z')
  if (isNaN(d.getTime())) return ''
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

// ── estado ──
type Uso = { estado: string; expira_at?: string | null }
export function estadoRegalo(r: { archivado?: boolean; vence_el?: string | null; cupon_activo?: boolean }, usos: Uso[] = [], ahora = Date.now()): EstadoRegalo {
  if (usos.some(u => u.estado === 'confirmado')) return 'usado'
  if (r.archivado || r.cupon_activo === false) return 'archivado'
  if (r.vence_el && String(r.vence_el).slice(0, 10) < hoyAR(ahora)) return 'vencido'
  const isoAhora = new Date(ahora).toISOString()
  if (usos.some(u => u.estado === 'reservado' && (!u.expira_at || u.expira_at > isoAhora))) return 'reservado'
  return 'disponible'
}
export const NOMBRE_ESTADO: Record<EstadoRegalo, string> = {
  disponible: 'Sin usar', reservado: 'Reservando ahora', usado: 'Ya lo usó', vencido: 'Vencido', archivado: 'Archivado',
}

// ── links y mensajes ──
export function linkReserva(slug: string, codigo: string, servicioId?: string | null): string {
  const q = new URLSearchParams({ cupon: codigo })
  if (servicioId) q.set('servicio', servicioId)
  return `/p/${encodeURIComponent(slug)}?${q.toString()}`
}
export const linkRegalo = (origen: string, clave: string) => `${origen.replace(/\/$/, '')}/regalo/${encodeURIComponent(clave)}`

/** Lo que manda la terapeuta por WhatsApp al compartir el regalo */
export function mensajeCompartir(para: string, link: string): string {
  return `${para ? `¡Hola ${para}! ` : '¡Hola! '}Te preparé un regalo. Abrilo acá: ${link}`
}
/** Lo que manda quien recibió el regalo a la terapeuta */
export function mensajeParaTerapeuta(terapeuta: string, codigo: string, que: string): string {
  return `¡Hola${terapeuta ? ` ${terapeuta.split(' ')[0]}` : ''}! Recibí tu regalo (${que.toLowerCase()}, código ${codigo}) y quiero coordinar mi sesión.`
}

/** Número de WhatsApp para wa.me: solo dígitos, sin ceros adelante. '' si no sirve. */
export function waNumero(n?: string | null): string {
  const d = String(n || '').replace(/\D/g, '').replace(/^0+/, '')
  return d.length >= 8 ? d : ''
}
