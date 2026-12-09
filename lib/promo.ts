// Promos de planes de Luma · lógica pura (sin base, sin red, sin leer la hora sola): la usan el servidor,
// las pantallas y los tests. Lo que decide si alguien PAGA menos vive en lib/promoServidor.ts (solo servidor).
//
// QUÉ DEBE HACER
// - Decir si una promo está vigente en un instante dado (la hora la pone el servidor, nunca el celu).
// - Calcular el monto con descuento (redondeado a pesos enteros) y el texto "después $X por mes".
// - Partir el tiempo que falta en días / horas / minutos / segundos para el reloj.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - Fechas vacías, inválidas o invertidas → la promo NO está vigente (ante la duda, precio normal).
// - Descuento raro (0, negativo, 100 o más, NaN) → no hay descuento: nunca un plan gratis o negativo por error.
// - Plan que no está en la promo → precio normal.
// - Reloj del aparato adelantado o atrasado → el reloj usa la hora del servidor (desfase) que manda /api/promo.
// - Cruce de medianoche / zona horaria → todas las fechas son instantes absolutos (ISO con -03:00 en la base).
// - Tiempo restante negativo → 0 (el reloj se apaga, nunca muestra números negativos).

export type Promo = {
  id: string
  clave: string
  nombre: string
  descuento: number // porcentaje (50 = mitad)
  planes: string[]
  desde: string // ISO
  hasta: string // ISO (inclusive)
  activa: boolean
  solo_nunca_pago: boolean
  solo_primer_cobro: boolean
  codigo: string | null
}

const ms = (iso: unknown) => {
  const t = typeof iso === 'string' && iso ? Date.parse(iso) : NaN
  return Number.isFinite(t) ? t : NaN
}

/** ¿La promo existe, está prendida y estamos dentro de sus fechas? (fin inclusive) */
export function promoVigente(p: Pick<Promo, 'activa' | 'desde' | 'hasta' | 'descuento'> | null | undefined, ahoraMs: number): boolean {
  if (!p || !p.activa || !Number.isFinite(ahoraMs)) return false
  const d = ms(p.desde), h = ms(p.hasta)
  if (!Number.isFinite(d) || !Number.isFinite(h) || h < d) return false
  if (!descuentoValido(p.descuento)) return false
  return ahoraMs >= d && ahoraMs <= h
}

export const descuentoValido = (pct: unknown) => typeof pct === 'number' && Number.isFinite(pct) && pct > 0 && pct < 100

/** Precio con descuento en pesos enteros. Con descuento inválido devuelve el precio normal. */
export function montoConDescuento(precioNormal: number, pct: number): number {
  if (!Number.isFinite(precioNormal) || precioNormal <= 0) return 0
  if (!descuentoValido(pct)) return Math.round(precioNormal)
  return Math.max(1, Math.round(precioNormal * (1 - pct / 100)))
}

/** ¿Esta promo aplica a este plan? */
export const promoAplicaAPlan = (p: Pick<Promo, 'planes'> | null | undefined, plan: string) =>
  !!p && Array.isArray(p.planes) && p.planes.includes(plan)

export const pesos = (n: number) => '$' + Math.round(Number(n) || 0).toLocaleString('es-AR')

/** Texto fijo de transparencia: "$14.000 el primer mes, después $28.000 por mes". */
export const textoPromo = (promo: number, normal: number) => `${pesos(promo)} el primer mes, después ${pesos(normal)} por mes`

/** Partes del reloj. Nunca negativas. */
export function partesReloj(restanteMs: number) {
  const r = Math.max(0, Math.floor((Number.isFinite(restanteMs) ? restanteMs : 0) / 1000))
  return { dias: Math.floor(r / 86400), horas: Math.floor((r % 86400) / 3600), minutos: Math.floor((r % 3600) / 60), segundos: r % 60, total: r }
}

/** Estados posibles de un uso de promo (ver luma_promos_usos en SQL-diciembre-2026.sql). */
export type EstadoUso = 'pendiente' | 'aplicada' | 'restaurada' | 'error' | 'descartada'

/**
 * ¿Un cobro aprobado se tiene que llevar de vuelta al precio normal?
 * - Si el monto cobrado es menor al normal (con $1 de tolerancia por redondeos), sí: el próximo cobro tiene que ser completo.
 * - Si ya cobró el precio normal, no hay nada que corregir.
 */
export const cobroPorDebajo = (montoCobrado: number, montoNormal: number) =>
  Number.isFinite(montoCobrado) && Number.isFinite(montoNormal) && montoNormal > 0 && montoCobrado > 0 && montoCobrado < montoNormal - 1
