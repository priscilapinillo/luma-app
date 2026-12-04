// Wrapped Brujil · textos de cada tarjeta (es-AR, con "vos").
//
// QUÉ DEBE HACER
// Con el resumen ya calculado, devolver para cada tarjeta: una bajada (eyebrow), el número grande (si hay),
// la etiqueta y la frase, eligiendo la variante según el rango (mucho / poco / nada).
//
// REGLA DE ORO: ninguna frase puede sugerir que algo falta o que es poco. Lo "poco" se celebra como estilo
// y lo "nada" también (en "nada" NO se muestra un cero: se muestra un símbolo). Hay un test que revisa
// todas las combinaciones buscando palabras prohibidas (apenas, falta, todavía, aún, mejorar…).
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - Números enormes: se formatean con separador de miles (es-AR) y la UI achica la letra según los dígitos.
// - Singular / plural ("1 pizarra", "1 persona"): cada frase lo resuelve con `plural()`.
// - Nombres de servicios larguísimos: vienen recortados del motor (80) y la UI corta en 2 renglones.
// - Valores raros (NaN, negativos): todo pasa por `num()` del motor.
// - Determinismo: una sola variante por rango → el mismo resumen da siempre el mismo texto.
import { ARQUETIPOS, ENERGIAS, type PlantillaId } from './config.ts'
import { nombreMes, num, type Resumen } from './motor.ts'

export const fmt = (n: number) => Math.round(num(n)).toLocaleString('es-AR')
const SIN_CORTE = ' ' // espacio que no se corta: "$ 440.000" nunca queda partido en dos renglones
const pesos = (n: number) => `$${SIN_CORTE}${fmt(n)}`
const plural = (n: number, uno: string, varios: string) => (Math.round(n) === 1 ? uno : varios)

/** 18.000 min → "12 días y medio". Menos de un día → horas. Menos de una hora → minutos. */
export function duracionAmigable(minutos: number): string {
  const m = num(minutos)
  const dias = m / 1440
  if (dias >= 1) {
    const entero = Math.floor(dias)
    const resto = dias - entero
    if (resto >= 0.75) return `${fmt(entero + 1)} días`
    if (resto >= 0.25) return entero === 1 ? 'un día y medio' : `${fmt(entero)} días y medio`
    return entero === 1 ? 'un día entero' : `${fmt(entero)} días`
  }
  const horas = Math.round(m / 60)
  if (m >= 60) return horas === 1 ? 'una hora' : `${horas} horas`
  const mins = Math.max(1, Math.round(m))
  return `${mins} ${plural(mins, 'minuto', 'minutos')}`
}

export const DIAS_PLURAL = ['Los lunes', 'Los martes', 'Los miércoles', 'Los jueves', 'Los viernes', 'Los sábados', 'Los domingos']
export const NOMBRE_PLANTILLA: Record<PlantillaId, string> = { luna: 'Luna', violeta: 'Violeta', tierra: 'Tierra', verde: 'Verde', aura: 'Aura', rosa: 'Rosa' }

export type IdTarjeta = 'portada' | 'minutos' | 'personas' | 'servicios' | 'horaBruja' | 'finanzas' | 'cursos' | 'ideas' | 'pizarras' | 'guiones' | 'calendario' | 'color' | 'arquetipo' | 'final'
export type ContenidoTarjeta = {
  id: IdTarjeta
  eyebrow: string
  /** número grande. Si no hay (rango "nada"), la tarjeta muestra un símbolo dibujado en su lugar. */
  numero?: string
  etiqueta: string
  frase: string
  /** texto chico extra (opcional) */
  detalle?: string
  /** lista (top servicios) */
  lista?: { nombre: string; detalle: string }[]
  /** tarjeta privada (finanzas): se marca "Solo vos ves esto" y NUNCA entra en lo que se comparte */
  privada?: boolean
}

export function textosTarjetas(r: Resumen): ContenidoTarjeta[] {
  const m = r.metricas, b = r.bandas
  const anio = String(r.anio)
  const t: ContenidoTarjeta[] = []

  t.push({
    id: 'portada', eyebrow: `Wrapped Brujil ${anio}`,
    etiqueta: r.nombre ? `${r.nombre}, tu año tuvo magia` : 'Tu año tuvo magia',
    frase: 'Juntamos todo lo que hiciste en Luma y lo leímos como una tirada. Deslizá para ver qué dicen las cartas.',
  })

  t.push(b.minutos === 'nada'
    ? { id: 'minutos', eyebrow: 'Tiempo con las cartas', etiqueta: 'Un año de siembra', frase: 'Tu energía estuvo en otros rituales. Lo que se siembra en silencio florece con fuerza.' }
    : {
      id: 'minutos', eyebrow: 'Tiempo con las cartas', numero: fmt(m.minutos), etiqueta: plural(m.minutos, 'minuto trabajado', 'minutos trabajados'),
      frase: b.minutos === 'mucho'
        ? `Son ${duracionAmigable(m.minutos)} con las cartas en la mano.`
        : `Son ${duracionAmigable(m.minutos)} de presencia total. Cada minuto, elegido.`,
    })

  t.push(b.personas === 'nada'
    ? { id: 'personas', eyebrow: 'Tu círculo', etiqueta: 'Tu espacio, tu ritmo', frase: 'Este año tu magia se cocinó a fuego lento, y eso también es trabajo sagrado.' }
    : {
      id: 'personas', eyebrow: 'Tu círculo', numero: fmt(m.personas), etiqueta: plural(m.personas, 'persona acompañada', 'personas acompañadas'),
      frase: b.personas === 'mucho'
        ? 'Una comunidad entera que confió en tu luz.'
        : 'Vínculos de verdad, uno por uno. Así se construye la confianza.',
    })

  t.push(b.servicios === 'nada'
    ? { id: 'servicios', eyebrow: 'Tus servicios estrella', etiqueta: 'Tu servicio estrella es tu intuición', frase: 'Más allá de cualquier menú, te eligen a vos.' }
    : {
      id: 'servicios', eyebrow: 'Tus servicios estrella',
      etiqueta: b.servicios === 'mucho' ? 'Tus tres clásicos' : plural(m.topServicios.length, 'Tu clásico', 'Tus clásicos'),
      frase: b.servicios === 'mucho' ? 'Los que más pidieron este año. Un podio con tu firma.' : 'Pocos y certeros. Sabés exactamente qué ofrecer.',
      lista: m.topServicios.map(s => ({ nombre: s.nombre, detalle: `${fmt(s.cantidad)} ${plural(s.cantidad, 'sesión', 'sesiones')}` })),
    })

  t.push(m.horaBruja
    ? {
      id: 'horaBruja', eyebrow: 'Tu hora bruja', numero: `${m.horaBruja.hora} h`,
      etiqueta: `${DIAS_PLURAL[m.horaBruja.dia]} a las ${m.horaBruja.hora}`,
      frase: 'Ahí sube la energía y ahí estás vos. Tu horario más pedido del año.',
    }
    : { id: 'horaBruja', eyebrow: 'Tu hora bruja', etiqueta: 'Cualquier hora es tu hora', frase: 'Tu magia no tiene horario: aparece justo cuando la llaman.' })

  // ── Finanzas: PRIVADA (no aparece en la tarjeta final ni en las imágenes) ──
  const f = m.finanzas
  const usd = f.usd > 0 ? `USD ${fmt(f.usd)}` : ''
  const detallesFin = [
    f.mejorMes ? `Tu mejor mes fue ${nombreMes(f.mejorMes.mes)}: ${pesos(f.mejorMes.monto)}` : '',
    f.cobradoCursos > 0 ? `${pesos(f.cobradoCursos)} llegaron por tus cursos` : '',
    usd && f.cobrado > 0 ? `Y además, ${usd}` : '',
  ].filter(Boolean).join('\n') // un dato por renglón (la tarjeta usa white-space: pre-line)
  t.push(b.finanzas === 'nada'
    ? {
      id: 'finanzas', eyebrow: 'Tu abundancia', privada: true, etiqueta: 'Tu valor no entra en un número',
      frase: 'Anotá tus cobros en Luma y el año que viene esta tarjeta brilla con tu abundancia.',
    }
    : {
      id: 'finanzas', eyebrow: 'Tu abundancia', privada: true,
      numero: f.cobrado > 0 ? pesos(f.cobrado) : usd,
      etiqueta: 'cobrados desde que usás Luma',
      frase: b.finanzas === 'mucho'
        ? 'Tu energía tiene valor, y estos números lo dicen fuerte.'
        : 'Cada cobro es tu trabajo reconocido. Así se construye la abundancia.',
      detalle: detallesFin || undefined,
    })

  // ── Cursos ──
  const c = m.cursos
  t.push(b.cursos === 'nada'
    ? { id: 'cursos', eyebrow: 'Tus cursos', etiqueta: 'Tu magia vive en el uno a uno', frase: 'Ahí brilla, sesión a sesión. Y cuando quieras enseñar lo que sabés, tus cursos te esperan en Luma.' }
    : c.alumnas > 0
      ? {
        id: 'cursos', eyebrow: 'Tus cursos', numero: fmt(c.alumnas), etiqueta: plural(c.alumnas, 'persona aprendió con vos', 'personas aprendieron con vos'),
        frase: b.cursos === 'mucho' ? 'Tu saber ya es escuela. Enseñar también es magia.' : 'Cada alumna se lleva un pedacito de tu luz.',
        detalle: `${fmt(c.creados)} ${plural(c.creados, 'curso creado', 'cursos creados')}`,
      }
      : {
        id: 'cursos', eyebrow: 'Tus cursos', numero: fmt(c.creados), etiqueta: plural(c.creados, 'curso creado', 'cursos creados'),
        frase: 'Tu saber ya tiene casa propia, lista para quien la necesite.',
      })

  t.push(b.ideas === 'nada'
    ? { id: 'ideas', eyebrow: 'Altar de ideas', etiqueta: 'Ideas libres y salvajes', frase: 'Tus ideas viven en tu cabeza, sin jaula. Salen cuando quieren salir.' }
    : {
      id: 'ideas', eyebrow: 'Altar de ideas', numero: fmt(m.ideas), etiqueta: plural(m.ideas, 'idea guardada', 'ideas guardadas'),
      frase: b.ideas === 'mucho' ? 'Un universo entero esperando su momento.' : 'Pocas ideas, pero elegidas con el corazón.',
    })

  t.push(b.pizarras === 'nada'
    ? { id: 'pizarras', eyebrow: 'Pizarras', etiqueta: 'Directo al grano', frase: 'Vas directo al grano. No necesitás pizarra para brillar.' }
    : {
      id: 'pizarras', eyebrow: 'Pizarras', numero: fmt(m.pizarras), etiqueta: plural(m.pizarras, 'pizarra armada', 'pizarras armadas'),
      frase: b.pizarras === 'mucho' ? 'Tu cerebro es una constelación.' : 'Un mapa claro de cómo pensás. Ni una línea de más.',
      detalle: m.conexiones > 0 ? `${fmt(m.conexiones)} ${plural(m.conexiones, 'pieza conectada', 'piezas y conexiones')} adentro` : undefined,
    })

  t.push(b.guiones === 'nada'
    ? { id: 'guiones', eyebrow: 'Guiones', etiqueta: 'Carisma puro', frase: 'Improvisás en cámara. Lo tuyo sale del alma, sin libreto.' }
    : {
      id: 'guiones', eyebrow: 'Guiones', numero: fmt(m.guiones), etiqueta: plural(m.guiones, 'guion escrito', 'guiones escritos'),
      frase: b.guiones === 'mucho' ? 'Spielberg te mira de reojo.' : 'Escritos con intención. Calidad de autora.',
    })

  t.push(b.calendario === 'nada'
    ? { id: 'calendario', eyebrow: 'Calendario de contenido', etiqueta: 'Magia auténtica', frase: 'Tu contenido sale cuando la inspiración llega. Tus redes respiran a tu ritmo.' }
    : b.calendario === 'mucho'
      ? {
        id: 'calendario', eyebrow: 'Calendario de contenido', numero: fmt(m.planificados), etiqueta: plural(m.planificados, 'contenido planificado', 'contenidos planificados'),
        frase: `Planificaste ${fmt(m.planificados)} ${plural(m.planificados, 'contenido', 'contenidos')} y ${fmt(m.publicados)} ya ${plural(m.publicados, 'salió', 'salieron')} al mundo.`,
        detalle: m.semanasActivas > 0 ? `${fmt(m.semanasActivas)} ${plural(m.semanasActivas, 'semana', 'semanas')} con contenido en agenda` : undefined,
      }
      : {
        id: 'calendario', eyebrow: 'Calendario de contenido', numero: fmt(m.planificados), etiqueta: plural(m.planificados, 'contenido en tu calendario', 'contenidos en tu calendario'),
        frase: m.publicados > 0
          ? `${fmt(m.publicados)} ya ${plural(m.publicados, 'salió', 'salieron')} al mundo. Tu contenido sale cuando la inspiración llega. Magia auténtica.`
          : 'Tu contenido sale cuando la inspiración llega. Magia auténtica.',
      })

  const dom = r.energia.dominante, sec = r.energia.secundaria
  t.push({
    id: 'color', eyebrow: 'Tu color', numero: NOMBRE_PLANTILLA[dom], etiqueta: ENERGIAS[dom].bruja,
    frase: ENERGIAS[dom].descripcion,
    detalle: sec ? `Con un toque de ${ENERGIAS[sec].bruja.toLowerCase()}` : undefined,
  })

  const a = ARQUETIPOS[r.arquetipo]
  t.push({ id: 'arquetipo', eyebrow: 'Tu arquetipo', numero: a.nombre, etiqueta: `de energía ${ENERGIAS[dom].adjetivo}`, frase: a.frase })

  t.push({ id: 'final', eyebrow: `Mi Wrapped brujil ${anio}`, numero: a.nombre, etiqueta: r.nombreFinal, frase: a.frase })
  return t
}

/** Para la imagen de compartir: el top servicio o un texto celebratorio si no hay. */
export const chipServicio = (r: Resumen) => r.metricas.topServicios[0]?.nombre || 'Intuición pura'
export const chipMinutos = (r: Resumen) => (r.metricas.minutos > 0 ? `${fmt(r.metricas.minutos)} min` : 'Año de siembra')

// ── "Lo que dice mi trabajo de mí": frases para la tarjeta final compartible ────────────────────
// No son estadísticas sueltas: cada dato se cuenta como algo lindo que hizo ("Escuchaste… con mucho amor").
// Se eligen hasta 3, en este orden de prioridad, solo con datos que existen (nunca un cero).
// NUNCA incluye finanzas: la plata de cada una es privada.
// Si no hay ninguno, se usan frases celebratorias sin números.
// Nombres de servicio largos: se recortan a 38 caracteres con "…" para que entren en la imagen.
const DIAS_MINUS = ['los lunes', 'los martes', 'los miércoles', 'los jueves', 'los viernes', 'los sábados', 'los domingos']
export const recorte = (s: string, max = 38) => (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s)

export function frasesTrabajo(r: Resumen, max = 3): string[] {
  const m = r.metricas
  const out: string[] = []
  if (m.minutos > 0) out.push(`Escuché ${fmt(m.minutos)} ${plural(m.minutos, 'minuto', 'minutos')} a mis clientas, con mucho amor.`)
  if (m.topServicios[0]) out.push(`Ofrecí magia con mi servicio estrella: «${recorte(m.topServicios[0].nombre)}».`)
  if (m.cursos.alumnas > 0) out.push(`${fmt(m.cursos.alumnas)} ${plural(m.cursos.alumnas, 'persona aprendió', 'personas aprendieron')} con mis cursos.`)
  if (m.personas > 0) out.push(m.personas === 1 ? 'Una persona confió en mi luz y la acompañé de corazón.' : `${fmt(m.personas)} personas confiaron en mi luz.`)
  if (m.publicados > 0) out.push(`${fmt(m.publicados)} ${plural(m.publicados, 'contenido salió', 'contenidos salieron')} al mundo con mi firma.`)
  if (m.horaBruja) out.push(`Mi hora bruja: ${DIAS_MINUS[m.horaBruja.dia]} a las ${m.horaBruja.hora}.`)
  if (m.ideas > 0) out.push(`${fmt(m.ideas)} ${plural(m.ideas, 'idea espera', 'ideas esperan')} su momento en mi altar.`)
  const respaldo = ['Mi magia se cocinó a fuego lento este año.', 'Lo que siembro en silencio florece con fuerza.', 'Mi intuición fue mi mejor herramienta.']
  for (const f of respaldo) if (out.length < 2) out.push(f)
  return out.slice(0, max)
}

/** Título de la tarjeta compartible: en primera persona, para que se lea como "mirá lo que dice de mí mi trabajo". */
export const TITULO_COMPARTIR = 'Lo que dice mi trabajo de mí'
