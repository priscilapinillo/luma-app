// Reglas de la membresía (idea 10). Sin base ni red: las usan el panel, el servidor y los tests por igual.
// QUÉ HAY ACÁ: cómo se leen los datos guardados, el % de ahorro del plan anual, qué falta para publicar y la dirección.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
// 1 precio vacío, negativo, NaN, con puntos o comas ("12.000", "12,5") → se lee bien o queda en 0 (y no deja publicar).
// 2 precio enorme → tope de 100 millones.  3 anual igual o más caro que 12 meses → no es descuento: no deja publicar.
// 4 % de ahorro con decimales raros o división por cero → número entero, 0 si no aplica.  5 nombre larguísimo → tope 60.
// 6 descripción enorme → tope 1500.  7 link de WhatsApp que no es de un grupo o es peligroso → se rechaza.
// 8 mail mal escrito → se rechaza.  9 un solo curso y sin artículos → no hace falta membresía (ya existe el curso mensual).
// 10 cursos repetidos en la lista → se cuentan una vez.  11 datos viejos o incompletos → valores por defecto, nunca rompe.

export const MAX_NOMBRE_MEMBRESIA = 60
export const MAX_DESCRIPCION_MEMBRESIA = 1500
export const MAX_PRECIO = 100_000_000

export type Membresia = {
  id: string; user_id: string; nombre: string; descripcion: string
  precio_mensual: number; precio_anual: number | null; incluye_escritos: boolean
  // precio en dólares (opcional, como en los cursos): solo para pagar por fuera (link, cuenta en USD o USDT)
  precio_usd_mensual: number | null; precio_usd_anual: number | null
  whatsapp_grupo: string; mail_contacto: string
  estado: 'borrador' | 'publicada'; slug: string | null; updated_at: string; created_at: string
  venta: Venta; destacada: boolean
}

// "12.000" → 12000 · "12,5" → 12.5 · "" / "abc" / -3 → 0
export function leerPrecio(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? Math.min(Math.round(v * 100) / 100, MAX_PRECIO) : 0
  if (typeof v !== 'string') return 0
  let t = v.replace(/[^\d.,]/g, '')
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.') // 12.000,50
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '')           // 12,000.50
  else t = t.replace(',', '.')
  return leerPrecio(Number(t))
}

// cuánto se ahorra pagando por año, en % entero (0 si no hay anual o no es más barato)
export function ahorroAnual(mensual: number, anual: number | null | undefined): number {
  if (!anual || !(mensual > 0) || !(anual > 0)) return 0
  const doce = mensual * 12
  if (anual >= doce) return 0
  return Math.floor(((doce - anual) / doce) * 100)
}

export function linkGrupoWhatsapp(v: string): string {
  const t = (v || '').trim()
  if (!t) return ''
  const m = /^(?:https?:\/\/)?chat\.whatsapp\.com\/([A-Za-z0-9]{10,40})\/?(?:\?.*)?$/.exec(t)
  return m ? `https://chat.whatsapp.com/${m[1]}` : ''
}

export const mailValido = (v: string) => /^[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}$/i.test((v || '').trim()) && v.trim().length <= 120

export function datosMembresia(f: Partial<Membresia> | null | undefined): Membresia {
  const x = f || {}
  const anual = leerPrecio(x.precio_anual)
  return {
    id: String(x.id || ''), user_id: String(x.user_id || ''),
    nombre: String(x.nombre || '').slice(0, MAX_NOMBRE_MEMBRESIA), descripcion: String(x.descripcion || '').slice(0, MAX_DESCRIPCION_MEMBRESIA),
    precio_mensual: leerPrecio(x.precio_mensual), precio_anual: anual || null, incluye_escritos: !!x.incluye_escritos,
    precio_usd_mensual: leerPrecio(x.precio_usd_mensual) || null, precio_usd_anual: leerPrecio(x.precio_usd_anual) || null,
    whatsapp_grupo: String(x.whatsapp_grupo || ''), mail_contacto: String(x.mail_contacto || ''),
    estado: x.estado === 'publicada' ? 'publicada' : 'borrador', slug: x.slug || null,
    updated_at: String(x.updated_at || ''), created_at: String(x.created_at || ''),
    venta: datosVenta(x.venta), destacada: !!x.destacada,
  }
}

// lo que falta para publicar, en el orden en que se ve en el panel (lista vacía = se puede)
export function faltaParaPublicarMembresia(m: Membresia, cursos: string[]): string[] {
  const f: string[] = []
  const n = new Set(cursos.filter(Boolean)).size
  if (!m.nombre.trim()) f.push('Ponele un nombre.')
  if (!(m.precio_mensual > 0)) f.push('Falta el precio mensual.')
  if (m.precio_anual && ahorroAnual(m.precio_mensual, m.precio_anual) <= 0) f.push('El precio anual tiene que ser menor que pagar 12 meses.')
  if (n === 0 && !m.incluye_escritos) f.push('Elegí al menos un curso o sumá tus artículos.')
  else if (n === 1 && !m.incluye_escritos) f.push('Con un solo curso no hace falta membresía: sumá otro curso o tus artículos (o vendé ese curso por mes).')
  if (m.whatsapp_grupo.trim() && !linkGrupoWhatsapp(m.whatsapp_grupo)) f.push('El link del grupo de WhatsApp no es válido (tiene que empezar con chat.whatsapp.com).')
  if (m.mail_contacto.trim() && !mailValido(m.mail_contacto)) f.push('El mail de contacto no es válido.')
  return f
}

export function formatoPrecio(n: number, moneda = 'ARS'): string {
  const v = Number.isFinite(n) ? n : 0
  const simbolo = moneda === 'USD' ? 'US$' : moneda === 'EUR' ? '€' : '$'
  return `${simbolo}${v.toLocaleString('es-AR', { maximumFractionDigits: v % 1 ? 2 : 0 })}`
}

// ─── Página de ventas (parte 2) ───────────────────────────────────────────────────────────────────
// Se carga UNA vez en la pestaña "Página de ventas" y la usan: la página completa, la mini sección de la página de
// reservas y el checkout. Lo opcional vacío no se muestra nunca (no hay títulos sin contenido).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: textos larguísimos → topes · listas con renglones vacíos → se limpian ·
// más ítems de la cuenta → se cortan · fotos de afuera o raras → solo https · oferta sin fecha, vencida, o más cara que el
// precio normal → no hay oferta · fecha inválida → no hay oferta · cambia la hora mientras mira → ofertaVigente usa "ahora".
export const TOPES_VENTA = { titulo: 40, gancho: 90, beneficio: 45, beneficios: 3, paraQuien: 5, renglon: 90, preguntas: 6, pregunta: 120, respuesta: 600, boton: 25, reembolsos: 800, fotos: 3, sobre: 5000 }
export const BOTON_POR_DEFECTO = 'Quiero unirme'

export type Pregunta = { p: string; r: string }
export type Oferta = { mensual: number | null; anual: number | null; hasta: string }
export type Venta = { fotos: string[]; titulo: string; gancho: string; sobre: string; beneficios: string[]; paraQuien: string[]; preguntas: Pregunta[]; oferta: Oferta | null; boton: string; reembolsos: string }

const txt = (v: unknown, max: number) => (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, max)
const lista = (v: unknown, cant: number, max: number) => (Array.isArray(v) ? v : []).map(x => txt(x, max)).filter(Boolean).slice(0, cant)

// lee lo guardado (jsonb) y lo deja siempre con la forma correcta. borrador=true conserva los renglones vacíos mientras escribe.
export function datosVenta(v: unknown): Venta {
  const x = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const o = (x.oferta && typeof x.oferta === 'object' ? x.oferta : null) as Record<string, unknown> | null
  const hasta = o && typeof o.hasta === 'string' && !Number.isNaN(Date.parse(o.hasta)) ? new Date(o.hasta).toISOString() : ''
  const oferta = o && hasta ? { mensual: leerPrecio(o.mensual) || null, anual: leerPrecio(o.anual) || null, hasta } : null
  return {
    fotos: (Array.isArray(x.fotos) ? x.fotos : []).filter((u): u is string => typeof u === 'string' && /^https:\/\//.test(u)).slice(0, TOPES_VENTA.fotos),
    titulo: txt(x.titulo, TOPES_VENTA.titulo), gancho: txt(x.gancho, TOPES_VENTA.gancho),
    // texto largo: conserva los párrafos (como máximo un renglón en blanco seguido)
    sobre: String(x.sobre ?? '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, TOPES_VENTA.sobre),
    beneficios: lista(x.beneficios, TOPES_VENTA.beneficios, TOPES_VENTA.beneficio),
    paraQuien: lista(x.paraQuien, TOPES_VENTA.paraQuien, TOPES_VENTA.renglon),
    preguntas: (Array.isArray(x.preguntas) ? x.preguntas : []).map(q => ({ p: txt((q as Pregunta)?.p, TOPES_VENTA.pregunta), r: String((q as Pregunta)?.r ?? '').trim().slice(0, TOPES_VENTA.respuesta) }))
      .filter(q => q.p && q.r).slice(0, TOPES_VENTA.preguntas),
    oferta: oferta && (oferta.mensual || oferta.anual) ? oferta : null,
    boton: txt(x.boton, TOPES_VENTA.boton), reembolsos: String(x.reembolsos ?? '').trim().slice(0, TOPES_VENTA.reembolsos),
  }
}

// la oferta vale si no venció y es más barata que el precio normal (si no, ese precio no tiene oferta)
export function ofertaVigente(m: Pick<Membresia, 'precio_mensual' | 'precio_anual'>, o: Oferta | null, ahora = Date.now()) {
  if (!o || !(Date.parse(o.hasta) > ahora)) return null
  const mensual = o.mensual && o.mensual < m.precio_mensual ? o.mensual : null
  const anual = o.anual && m.precio_anual && o.anual < m.precio_anual ? o.anual : null
  return mensual || anual ? { mensual, anual, hasta: o.hasta } : null
}

// lo que se cobra hoy (con oferta si corresponde)
export function preciosHoy(m: Pick<Membresia, 'precio_mensual' | 'precio_anual'>, o: Oferta | null, ahora = Date.now()) {
  const of = ofertaVigente(m, o, ahora)
  return { mensual: of?.mensual ?? m.precio_mensual, anual: of?.anual ?? m.precio_anual, mensualAntes: of?.mensual ? m.precio_mensual : null, anualAntes: of?.anual ? m.precio_anual : null, hasta: of?.hasta ?? null }
}

// qué falta en la página de ventas, con el campo para llevar el cursor ahí
export function faltaVenta(v: Venta): { campo: 'fotos' | 'titulo' | 'gancho' | 'beneficios'; texto: string }[] {
  const f: { campo: 'fotos' | 'titulo' | 'gancho' | 'beneficios'; texto: string }[] = []
  if (!v.fotos.length) f.push({ campo: 'fotos', texto: 'Subí al menos una foto de portada.' })
  if (!v.titulo) f.push({ campo: 'titulo', texto: 'Falta el título corto.' })
  if (!v.gancho) f.push({ campo: 'gancho', texto: 'Falta la frase gancho.' })
  if (!v.beneficios.length) f.push({ campo: 'beneficios', texto: 'Escribí al menos un beneficio.' })
  return f
}

// preguntas que Luma responde siempre, con lo que de verdad hace el sistema
export function preguntasDeLuma(m: Pick<Membresia, 'precio_anual'>, nombre: string): Pregunta[] {
  const q: Pregunta[] = [
    { p: '¿Cómo entro después de pagar?', r: 'Apenas se confirma tu pago (con Mercado Pago es al momento; por transferencia o en dólares, cuando lo confirma quien te lo vende), entrás a tu cuenta en Luma con el mail y la contraseña que usaste al pagar. En «Mis cursos» están todos los cursos incluidos.' },
    { p: '¿Puedo cancelar cuando quiera?', r: 'Sí. Cancelás desde tu cuenta y no se te cobra más (si pagás por transferencia, simplemente no renovás). Seguís entrando hasta el final del período que ya pagaste.' },
    { p: '¿Qué pasa con los cursos si me voy?', r: 'Dejás de verlos al terminar el período pagado. Si volvés, retomás donde estabas: tu progreso queda guardado.' },
    { p: '¿Y si ya compré uno de estos cursos aparte?', r: 'Lo conservás siempre. La membresía no toca lo que compraste por separado.' },
  ]
  if (m.precio_anual) q.splice(2, 0, { p: '¿Cuál es la diferencia entre el pago mensual y el anual?', r: `Incluyen lo mismo. Con el anual pagás una vez por año y te sale más barato. Con Mercado Pago los dos se renuevan solos hasta que canceles.` })
  return q
}
