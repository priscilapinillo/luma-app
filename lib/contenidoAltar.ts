// Contenido del Altar (estructura nueva, 12/12/2026): pilares, embudo, ganchos, calendario y "Pilares este mes".
// Todo vive adentro de la MISMA fila de Contenido (pizarras.plantilla = 'planner'), así lo que las terapeutas ya tienen
// guardado sigue andando igual: los campos nuevos son opcionales y `normalizarContenido` los completa sin borrar nada.
//
// QUÉ HACE, PASO A PASO
// 1. normalizarContenido(datos): acepta cualquier cosa que venga de la base (vieja, a medias, rota) y devuelve datos válidos.
// 2. Las piezas (items) ganan `pilar` y `embudo` opcionales; los pilares y ganchos son listas propias.
// 3. Funciones puras para el calendario (semana / mes), filtros, duplicar, ganchos y el resumen de pilares del mes.
//
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
// · Datos viejos sin pilares/ganchos → normalizar los crea vacíos.            · Pilar borrado con piezas → no se borra: se archiva (puedeBorrarPilar).
// · Pieza que apunta a un pilar que ya no está → se ve "Sin pilar".           · Texto enorme o sin espacios → recortes (TOPES) y CSS con overflow-wrap.
// · Fechas mal escritas → fechaValida descarta y la pieza queda sin fecha.    · Cambio de mes / zona horaria → todo usa la fecha local "AAAA-MM-DD".
// · Meta 0 o vacía → la barra no divide por cero (escala mínima 1).            · Doble toque en "Usar gancho" → usarGancho es idempotente por (gancho, pieza).
// · Listas larguísimas → topes de cantidad (pilares 8, ganchos 300).          · Ids repetidos → normalizar descarta duplicados.
import { nuevoId, FORMATOS as FORMATOS_BASE, type DatosPlanner, type ItemPlanner, type EstadoPieza } from './altar.ts'

// Formatos: los 4 de siempre (mismos colores) + los que pide el método (paso 6). Los viejos siguen valiendo.
export type Formato = 'reel' | 'carrusel' | 'historia' | 'otro' | 'post' | 'video' | 'newsletter' | 'articulo' | 'ebook' | 'anuncio' | 'vivo'
export const FORMATOS: { id: Formato; nombre: string; fondo: string; texto: string }[] = [
  ...(FORMATOS_BASE.filter(f => f.id !== 'otro') as { id: Formato; nombre: string; fondo: string; texto: string }[]),
  { id: 'post', nombre: 'Post', fondo: '#E2EDE4', texto: '#284633' },
  { id: 'video', nombre: 'Video largo', fondo: '#DFE5F2', texto: '#27344A' },
  { id: 'vivo', nombre: 'En vivo', fondo: '#F6E4E2', texto: '#6E3433' },
  { id: 'newsletter', nombre: 'Newsletter', fondo: '#F7ECD3', texto: '#5A4416' },
  { id: 'articulo', nombre: 'Artículo', fondo: '#ECE7F2', texto: '#4C5580' },
  { id: 'ebook', nombre: 'Ebook / guía', fondo: '#E2EDE4', texto: '#284633' },
  { id: 'anuncio', nombre: 'Anuncio', fondo: '#F7ECD3', texto: '#5A4416' },
  { id: 'otro', nombre: 'Otro', fondo: '#ECE7F2', texto: '#4C5580' },
]
export const formatoDe = (id?: string) => FORMATOS.find(f => f.id === id) || FORMATOS[FORMATOS.length - 1]

// Tipo de contenido (paso 5 del método): qué le da a quien lo ve.
export type TipoContenido = 'entretenido' | 'educativo' | 'inspirador' | 'interactivo' | 'comercial'
export const TIPOS: { id: TipoContenido; nombre: string }[] = [
  { id: 'educativo', nombre: 'Educativo' }, { id: 'inspirador', nombre: 'Inspirador' }, { id: 'entretenido', nombre: 'Entretenido' },
  { id: 'interactivo', nombre: 'Interactivo' }, { id: 'comercial', nombre: 'Comercial' },
]
// Canales (paso 6): propios y pagos.
export type Canal = 'instagram' | 'tiktok' | 'youtube' | 'facebook' | 'whatsapp' | 'email' | 'blog' | 'meta_ads' | 'google_ads' | 'otro'
export const CANALES: { id: Canal; nombre: string; pago?: boolean }[] = [
  { id: 'instagram', nombre: 'Instagram' }, { id: 'tiktok', nombre: 'TikTok' }, { id: 'youtube', nombre: 'YouTube' }, { id: 'facebook', nombre: 'Facebook' },
  { id: 'whatsapp', nombre: 'WhatsApp' }, { id: 'email', nombre: 'Email' }, { id: 'blog', nombre: 'Blog' },
  { id: 'meta_ads', nombre: 'Meta Ads', pago: true }, { id: 'google_ads', nombre: 'Google Ads', pago: true }, { id: 'otro', nombre: 'Otro' },
]

export type Embudo = 'atraer' | 'cultivar' | 'convertir'
export const EMBUDO: { id: Embudo; nombre: string; ayuda: string }[] = [
  { id: 'atraer', nombre: 'Atraer', ayuda: 'Que te conozcan' },
  { id: 'cultivar', nombre: 'Cultivar', ayuda: 'Que confíen en vos' },
  { id: 'convertir', nombre: 'Convertir', ayuda: 'Que reserven o compren' },
]

// Colores de pilar: tonos Blue Hour, cada uno con fondo suave, texto que contrasta y color lleno (puntos y barras).
export const COLORES_PILAR: { id: string; bg: string; tx: string; solid: string }[] = [
  { id: 'lapislazuli', bg: '#E3E6F2', tx: '#2F3A66', solid: '#626B91' },
  { id: 'amatista', bg: '#ECE7F2', tx: '#4C3F66', solid: '#A99BB8' },
  { id: 'cuarzo', bg: '#F6E4E2', tx: '#7A3E3B', solid: '#D6A6A5' },
  { id: 'citrino', bg: '#F7ECD3', tx: '#5A4416', solid: '#C9A55C' },
  { id: 'aventurina', bg: '#E2EDE4', tx: '#284633', solid: '#8FB39A' },
  { id: 'noche', bg: '#DFE5F2', tx: '#27344A', solid: '#27344A' },
]
export const colorPilar = (id?: string) => COLORES_PILAR.find(c => c.id === id) || COLORES_PILAR[0]

// descripcion y subtemas los completa la estación 4 del Cuaderno de estrategia (Premium)
export type Pilar = { id: string; nombre: string; color: string; meta?: number; archivado?: boolean; descripcion?: string; subtemas?: string[] }
export type Gancho = { id: string; texto: string; pilar?: string; formato?: Formato; fav?: boolean; usos: number; usadoEn?: string[]; nota?: string; creado: string }
export type PiezaContenido = Omit<ItemPlanner, 'formato'> & { formato: Formato; pilar?: string; embudo?: Embudo; tipo?: TipoContenido; canal?: Canal }
// preferidos: canales y formatos que eligió en su estrategia (estación 6). Se muestran primero en los selectores de la ficha.
export type Preferidos = { canales: Canal[]; formatos: Formato[] }
export type DatosContenido = Omit<DatosPlanner, 'items'> & { items: PiezaContenido[]; pilares: Pilar[]; ganchos: Gancho[]; preferidos?: Preferidos }

export const TOPES = { pilares: 8, nombrePilar: 40, meta: 60, ganchos: 300, textoGancho: 280, notaGancho: 600, titulo: 140, nota: 4000, descPilar: 300, subtemas: 8, subtema: 60 }
const FORMATOS_OK: string[] = FORMATOS.map(f => f.id)
const TIPOS_OK: string[] = TIPOS.map(t => t.id)
const CANALES_OK: string[] = CANALES.map(c => c.id)
const ESTADOS_OK: EstadoPieza[] = ['idea', 'guion', 'grabado', 'listo', 'publicado']
const EMBUDO_OK: Embudo[] = ['atraer', 'cultivar', 'convertir']

export const fechaValida = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T12:00:00').getTime())
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max)

export function normalizarContenido(d: unknown): DatosContenido {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- datos que vienen de la base: se revisan campo por campo
  const o: any = d && typeof d === 'object' ? d : {}
  const vistos = new Set<string>()
  const unico = (id: unknown) => { const s = typeof id === 'string' && id ? id : nuevoId(); if (vistos.has(s)) return null; vistos.add(s); return s }

  const pilares: Pilar[] = []
  for (const p of Array.isArray(o.pilares) ? o.pilares : []) {
    if (!p || typeof p !== 'object') continue
    const id = unico(p.id); if (!id) continue
    // Sin trim: se normaliza en cada tecla y el trim se comía el espacio que la usuaria acababa de escribir.
    // Un nombre vacío tampoco se descarta (la tarjeta desaparecía al borrar para reescribir); el onBlur lo vuelve "Sin nombre".
    const nombre = texto(p.nombre, TOPES.nombrePilar)
    const meta = Number(p.meta)
    pilares.push({ id, nombre, color: COLORES_PILAR.some(c => c.id === p.color) ? p.color : COLORES_PILAR[pilares.length % COLORES_PILAR.length].id,
      ...(Number.isFinite(meta) && meta > 0 ? { meta: Math.min(TOPES.meta, Math.round(meta)) } : {}), ...(p.archivado ? { archivado: true } : {}),
      ...(typeof p.descripcion === 'string' && p.descripcion.trim() ? { descripcion: p.descripcion.slice(0, TOPES.descPilar) } : {}),
      ...(Array.isArray(p.subtemas) ? { subtemas: p.subtemas.filter((x: unknown) => typeof x === 'string' && x.trim()).map((x: string) => x.slice(0, TOPES.subtema)).slice(0, TOPES.subtemas) } : {}) })
    if (pilares.length >= TOPES.pilares * 2) break // archivados incluidos
  }
  const idsPilar = new Set(pilares.map(p => p.id))

  const items: PiezaContenido[] = []
  for (const i of Array.isArray(o.items) ? o.items : []) {
    if (!i || typeof i !== 'object') continue
    const id = unico(i.id); if (!id) continue
    items.push({
      ...i, id,
      titulo: texto(i.titulo, TOPES.titulo),
      fecha: fechaValida(i.fecha) ? i.fecha : null,
      formato: FORMATOS_OK.includes(i.formato) ? i.formato : 'reel',
      estado: ESTADOS_OK.includes(i.estado) ? i.estado : 'idea',
      ...(typeof i.nota === 'string' ? { nota: i.nota.slice(0, TOPES.nota) } : {}),
      pilar: typeof i.pilar === 'string' && idsPilar.has(i.pilar) ? i.pilar : undefined,
      embudo: EMBUDO_OK.includes(i.embudo) ? i.embudo : undefined,
      tipo: TIPOS_OK.includes(i.tipo) ? i.tipo : undefined,
      canal: CANALES_OK.includes(i.canal) ? i.canal : undefined,
    })
  }

  const ganchos: Gancho[] = []
  for (const g of Array.isArray(o.ganchos) ? o.ganchos : []) {
    if (!g || typeof g !== 'object') continue
    const id = unico(g.id); if (!id) continue
    // Igual que el nombre del pilar: sin trim y sin descartar el vacío mientras se escribe (el onBlur borra el gancho vacío).
    const t = texto(g.texto, TOPES.textoGancho)
    const usos = Number(g.usos)
    ganchos.push({ id, texto: t, creado: typeof g.creado === 'string' ? g.creado : new Date(0).toISOString(),
      usos: Number.isFinite(usos) && usos > 0 ? Math.floor(usos) : 0,
      ...(typeof g.pilar === 'string' && idsPilar.has(g.pilar) ? { pilar: g.pilar } : {}),
      ...(FORMATOS_OK.includes(g.formato) ? { formato: g.formato } : {}),
      ...(g.fav ? { fav: true } : {}),
      ...(Array.isArray(g.usadoEn) ? { usadoEn: g.usadoEn.filter((x: unknown) => typeof x === 'string').slice(-50) } : {}),
      ...(typeof g.nota === 'string' && g.nota ? { nota: g.nota.slice(0, TOPES.notaGancho) } : {}) })
    if (ganchos.length >= TOPES.ganchos) break
  }
  const pr = o.preferidos && typeof o.preferidos === 'object' ? o.preferidos : null
  const preferidos: Preferidos | undefined = pr ? {
    canales: (Array.isArray(pr.canales) ? pr.canales : []).filter((c: string) => CANALES_OK.includes(c)),
    formatos: (Array.isArray(pr.formatos) ? pr.formatos : []).filter((c: string) => FORMATOS_OK.includes(c)),
  } : undefined
  return { ...o, items, pilares, ganchos, ...(preferidos ? { preferidos } : {}) }
}

// ordena una lista poniendo primero los elegidos en la estrategia (sin sacar ninguno: siempre se puede elegir otro)
export function primeroLosPreferidos<T extends { id: string }>(lista: readonly T[], preferidos: readonly string[] | undefined): T[] {
  if (!preferidos?.length) return [...lista]
  return [...lista.filter(x => preferidos.includes(x.id)), ...lista.filter(x => !preferidos.includes(x.id))]
}

// ── pilares
export const pilaresActivos = (d: DatosContenido) => d.pilares.filter(p => !p.archivado)
export const piezasDePilar = (d: DatosContenido, id: string) => d.items.filter(i => i.pilar === id).length
export const puedeBorrarPilar = (d: DatosContenido, id: string) => piezasDePilar(d, id) === 0 && !d.ganchos.some(g => g.pilar === id)
export function agregarPilar(d: DatosContenido, nombre: string): DatosContenido | null {
  const n = nombre.trim().slice(0, TOPES.nombrePilar)
  if (!n || pilaresActivos(d).length >= TOPES.pilares) return null
  if (d.pilares.some(p => !p.archivado && p.nombre.trim().toLowerCase() === n.toLowerCase())) return null
  const usados = new Set(pilaresActivos(d).map(p => p.color))
  const color = (COLORES_PILAR.find(c => !usados.has(c.id)) || COLORES_PILAR[d.pilares.length % COLORES_PILAR.length]).id
  return { ...d, pilares: [...d.pilares, { id: nuevoId(), nombre: n, color }] }
}
// borrar solo si no tiene nada; si tiene piezas o ganchos, se archiva (sus piezas lo siguen mostrando)
export function quitarPilar(d: DatosContenido, id: string): { datos: DatosContenido; archivado: boolean } {
  if (puedeBorrarPilar(d, id)) return { datos: { ...d, pilares: d.pilares.filter(p => p.id !== id) }, archivado: false }
  return { datos: { ...d, pilares: d.pilares.map(p => p.id === id ? { ...p, archivado: true } : p) }, archivado: true }
}
// pasar todas las piezas y ganchos de un pilar a otro (o a ninguno)
export function reasignarPilar(d: DatosContenido, desde: string, hacia: string | undefined): DatosContenido {
  return { ...d, items: d.items.map(i => i.pilar === desde ? { ...i, pilar: hacia } : i), ganchos: d.ganchos.map(g => g.pilar === desde ? { ...g, pilar: hacia } : g) }
}

// ── piezas
export function duplicarPieza(d: DatosContenido, id: string): { datos: DatosContenido; nueva: string } | null {
  const orig = d.items.find(i => i.id === id)
  if (!orig) return null
  const resto: PiezaContenido = { ...orig }
  delete resto.doc // el Documento vinculado NO se comparte: la copia arranca sin Documento
  const nueva: PiezaContenido = { ...resto, id: nuevoId(), titulo: (orig.titulo + ' (copia)').slice(0, TOPES.titulo), fecha: null, hora: undefined, estado: 'idea' }
  const pos = d.items.findIndex(i => i.id === id)
  const items = [...d.items.slice(0, pos + 1), nueva, ...d.items.slice(pos + 1)]
  return { datos: { ...d, items }, nueva: nueva.id }
}
export type Filtro = { pilar?: string | null; estado?: EstadoPieza | null; embudo?: Embudo | null; tipo?: TipoContenido | null; canal?: Canal | null; texto?: string }
export function filtrarPiezas(items: PiezaContenido[], f: Filtro): PiezaContenido[] {
  const q = (f.texto || '').trim().toLowerCase()
  return items.filter(i => (!f.pilar || i.pilar === f.pilar) && (!f.estado || i.estado === f.estado) && (!f.embudo || i.embudo === f.embudo)
    && (!f.tipo || i.tipo === f.tipo) && (!f.canal || i.canal === f.canal) && (!q || i.titulo.toLowerCase().includes(q) || (i.nota || '').toLowerCase().includes(q)))
}

// ── calendario del mes (lunes primero). Siempre 5 o 6 semanas completas.
export type Celda = { fecha: string; dia: number; delMes: boolean }
export function celdasDelMes(anio: number, mes0: number): Celda[] {
  const primero = new Date(anio, mes0, 1)
  const corrida = (primero.getDay() + 6) % 7
  const inicio = new Date(anio, mes0, 1 - corrida)
  const diasMes = new Date(anio, mes0 + 1, 0).getDate()
  const total = Math.ceil((corrida + diasMes) / 7) * 7
  const out: Celda[] = []
  for (let k = 0; k < total; k++) {
    const x = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + k)
    out.push({ fecha: fechaDe(x), dia: x.getDate(), delMes: x.getMonth() === mes0 })
  }
  return out
}
export const fechaDe = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
export const ordenarDelDia = (a: PiezaContenido, b: PiezaContenido) => (a.hora || '99').localeCompare(b.hora || '99') || a.titulo.localeCompare(b.titulo)

// ── Pilares este mes: publicadas (con fecha del mes y estado publicado), agendadas (con fecha del mes, sin publicar) y meta.
export type FilaPilarMes = { pilar: Pilar; publicadas: number; agendadas: number; meta: number; falta: number; estado: 'sin_piezas' | 'cumplida' | 'falta' | 'sin_meta'; pctPub: number; pctAg: number; pctMeta: number }
export function pilaresDelMes(d: DatosContenido, anio: number, mes0: number): FilaPilarMes[] {
  const pref = `${anio}-${String(mes0 + 1).padStart(2, '0')}-`
  const delMes = d.items.filter(i => i.fecha && i.fecha.startsWith(pref))
  return pilaresActivos(d).map(p => {
    const suyas = delMes.filter(i => i.pilar === p.id)
    const publicadas = suyas.filter(i => i.estado === 'publicado').length
    const agendadas = suyas.length - publicadas
    const meta = p.meta || 0
    const escala = Math.max(1, meta, publicadas + agendadas) // nunca divide por cero
    const falta = Math.max(0, meta - publicadas - agendadas)
    const estado = publicadas + agendadas === 0 ? 'sin_piezas' : !meta ? 'sin_meta' : falta === 0 ? 'cumplida' : 'falta'
    return { pilar: p, publicadas, agendadas, meta, falta, estado,
      pctPub: Math.round((publicadas / escala) * 100), pctAg: Math.round((agendadas / escala) * 100), pctMeta: meta ? Math.round((meta / escala) * 100) : 0 }
  })
}
export function avisoPilares(filas: FilaPilarMes[]): string {
  if (!filas.length) return ''
  const vacios = filas.filter(f => f.estado === 'sin_piezas').map(f => f.pilar.nombre)
  if (vacios.length === filas.length) return 'Todavía no hay piezas con fecha este mes. Agendá alguna y acá vas a ver cómo se reparten tus pilares.'
  if (vacios.length === 1) return `${vacios[0]} todavía no tiene piezas este mes: es el pilar que necesita una idea.`
  if (vacios.length > 1) return `${vacios.slice(0, -1).join(', ')} y ${vacios[vacios.length - 1]} todavía no tienen piezas este mes.`
  const faltan = filas.filter(f => f.estado === 'falta')
  if (!faltan.length) return 'Todos tus pilares tienen piezas este mes. Un mes parejo, sin temas olvidados.'
  const peor = [...faltan].sort((a, b) => b.falta - a.falta)[0]
  return `Todos tus pilares tienen piezas. Al que más le falta para su meta es ${peor.pilar.nombre} (${peor.falta}).`
}

// ── ganchos
export function agregarGancho(d: DatosContenido, t: string, extra: Partial<Pick<Gancho, 'pilar' | 'formato'>> = {}): DatosContenido | null {
  const limpio = t.trim().slice(0, TOPES.textoGancho)
  if (!limpio || d.ganchos.length >= TOPES.ganchos) return null
  if (d.ganchos.some(g => g.texto.trim().toLowerCase() === limpio.toLowerCase())) return null // ya está: no se duplica
  return { ...d, ganchos: [{ id: nuevoId(), texto: limpio, usos: 0, creado: new Date().toISOString(), ...extra }, ...d.ganchos] }
}
// "Usar en una pieza": se pega al principio del guion corto y suma un uso. Si ese gancho ya se usó en esa pieza, no hace nada.
export function usarGancho(d: DatosContenido, ganchoId: string, piezaId: string): DatosContenido | null {
  const g = d.ganchos.find(x => x.id === ganchoId), p = d.items.find(x => x.id === piezaId)
  if (!g || !p) return null
  if (g.usadoEn?.includes(piezaId)) return null
  const nota = (g.texto + (p.nota ? '\n\n' + p.nota : '')).slice(0, TOPES.nota)
  return {
    ...d,
    items: d.items.map(i => i.id === piezaId ? { ...i, nota } : i),
    ganchos: d.ganchos.map(x => x.id === ganchoId ? { ...x, usos: x.usos + 1, usadoEn: [...(x.usadoEn || []), piezaId].slice(-50) } : x),
  }
}
export type FiltroGancho = { pilar?: string | null; uso?: 'usados' | 'sin_usar' | null; fav?: boolean; formato?: Formato | null; texto?: string }
export function filtrarGanchos(gs: Gancho[], f: FiltroGancho): Gancho[] {
  const q = (f.texto || '').trim().toLowerCase()
  return gs.filter(g => (!f.pilar || g.pilar === f.pilar) && (!f.uso || (f.uso === 'usados' ? g.usos > 0 : g.usos === 0))
    && (!f.fav || g.fav) && (!f.formato || g.formato === f.formato) && (!q || g.texto.toLowerCase().includes(q) || (g.nota || '').toLowerCase().includes(q)))
}
