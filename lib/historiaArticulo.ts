// Imagen para la historia de Instagram de un artículo del blog: 1080 de ancho y el alto justo de la tarjeta (~1250), con la MISMA tarjeta que se ve en la página
// de reservas (marco Aura con grano, foto, hoja blanca con título en negrita, comienzo del artículo y minutos de lectura),
// sobre el color de fondo de la plantilla. Arriba el nombre de la autora; abajo la dirección para leerlo.
// QUÉ HACE, PASO A PASO: 1) espera las letras de la plantilla (máximo 3 s); 2) carga el Aura, el grano y la portada
// (máximo 8 s cada una); 3) mide el texto y arma la tarjeta a 2,5 veces el tamaño de la página; 4) devuelve un PNG.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
// 1 letra que no carga → se dibuja con la de respaldo, nunca se traba.  2 Aura que no carga (iPhone, navegador de Instagram
// con WebP) → degradé con los colores de la plantilla.  3 portada rota o lenta → la inicial del título sobre el Aura, como
// en la página.  4 portada de otro dominio sin permiso → el lienzo queda "manchado": se rehace sin portada.  5 título enorme →
// 3 renglones con puntos.  6 palabra larguísima sin espacios → se corta por letras.  7 sin comienzo → solo el título.
// 8 plantilla oscura → la hoja sigue blanca y la letra usa el oscuro de la plantilla.  9 Emprende (sin Aura) → degradé.
// 10 llamadas repetidas → cada una arma su propio lienzo.  11 celular con poca memoria → un solo lienzo, sin filtros.
// 12 nombre de autora vacío → no se dibuja esa línea.  13 sin dirección de página → no se dibuja el pie.
import type { TemaPagina } from '@/lib/plantillas'

export type DatosHistoria = { titulo: string; inicio?: string; portada?: string | null; minutos: number; autora?: string; direccion?: string; tema: TemaPagina }

const W = 1080, K = 2.25 // K: cuántas veces más grande que la tarjeta de la página (360 px → 810 px)

function cargar(src: string, cruzado: boolean): Promise<HTMLImageElement | null> {
  return new Promise(ok => {
    const img = new Image()
    if (cruzado) img.crossOrigin = 'anonymous'
    const fin = setTimeout(() => ok(null), 8000)
    img.onload = () => { clearTimeout(fin); ok(img.naturalWidth ? img : null) }
    img.onerror = () => { clearTimeout(fin); ok(null) }
    img.decoding = 'async'
    img.src = src
  })
}

function forma(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath()
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath()
}

// dibuja la imagen llenando el recuadro (como object-fit: cover)
function cubrir(c: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const e = Math.max(w / img.naturalWidth, h / img.naturalHeight)
  const iw = img.naturalWidth * e, ih = img.naturalHeight * e
  c.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih)
}

// parte el texto en renglones; el último lleva "…" si no entra todo. Palabras sin espacios se cortan por letras.
export function renglones(medir: (t: string) => number, texto: string, ancho: number, max: number): string[] {
  const palabras = texto.trim().split(/\s+/).filter(Boolean)
  const out: string[] = []
  let linea = ''
  for (let i = 0; i < palabras.length; i++) {
    let p = palabras[i]
    while (medir(p) > ancho) { // palabra más larga que el renglón
      let corte = p.length - 1
      while (corte > 1 && medir((linea ? linea + ' ' : '') + p.slice(0, corte)) > ancho) corte--
      if (linea && medir(linea + ' ' + p.slice(0, corte)) > ancho) { out.push(linea); linea = ''; continue }
      out.push((linea ? linea + ' ' : '') + p.slice(0, corte)); linea = ''; p = p.slice(corte)
      if (out.length >= max) break
    }
    if (out.length >= max) { linea = ''; break }
    const prueba = linea ? linea + ' ' + p : p
    if (medir(prueba) <= ancho) linea = prueba
    else { out.push(linea); linea = p }
    if (out.length >= max) { linea = ''; break }
  }
  if (linea && out.length < max) out.push(linea)
  const sobra = out.join(' ').split(/\s+/).join('').length < palabras.join('').length
  if (sobra && out.length) {
    let u = out[out.length - 1]
    while (u && medir(u + '…') > ancho) u = u.slice(0, -1).trimEnd()
    out[out.length - 1] = u.replace(/[\s,.;:–-]+$/, '') + '…'
  }
  return out.slice(0, max)
}

async function esperarLetras(t: TemaPagina) {
  if (typeof document === 'undefined' || !document.fonts) return
  await Promise.race([
    Promise.all([document.fonts.load(`700 60px ${t.fontTitle}`), document.fonts.load(`400 35px ${t.fontBody}`), document.fonts.load(`600 32px ${t.fontBody}`)]).catch(() => {}),
    new Promise(ok => setTimeout(ok, 3000)),
  ])
}

async function dibujar(d: DatosHistoria, conPortada: boolean): Promise<Blob> {
  const t = d.tema
  await esperarLetras(t)
  const [aura, grano, foto] = await Promise.all([
    t.portada ? cargar(`/fondos/aura-${t.portada.clave}.webp`, false) : Promise.resolve(null),
    cargar('/fondos/grano.png', false),
    conPortada && d.portada ? cargar(d.portada, true) : Promise.resolve(null),
  ])
  const lienzo = document.createElement('canvas')
  lienzo.width = W; lienzo.height = 10 // el alto se fija cuando se sabe cuánto mide la tarjeta
  const c = lienzo.getContext('2d')
  if (!c) throw new Error('sin-lienzo')
  const tinta = t.claro ? t.cream : t.bg // letra de la hoja blanca (igual que en la página)

  // medidas de la tarjeta (las de la página × 2,5)
  const cw = 360 * K, cx = (W - cw) / 2, pad = 9 * K, rad = 30 * K
  const fw = cw - pad * 2, fh = fw / 1.6, rIn = 22 * K
  const sx = cx + pad, sw = fw, spx = 18 * K, tw = sw - spx * 2
  c.font = `700 ${24 * K}px ${t.fontTitle}`
  const lt = renglones(s => c.measureText(s).width, d.titulo || 'Artículo', tw, 3)
  c.font = `400 ${14 * K}px ${t.fontBody}`
  const li = d.inicio ? renglones(s => c.measureText(s).width, d.inicio, tw, 2) : []
  const altoTit = lt.length * 24 * K * 1.12, altoIni = li.length * 14 * K * 1.5
  const sh = 17 * K + altoTit + 7 * K + (li.length ? altoIni + 12 * K : 5 * K) + 38 * K + 16 * K
  const ch = pad + fh - 24 * K + sh + pad
  const cy = 190, H = Math.round(cy + ch + (d.direccion ? 125 : 80))
  lienzo.height = H // (esto borra el lienzo y sus ajustes: se dibuja todo después)

  // fondo: el color de la página, con un poco de grano
  c.fillStyle = t.bg; c.fillRect(0, 0, W, H)
  if (grano) { c.globalAlpha = 0.22; c.fillStyle = c.createPattern(grano, 'repeat')!; c.fillRect(0, 0, W, H); c.globalAlpha = 1 }

  // cabecera: quién lo escribió
  c.textAlign = 'center'; c.fillStyle = t.cream
  c.font = `700 30px ${t.fontBody}`
  if ('letterSpacing' in c) (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '6px'
  c.globalAlpha = 0.75; c.fillText('NUEVO EN EL BLOG', W / 2, cy - 120); c.globalAlpha = 1
  if ('letterSpacing' in c) (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px'
  if (d.autora?.trim()) {
    c.font = `700 56px ${t.fontTitle}`
    c.fillText(renglones(s => c.measureText(s).width, d.autora, W - 160, 1)[0] || '', W / 2, cy - 50)
  }

  // marco: sombra + Aura con grano (o degradé)
  c.save(); c.shadowColor = 'rgba(20,14,26,.22)'; c.shadowBlur = 90; c.shadowOffsetY = 40
  forma(c, cx, cy, cw, ch, rad); c.fillStyle = t.acento; c.fill(); c.restore()
  c.save(); forma(c, cx, cy, cw, ch, rad); c.clip()
  const deg = c.createLinearGradient(cx, cy + ch, cx + cw, cy); deg.addColorStop(0, t.acento); deg.addColorStop(1, t.banda)
  c.fillStyle = deg; c.fillRect(cx, cy, cw, ch)
  if (aura) cubrir(c, aura, cx, cy, cw, ch)
  if (grano) { c.globalAlpha = 0.4; const pat = c.createPattern(grano, 'repeat')!; pat.setTransform?.(new DOMMatrix().scale(K * 100 / grano.naturalWidth)); c.fillStyle = pat; c.fillRect(cx, cy, cw, ch); c.globalAlpha = 1 }
  c.restore()

  // foto (o la inicial sobre el Aura)
  const fy = cy + pad
  if (foto) { c.save(); forma(c, sx, fy, fw, fh, rIn); c.clip(); cubrir(c, foto, sx, fy, fw, fh); c.restore() }
  else {
    const ini = (d.titulo.match(/[\p{L}\p{N}]/u)?.[0] || '✦').toUpperCase()
    c.save(); c.font = `600 ${92 * K}px 'Cormorant Garamond', Georgia, serif`; c.textBaseline = 'middle'
    c.fillStyle = t.claro ? t.cream : '#FFFEFC'; c.shadowColor = 'rgba(0,0,0,.18)'; c.shadowBlur = 45
    c.fillText(ini, W / 2, fy + fh / 2); c.restore()
  }

  // hoja blanca
  const sy = fy + fh - 24 * K
  forma(c, sx, sy, sw, sh, rIn); c.fillStyle = '#FFFEFC'; c.fill()
  c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = tinta
  let y = sy + 17 * K
  c.font = `700 ${24 * K}px ${t.fontTitle}`
  for (const l of lt) { y += 24 * K * 1.12; c.fillText(l, sx + spx, y - 24 * K * 0.22) }
  y += 7 * K
  if (li.length) {
    c.font = `400 ${14 * K}px ${t.fontBody}`; c.globalAlpha = 0.84
    for (const l of li) { y += 14 * K * 1.5; c.fillText(l, sx + spx, y - 14 * K * 0.4) }
    c.globalAlpha = 1; y += 12 * K
  } else y += 5 * K
  // pie de la hoja: minutos + flecha
  const r = 19 * K, ccx = sx + sw - spx - r, ccy = y + r
  c.font = `600 ${13 * K}px ${t.fontBody}`; c.textBaseline = 'middle'
  c.fillText(`${Math.max(1, Math.round(d.minutos) || 1)} min de lectura`, sx + spx, ccy)
  c.beginPath(); c.arc(ccx, ccy, r, 0, Math.PI * 2); c.fillStyle = t.acento; c.fill()
  c.strokeStyle = t.sobreAcento; c.lineWidth = 2.4 * K * 17 / 24; c.lineCap = 'round'; c.lineJoin = 'round'
  const a = 17 * K / 24 // el ícono de la página mide 17 px en un cuadro de 24
  c.beginPath(); c.moveTo(ccx - 7 * a, ccy); c.lineTo(ccx + 7 * a, ccy); c.moveTo(ccx + 1 * a, ccy - 6 * a); c.lineTo(ccx + 7 * a, ccy); c.lineTo(ccx + 1 * a, ccy + 6 * a); c.stroke()

  // pie de la imagen: dónde leerlo (el sticker de link lo pone la persona en Instagram)
  if (d.direccion) {
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = t.cream
    c.font = `600 30px ${t.fontBody}`; c.globalAlpha = 0.7
    c.fillText(renglones(s => c.measureText(s).width, d.direccion, W - 140, 1)[0] || '', W / 2, cy + ch + 80)
    c.globalAlpha = 1
  }

  return await new Promise<Blob>((ok, mal) => {
    try { lienzo.toBlob(b => b ? ok(b) : mal(new Error('sin-imagen')), 'image/png') } catch (e) { mal(e) }
  })
}

export async function dibujarHistoriaArticulo(d: DatosHistoria): Promise<Blob> {
  try { return await dibujar(d, true) }
  catch (e) {
    // portada de otro dominio sin permiso: se rehace sin ella antes que no entregar nada
    if (d.portada) return await dibujar(d, false)
    throw e
  }
}
