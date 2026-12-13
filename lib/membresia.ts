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
  whatsapp_grupo: string; mail_contacto: string
  estado: 'borrador' | 'publicada'; slug: string | null; updated_at: string; created_at: string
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
    whatsapp_grupo: String(x.whatsapp_grupo || ''), mail_contacto: String(x.mail_contacto || ''),
    estado: x.estado === 'publicada' ? 'publicada' : 'borrador', slug: x.slug || null,
    updated_at: String(x.updated_at || ''), created_at: String(x.created_at || ''),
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
