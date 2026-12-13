// Fotos de "Sobre mí" y logo: reglas puras (las usan Ajustes y la página pública).
// QUÉ HACE: limpia lo guardado (hasta 3 fotos con link seguro y texto de 60), decide si va video o fotos, y mueve de lugar.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: null, texto suelto o un objeto en vez de lista → lista vacía · más de 3 → las 3
// primeras · link que no es https o es "javascript:" → se descarta · texto larguísimo, con saltos o emojis → se recorta por
// letra entera · foto repetida → una sola · medio vacío o raro → video, como hoy · mover el primero arriba o el último
// abajo → no cambia nada · borrar un archivo ajeno → rutaPropia solo acepta la carpeta de la cuenta.
export const MAX_FOTOS = 3
export const MAX_TEXTO_FOTO = 60
export type FotoSobreMi = { url: string; texto: string }
export type MedioSobreMi = 'video' | 'fotos'

export function urlImagen(v: unknown): string {
  if (typeof v !== 'string') return ''
  try { const u = new URL(v.trim()); return u.protocol === 'https:' ? u.href : '' } catch { return '' }
}
export function textoFoto(v: unknown): string {
  return [...String(v ?? '').replace(/\s+/g, ' ').trimStart()].slice(0, MAX_TEXTO_FOTO).join('')
}
export function fotosValidas(v: unknown): FotoSobreMi[] {
  if (!Array.isArray(v)) return []
  const vistas = new Set<string>()
  const r: FotoSobreMi[] = []
  for (const x of v) {
    const url = urlImagen((x as FotoSobreMi | null)?.url)
    if (!url || vistas.has(url)) continue
    vistas.add(url)
    r.push({ url, texto: textoFoto((x as FotoSobreMi).texto ?? '') })
    if (r.length === MAX_FOTOS) break
  }
  return r
}
export function medioValido(v: unknown): MedioSobreMi { return v === 'fotos' ? 'fotos' : 'video' }

export function mover<T>(lista: T[], i: number, paso: -1 | 1): T[] {
  const j = i + paso
  if (i < 0 || j < 0 || i >= lista.length || j >= lista.length) return lista
  const r = [...lista]; [r[i], r[j]] = [r[j], r[i]]
  return r
}

// "https://….supabase.co/storage/v1/object/public/avatars/<cuenta>/logo-1.png" → "<cuenta>/logo-1.png" (o null si no es de ella)
export function rutaPropia(url: string, userId: string): string | null {
  const m = urlImagen(url).match(/\/storage\/v1\/object\/public\/avatars\/([^?#]+)/)
  if (!m || !userId) return null
  let ruta = ''
  try { ruta = decodeURIComponent(m[1]) } catch { return null }
  return new RegExp(`^${userId.replace(/[^\w-]/g, '')}/(logo|galeria|articulo)-[\\w-]+\\.\\w+$`).test(ruta) ? ruta : null
}

// Máquina de escribir de la burbuja (ms): qué se ve en cada momento del ciclo
export const ESCRITURA = { aparecer: 200, porLetra: 35, total: 5000, irse: 250, pausa: 600 }
export function momentoBurbuja(ms: number, largo: number): { letras: number; visible: boolean } {
  const ciclo = ESCRITURA.total + ESCRITURA.irse + ESCRITURA.pausa
  const t = ((ms % ciclo) + ciclo) % ciclo
  return { letras: Math.min(largo, Math.max(0, Math.floor((t - ESCRITURA.aparecer) / ESCRITURA.porLetra))), visible: t < ESCRITURA.total }
}

// Visor: tamaño final de la foto (sin pasar de 92% del ancho ni 82% del alto) y desde dónde sale volando
export function tamanoVisor(ancho: number, alto: number, vw: number, vh: number) {
  const p = ancho > 0 && alto > 0 ? ancho / alto : 4 / 3
  const w = Math.min(vw * 0.92, vh * 0.82 * p)
  return { w: Math.round(w), h: Math.round(w / p) }
}
// La miniatura recorta la foto (cover): se parte de ese mismo recorte, así la foto vuela sin deformarse
export function salida(mini: { left: number; top: number; width: number; height: number }, final: { w: number; h: number }, vw: number, vh: number, radio = 20) {
  const s = Math.max(mini.width / final.w, mini.height / final.h)
  const x = mini.left + mini.width / 2 - vw / 2, y = mini.top + mini.height / 2 - vh / 2
  const cx = Math.max(0, (final.w - mini.width / s) / 2), cy = Math.max(0, (final.h - mini.height / s) / 2)
  return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${s.toFixed(4)})`, clipPath: `inset(${cy.toFixed(1)}px ${cx.toFixed(1)}px round ${(radio / s).toFixed(1)}px)` }
}
