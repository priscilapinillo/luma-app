// Tests de las reglas de cobro de la membresía (plata y fechas). Correr: npm run test:membresia
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { precioDelPlan, mesesDelCobro, extender, descontar, pagadoHasta, estadoSegunMP, diasYaPagados, tieneAccesoMembresia, resumenMiembra, sumarMeses, DIAS_GRACIA_MEMBRESIA, leerMontoManual, precioUsdDelPlan, hastaConPagoManual, esMetodoManual, sinCobroAutomatico, refPagoUnico } from './membresiaCobro.ts'

const m = { precio_mensual: 10000, precio_anual: 100000 }
const AHORA = Date.parse('2026-12-13T12:00:00Z')
const DIA = 86400000

test('precio: normal, oferta vigente, oferta vencida, plan inexistente', () => {
  assert.equal(precioDelPlan(m, null, 'mensual', AHORA), 10000)
  assert.equal(precioDelPlan(m, null, 'anual', AHORA), 100000)
  const of = { mensual: 8000, anual: null, hasta: new Date(AHORA + DIA).toISOString() }
  assert.equal(precioDelPlan(m, of, 'mensual', AHORA), 8000)
  assert.equal(precioDelPlan(m, of, 'anual', AHORA), 100000, 'la oferta solo del mensual no toca el anual')
  assert.equal(precioDelPlan(m, of, 'mensual', AHORA + 2 * DIA), 10000, 'oferta vencida → precio normal')
  assert.equal(precioDelPlan(m, { mensual: 12000, anual: null, hasta: of.hasta }, 'mensual', AHORA), 10000, 'oferta más cara se ignora')
  assert.equal(precioDelPlan({ precio_mensual: 10000, precio_anual: null }, null, 'anual', AHORA), 0, 'sin anual → 0, no se crea nada')
  assert.equal(precioDelPlan({ precio_mensual: 0, precio_anual: null }, null, 'mensual', AHORA), 0)
})

test('meses por cobro: lo que cobra Mercado Pago manda, nunca "para siempre"', () => {
  assert.equal(mesesDelCobro({ frequency: 12, frequency_type: 'months' }, 'mensual'), 12)
  assert.equal(mesesDelCobro({ frequency: 1, frequency_type: 'months' }, 'anual'), 1)
  assert.equal(mesesDelCobro({ frequency: 30, frequency_type: 'days' }, 'mensual'), 1)
  assert.equal(mesesDelCobro(null, 'anual'), 12)
  assert.equal(mesesDelCobro({ frequency: 99, frequency_type: 'months' }, 'mensual'), 1)
})

test('extender: desde lo pagado si no venció, desde hoy si venció', () => {
  const vigente = new Date(AHORA + 10 * DIA)
  assert.equal(extender(vigente, 1, AHORA).getTime(), sumarMeses(vigente, 1).getTime(), 'no pierde los 10 días')
  const vencida = new Date(AHORA - 30 * DIA)
  assert.equal(extender(vencida, 1, AHORA).getTime(), sumarMeses(new Date(AHORA), 1).getTime(), 'no paga días que no tuvo')
  assert.equal(extender(null, 12, AHORA).getTime(), sumarMeses(new Date(AHORA), 12).getTime())
})

test('fin de mes: 31 de enero + 1 mes = fin de febrero', () => {
  const d = sumarMeses(new Date(2027, 0, 31, 12), 1)
  assert.equal(d.getMonth(), 1)
  assert.ok(d.getDate() === 28 || d.getDate() === 29)
})

test('gracia: no se regala como días pagos', () => {
  const pagado = new Date(AHORA - DIA)
  const conGracia = new Date(pagado.getTime() + DIAS_GRACIA_MEMBRESIA * DIA)
  assert.equal(pagadoHasta(conGracia, conGracia.toISOString()).getTime(), pagado.getTime())
  assert.equal(pagadoHasta(conGracia, null).getTime(), conGracia.getTime(), 'sin gracia usada, queda igual')
  assert.equal(pagadoHasta(null, null), null)
  assert.equal(pagadoHasta('basura', null), null)
})

test('devolución resta el período', () => {
  const h = new Date(AHORA + 20 * DIA)
  assert.equal(descontar(h, 1).getTime(), sumarMeses(h, -1).getTime())
  assert.equal(descontar(null, 1), null)
})

test('estado según Mercado Pago', () => {
  assert.equal(estadoSegunMP('pendiente', 'authorized', null, false), 'esperando_cobro')
  assert.equal(estadoSegunMP('esperando_cobro', 'authorized', 'approved', true), 'activa')
  assert.equal(estadoSegunMP('esperando_cobro', 'authorized', 'rejected', false), 'rechazada')
  assert.equal(estadoSegunMP('activa', 'authorized', 'rejected', true), 'con_problemas')
  assert.equal(estadoSegunMP('activa', 'paused', null, true), 'con_problemas')
  assert.equal(estadoSegunMP('activa', 'cancelled', null, true), 'cancelada')
  assert.equal(estadoSegunMP('activa', 'algo_raro', null, true), 'activa', 'desconocido → queda como estaba')
})

test('acceso y días ya pagados', () => {
  assert.equal(tieneAccesoMembresia(new Date(AHORA + DIA).toISOString(), AHORA), true)
  assert.equal(tieneAccesoMembresia(new Date(AHORA - 1).toISOString(), AHORA), false)
  assert.equal(tieneAccesoMembresia(null, AHORA), false)
  assert.equal(tieneAccesoMembresia('no-es-fecha', AHORA), false)
  assert.equal(diasYaPagados(new Date(AHORA + 2.5 * DIA).toISOString(), AHORA), 3)
  assert.equal(diasYaPagados(new Date(AHORA - DIA).toISOString(), AHORA), 0)
  assert.equal(diasYaPagados(new Date(AHORA + 900 * DIA).toISOString(), AHORA), 365, 'tope de Mercado Pago')
})

test('resumen: el link de pago solo si está pendiente', () => {
  const base = { estado: 'activa', plan: 'anual', acceso_hasta: new Date(AHORA + DIA).toISOString(), proximo_cobro: null, link: 'https://x', monto: '100', moneda: 'ARS' }
  const r = resumenMiembra(base, AHORA)
  assert.equal(r.link, null); assert.equal(r.acceso, true); assert.equal(r.plan, 'anual'); assert.equal(r.monto, 100)
  assert.equal(resumenMiembra({ ...base, estado: 'pendiente' }, AHORA).link, 'https://x')
})

// ── pagos a mano (transferencia, dólares, WhatsApp) ──
test('monto que escribe la terapeuta: pesos con puntos de miles, dólares con centavos, basura → null', () => {
  assert.equal(leerMontoManual('12.000', false), 12000)
  assert.equal(leerMontoManual('$ 12.000,50', false), 12000.5)
  assert.equal(leerMontoManual('40,50', true), 40.5)
  assert.equal(leerMontoManual('40.5', true), 40.5)
  assert.equal(leerMontoManual('0', false), 0) // 0 = dar acceso sin anotar plata (como en los cursos)
  assert.equal(leerMontoManual(15, true), 15)
  for (const malo of ['', 'abc', null, undefined, {}, -3, NaN, Infinity, '1.2.3,4,5', 1e12]) assert.equal(leerMontoManual(malo, false), null, String(malo))
})

test('precio en dólares por plan: sin precio o raro → 0 (no se ofrece)', () => {
  assert.equal(precioUsdDelPlan({ precio_usd_mensual: 15, precio_usd_anual: null }, 'mensual'), 15)
  assert.equal(precioUsdDelPlan({ precio_usd_mensual: 15, precio_usd_anual: null }, 'anual'), 0)
  assert.equal(precioUsdDelPlan({ precio_usd_mensual: 15.555, precio_usd_anual: 150 }, 'mensual'), 15.56)
  assert.equal(precioUsdDelPlan({ precio_usd_mensual: -1, precio_usd_anual: NaN }, 'mensual'), 0)
})

test('confirmar pago a mano: suma desde lo pagado (sin gracia), o desde hoy si ya venció; nunca pierde días', () => {
  const en10 = new Date(AHORA + 10 * DIA).toISOString()
  assert.equal(hastaConPagoManual(en10, null, 1, AHORA).getTime(), sumarMeses(new Date(en10), 1).getTime())
  const vencida = new Date(AHORA - 3 * DIA).toISOString()
  assert.equal(hastaConPagoManual(vencida, null, 1, AHORA).getTime(), sumarMeses(new Date(AHORA), 1).getTime())
  assert.equal(hastaConPagoManual(null, null, 12, AHORA).getTime(), sumarMeses(new Date(AHORA), 12).getTime())
  // estaba en días de gracia: se cuenta desde lo pagado, la gracia no se regala
  const pagado = AHORA - 2 * DIA, conGracia = new Date(pagado + DIAS_GRACIA_MEMBRESIA * DIA).toISOString()
  assert.equal(hastaConPagoManual(conGracia, conGracia, 1, AHORA).getTime(), sumarMeses(new Date(AHORA), 1).getTime())
})

test('método: solo transferencia, usd o whatsapp son "a mano"; cualquier otra cosa es Mercado Pago', () => {
  for (const x of ['transferencia', 'usd', 'whatsapp']) assert.equal(esMetodoManual(x), true)
  for (const x of ['mercadopago', '', null, undefined, 'USD', 'efectivo']) assert.equal(esMetodoManual(x), false)
  const base = { estado: 'por_confirmar', plan: 'mensual', acceso_hasta: null, proximo_cobro: null, link: 'https://x', monto: 100, moneda: 'ARS' }
  assert.equal(resumenMiembra({ ...base, metodo: 'usd' }, AHORA).metodo, 'usd')
  assert.equal(resumenMiembra({ ...base, metodo: 'raro' }, AHORA).metodo, 'mercadopago')
  assert.equal(resumenMiembra(base, AHORA).acceso, false) // avisar que pagó NUNCA da acceso
  assert.equal(resumenMiembra(base, AHORA).link, null)
})

test('pago único de Mercado Pago (dinero en cuenta): no es "a mano" pero tampoco tiene cobro automático', () => {
  assert.equal(esMetodoManual('mp_unico'), false) // no lo confirma la terapeuta: lo confirma Mercado Pago
  assert.equal(sinCobroAutomatico('mp_unico'), true) // no hay suscripción que cancelar en Mercado Pago
  for (const x of ['transferencia', 'usd', 'whatsapp']) assert.equal(sinCobroAutomatico(x), true)
  for (const x of ['mercadopago', '', null, undefined]) assert.equal(sinCobroAutomatico(x), false)
  const base = { estado: 'manual', plan: 'mensual', acceso_hasta: null, proximo_cobro: null, link: null, monto: 100, moneda: 'ARS' }
  assert.equal(resumenMiembra({ ...base, metodo: 'mp_unico' }, AHORA).metodo, 'mp_unico')
  // la referencia ata el pago a UNA fila y UN plan (un número de pago ajeno no sirve)
  const id = '11111111-2222-3333-4444-555555555555'
  assert.equal(refPagoUnico(id, 'anual'), `membresia-pago:${id}:anual`)
  assert.equal(refPagoUnico(id, 'mensual').startsWith(`membresia-pago:${id}:`), true)
})
