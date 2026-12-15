// Cuaderno de estrategia de contenido (Altar, solo Premium). Una sola estrategia por cuenta que se va editando.
// Lógica pura (sin React ni base) para poder probarla: npm run test:estrategia
//
// Las 7 estaciones (la guía de Priscila) + el cierre "Mi estrategia":
// 1 DAFO · 2 Objetivos por embudo · 3 Persona · 4 Pilares · 5 Mapa de ideas · 6 Canales, formatos y ritmo · 7 Calendario · 8 Mi estrategia
//
// Dónde vive cada cosa (una sola fuente de verdad, nada duplicado):
// · DAFO, objetivos, persona, canales, ritmo → tabla luma_estrategia (con la versión anterior al editar).
// · Pilares, ideas del mapa y ganchos → los datos de Contenido (así Contenido y la estrategia nunca se contradicen).
//
// Cómo se rompe y cómo se evita (lo que toca a esta lógica):
// · Datos viejos, raros o incompletos → normalizarEstrategia completa todo con valores seguros (nunca tira error).
// · Textos enormes → topes por campo; nunca se recorta en silencio en pantalla (los campos tienen maxLength y contador).
// · Números raros (NaN, negativos, 10.000) → se acotan a 0..TOPES.porSemana.
// · Reparto que no suma lo mismo que el ritmo → se avisa con un texto claro, no se corrige solo (lo decide ella).
// · Frases del persona repetidas o ya guardadas como gancho → agregarGancho no duplica; se cuenta cuántas pasaron.
// · Pilar archivado → no aparece en el mapa (sus piezas siguen en Contenido).
// · Límite de piezas del plan → sumarIdeaAlMapa devuelve null y la pantalla lo explica.
import { nuevoId } from './altar.ts'
import {
  CANALES, FORMATOS, EMBUDO, agregarGancho, pilaresActivos, fechaValida,
  type Canal, type Formato, type Embudo, type DatosContenido, type PiezaContenido,
} from './contenidoAltar.ts'

export const ESTACIONES_ESTRATEGIA = ['Tu punto de partida', 'Tus objetivos', 'Tu persona', 'Tus pilares', 'Mapa de ideas', 'Canales y ritmo', 'Tu calendario', 'Mi estrategia'] as const
export const ULTIMA = ESTACIONES_ESTRATEGIA.length // 8 = Mi estrategia

export type Cuadrante = 'fortalezas' | 'debilidades' | 'oportunidades' | 'amenazas'
export type ObjetivoEtapa = { verbo: string; que: string; canal: Canal | ''; medida: string; plazo: string }
export type Persona = { nombre: string; edad: string; situacion: string; dolores: string; deseos: string; dondeBusca: string; objeciones: string; frases: string[] }
export type Ritmo = { porSemana: number; reparto: Record<Embudo, number> }
export type DatosEstrategia = {
  paso: number
  terminada: boolean   // ya pasó por "Mi estrategia" y la dio por creada
  editando: boolean    // la desbloqueó para editar (con confirmación; la versión anterior quedó guardada)
  dafo: Record<Cuadrante, string>
  objetivos: Record<Embudo, ObjetivoEtapa>
  persona: Persona
  canales: Canal[]
  formatos: Formato[]
  notasCanal: Partial<Record<Canal, string>>
  ritmo: Ritmo
}

export const TOPES_E = { dafo: 1500, campo: 200, largo: 800, frases: 10, frase: 200, nota: 300, porSemana: 50 }

// preguntas guiadas de la estación 1, con un ejemplo de terapeuta (en gris, nunca se guarda solo)
export const DAFO: { id: Cuadrante; titulo: string; pregunta: string; ejemplo: string; color: string }[] = [
  { id: 'fortalezas', titulo: 'Fortalezas', pregunta: '¿Qué hacés mejor que nadie, o qué te dicen siempre las personas que atendés?', ejemplo: 'Explico el tarot sin miedo y con humor. Me dicen que salen livianas de la sesión.', color: '#E2EDE4' },
  { id: 'debilidades', titulo: 'Debilidades', pregunta: '¿Qué te cuesta o te frena hoy?', ejemplo: 'Me da vergüenza grabarme y publico cuando me acuerdo.', color: '#F6E4E2' },
  { id: 'oportunidades', titulo: 'Oportunidades', pregunta: '¿Qué está pasando afuera que te puede ayudar?', ejemplo: 'Cada vez más gente busca rituales simples para hacer en casa.', color: '#DFE5F2' },
  { id: 'amenazas', titulo: 'Amenazas', pregunta: '¿Qué de afuera te puede complicar?', ejemplo: 'Hay muchas cuentas que regalan lecturas gratis.', color: '#F7ECD3' },
]

export const EJEMPLO_OBJETIVO: Record<Embudo, ObjetivoEtapa> = {
  atraer: { verbo: 'llegar a', que: '300 seguidoras nuevas', canal: 'instagram', medida: 'seguidoras nuevas por mes', plazo: 'fin de marzo' },
  cultivar: { verbo: 'conseguir', que: '40 personas en mi lista de WhatsApp', canal: 'whatsapp', medida: 'personas en la lista', plazo: 'fin de abril' },
  convertir: { verbo: 'llenar', que: '12 turnos por mes', canal: 'instagram', medida: 'turnos reservados en Luma', plazo: 'junio' },
}

export const CAMPOS_PERSONA: { id: Exclude<keyof Persona, 'frases'>; titulo: string; ejemplo: string; largo?: boolean }[] = [
  { id: 'nombre', titulo: 'Ponele un nombre', ejemplo: 'Caro' },
  { id: 'edad', titulo: 'Edad y momento de vida', ejemplo: '34 años, trabaja en relación de dependencia, sin hijos' },
  { id: 'situacion', titulo: '¿Qué le está pasando?', ejemplo: 'Siente que repite las mismas historias en el amor', largo: true },
  { id: 'dolores', titulo: '¿Qué le duele o le preocupa?', ejemplo: 'No entender por qué se boicotea', largo: true },
  { id: 'deseos', titulo: '¿Qué quiere lograr?', ejemplo: 'Sentirse en paz y elegir desde otro lugar', largo: true },
  { id: 'dondeBusca', titulo: '¿Dónde busca respuestas?', ejemplo: 'Instagram de noche, podcasts, amigas', largo: true },
  { id: 'objeciones', titulo: '¿Qué la frena para reservar?', ejemplo: 'Cree que es caro o que «no es para tanto»', largo: true },
]

export const PREGUNTAS_PILARES = [
  '¿De qué podrías hablar horas sin cansarte?',
  '¿Qué te preguntan siempre las personas que atendés?',
  '¿Qué necesita saber alguien antes de reservar con vos?',
]

const t = (v: unknown, max: number) => (typeof v === 'string' ? v : '').slice(0, max)
const num = (v: unknown) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(0, Math.min(TOPES_E.porSemana, n)) : 0 }
const CANALES_OK = CANALES.map(c => c.id) as string[]
const FORMATOS_OK = FORMATOS.map(f => f.id) as string[]

export function normalizarEstrategia(d: unknown): DatosEstrategia {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- datos que vienen de la base: se revisan campo por campo
  const o: any = d && typeof d === 'object' ? d : {}
  const paso = Math.round(Number(o.paso))
  const obj = (x: unknown): ObjetivoEtapa => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const y: any = x && typeof x === 'object' ? x : {}
    return { verbo: t(y.verbo, TOPES_E.campo), que: t(y.que, TOPES_E.campo), canal: CANALES_OK.includes(y.canal) ? y.canal : '', medida: t(y.medida, TOPES_E.campo), plazo: t(y.plazo, TOPES_E.campo) }
  }
  const p = o.persona && typeof o.persona === 'object' ? o.persona : {}
  const notas: Partial<Record<Canal, string>> = {}
  if (o.notasCanal && typeof o.notasCanal === 'object') for (const [k, v] of Object.entries(o.notasCanal)) if (CANALES_OK.includes(k) && typeof v === 'string' && v.trim()) notas[k as Canal] = v.slice(0, TOPES_E.nota)
  const r = o.ritmo && typeof o.ritmo === 'object' ? o.ritmo : {}
  const rep = r.reparto && typeof r.reparto === 'object' ? r.reparto : {}
  const unicos = <T extends string>(lista: unknown, ok: string[]) => [...new Set((Array.isArray(lista) ? lista : []).filter((x): x is T => typeof x === 'string' && ok.includes(x)))]
  return {
    paso: Number.isFinite(paso) && paso >= 1 && paso <= ULTIMA ? paso : 1,
    terminada: !!o.terminada,
    editando: !!o.editando,
    dafo: { fortalezas: t(o.dafo?.fortalezas, TOPES_E.dafo), debilidades: t(o.dafo?.debilidades, TOPES_E.dafo), oportunidades: t(o.dafo?.oportunidades, TOPES_E.dafo), amenazas: t(o.dafo?.amenazas, TOPES_E.dafo) },
    objetivos: { atraer: obj(o.objetivos?.atraer), cultivar: obj(o.objetivos?.cultivar), convertir: obj(o.objetivos?.convertir) },
    persona: {
      nombre: t(p.nombre, 60), edad: t(p.edad, TOPES_E.campo), situacion: t(p.situacion, TOPES_E.largo), dolores: t(p.dolores, TOPES_E.largo),
      deseos: t(p.deseos, TOPES_E.largo), dondeBusca: t(p.dondeBusca, TOPES_E.largo), objeciones: t(p.objeciones, TOPES_E.largo),
      frases: (Array.isArray(p.frases) ? p.frases : []).filter((x: unknown) => typeof x === 'string').map((x: string) => x.slice(0, TOPES_E.frase)).slice(0, TOPES_E.frases),
    },
    canales: unicos<Canal>(o.canales, CANALES_OK),
    formatos: unicos<Formato>(o.formatos, FORMATOS_OK),
    notasCanal: notas,
    ritmo: { porSemana: num(r.porSemana), reparto: { atraer: num(rep.atraer), cultivar: num(rep.cultivar), convertir: num(rep.convertir) } },
  }
}

// se puede escribir solo cuando la está creando o cuando la desbloqueó para editar
export const puedeEscribir = (d: DatosEstrategia) => !d.terminada || d.editando

// "Quiero llegar a 300 seguidoras nuevas en Instagram para fin de marzo. Lo mido con: seguidoras nuevas por mes."
export function fraseObjetivo(o: ObjetivoEtapa): string {
  if (!o.verbo.trim() && !o.que.trim()) return ''
  const canal = o.canal ? ' en ' + (CANALES.find(c => c.id === o.canal)?.nombre || '') : ''
  const plazo = o.plazo.trim() ? ` para ${o.plazo.trim()}` : ''
  const medida = o.medida.trim() ? ` Lo mido con: ${o.medida.trim()}.` : ''
  return `Quiero ${o.verbo.trim() || '…'} ${o.que.trim() || '…'}${canal}${plazo}.${medida}`.replace(/\s+/g, ' ').trim()
}

// estado de cada estación para el camino y para "Mi estrategia" (no obliga nada: solo muestra qué falta)
export function completas(d: DatosEstrategia, c: DatosContenido): boolean[] {
  const pil = pilaresActivos(c)
  return [
    Object.values(d.dafo).filter(x => x.trim()).length >= 2,
    EMBUDO.some(e => fraseObjetivo(d.objetivos[e.id]) !== ''),
    !!(d.persona.nombre.trim() || d.persona.situacion.trim()),
    pil.length >= 1,
    c.items.some(i => i.pilar && i.embudo),
    d.canales.length > 0,
    c.items.some(i => !!i.fecha),
    d.terminada,
  ]
}

// el reparto lo decide ella: solo avisamos si no cierra con lo que puede por semana
export function avisoRitmo(r: Ritmo): string | null {
  const suma = r.reparto.atraer + r.reparto.cultivar + r.reparto.convertir
  if (!r.porSemana) return null
  if (suma === r.porSemana) return null
  if (suma === 0) return null
  return suma > r.porSemana
    ? `Repartiste ${suma} piezas pero dijiste que podés hacer ${r.porSemana} por semana.`
    : r.porSemana - suma === 1 ? 'Te queda 1 pieza sin repartir.' : `Te quedan ${r.porSemana - suma} piezas sin repartir.`
}

// ── Mapa de ideas (estación 5): pilares activos × Atraer/Cultivar/Convertir, con las piezas de Contenido
export type Celda = { pilar: string; embudo: Embudo; piezas: PiezaContenido[] }
export function celdasMapa(c: DatosContenido): Celda[] {
  return pilaresActivos(c).flatMap(p => EMBUDO.map(e => ({ pilar: p.id, embudo: e.id, piezas: c.items.filter(i => i.pilar === p.id && i.embudo === e.id) })))
}
// "Tu pilar «Mitos del tarot» no tiene nada para Convertir"
export function huecos(c: DatosContenido): string[] {
  const nombres = new Map(pilaresActivos(c).map(p => [p.id, p.nombre]))
  return celdasMapa(c).filter(x => x.piezas.length === 0)
    .map(x => `Tu pilar «${nombres.get(x.pilar)}» no tiene nada para ${EMBUDO.find(e => e.id === x.embudo)!.nombre}.`)
}
// cada idea anotada en el mapa nace como pieza en Contenido (sin fecha, en Ideas sin fecha)
export function sumarIdeaAlMapa(c: DatosContenido, titulo: string, pilar: string, embudo: Embudo, limite: number): DatosContenido | null {
  const tt = titulo.trim().slice(0, 140)
  if (!tt || c.items.length >= limite) return null
  if (!pilaresActivos(c).some(p => p.id === pilar)) return null
  return { ...c, items: [...c.items, { id: nuevoId(), titulo: tt, fecha: null, formato: 'reel', estado: 'idea', pilar, embudo }] }
}

// estación 3: las "frases que diría" pasan a Ganchos (sin duplicar)
export function frasesAGanchos(c: DatosContenido, frases: string[]): { datos: DatosContenido; sumadas: number } {
  let datos = c, sumadas = 0
  for (const f of frases) { const n = agregarGancho(datos, f); if (n) { datos = n; sumadas++ } }
  return { datos, sumadas }
}

// estación 6: lo elegido se copia a Contenido para ordenar los selectores de la ficha
export function aplicarPreferidos(c: DatosContenido, d: DatosEstrategia): DatosContenido {
  const iguales = JSON.stringify(c.preferidos || {}) === JSON.stringify({ canales: d.canales, formatos: d.formatos })
  return iguales ? c : { ...c, preferidos: { canales: d.canales, formatos: d.formatos } }
}

// "Lo que toca esta semana" (lunes a domingo de la semana de hoy)
export function deEstaSemana(c: DatosContenido, hoy: string): PiezaContenido[] {
  if (!fechaValida(hoy)) return []
  const h = new Date(hoy + 'T12:00:00'), dia = (h.getDay() + 6) % 7
  const lunes = new Date(h); lunes.setDate(h.getDate() - dia)
  const dom = new Date(lunes); dom.setDate(lunes.getDate() + 6)
  const f = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  const a = f(lunes), b = f(dom)
  return c.items.filter(i => i.fecha && i.fecha >= a && i.fecha <= b).sort((x, y) => (x.fecha! + (x.hora || '')).localeCompare(y.fecha! + (y.hora || '')))
}

export function mensajeEstrategia(e: unknown): { texto: string; tipo: 'plan' | 'red' | 'grande' | 'falta' | 'otro' | 'lectura' } {
  const m = String((e as { message?: string; code?: string })?.message || e || '')
  const code = String((e as { code?: string })?.code || '')
  if (code === '42P01' || /luma_estrategia.*does not exist|relation .* does not exist/i.test(m)) return { texto: 'Falta preparar la base para la estrategia (SQL pendiente).', tipo: 'falta' }
  if (m.includes('estrategia_muy_grande')) return { texto: 'Tu estrategia llegó a su tamaño máximo. Acortá algunos textos.', tipo: 'grande' }
  if (/row-level security|permission|42501/i.test(m)) return { texto: 'La estrategia es de Premium. Lo que escribiste queda guardado y vuelve con Premium.', tipo: 'plan' }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { texto: 'Sin conexión: se guarda cuando vuelva.', tipo: 'red' }
  return { texto: 'No se pudo guardar. Probá de nuevo.', tipo: 'otro' }
}

// ── "Tu estrategia en palabras" (cierre). Arma un texto corrido con lo que completó.
// QUÉ HACE: 1) una frase por tema (persona, punto de partida, pilares, metas, canales y ritmo); 2) si falta un dato, esa
// parte no aparece (nunca quedan "…" ni frases a medias); 3) devuelve párrafos listos para mostrar, copiar o imprimir.
// CÓMO SE ROMPE Y CÓMO SE EVITA: campos vacíos o con espacios → se saltean · textos con punto final o mayúscula → se
// acomodan para que la frase se lea bien · textos larguísimos → ya vienen con tope desde normalizarEstrategia · un solo
// pilar o un solo canal → singular ("1 tema", sin "y") · nada completado → lista vacía y la pantalla muestra un aviso.
const limpio = (x: string) => x.trim().replace(/\s+/g, ' ').replace(/[.;,\s]+$/, '')
// primera letra en minúscula para seguir la frase, salvo nombres propios de redes (Instagram, WhatsApp…) o siglas (IG, DM)
const PROPIOS = new Set(CANALES.map(c => c.nombre.toLowerCase()).concat(['ig', 'dm', 'google', 'spotify', 'telegram', 'pinterest']))
const minus = (x: string) => {
  if (!x) return x
  const w = x.split(/[\s,.;:]/)[0]
  if (PROPIOS.has(w.toLowerCase()) || (w.length > 1 && w === w.toUpperCase())) return x
  return x.charAt(0).toLowerCase() + x.slice(1)
}
export function enLista(xs: string[]): string {
  const l = xs.map(limpio).filter(Boolean)
  return l.length <= 1 ? (l[0] || '') : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`
}
export function textoEstrategia(d: DatosEstrategia, c: DatosContenido): string[] {
  const p = d.persona, out: string[] = []
  // 1) a quién le habla
  const nombre = limpio(p.nombre), edad = limpio(p.edad), sit = limpio(p.situacion), desea = limpio(p.deseos)
  if (nombre || sit || desea) {
    let f = `Tu estrategia es hablarle a ${nombre || 'tu persona ideal'}`
    if (edad) f += `, ${minus(edad)}`
    if (sit) f += `, que ${minus(sit)}`
    if (desea) f += `${sit ? ' y' : ', que'} quiere ${minus(desea)}`
    out.push(f + '.')
  }
  const duele = limpio(p.dolores), frena = limpio(p.objeciones), busca = limpio(p.dondeBusca)
  const extra: string[] = []
  if (duele) extra.push(`Lo que le duele o le preocupa: ${minus(duele)}.`)
  if (frena) extra.push(`Lo que la frena para reservar: ${minus(frena)}.`)
  if (busca) extra.push(`Dónde busca respuestas: ${minus(busca)}.`)
  if (extra.length) out.push(extra.join(' '))
  // 2) punto de partida
  const fo = limpio(d.dafo.fortalezas), de = limpio(d.dafo.debilidades), op = limpio(d.dafo.oportunidades), am = limpio(d.dafo.amenazas)
  const dafo: string[] = []
  if (fo) dafo.push(`Partís de lo que te hace única: ${minus(fo)}.`)
  if (de) dafo.push(`Lo que hoy te frena: ${minus(de)}.`)
  if (op) dafo.push(`Afuera te ayuda que ${minus(op)}.`)
  if (am) dafo.push(`Tené en cuenta que ${minus(am)}.`)
  if (dafo.length) out.push(dafo.join(' '))
  // 3) pilares
  const pil = pilaresActivos(c).map(x => limpio(x.nombre)).filter(Boolean)
  if (pil.length) out.push(`Vas a hablar de ${pil.length === 1 ? '1 tema' : `${pil.length} temas`}: ${enLista(pil)}.`)
  // 4) metas (la misma frase de la estación 2, sin el "Quiero")
  const metas = EMBUDO.map(e => fraseObjetivo(d.objetivos[e.id])).filter(Boolean)
    .map(f => minus(f.replace(/^Quiero\s+/, '').replace(/\s*Lo mido con:.*$/, '').replace(/\.$/, '')))
  if (metas.length) out.push(`${metas.length === 1 ? 'Tu meta' : 'Tus metas'}: ${enLista(metas)}.`)
  // 5) canales y ritmo
  const can = d.canales.map(k => CANALES.find(x => x.id === k)?.nombre || '').filter(Boolean)
  const r = d.ritmo, rep = EMBUDO.filter(e => r.reparto[e.id] > 0).map(e => `${r.reparto[e.id]} para ${e.nombre.toLowerCase()}`)
  if (can.length || r.porSemana) {
    let f = can.length ? `Publicás en ${enLista(can)}` : 'Publicás'
    if (r.porSemana) f += `, ${r.porSemana === 1 ? '1 pieza' : `${r.porSemana} piezas`} por semana`
    if (rep.length && r.porSemana) f += `: ${enLista(rep)}`
    out.push(f + '.')
  }
  return out
}
