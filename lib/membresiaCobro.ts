// Membresías · reglas del cobro que no dependen de la base ni de Mercado Pago (se pueden testear solas).
// Las usa lib/membresiaCobrosServidor.ts. Todo lo que es plata y fechas se decide con estas funciones, en el servidor.
//
// QUÉ HACE: 1) precioDelPlan: cuánto se cobra hoy por mes o por año (oferta incluida, solo si está vigente);
// 2) mesesDelCobro: cuántos meses de acceso da cada cobro, según lo que Mercado Pago cobra de verdad (no lo que dice la pantalla);
// 3) extender / descontar: la fecha "pagado hasta" sube con cada cobro y baja con una devolución;
// 4) estadoSegunMP: traduce el estado de Mercado Pago al de Luma; 5) resumenMiembra: lo que ve la miembra.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 plan anual sin precio anual → precio 0 → no se crea nada (el servidor responde "elegí otro plan").
//  2 oferta vencida o más cara que el precio normal → se ignora (ofertaVigente).  3 precio con decimales raros → se redondea a centavos.
//  4 Mercado Pago dice frecuencia rara (días, 0, 99) → se toma 1 mes o 12 meses, nunca "para siempre".
//  5 cobro que entra antes de que venza → se suma desde la fecha que ya tenía (no pierde días).
//  6 cobro que entra estando vencida → se cuenta desde hoy (no se cobra por días que no tuvo).
//  7 cobro que entra en los días de gracia → se cuenta desde lo pagado, la gracia no se regala como días pagos.
//  8 31 de enero + 1 mes → 28/29 de febrero (sumarMeses).  9 devolución de un cobro → se resta ese período.
// 10 fechas inválidas o null → se tratan como "sin acceso", nunca como acceso.  11 estado desconocido de Mercado Pago → se deja el que estaba.
import { preciosHoy, type Membresia, type Oferta } from './membresia.ts'

export type Plan = 'mensual' | 'anual'
export const DIAS_GRACIA_MEMBRESIA = 5
export const ESTADOS_VIVOS_MEMBRESIA = ['creando', 'pendiente', 'esperando_cobro', 'activa', 'con_problemas', 'rechazada']

export const esPlan = (v: unknown): v is Plan => v === 'mensual' || v === 'anual'

// cuánto se cobra hoy (0 = ese plan no existe)
export function precioDelPlan(m: Pick<Membresia, 'precio_mensual' | 'precio_anual'>, oferta: Oferta | null, plan: Plan, ahora = Date.now()): number {
  const p = preciosHoy(m, oferta, ahora)
  const n = plan === 'anual' ? Number(p.anual) || 0 : Number(p.mensual) || 0
  return n > 0 && Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}

// cuántos meses de acceso da cada cobro de esta suscripción, según Mercado Pago
export function mesesDelCobro(autoRecurring: { frequency?: unknown; frequency_type?: unknown } | null | undefined, planGuardado: Plan): 1 | 12 {
  const f = Number(autoRecurring?.frequency)
  if (autoRecurring?.frequency_type === 'months' && f === 12) return 12
  if (autoRecurring?.frequency_type === 'months' && f === 1) return 1
  return planGuardado === 'anual' ? 12 : 1
}

export function sumarMeses(fecha: Date, meses: number) {
  const d = new Date(fecha)
  const dia = d.getDate()
  d.setMonth(d.getMonth() + meses)
  if (d.getDate() < dia) d.setDate(0) // 31 de enero + 1 mes = fin de febrero, no 3 de marzo
  return d
}

const fecha = (v: string | Date | null | undefined): Date | null => {
  if (!v) return null
  const d = v instanceof Date ? v : new Date(v)
  return Number.isFinite(d.getTime()) ? d : null
}

// la fecha pagada, sin los días de gracia (si "hasta" es justo la fecha que dio la gracia)
export function pagadoHasta(hasta: string | Date | null | undefined, graciaUsadaPara: string | null | undefined): Date | null {
  const h = fecha(hasta)
  if (!h) return null
  const g = fecha(graciaUsadaPara)
  return g && g.getTime() === h.getTime() ? new Date(h.getTime() - DIAS_GRACIA_MEMBRESIA * 86400000) : h
}

// un cobro aprobado: suma el período desde lo que tenía pagado (si no venció) o desde hoy
export function extender(hasta: Date | null, meses: number, ahora = Date.now()): Date {
  const base = hasta && hasta.getTime() > ahora ? hasta : new Date(ahora)
  return sumarMeses(base, meses)
}

// un cobro devuelto o desconocido en el banco: se resta ese período
export function descontar(hasta: Date | null, meses: number): Date | null {
  return hasta ? sumarMeses(hasta, -meses) : null
}

// estado de Luma a partir de lo que dice Mercado Pago
export function estadoSegunMP(actual: string | null, statusMP: unknown, ultimoCobro: string | null, huboAprobados: boolean): string | null {
  if (statusMP === 'cancelled') return 'cancelada'
  if (statusMP === 'pending') return 'pendiente'
  if (statusMP === 'paused') return 'con_problemas'
  if (statusMP === 'authorized') {
    if (ultimoCobro === 'rejected') return huboAprobados ? 'con_problemas' : 'rechazada'
    return huboAprobados ? 'activa' : 'esperando_cobro'
  }
  return actual
}

export const tieneAccesoMembresia = (hasta: string | null | undefined, ahora = Date.now()) => {
  const h = fecha(hasta)
  return !!h && h.getTime() > ahora
}

// días gratis al volver a unirse: los que ya tiene pagados (así nunca se cobra dos veces el mismo período)
export function diasYaPagados(hasta: string | null | undefined, ahora = Date.now()): number {
  const h = fecha(hasta)
  if (!h || h.getTime() <= ahora) return 0
  return Math.min(365, Math.ceil((h.getTime() - ahora) / 86400000))
}

export type ResumenMiembra = {
  estado: string | null; plan: Plan; acceso: boolean; acceso_hasta: string | null; proximo_cobro: string | null
  link: string | null; monto: number | null; moneda: string | null
}
export function resumenMiembra(s: { estado: string | null; plan: string; acceso_hasta: string | null; proximo_cobro: string | null; link: string | null; monto: number | string | null; moneda: string | null }, ahora = Date.now()): ResumenMiembra {
  return {
    estado: s.estado, plan: s.plan === 'anual' ? 'anual' : 'mensual', acceso: tieneAccesoMembresia(s.acceso_hasta, ahora),
    acceso_hasta: s.acceso_hasta, proximo_cobro: s.proximo_cobro, link: s.estado === 'pendiente' ? s.link : null,
    monto: s.monto == null ? null : Number(s.monto), moneda: s.moneda,
  }
}
