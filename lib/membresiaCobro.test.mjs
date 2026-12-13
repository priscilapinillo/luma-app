// Tests de las reglas de cobro de la membresía (plata y fechas). Correr: npm run test:membresia
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { precioDelPlan, mesesDelCobro, extender, descontar, pagadoHasta, estadoSegunMP, diasYaPagados, tieneAccesoMembresia, resumenMiembra, sumarMeses, DIAS_GRACIA_MEMBRESIA } from './membresiaCobro.ts'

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
