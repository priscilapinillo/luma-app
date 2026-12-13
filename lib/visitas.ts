// Contador de visitas a la página principal de lumaapp.lat (solo esa: ni páginas de terapeutas, ni cursos, ni links).
// Funciones puras (sin base ni navegador) para poder testearlas: día en hora argentina, orígenes válidos, bots y el
// resumen que muestra el admin.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 visita a las 23:30 de Argentina → el servidor está en UTC: el día se calcula en America/Argentina/Buenos_Aires.
//  2 origen inventado o larguísimo → solo se aceptan los de ORIGENES; cualquier otro cuenta como 'otro'.
//  3 bots y vistas previas (Google, WhatsApp armando la tarjeta del link) → no se cuentan.
//  4 mes sin visitas o tabla vacía → todo en 0, sin dividir por cero (la comparación queda en null).
//  5 comparar un mes que va por el día 5 con un mes pasado completo → se compara contra los mismos días del mes pasado.
//  6 mes pasado más corto (31 de marzo vs febrero) → se corta en el último día que tuvo ese mes.
//  7 cambio de año (enero vs diciembre) → las fechas se arman con año y mes, no restando 1 al mes a mano.
//  8 filas repetidas o con números raros → se suman y los negativos o NaN cuentan 0.
export const ORIGENES = ['directo', 'google', 'instagram', 'tiktok', 'facebook', 'whatsapp', 'otro'] as const
export type Origen = (typeof ORIGENES)[number]
export const NOMBRE_ORIGEN: Record<Origen, string> = { directo: 'Directo', google: 'Google', instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', whatsapp: 'WhatsApp', otro: 'Otros sitios' }

export const normalizarOrigen = (v: unknown): Origen => (ORIGENES as readonly string[]).includes(String(v)) ? (v as Origen) : 'otro'

export const esBot = (ua: string) => !ua || /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp\/|telegrambot|headless|lighthouse|pingdom|curl|wget|python|axios|node-fetch/i.test(ua)

/** Día (YYYY-MM-DD) en hora de Argentina. */
export function diaArgentina(fecha = new Date()): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(fecha)
  const v = (t: string) => p.find(x => x.type === t)?.value || ''
  return `${v('year')}-${v('month')}-${v('day')}`
}

const clave = (a: number, m: number) => `${a}-${String(m + 1).padStart(2, '0')}` // m de 0 a 11
const diasDelMes = (a: number, m: number) => new Date(Date.UTC(a, m + 1, 0)).getUTCDate()

export type FilaVisita = { dia: string; origen: string; visitas: number }
export type ResumenVisitas = {
  hoy: number; mes: number; mesPasado: number; mesPasadoMismosDias: number; cambio: number | null
  porDia: { dia: string; visitas: number }[]; porOrigen: { origen: Origen; nombre: string; visitas: number }[]
  porMes: { mes: string; visitas: number }[]
}

/** Resume las filas (dia, origen, visitas) para el panel. `hoy` = 'YYYY-MM-DD' en hora argentina. */
export function resumirVisitas(filas: FilaVisita[], hoy: string): ResumenVisitas {
  const [a, m1, d] = hoy.split('-').map(Number)
  const m = m1 - 1
  const pa = m === 0 ? a - 1 : a, pm = m === 0 ? 11 : m - 1
  const esteMes = clave(a, m), mesPas = clave(pa, pm)
  const topePasado = Math.min(d, diasDelMes(pa, pm))
  const porDiaMap = new Map<string, number>(), porOrigenMap = new Map<Origen, number>(), porMesMap = new Map<string, number>()
  let hoyN = 0, mes = 0, mesPasado = 0, mismos = 0
  for (const f of filas) {
    const n = Number(f.visitas)
    const v = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
    if (!v || typeof f.dia !== 'string') continue
    const k = f.dia.slice(0, 7)
    porMesMap.set(k, (porMesMap.get(k) || 0) + v)
    if (f.dia === hoy) hoyN += v
    if (k === esteMes) {
      mes += v
      porDiaMap.set(f.dia, (porDiaMap.get(f.dia) || 0) + v)
      const o = normalizarOrigen(f.origen)
      porOrigenMap.set(o, (porOrigenMap.get(o) || 0) + v)
    } else if (k === mesPas) {
      mesPasado += v
      if (Number(f.dia.slice(8, 10)) <= topePasado) mismos += v
    }
  }
  // todos los días del mes hasta hoy, con 0 donde no hubo visitas (así el gráfico no salta días)
  const porDia = Array.from({ length: d }, (_, i) => { const dia = `${esteMes}-${String(i + 1).padStart(2, '0')}`; return { dia, visitas: porDiaMap.get(dia) || 0 } })
  const porOrigen = ORIGENES.map(o => ({ origen: o, nombre: NOMBRE_ORIGEN[o], visitas: porOrigenMap.get(o) || 0 })).filter(x => x.visitas > 0).sort((x, y) => y.visitas - x.visitas)
  // últimos 12 meses, del más nuevo al más viejo
  const porMes = Array.from({ length: 12 }, (_, i) => { const t = new Date(Date.UTC(a, m - i, 1)); const k = clave(t.getUTCFullYear(), t.getUTCMonth()); return { mes: k, visitas: porMesMap.get(k) || 0 } })
  const cambio = mismos > 0 ? Math.round((mes - mismos) / mismos * 100) : null
  return { hoy: hoyN, mes, mesPasado, mesPasadoMismosDias: mismos, cambio, porDia, porOrigen, porMes }
}
