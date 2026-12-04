// Wrapped Brujil · configuración editable (fechas, pesos, umbrales y energías de cada plantilla).
// Este archivo NO importa nada a propósito: así lo pueden leer el navegador, el servidor y los tests de Node.
//
// QUÉ DEBE HACER
// 1. Decir cuándo existe el Wrapped (ventana) leyendo las variables de entorno, sin fechas escritas a mano.
// 2. Guardar los números que definen "mucho" / "poco" y cómo pesa cada dato en el arquetipo.
// 3. Guardar la personalidad ("energía") de cada una de las 6 plantillas de Luma, para cambiarla sin tocar código.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA (lo que aplica a una config)
// - Variable de entorno vacía, mal escrita o con fin antes del inicio → la ventana se considera cerrada (nunca rompe).
// - Ventana de menos de 7 días → se considera inválida y el Wrapped no aparece (regla del pedido).
// - Pesos que no suman 1 → el motor divide por la suma real, así nunca da más de 1 ni NaN.
// - Plantilla desconocida o borrada → se usa la energía de Luna (la que Luma usa por defecto).
// - Zona horaria: las fechas se leen como días de Argentina (UTC-3, sin horario de verano), igual que el resto de Luma.

/** Ventana del Wrapped. Formato AAAA-MM-DD, en hora de Argentina. El fin es inclusivo (hasta las 23:59:59). */
export const VENTANA_ENV = {
  inicio: process.env.NEXT_PUBLIC_WRAPPED_START || '',
  fin: process.env.NEXT_PUBLIC_WRAPPED_END || '',
}
/** Año que resume el Wrapped. Si no está, se usa el año de la fecha de inicio. */
export const ANIO_ENV = process.env.NEXT_PUBLIC_WRAPPED_YEAR || process.env.WRAPPED_YEAR || ''

export const VENTANA_MINIMA_DIAS = 7
export const OFFSET_ARGENTINA_MIN = -180 // UTC-3

/** Con menos usuarias que esto, "mucho/poco" se mide con los umbrales absolutos de abajo (no con percentiles). */
export const MIN_USUARIAS_PARA_PERCENTILES = 30

// ── Métricas y normalización ────────────────────────────────────────────────────────────────────
// Cada métrica se lleva a un score de 0 a 1.
// - Con suficientes usuarias: percentil de la profesional dentro de todas (deciles calculados en la base).
// - Si no: score = log(1 + valor) / log(1 + referencia), tope 1. "referencia" = un valor que ya es "mucho".
//   Se usa logaritmo para que las primeras unidades pesen más que las últimas (pasar de 0 a 3 pizarras
//   dice más que pasar de 30 a 33), y para que un número enorme no aplaste al resto.
export type MetricaId =
  | 'minutos' | 'personas' | 'ideas' | 'pizarras' | 'conexiones'
  | 'guiones' | 'planificados' | 'publicados' | 'semanasActivas'

export const REFERENCIA_ABSOLUTA: Record<MetricaId, number> = {
  minutos: 15000,      // ~250 sesiones de una hora
  personas: 60,
  ideas: 60,           // piezas guardadas en Contenido + Banco de ideas
  pizarras: 6,
  conexiones: 80,      // piezas y flechas dentro de las pizarras libres
  guiones: 15,
  planificados: 60,
  publicados: 40,
  semanasActivas: 20,  // semanas del año con al menos un contenido en el calendario
}

/** A partir de este score una tarjeta usa el texto de "mucho". Debajo (y mayor a cero) usa "poco". Cero usa "nada". */
export const UMBRAL_MUCHO = 0.55

// ── Arquetipo: dos ejes ──────────────────────────────────────────────────────────────────────────
export const PESOS = {
  creatividad: { pizarras: 0.4, ideas: 0.35, conexiones: 0.25 },
  ejecucion: { publicados: 0.3, tasaPublicacion: 0.2, guiones: 0.2, semanasActivas: 0.3 },
}
/** Tasa de publicación suavizada: publicados / (planificados + K). Evita que 1 de 1 cuente como 100 %. */
export const SUAVIZADO_TASA = 3
export const UMBRAL_EJE_ALTO = 0.5
/** Con este score de creatividad o menos, y alta ejecución, el arquetipo es El Carro (además de "sin pizarras"). */
export const UMBRAL_CARRO_CREATIVIDAD = 0.25
/** Mínimo de sesiones para hablar de "hora bruja" (con menos, se usa la variante celebratoria sin horario). */
export const MIN_SESIONES_HORA_BRUJA = 3

// ── Finanzas y cursos ────────────────────────────────────────────────────────────────────────────
// La plata de cada una es privada: no se compara con otras usuarias. "Mucho" usa estos umbrales fijos (editables).
export const FINANZAS_MUCHO_ARS = 1_000_000
export const FINANZAS_MUCHO_USD = 500
export const CURSOS_MUCHAS_ALUMNAS = 20

export type ArquetipoId = 'emperatriz' | 'mago' | 'carro' | 'loco'
export const ARQUETIPOS: Record<ArquetipoId, { nombre: string; frase: string }> = {
  emperatriz: { nombre: 'La Emperatriz', frase: 'Ideas infinitas y un calendario que las hace realidad. Imparable.' },
  mago: { nombre: 'El Mago', frase: 'Tu cabeza es una galaxia de ideas. Vos creás, el universo ordena.' },
  carro: { nombre: 'El Carro', frase: 'Sabés lo que querés y lo hacés. Directa, clara y efectiva.' },
  loco: { nombre: 'El Loco', frase: 'Tu magia es la intuición. Fluís, y todo se acomoda.' },
}

// ── Energía de cada plantilla ────────────────────────────────────────────────────────────────────
// Rosa, Verde, Tierra y Luna (la "dark") vienen del pedido. Violeta y Aura son propuestas: editalas acá.
// "adjetivo" arma el nombre final: "El Mago de energía mística".
export type PlantillaId = 'luna' | 'violeta' | 'tierra' | 'verde' | 'aura' | 'rosa'
export const ENERGIAS: Record<PlantillaId, { bruja: string; adjetivo: string; descripcion: string }> = {
  luna: { bruja: 'Bruja oscura', adjetivo: 'mística', descripcion: 'Mística y misteriosa. La noche es tu aliada.' },
  violeta: { bruja: 'Bruja cósmica', adjetivo: 'cósmica', descripcion: 'Soñadora y serena. Leés las estrellas como un mapa.' },
  tierra: { bruja: 'Bruja de la tierra', adjetivo: 'ancestral', descripcion: 'Con raíces profundas. Conectás con la naturaleza y con lo que vino antes.' },
  verde: { bruja: 'Bruja verde', adjetivo: 'sanadora', descripcion: 'Conectada con la naturaleza y con todas las energías que te rodean.' },
  aura: { bruja: 'Bruja solar', adjetivo: 'solar', descripcion: 'Luminosa y alegre. Donde llegás, sale el sol.' },
  rosa: { bruja: 'Bruja romántica', adjetivo: 'romántica', descripcion: 'Suave y amorosa. Tu magia habla el idioma del corazón.' },
}
export const PLANTILLAS_IDS: PlantillaId[] = ['luna', 'violeta', 'tierra', 'verde', 'aura', 'rosa']

/** Cuánto pesa cada lugar donde se usa una plantilla para elegir la dominante. */
export const PESO_USO_PLANTILLA = { paginaReservas: 3, lumaLinks: 2 }
/** Si una plantilla que no es Luna se usa en modo oscuro, Luna (energía oscura) suma este peso como secundaria. */
export const PESO_MODO_OSCURO = 1
