// Tarjetas de servicios de la página de reservas (diseño Aura, 16/12): lógica pura, sin React. Tests: npm run test:servicios
//
// QUÉ HACE
// 1. colorServicio: el color que eligió la terapeuta, si es un hex válido; si no, el acento de la plantilla.
// 2. colorLegible: el mismo color pero, si contra el fondo de la tarjeta no llega a 4.5:1, lo mezcla hacia el color de
//    texto de la plantilla de a 8% hasta que se lea. El punto y el brillo usan el color puro; el texto del tiempo, este.
// 3. duracionTexto: 60 → "60 min", 90 → "1 h 30 min", 120 → "2 h".
// 4. lineaTipo: "Sesión en vivo · 60 min" o "Entrega · Te llega en 48 h" (nunca "por escrito").
// 5. precioAR: formato argentino (40.000, no 40,000).
// 6. cuantosVer: con muchos servicios se muestran de a 10 (PASO_SERVICIOS); buscando, se ven todos los que coinciden.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// 1. color vacío, null, "var(--accent)", "red", "#12", "#GGGGGG" → no es hex: se usa el acento.
// 2. "#abc" (3 cifras) → se expande a "#aabbcc" antes de calcular.
// 3. Fondo que no es hex (degradé o rgba) → colorLegible devuelve el color sin tocar (no rompe, no adivina).
// 4. Amarillo claro sobre tarjeta clara → se oscurece hacia el texto hasta 4.5:1.
// 5. Color oscuro sobre tarjeta oscura → se aclara hacia el texto (que en oscuro es claro).
// 6. Ni mezclando al 100% llega → queda el color de texto, que siempre se lee.
// 7. Duración 0, negativa, NaN, texto o null → "" y la línea queda solo "Sesión en vivo".
// 8. Duración no redonda (75) → "1 h 15 min"; menor a 60 → "45 min".
// 9. Plazo vacío o raro → "Entrega" sola, sin "Te llega en".
// 10. Plazo con decimales (36.5) → se redondea.
// 11. Precio null, NaN o texto → "0" (nunca "NaN").
// 12. Precio enorme → separadores de miles; sin decimales de más.
// 13. Precio con decimales (1500.5) → hasta 2 decimales con coma.
// 14. Menos de 10 servicios → se ven todos y no hay botón "Ver más".
// 15. Exactamente 10 → se ven 10 y no hay botón.
// 16. Buscando → se ven todos los resultados (sin corte), así nadie busca y no encuentra.
// 17. "mostrados" raro (0, NaN, negativo) → se vuelve al mínimo de 10.
// 18. tipo_servicio desconocido o vacío → se trata como sesión en vivo (lo de siempre).

export const PASO_SERVICIOS = 10

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i
export function hexValido(c: unknown): string | null {
  if (typeof c !== 'string' || !HEX.test(c.trim())) return null
  const h = c.trim().slice(1).toLowerCase()
  return '#' + (h.length === 3 ? h.split('').map(x => x + x).join('') : h)
}

const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
function luz(hex: string) {
  const [r, g, b] = rgb(hex).map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contraste(a: string, b: string): number {
  const x = luz(a), y = luz(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
function mezclar(a: string, b: string, p: number) {
  const x = rgb(a), y = rgb(b)
  return '#' + x.map((v, i) => Math.round(v * (1 - p) + y[i] * p).toString(16).padStart(2, '0')).join('')
}

export function colorServicio(color: unknown, acento: string): string {
  return hexValido(color) || hexValido(acento) || '#888888'
}

export function colorLegible(color: string, fondo: string, texto: string, minimo = 4.5): string {
  const c = hexValido(color), f = hexValido(fondo), t = hexValido(texto)
  if (!c || !f) return color
  if (contraste(c, f) >= minimo) return c
  if (!t) return c
  for (let p = 0.08; p < 1; p += 0.08) {
    const m = mezclar(c, t, p)
    if (contraste(m, f) >= minimo) return m
  }
  return t
}

export function duracionTexto(min: unknown): string {
  const n = Math.round(Number(min))
  if (!Number.isFinite(n) || n <= 0) return ''
  if (n <= 60) return `${n} min`
  const h = Math.floor(n / 60), r = n % 60
  return r ? `${h} h ${r} min` : `${h} h`
}

export function esEntrega(tipo: unknown) { return tipo === 'entrega' }

export function lineaTipo(s: { tipo_servicio?: string | null; duracion_estimada?: unknown; plazo_horas?: unknown }): { tipo: string; tiempo: string } {
  if (esEntrega(s.tipo_servicio)) {
    const h = Math.round(Number(s.plazo_horas))
    return { tipo: 'Entrega', tiempo: Number.isFinite(h) && h > 0 ? `Te llega en ${h} h` : '' }
  }
  return { tipo: 'Sesión en vivo', tiempo: duracionTexto(s.duracion_estimada) }
}

export function precioAR(n: unknown): string {
  const v = Number(n)
  return (Number.isFinite(v) ? v : 0).toLocaleString('es-AR', { maximumFractionDigits: 2 })
}

export function cuantosVer(total: number, mostrados: number, buscando: boolean): { ver: number; quedan: number } {
  const t = Math.max(0, Math.floor(Number(total) || 0))
  if (buscando) return { ver: t, quedan: 0 }
  const m = Math.max(PASO_SERVICIOS, Math.floor(Number(mostrados) || 0))
  const ver = Math.min(t, m)
  return { ver, quedan: t - ver }
}
