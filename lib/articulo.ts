// Blog (idea 9): reglas puras de un artículo. Sin DOM: las usan el editor, el servidor y los tests.
// QUÉ HACE limpiarArticulo, PASO A PASO: 1) lee el HTML de a pedacitos; 2) NUNCA copia una etiqueta: anota qué quiso decir
// (párrafo, título, negrita, link…) y escribe todo de nuevo con una lista corta de etiquetas propias, sin atributos;
// 3) todo lo que es texto sale escapado; 4) el único atributo que puede salir es el href de un link revisado.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
// 1 script, style, iframe, svg, object pegados → se tiran con todo su contenido.  2 onclick, style, id → no se copian atributos.
// 3 link "javascript:", "data:" o con espacios escondidos → solo https, http, mailto y tel.  4 etiquetas sin cerrar o cruzadas
// → se cierran solas, en orden.  5 comentarios y condicionales de Word → se tiran.  6 negrita de Google Docs como estilo → negrita.
// 7 <b style="font-weight:normal"> de Google Docs → no es negrita.  8 H1 pegado → H2 (el H1 es el título).  9 H4 a H6 → H3.
// 10 listas adentro de listas → una sola lista.  11 texto suelto → va a un párrafo.  12 "&lt;script&gt;" escrito → se ve como texto.
// 13 null, número u objeto → texto vacío.  14 renglones vacíos → en el editor quedan; al publicar se sacan.  15 texto enorme →
// tope de caracteres antes de empezar.  16 imágenes y videos → no salen.  17 limpiar dos veces → da lo mismo.  18 título sin
// letras latinas o solo emojis → el link es "articulo".  19 link sin https → se completa.

export const MAX_HTML_ARTICULO = 200000
export const MAX_TITULO = 110
export const MAX_RESUMEN = 160
export const PALABRAS_LECTURA = 200 // por minuto, leyendo en silencio

export type DatosArticulo = { titulo: string; resumen: string; portada: string; html: string }
export type ArticuloFila = {
  id: string; user_id: string; nombre: string; datos: Partial<DatosArticulo>; version: number
  estado: 'borrador' | 'publicado'; slug: string | null; oculto_google: boolean; pub_version: number | null
  publicado_en: string | null; borrada_en: string | null; created_at: string; updated_at: string
}

// recorta por letra entera (un emoji no queda partido) y junta los espacios
const corto = (v: unknown, max: number) => typeof v === 'string' ? [...v.replace(/\s+/g, ' ')].slice(0, max).join('') : ''
export function datosArticulo(v: unknown): DatosArticulo {
  const d = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  let portada = ''
  try { const u = new URL(String(d.portada || '')); if (u.protocol === 'https:') portada = u.href } catch {}
  return { titulo: corto(d.titulo, MAX_TITULO), resumen: corto(d.resumen, MAX_RESUMEN), portada, html: typeof d.html === 'string' ? d.html : '' }
}

const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' }
function decodificar(t: string): string {
  return t.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});?/gi, (todo, e: string) => {
    if (e[0] !== '#') return ENTIDADES[e.toLowerCase()] ?? todo
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
    return n >= 32 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ' '
  })
}

// Devuelve el link seguro o '' (lo usa también el botón de link del editor)
export function linkSeguro(v: unknown): string {
  if (typeof v !== 'string') return ''
  // eslint-disable-next-line no-control-regex
  let t = v.replace(/[\u0000-\u0020\u007f-\u00a0\u200b-\u200f\u2028-\u202f\ufeff]/g, '')
  if (!t || t.length > 2000) return ''
  if (/^[^\s@:/]+@[^\s@:/]+\.[a-z]{2,}$/i.test(t)) t = 'mailto:' + t
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) { if (!/^[^/\s]+\.[a-z]{2,}([/?#:]|$)/i.test(t)) return ''; t = 'https://' + t }
  try { const u = new URL(t); return ['https:', 'http:', 'mailto:', 'tel:'].includes(u.protocol) ? u.href : '' } catch { return '' }
}

const TIRAR = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template', 'noscript', 'title', 'textarea', 'select', 'button', 'form', 'video', 'audio', 'canvas', 'xmp', 'noembed', 'noframes', 'plaintext'])
const BLOQUE: Record<string, string> = { p: 'p', div: 'p', section: 'p', article: 'p', header: 'p', footer: 'p', tr: 'p', figure: 'p', figcaption: 'p', pre: 'p', h1: 'h2', h2: 'h2', h3: 'h3', h4: 'h3', h5: 'h3', h6: 'h3', blockquote: 'blockquote', li: 'li' }
const VACIAS = new Set(['br', 'img', 'hr', 'input', 'meta', 'link', 'wbr', 'col', 'source'])
type Marca = { tag: string; b?: boolean; i?: boolean; a?: string }

export function limpiarArticulo(entrada: unknown, { vacios = false }: { vacios?: boolean } = {}): string {
  if (typeof entrada !== 'string') return ''
  const s = entrada.slice(0, MAX_HTML_ARTICULO)
  let salida = ''
  let bloque = ''           // etiqueta abierta: p, h2, h3, blockquote o li
  let contenido = ''        // lo que va adentro del bloque abierto
  let hayTexto = false
  let salto = false         // renglón nuevo pendiente adentro de una cita o un punto de lista
  let lista = ''            // 'ul' u 'ol' abierta en la salida
  let nivelLista = 0
  let abiertas: string[] = [] // b, i, a abiertas en la salida
  const marcas: Marca[] = []

  const cerrarMarcas = () => { contenido += abiertas.reverse().map(t => `</${t}>`).join(''); abiertas = [] }
  const cerrarBloque = () => {
    if (!bloque) return
    cerrarMarcas()
    const limpio = contenido.replace(/(<br>)+$/, '')
    if (hayTexto) salida += `<${bloque}>${limpio}</${bloque}>`
    else if (vacios) salida += `<${bloque}><br></${bloque}>`
    bloque = ''; contenido = ''; hayTexto = false; salto = false
  }
  const cerrarLista = () => { cerrarBloque(); if (lista) { salida += `</${lista}>`; lista = '' } }
  const abrirBloque = (t: string) => {
    cerrarBloque()
    if (t === 'li') { if (!lista) { lista = 'ul'; salida += '<ul>' } } else if (lista) cerrarLista()
    bloque = t
  }
  const escribir = (texto: string) => {
    if (!texto.trim() && !hayTexto) return
    if (!bloque) abrirBloque(nivelLista ? 'li' : 'p')
    if (salto && hayTexto && texto.trim()) { cerrarMarcas(); contenido += '<br>'; salto = false }
    let b = false, i = false, a = ''
    for (const m of marcas) { if (m.b !== undefined) b = m.b; if (m.i !== undefined) i = m.i; if (m.a !== undefined) a = m.a }
    const quiero = [a && 'a', b && bloque[0] !== 'h' && 'strong', i && 'em'].filter(Boolean) as string[]
    if (quiero.join() !== abiertas.join() || a !== hrefAbierto) {
      cerrarMarcas()
      for (const t of quiero) contenido += t === 'a' ? `<a href="${escapar(a)}">` : `<${t}>`
      abiertas = quiero; hrefAbierto = a
    }
    contenido += escapar(texto)
    if (texto.trim()) hayTexto = true
  }
  let hrefAbierto = ''

  let p = 0
  while (p < s.length) {
    const menor = s.indexOf('<', p)
    if (menor !== p) {
      const t = decodificar(s.slice(p, menor < 0 ? s.length : menor)).replace(/[ \t\r\n\f]+/g, ' ')
      escribir(vacios ? t : t.replace(/\u00a0/g, ' ').replace(/ {2,}/g, ' ')) // publicado: sin espacios duros, así corta bien los renglones
      if (menor < 0) break
      p = menor
    }
    if (s.startsWith('<!--', p)) { const f = s.indexOf('-->', p + 4); if (f < 0) break; p = f + 3; continue }
    const m = /^<(\/?)([a-z][a-z0-9:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/i.exec(s.slice(p, p + 20000))
    if (!m) {
      // "<!doctype", "<?xml" → se saltea; un "<" suelto ("3 < 5") → es texto
      if (/^<[!?]/.test(s.slice(p, p + 2))) { const f = s.indexOf('>', p); if (f < 0) break; p = f + 1; continue }
      if (/^<\/?[a-z]/i.test(s.slice(p, p + 3))) { const f = s.indexOf('>', p); if (f < 0) break; p = f + 1; continue }
      escribir('<'); p++; continue
    }
    p += m[0].length
    const cierra = !!m[1], tag = m[2].toLowerCase(), attrs = m[3]
    if (TIRAR.has(tag)) {
      if (cierra || /\/\s*$/.test(attrs)) continue
      const f = s.slice(p).search(new RegExp(`</${tag}[\\s/>]`, 'i'))
      if (f < 0) break
      p += f; const g = s.indexOf('>', p); if (g < 0) break
      p = g + 1; continue
    }
    if (tag === 'br') {
      if (!bloque && !vacios) continue
      if (!bloque) { abrirBloque(nivelLista ? 'li' : 'p'); cerrarBloque(); continue }
      if (hayTexto) { cerrarMarcas(); contenido += '<br>' }
      continue
    }
    if (VACIAS.has(tag)) continue
    if (tag === 'ul' || tag === 'ol') {
      if (cierra) { nivelLista = Math.max(0, nivelLista - 1); if (!nivelLista) cerrarLista(); continue }
      cerrarBloque()
      if (!nivelLista) { cerrarLista(); lista = tag; salida += `<${tag}>` }
      nivelLista++
      continue
    }
    const b = BLOQUE[tag]
    if (b) {
      // un párrafo adentro de una cita o de un punto de lista es un renglón más, no otro bloque
      if (b === 'p' && (bloque === 'li' || bloque === 'blockquote')) { if (hayTexto) salto = true; continue }
      if (cierra) { if (bloque === b) cerrarBloque(); continue }
      abrirBloque(nivelLista && b === 'p' ? 'li' : b)
      continue
    }
    if (cierra) { const i = marcas.map(x => x.tag).lastIndexOf(tag); if (i >= 0) marcas.splice(i, 1); continue }
    if (/\/\s*$/.test(attrs)) continue
    const marca: Marca = { tag }
    if (tag === 'b' || tag === 'strong') marca.b = true
    if (tag === 'i' || tag === 'em') marca.i = true
    const estilo = decodificar((/\sstyle\s*=\s*("[^"]*"|'[^']*')/i.exec(attrs)?.[1] || '').slice(1, -1)).toLowerCase()
    const peso = /font-weight\s*:\s*(bold|normal|\d+)/.exec(estilo)?.[1]
    if (peso) marca.b = peso === 'bold' || +peso >= 600
    const inclinada = /font-style\s*:\s*(italic|normal)/.exec(estilo)?.[1]
    if (inclinada) marca.i = inclinada === 'italic'
    if (tag === 'a') {
      const h = /\shref\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i.exec(attrs)?.[1] || ''
      marca.a = linkSeguro(decodificar(h.replace(/^["']|["']$/g, '')))
    }
    marcas.push(marca)
    if (marcas.length > 100) marcas.shift()
  }
  cerrarLista()
  return salida.replace(/<(ul|ol)><\/\1>/g, '')
}

// Links de afuera en pestaña nueva y sin regalarles reputación; se agrega al mostrar, sobre el texto ya limpio
export const conLinksSeguros = (limpio: string) => limpio.replace(/<a href="(https?:)/g, '<a target="_blank" rel="noopener noreferrer nofollow" href="$1')

export function textoDe(limpio: string): string {
  return decodificar(limpio.replace(/<\/(p|h2|h3|li|blockquote)>|<br>/g, ' ').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
}
export const palabrasDe = (texto: string) => (texto.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length
export const minutosLectura = (texto: string) => Math.max(1, Math.round(palabrasDe(texto) / PALABRAS_LECTURA))

// si no escribió resumen, se arma con el principio del texto, cortado en palabra entera
export function resumenAuto(texto: string): string {
  const t = [...texto]
  if (t.length <= MAX_RESUMEN) return texto
  const c = t.slice(0, MAX_RESUMEN - 1).join('')
  const i = c.lastIndexOf(' ')
  return (i > 80 ? c.slice(0, i) : c).replace(/[\s.,;:–-]+$/, '') + '…'
}

export function slugDe(titulo: string): string {
  const s = titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  if (s.length <= 60) return s || 'articulo'
  const c = s.slice(0, 60), i = c.lastIndexOf('-')
  return (i > 30 ? c.slice(0, i) : c).replace(/-+$/, '')
}
export function slugLibre(titulo: string, usados: string[]): string {
  const base = slugDe(titulo), ya = new Set(usados)
  if (!ya.has(base)) return base
  let n = 2; while (ya.has(`${base}-${n}`)) n++
  return `${base}-${n}`
}

// Qué falta para poder publicar ('' = está listo)
export function faltaParaPublicar(d: DatosArticulo): '' | 'titulo' | 'texto' {
  if (!/[\p{L}\p{N}]/u.test(d.titulo)) return 'titulo'
  return palabrasDe(textoDe(limpiarArticulo(d.html))) ? '' : 'texto'
}

export function fechaLarga(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' })
}

export function mensajeArticulo(e: unknown): { texto: string; tipo: 'plan' | 'grande' | 'red' | 'otro' } {
  const m = String((e as { message?: string } | null)?.message || e || '')
  if (/row-level security/i.test(m)) return { texto: 'El blog es de Premium. Tus artículos quedan guardados y vuelven cuando tengas Premium.', tipo: 'plan' }
  if (m.includes('articulo_muy_grande')) return { texto: 'Este artículo llegó al tamaño máximo. Lo último no se guarda: seguí en otro artículo.', tipo: 'grande' }
  if (/articulos/.test(m) && /relation|schema cache|does not exist/i.test(m)) return { texto: 'El blog todavía no está activado en tu cuenta. Avisale a Luma.', tipo: 'otro' }
  if ((typeof navigator !== 'undefined' && navigator.onLine === false) || /failed to fetch|network|load failed/i.test(m)) return { texto: 'Sin conexión. Se guarda cuando vuelva.', tipo: 'red' }
  return { texto: 'No se pudo guardar. Probá de nuevo.', tipo: 'otro' }
}
