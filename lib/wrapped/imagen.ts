'use client'
// Wrapped Brujil · imagen 9:16 (1080 × 1920) para historias. Dos formatos:
//   A) "minutos": minutos trabajados + top servicios.
//   B) "arquetipo": la carta en el marco en arco, el nombre grande, su frase y "lo que dice mi trabajo de mí".
// Un solo diseño: Blue Hour de Luma (no depende de la plantilla de la profesional).
// Se dibuja con canvas nativo, igual que la imagen de logros del aula (lib/dibujos.ts): Luma no usa librerías
// para exportar imágenes, y así no se suma ninguna dependencia.
//
// QUÉ DEBE HACER, PASO A PASO
// 1. Esperar las letras (Avigea, Inter) con cargarFuentes() + document.fonts.ready.
// 2. Fondo: gradiente de la plantilla + grano + brillos + estrellas (mismas semillas que la pantalla).
// 3. Tarjeta: 10 % de margen a cada lado, 60 % del alto, bordes redondeados, gradiente con grano y brillos.
// 4. Contenido del formato (A o B) y pie "Hecho en Luma".
// 5. Devolver un PNG (Blob).
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - Avigea no carga: cargarFuentes() espera hasta 6 s y sigue con Cormorant / serif (todas las fuentes tienen respaldo).
// - El marco (tarotista.png) no carga: se dibuja igual el arco interior con su borde; la imagen no se rompe.
// - Navegador sin Path2D o sin letterSpacing: se omite el símbolo / el espaciado, el resto sale igual.
// - Textos larguísimos (servicios sin espacios): se parten por letra y se cortan con "…" en 2 renglones.
// - Números enormes: la letra se achica hasta entrar en el ancho.
// - Valores vacíos: cada formato tiene su versión celebratoria sin ceros (mismos textos que la pantalla).
// - Privacidad: solo usa el Resumen (números agregados y nombres de SUS servicios). Nunca nombres de consultantes.
// - Canvas que no se puede crear (memoria del celular): se tira un error claro y la UI ofrece reintentar.
import { cargarFuentes, cargarImagen } from '@/lib/dibujos'
import { alfa } from '@/lib/plantillas'
import type { PaletaWrapped } from '@/components/wrapped/paleta'
import { ARQUETIPOS, ENERGIAS, type ArquetipoId } from './config.ts'
import { CARTA_ARQUETIPO, CARTA_PNG } from '@/components/wrapped/paleta'
import type { Resumen } from './motor.ts'
import { SIMBOLOS, azarConSemilla, estrellas, type IdSimbolo } from './simbolos.ts'
import { TITULO_COMPARTIR, duracionAmigable, fmt, frasesTrabajo } from './textos.ts'

export type FormatoCompartir = 'minutos' | 'arquetipo'
const W = 1080, H = 1920
const CARD = { x: W * 0.1, w: W * 0.8, h: H * 0.6, y: (H - H * 0.6) / 2, r: 56 }
const SERIF = 'Avigea, "Cormorant Garamond", Georgia, serif'
const SANS = 'Inter, "Helvetica Neue", Arial, sans-serif'

type Ctx = CanvasRenderingContext2D

function espaciado(ctx: Ctx, px: number) {
  if ('letterSpacing' in ctx) (ctx as Ctx & { letterSpacing: string }).letterSpacing = `${px}px`
}

/** Parte un texto en renglones (y una palabra larguísima, por letras). Si sobran renglones, corta con "…". */
function renglones(ctx: Ctx, texto: string, ancho: number, max: number): string[] {
  const out: string[] = []
  let linea = ''
  const empujar = (s: string) => { out.push(s) }
  for (const palabra of texto.split(/\s+/).filter(Boolean)) {
    const prueba = linea ? `${linea} ${palabra}` : palabra
    if (ctx.measureText(prueba).width <= ancho) { linea = prueba; continue }
    if (linea) empujar(linea)
    linea = ''
    let trozo = ''
    for (const ch of palabra) {
      if (ctx.measureText(trozo + ch).width > ancho && trozo) { empujar(trozo); trozo = ch } else trozo += ch
    }
    linea = trozo
  }
  if (linea) empujar(linea)
  if (out.length <= max) return out
  const cortado = out.slice(0, max)
  let ult = cortado[max - 1]
  while (ult.length > 1 && ctx.measureText(ult + '…').width > ancho) ult = ult.slice(0, -1)
  cortado[max - 1] = ult.trimEnd() + '…'
  return cortado
}

/** Achica la letra hasta que el texto entre en `max` renglones. Devuelve renglones y tamaño. */
function ajustar(ctx: Ctx, texto: string, fuente: (px: number) => string, desde: number, minimo: number, ancho: number, max: number) {
  for (let px = desde; px >= minimo; px -= 4) {
    ctx.font = fuente(px)
    const r = renglones(ctx, texto, ancho, 99)
    if (r.length <= max) return { px, r }
  }
  ctx.font = fuente(minimo)
  return { px: minimo, r: renglones(ctx, texto, ancho, max) }
}

function escribir(ctx: Ctx, lineas: string[], y: number, alto: number) {
  lineas.forEach((l, i) => ctx.fillText(l, W / 2, y + i * alto))
  return y + lineas.length * alto
}

function rectRedondo(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function simbolo(ctx: Ctx, id: IdSimbolo, cx: number, cy: number, tam: number, color: string) {
  if (typeof Path2D === 'undefined') return
  ctx.save()
  ctx.translate(cx - tam / 2, cy - tam / 2)
  ctx.scale(tam / 100, tam / 100)
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  for (const t of SIMBOLOS[id]) {
    ctx.globalAlpha = t.opacidad ?? 1
    const p = new Path2D(t.d)
    if (t.modo === 'relleno') ctx.fill(p)
    else { ctx.lineWidth = t.ancho ?? 2; ctx.stroke(p) }
  }
  ctx.restore()
}

let patronGrano: HTMLCanvasElement | null = null
function grano(ctx: Ctx, x: number, y: number, w: number, h: number, intensidad: number) {
  if (!patronGrano) {
    patronGrano = document.createElement('canvas')
    patronGrano.width = patronGrano.height = 180
    const g = patronGrano.getContext('2d')
    if (g) {
      const img = g.createImageData(180, 180)
      const azar = azarConSemilla(2026)
      // grano disperso: solo ~18 % de los puntos tienen color (claro u oscuro), el resto es transparente.
      // Se ve igual de "analógico" y el PNG pesa mucho menos que con ruido en todos los píxeles.
      for (let i = 0; i < img.data.length; i += 4) {
        const hay = azar() < 0.18
        const v = azar() < 0.5 ? 0 : 255
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = hay ? 255 : 0
      }
      g.putImageData(img, 0, 0)
    }
  }
  const pat = ctx.createPattern(patronGrano, 'repeat')
  if (!pat) return
  ctx.save(); ctx.globalAlpha = intensidad; ctx.globalCompositeOperation = 'overlay'
  ctx.fillStyle = pat; ctx.fillRect(x, y, w, h); ctx.restore()
}

function brillo(ctx: Ctx, x: number, y: number, r: number, color: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

/** Fondo Blue Hour: gradiente parejo lavanda → crema → azul atardecer, brillos suaves, grano y destellos. */
function fondo(ctx: Ctx, p: PaletaWrapped, semilla: number) {
  const g = ctx.createLinearGradient(W * 0.15, 0, W * 0.85, H)
  g.addColorStop(0, p.fondo2); g.addColorStop(0.32, p.fondo); g.addColorStop(0.58, p.superficie); g.addColorStop(1, p.fondo3)
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  brillo(ctx, W * 0.5, H * 0.22, 820, p.brillo)
  brillo(ctx, W * 0.9, H * 0.62, 640, p.brilloSuave)
  brillo(ctx, W * 0.05, H * 0.85, 560, 'rgba(255,252,247,0.55)')
  grano(ctx, 0, 0, W, H, 0.3)
  for (const e of estrellas(semilla, 70)) {
    if (e.destello) continue
    ctx.globalAlpha = 0.45 + e.a / 2
    ctx.fillStyle = p.estrella
    ctx.beginPath(); ctx.arc(e.x * W, e.y * H, e.t * 2.4, 0, Math.PI * 2); ctx.fill()
  }
  ctx.globalAlpha = 1
  // destellos de 4 puntas (como en el diseño): crema y dorados, con brillo
  // siempre en los costados de la zona del arco o en las esquinas: nunca encima de un texto
  const DESTELLOS: [number, number, number, boolean][] = semilla === 11
    ? [[0.86, 0.07, 80, false], [0.1, 0.1, 56, true], [0.07, 0.88, 70, false], [0.92, 0.9, 84, true], [0.5, 0.95, 40, false]]
    : [[0.84, 0.11, 88, false], [0.15, 0.2, 64, false], [0.9, 0.42, 46, true], [0.09, 0.44, 60, true], [0.94, 0.985, 50, false]]
  for (const [x, y, t, oro] of DESTELLOS) {
    ctx.save(); ctx.shadowColor = 'rgba(255,252,247,0.95)'; ctx.shadowBlur = 24
    simbolo(ctx, 'destello', x * W, y * H, t, oro ? p.dorado : p.estrella)
    ctx.restore()
  }
}

/** Tarjeta interna del formato "minutos" (10 % de margen por lado, 60 % del alto). */
function tarjeta(ctx: Ctx, p: PaletaWrapped) {
  const { x, y, w, h, r } = CARD
  ctx.save()
  ctx.shadowColor = 'rgba(39,52,74,0.25)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24
  rectRedondo(ctx, x, y, w, h, r)
  const g = ctx.createLinearGradient(x, y, x + w, y + h)
  g.addColorStop(0, '#FFFCF7'); g.addColorStop(1, p.fondo)
  ctx.fillStyle = g; ctx.fill()
  ctx.restore()
  ctx.save()
  rectRedondo(ctx, x, y, w, h, r); ctx.clip()
  brillo(ctx, x + w * 0.5, y + h * 0.05, 620, p.brillo)
  brillo(ctx, x + w, y + h, 520, p.brilloSuave)
  grano(ctx, x, y, w, h, 0.28)
  ctx.restore()
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,252,247,0.9)'
  rectRedondo(ctx, x, y, w, h, r); ctx.stroke()
}

/** Pie "Hecho en Luma": luna dibujada + palabra Luma en Avigea (el logo de la landing). */
function pie(ctx: Ctx, p: PaletaWrapped, y: number) {
  ctx.font = `500 24px ${SANS}`; espaciado(ctx, 3)
  const t1 = 'HECHO EN', w1 = ctx.measureText(t1).width
  espaciado(ctx, 0); ctx.font = `400 50px ${SERIF}`
  const w2 = ctx.measureText('Luma').width
  const total = 34 + 14 + w1 + 16 + w2
  let x = W / 2 - total / 2
  simbolo(ctx, 'luna', x + 17, y - 12, 34, p.dorado); x += 48
  ctx.textAlign = 'left'; ctx.fillStyle = p.suave
  ctx.font = `500 24px ${SANS}`; espaciado(ctx, 3); ctx.fillText(t1, x, y); x += w1 + 16
  espaciado(ctx, 0); ctx.fillStyle = p.texto; ctx.font = `400 50px ${SERIF}`; ctx.fillText('Luma', x, y + 4)
  ctx.textAlign = 'center'
}

/** Rótulo en mayúsculas con espaciado (MI WRAPPED BRUJIL 2026, etc.). */
function rotulo(ctx: Ctx, texto: string, y: number, color: string) {
  ctx.fillStyle = color; ctx.font = `700 25px ${SANS}`; espaciado(ctx, 6)
  ctx.fillText(texto, W / 2, y); espaciado(ctx, 0)
}

// ── Carga de la carta (la ilustración del gatito) ──────────────────────────────────────────────
// Bug que se corrigió: en algunos celulares (iPhone, navegador interno de Instagram) la carta en WebP se veía en
// pantalla pero NO se podía dibujar en el canvas, y la imagen descargada salía sin el gatito.
// Ahora se prueba, en orden, hasta que una funcione:
//   1. PNG (lo dibujan todos los navegadores) bajado con fetch y decodificado con createImageBitmap.
//   2. PNG con <img> + decode().
//   3. WebP con <img> (el formato de la pantalla).
// Cada intento tiene tiempo máximo (conexión lenta) y se verifica que la imagen tenga tamaño real.
type Dibujable = HTMLImageElement | ImageBitmap
const tam = (d: Dibujable) => ('naturalWidth' in d ? { w: d.naturalWidth, h: d.naturalHeight } : { w: d.width, h: d.height })
const conTiempo = <T,>(prom: Promise<T>, ms: number) => Promise.race([prom, new Promise<never>((_, mal) => setTimeout(() => mal(new Error('tiempo')), ms))])

async function imagenConDecode(src: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.decoding = 'sync'
  img.src = src
  if (typeof img.decode === 'function') await img.decode()
  else await new Promise((ok, mal) => { img.onload = ok; img.onerror = mal })
  return img
}

export async function cargarCarta(arquetipo: ArquetipoId): Promise<Dibujable | null> {
  const intentos: (() => Promise<Dibujable>)[] = [
    async () => {
      if (typeof createImageBitmap !== 'function') throw new Error('sin createImageBitmap')
      const res = await fetch(CARTA_PNG[arquetipo], { cache: 'force-cache' })
      if (!res.ok) throw new Error('http ' + res.status)
      return createImageBitmap(await res.blob())
    },
    () => imagenConDecode(CARTA_PNG[arquetipo]),
    () => cargarImagen(CARTA_ARQUETIPO[arquetipo]),
  ]
  for (const intento of intentos) {
    try {
      const d = await conTiempo(intento(), 12000)
      if (tam(d).w > 0 && tam(d).h > 0) return d
    } catch { /* probar el siguiente */ }
  }
  return null
}

/** Marco en arco con la carta del arquetipo adentro (misma pieza que en pantalla). Devuelve dónde termina y si la carta quedó dibujada. */
async function marcoArco(ctx: Ctx, cx: number, y: number, aw: number, p: PaletaWrapped, arquetipo: ArquetipoId) {
  const ah = aw * 1608 / 1080
  const ax = cx - aw / 2
  const x0 = ax + aw * 0.061, w = aw * 0.878, y0 = y + ah * 0.106, h = ah * 0.781, ry = h * 0.377
  const arco = () => {
    ctx.beginPath()
    ctx.moveTo(x0, y0 + h); ctx.lineTo(x0, y0 + ry)
    ctx.ellipse(x0 + w / 2, y0 + ry, w / 2, ry, 0, Math.PI, Math.PI * 2)
    ctx.lineTo(x0 + w, y0 + h); ctx.closePath()
  }
  // fondo crema con halo blanco
  ctx.save(); arco(); ctx.shadowColor = 'rgba(255,252,247,1)'; ctx.shadowBlur = 70
  ctx.fillStyle = '#FBF6EE'; ctx.fill(); ctx.restore()
  // la carta, entera (contain), apoyada abajo; la curva del arco recorta sus puntas de arriba
  const carta = await cargarCarta(arquetipo)
  let cartaOk = false
  ctx.save(); arco(); ctx.clip()
  if (carta) {
    const { w: nw, h: nh } = tam(carta)
    const pad = w * 0.03
    const cw = w - pad * 2, chMax = h - pad * 1.5
    const escala = Math.min(cw / nw, chMax / nh)
    const dw = nw * escala, dh = nh * escala
    const dx = x0 + (w - dw) / 2, dy = y0 + h - pad * 0.7 - dh
    try {
      ctx.drawImage(carta, dx, dy, dw, dh)
      cartaOk = cartaDibujada(ctx, dx + dw / 2, dy + dh * 0.22) // cielo de arriba: oscuro en las 4 cartas
    } catch { cartaOk = false }
  }
  if (!cartaOk) {
    simbolo(ctx, arquetipo, x0 + w / 2, y0 + h * 0.56, w * 0.56, p.texto) // sin imagen: el símbolo dibujado
  }
  ctx.restore()
  ctx.save(); arco(); ctx.lineWidth = 3; ctx.strokeStyle = p.dorado; ctx.stroke(); ctx.restore()
  // línea dorada con estrellas (tarotista.png) pintada del dorado de Luma
  try {
    const img = await cargarImagen('/landing/tarotista.png')
    const ih = aw * 1920 / 1080
    const capa = document.createElement('canvas')
    capa.width = Math.round(aw); capa.height = Math.round(ih)
    const c = capa.getContext('2d')
    if (c) {
      c.drawImage(img, 0, 0, capa.width, capa.height)
      c.globalCompositeOperation = 'source-in'
      c.fillStyle = p.dorado; c.fillRect(0, 0, capa.width, capa.height)
      ctx.drawImage(capa, ax, y - (ih - ah) / 2)
    }
  } catch { /* sin la línea dorada: queda el borde del arco */ }
  return { fin: y + ah, cartaOk }
}

/** Mira un pedacito del centro de la carta: si quedó del color crema del fondo, la carta no se dibujó. */
function cartaDibujada(ctx: Ctx, x: number, y: number) {
  try {
    const d = ctx.getImageData(Math.round(x) - 6, Math.round(y) - 6, 12, 12).data
    let distintos = 0
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 0xFB) + Math.abs(d[i + 1] - 0xF6) + Math.abs(d[i + 2] - 0xEE) > 40) distintos++
    return distintos > 20 // ese punto de cada carta es cielo azul (o la guirnalda del Mago): muy distinto del crema
  } catch { return true } // si el navegador no deja leer píxeles, confiamos en que drawImage no falló
}

/** Pastilla con destello y texto (1 o 2 renglones). Devuelve dónde termina. */
function pastilla(ctx: Ctx, texto: string, y: number, p: PaletaWrapped) {
  const pw = 900, px = (W - pw) / 2
  ctx.font = `600 31px ${SANS}`
  const lineas = renglones(ctx, texto, pw - 130, 2)
  const ph = lineas.length > 1 ? 112 : 80
  ctx.save()
  ctx.shadowColor = 'rgba(39,52,74,0.12)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 6
  rectRedondo(ctx, px, y, pw, ph, ph / 2)
  ctx.fillStyle = 'rgba(255,252,247,0.72)'; ctx.fill()
  ctx.restore()
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,252,247,0.95)'
  rectRedondo(ctx, px, y, pw, ph, ph / 2); ctx.stroke()
  simbolo(ctx, 'destello', px + 56, y + ph / 2, 30, p.dorado)
  ctx.fillStyle = p.texto; ctx.textAlign = 'left'
  const base = y + ph / 2 + 11 - (lineas.length - 1) * 19
  lineas.forEach((l, i) => ctx.fillText(l, px + 96, base + i * 38))
  ctx.textAlign = 'center'
  return y + ph
}

/** Error especial: la imagen se pudo armar pero SIN la carta. La pantalla no la entrega y reintenta. */
export class SinCartaError extends Error { constructor() { super('sin-carta') } }

export async function dibujarCompartible(formato: FormatoCompartir, r: Resumen, p: PaletaWrapped): Promise<Blob> {
  await cargarFuentes()
  try {
    await Promise.race([
      Promise.all([document.fonts.load(`600 30px Inter`), document.fonts.load(`400 60px Avigea`)]).then(() => document.fonts.ready),
      new Promise(ok => setTimeout(ok, 4000)),
    ])
  } catch { /* fuentes de respaldo */ }

  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'
  fondo(ctx, p, formato === 'minutos' ? 11 : 12)
  const m = r.metricas

  if (formato === 'arquetipo') {
    // "Mirá lo que dice de mí mi trabajo": carta arriba, nombre grande, frase y logros en primera persona.
    rotulo(ctx, `MI WRAPPED BRUJIL ${r.anio}`, 112, p.label)
    const { fin, cartaOk } = await marcoArco(ctx, W / 2, 140, 500, p, r.arquetipo)
    if (!cartaOk) throw new SinCartaError() // nunca se entrega una imagen sin el gatito
    let y = fin + 124
    const nom = ajustar(ctx, ARQUETIPOS[r.arquetipo].nombre, px => `400 ${px}px ${SERIF}`, 150, 70, 920, 1)
    ctx.fillStyle = p.texto; escribir(ctx, nom.r, y, nom.px)
    y += 72
    ctx.fillStyle = p.acento; ctx.font = `400 52px ${SERIF}`
    ctx.fillText(`de energía ${ENERGIAS[r.energia.dominante].adjetivo}`, W / 2, y)
    y += 74
    ctx.fillStyle = p.texto; ctx.font = `400 34px ${SANS}`
    y = escribir(ctx, renglones(ctx, ARQUETIPOS[r.arquetipo].frase, 880, 2), y, 46)
    y += 30
    rotulo(ctx, TITULO_COMPARTIR.toUpperCase(), y, p.label)
    y += 32
    for (const f of frasesTrabajo(r)) {
      if (y + 112 > H - 130) break // nunca pisa el pie "Hecho en Luma"
      y = pastilla(ctx, f, y, p) + 16
    }
    pie(ctx, p, H - 72)
  } else {
    ctx.fillStyle = p.texto; ctx.font = `400 76px ${SERIF}`
    ctx.fillText(`Wrapped Brujil ${r.anio}`, W / 2, CARD.y - 110)
    simbolo(ctx, 'destello', W / 2 - 330, CARD.y - 136, 30, p.dorado)
    simbolo(ctx, 'destello', W / 2 + 330, CARD.y - 136, 30, p.dorado)
    tarjeta(ctx, p)
    const ancho = CARD.w - 140
    let y = CARD.y + 110
    rotulo(ctx, 'MI AÑO EN LUMA', y, p.label)
    simbolo(ctx, 'reloj', W / 2, y + 74, 80, p.acento)
    y += 290
    if (m.minutos > 0) {
      const n = ajustar(ctx, fmt(m.minutos), px => `400 ${px}px ${SERIF}`, 190, 90, ancho, 1)
      ctx.fillStyle = p.texto; escribir(ctx, n.r, y, n.px)
      ctx.fillStyle = p.acento; ctx.font = `400 52px ${SERIF}`
      ctx.fillText(m.minutos === 1 ? 'minuto trabajado' : 'minutos trabajados', W / 2, y + 74)
      ctx.fillStyle = p.suave; ctx.font = `400 30px ${SANS}`
      y = escribir(ctx, renglones(ctx, `Son ${duracionAmigable(m.minutos)} con las cartas en la mano.`, ancho, 2), y + 136, 42)
    } else {
      ctx.fillStyle = p.texto; ctx.font = `400 104px ${SERIF}`; ctx.fillText('Año de siembra', W / 2, y)
      ctx.fillStyle = p.suave; ctx.font = `400 30px ${SANS}`
      y = escribir(ctx, renglones(ctx, 'Lo que se siembra en silencio florece con fuerza.', ancho, 2), y + 70, 42)
    }
    y += 34
    ctx.strokeStyle = alfa(p.texto, 0.18); ctx.lineWidth = 2
    ctx.beginPath(); ctx.moveTo(CARD.x + 110, y); ctx.lineTo(CARD.x + CARD.w - 110, y); ctx.stroke()
    y += 70
    rotulo(ctx, 'MIS SERVICIOS ESTRELLA', y, p.label)
    y += 70
    if (m.topServicios.length) {
      for (const [i, s] of m.topServicios.entries()) {
        ctx.fillStyle = p.texto; ctx.font = `500 34px ${SANS}`
        const nombre = renglones(ctx, s.nombre, ancho - 90, 1)[0] || ''
        const tw = ctx.measureText(nombre).width
        ctx.fillText(nombre, W / 2 + 26, y)
        ctx.fillStyle = p.label; ctx.font = `400 46px ${SERIF}`
        ctx.fillText(String(i + 1), W / 2 + 26 - tw / 2 - 38, y + 2)
        y += 66
      }
    } else {
      ctx.fillStyle = p.texto; ctx.font = `400 46px ${SERIF}`
      escribir(ctx, renglones(ctx, 'Mi servicio estrella es mi intuición', ancho, 2), y, 52)
    }
    pie(ctx, p, CARD.y + CARD.h - 64)
  }

  const blob = await new Promise<Blob | null>(ok => c.toBlob(b => ok(b), 'image/png'))
  if (!blob) throw new Error('png')
  return blob
}

export const nombreImagen = (formato: FormatoCompartir, anio: number) => `wrapped-brujil-${anio}-${formato === 'minutos' ? 'mis-minutos' : 'mi-arquetipo'}.png`
