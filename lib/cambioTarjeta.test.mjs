// Tests de cambio de tarjeta del plan. Correr con: npm run test:tarjeta
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { puedeCambiarTarjeta, diasHastaPrimerCobro, idPlanDeVuelta, textoCambioTarjeta, MAX_DIAS_MP } from './cambioTarjeta.ts'

const DIA = 86400000
const ahora = Date.parse('2026-12-24T15:00:00Z')

test('solo con cobro automático andando', () => {
  assert.equal(puedeCambiarTarjeta({ tipo: 'pago', automatico: true }), true)
  assert.equal(puedeCambiarTarjeta({ tipo: 'prueba', automatico: true }), true)
  assert.equal(puedeCambiarTarjeta({ tipo: 'gracia', automatico: true }), true)
  assert.equal(puedeCambiarTarjeta({ tipo: 'pago', automatico: false }), false) // anual o pago único
  assert.equal(puedeCambiarTarjeta({ tipo: 'cancelado_vigente', automatico: false }), false)
  assert.equal(puedeCambiarTarjeta({ tipo: 'vencido', automatico: true }), false)
  assert.equal(puedeCambiarTarjeta(null), false)
})

test('el primer cobro nuevo nunca sale después del vencimiento', () => {
  // caso real: vence el 29/12 16:50, hoy 24/12 15:00 → 5 días y pico → 5 (sale el 29 a las 15:00, antes del vencimiento)
  const vence = Date.parse('2026-12-29T16:50:12Z')
  const d = diasHastaPrimerCobro(vence, ahora)
  assert.equal(d, 5)
  assert.ok(ahora + d * DIA <= vence)
  for (let h = 0; h < 24 * 40; h += 7) {
    const v = ahora + h * 3600000
    const x = diasHastaPrimerCobro(v, ahora)
    assert.ok(ahora + x * DIA <= v, `a ${h} h`)
  }
})

test('vence hoy o ya venció: se cobra en el momento', () => {
  assert.equal(diasHastaPrimerCobro(ahora + 5 * 3600000, ahora), 0)
  assert.equal(diasHastaPrimerCobro(ahora - DIA, ahora), 0)
})

test('tope de Mercado Pago: 30 días', () => {
  assert.equal(diasHastaPrimerCobro(ahora + 45 * DIA, ahora), MAX_DIAS_MP)
})

test('fechas rotas no rompen', () => {
  assert.equal(diasHastaPrimerCobro(null, ahora), 0)
  assert.equal(diasHastaPrimerCobro(undefined, ahora), 0)
  assert.equal(diasHastaPrimerCobro('no es fecha', ahora), 0)
  assert.equal(diasHastaPrimerCobro('2026-12-29T16:50:12+00:00', ahora), 5)
})

test('id del plan en la vuelta de Mercado Pago', () => {
  assert.equal(idPlanDeVuelta('2c93808495b3c3f20195c1b6a8a40a1b'), '2c93808495b3c3f20195c1b6a8a40a1b')
  assert.equal(idPlanDeVuelta('2c93808495b3c3f20195c1b6a8a40a1b?preapproval_id=abc'), '2c93808495b3c3f20195c1b6a8a40a1b')
  assert.equal(idPlanDeVuelta(''), null)
  assert.equal(idPlanDeVuelta(null), null)
  assert.equal(idPlanDeVuelta('<script>'), null)
})

test('textos: dice cuándo se cobra', () => {
  assert.match(textoCambioTarjeta('pago', '29 de diciembre'), /No se te cobra nada ahora.*29 de diciembre/)
  assert.match(textoCambioTarjeta('gracia', null), /se cobra en el momento/)
  assert.match(textoCambioTarjeta('prueba', null), /cuando termina tu prueba/)
})
