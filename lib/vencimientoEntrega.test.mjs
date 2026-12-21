// Tests del vencimiento de entregas. Correr con: npm run test:entregas
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { venceEntrega } from './vencimientoEntrega.ts'

const H = 3600000
// creada el 20/12 a las 10:00 hora local
const creada = new Date('2026-12-20T10:00:00')
const creadaISO = creada.toISOString()

test('agendada para el 24 con plazo 24 h: vence el 24 a la noche, no mañana', () => {
  const v = venceEntrega('2026-12-24', creadaISO, 24)
  assert.equal(v, new Date('2026-12-24T23:59:59').getTime())
  assert.ok(v - creada.getTime() > 4 * 24 * H)
})

test('agendada para el mismo día: cuenta el plazo desde que se pidió', () => {
  assert.equal(venceEntrega('2026-12-20', creadaISO, 24), creada.getTime() + 24 * H)
})

test('fecha pasada: manda el plazo', () => {
  assert.equal(venceEntrega('2026-12-18', creadaISO, 24), creada.getTime() + 24 * H)
})

test('sin fecha o fecha rota: manda el plazo', () => {
  assert.equal(venceEntrega(null, creadaISO, 24), creada.getTime() + 24 * H)
  assert.equal(venceEntrega('cualquiera', creadaISO, 24), creada.getTime() + 24 * H)
})

test('plazo inválido: 48 h por defecto', () => {
  assert.equal(venceEntrega('2026-12-20', creadaISO, 0), creada.getTime() + 48 * H)
  assert.equal(venceEntrega('2026-12-20', creadaISO, 'abc'), creada.getTime() + 48 * H)
})

test('fecha con hora pegada se lee igual', () => {
  assert.equal(venceEntrega('2026-12-24T00:00:00', creadaISO, 24), new Date('2026-12-24T23:59:59').getTime())
})

test('created_at vacío: no da NaN', () => {
  const ahora = creada.getTime()
  assert.equal(venceEntrega(null, '', 24, ahora), ahora + 24 * H)
})

test('created_at sin zona horaria se toma como UTC', () => {
  assert.equal(venceEntrega(null, '2026-12-20 13:00:00', 24), Date.parse('2026-12-20T13:00:00Z') + 24 * H)
})
