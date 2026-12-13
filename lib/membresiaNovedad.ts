// Reglas puras de la parte 4 de la membresía (sin base ni red), para poder probarlas: texto y link de una novedad, y la
// suma de ingresos por período. Las usan el servidor (lib/membresiaContenido) y la pestaña Ingresos.
export const MAX_NOVEDAD = 2000

// texto de la novedad: sin caracteres de control, sin más de una línea en blanco seguida, recortado a 2000 letras
// enteras (un emoji no queda partido). Vacío o no-texto → ''.
export function limpiarNovedad(v: unknown): string {
  if (typeof v !== 'string') return ''
  return [...v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n').trim()].slice(0, MAX_NOVEDAD).join('')
}

// link opcional: solo https con dominio (lo demás, como javascript: o http:, se descarta). Sin protocolo → se le pone https.
export function limpiarLinkNovedad(v: unknown): string | null {
  if (typeof v !== 'string' || !v.trim()) return null
  let t = v.trim()
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t
  try { const u = new URL(t); return u.protocol === 'https:' && u.hostname.includes('.') && u.href.length <= 500 ? u.href : null } catch { return null }
}

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0 }
// suma pesos y dólares (siempre por separado) de los cobros cuya fecha cae en [desde, hasta). Montos raros → 0; fechas inválidas → fuera.
export function sumarIngresos(pagos: { monto: unknown; monto_usd: unknown; fecha: string }[], desde: Date, hasta: Date) {
  let pesos = 0, usd = 0, cant = 0
  for (const p of pagos) {
    const f = new Date(p.fecha).getTime()
    if (!Number.isFinite(f) || f < desde.getTime() || f >= hasta.getTime()) continue
    pesos += num(p.monto); usd += num(p.monto_usd); cant++
  }
  return { pesos: Math.round(pesos * 100) / 100, usd: Math.round(usd * 100) / 100, cant }
}
