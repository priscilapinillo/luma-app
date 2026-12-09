// Tests de la promo de planes (lógica pura). Correr con: npm run test:promo
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { promoVigente, montoConDescuento, partesReloj, cobroPorDebajo, textoPromo, promoAplicaAPlan, descuentoValido } from './promo.ts'

const DIC = { activa: true, descuento: 50, desde: '2026-12-01T00:00:00-03:00', hasta: '2026-12-31T23:59:59-03:00' }
const AR = s => Date.parse(s + '-03:00')

test('vigencia: del 1/12 00:00 al 31/12 23:59:59 de Argentina, inclusive', () => {
  assert.equal(promoVigente(DIC, AR('2026-11-30T23:59:59')), false)
  assert.equal(promoVigente(DIC, AR('2026-12-01T00:00:00')), true)
  assert.equal(promoVigente(DIC, AR('2026-12-31T23:59:59')), true)
  assert.equal(promoVigente(DIC, AR('2027-01-01T00:00:00')), false)
  // 23:30 del 31/12 en Argentina ya es 1/1 en UTC: sigue vigente
  assert.equal(promoVigente(DIC, Date.parse('2027-01-01T02:30:00Z')), true)
})
test('vigencia: pausada, fechas rotas o invertidas, descuento inválido → no vigente', () => {
  const dentro = AR('2026-12-10T12:00:00')
  assert.equal(promoVigente({ ...DIC, activa: false }, dentro), false)
  assert.equal(promoVigente({ ...DIC, desde: '' }, dentro), false)
  assert.equal(promoVigente({ ...DIC, hasta: 'cualquier cosa' }, dentro), false)
  assert.equal(promoVigente({ ...DIC, desde: DIC.hasta, hasta: DIC.desde }, dentro), false)
  assert.equal(promoVigente({ ...DIC, descuento: 0 }, dentro), false)
  assert.equal(promoVigente({ ...DIC, descuento: 100 }, dentro), false)
  assert.equal(promoVigente(null, dentro), false)
  assert.equal(promoVigente(DIC, NaN), false)
})
test('montos: mitad de precio, en pesos enteros, nunca gratis ni negativo', () => {
  assert.equal(montoConDescuento(9900, 50), 4950)
  assert.equal(montoConDescuento(28000, 50), 14000)
  assert.equal(montoConDescuento(9900, 33), 6633)
  assert.equal(montoConDescuento(9900, 0), 9900)
  assert.equal(montoConDescuento(9900, 100), 9900)
  assert.equal(montoConDescuento(9900, NaN), 9900)
  assert.equal(montoConDescuento(0, 50), 0)
  assert.equal(montoConDescuento(-5, 50), 0)
  assert.equal(descuentoValido('50'), false)
})
test('transparencia: texto fijo antes de pagar', () => {
  assert.equal(textoPromo(14000, 28000), '$14.000 el primer mes, después $28.000 por mes')
  assert.equal(textoPromo(4950, 9900), '$4.950 el primer mes, después $9.900 por mes')
})
test('planes de la promo', () => {
  assert.equal(promoAplicaAPlan({ planes: ['basico', 'premium'] }, 'premium'), true)
  assert.equal(promoAplicaAPlan({ planes: ['premium'] }, 'basico'), false)
  assert.equal(promoAplicaAPlan(null, 'basico'), false)
})
test('reloj: partes correctas y nunca negativas', () => {
  assert.deepEqual(partesReloj(((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000), { dias: 2, horas: 3, minutos: 4, segundos: 5, total: 183845 })
  assert.deepEqual(partesReloj(-5000), { dias: 0, horas: 0, minutos: 0, segundos: 0, total: 0 })
  assert.equal(partesReloj(NaN).total, 0)
})
test('cobro por debajo del precio (para volver al precio normal)', () => {
  assert.equal(cobroPorDebajo(14000, 28000), true)
  assert.equal(cobroPorDebajo(28000, 28000), false)
  assert.equal(cobroPorDebajo(27999.5, 28000), false) // tolerancia de $1 por redondeos
  assert.equal(cobroPorDebajo(0, 28000), false)
  assert.equal(cobroPorDebajo(NaN, 28000), false)
})
