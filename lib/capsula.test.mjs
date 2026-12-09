// Tests de la cápsula del tiempo (fechas y respuestas). Correr con: npm run test:capsula
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { faseCapsula, limpiarRespuestas, contestadas, CONSIGNAS, diasParaCierre } from './capsula.ts'

const AR = s => Date.parse(s + '-03:00')

test('fases: no existe antes del 1/01 a las 00:00 de Argentina', () => {
  assert.equal(faseCapsula(AR('2026-12-31T23:59:59')), 'antes')
  assert.equal(faseCapsula(Date.parse('2027-01-01T02:59:59Z')), 'antes') // 23:59 del 31/12 en Argentina
  assert.equal(faseCapsula(AR('2027-01-01T00:00:00')), 'creacion')
  assert.equal(faseCapsula(NaN), 'antes')
})
test('fases: se arma hasta el 15/01 23:59:59 y después queda guardada hasta el 1/12', () => {
  assert.equal(faseCapsula(AR('2027-01-15T23:59:59')), 'creacion')
  assert.equal(faseCapsula(AR('2027-01-16T00:00:00')), 'guardada')
  assert.equal(faseCapsula(AR('2027-11-30T23:59:59')), 'guardada')
  assert.equal(faseCapsula(AR('2027-12-01T00:00:00')), 'apertura')
  assert.equal(faseCapsula(AR('2030-06-01T00:00:00')), 'apertura')
})
test('consignas: 12, en el orden pedido, fotos solo la 1 y la 2', () => {
  assert.equal(CONSIGNAS.length, 12)
  assert.deepEqual(CONSIGNAS.filter(c => c.tipo === 'foto').map(c => c.n), [1, 2])
  assert.equal(CONSIGNAS[11].titulo, 'Cartita final para vos dentro de un año')
})
test('respuestas: se limpian, con tope, sin consignas inventadas ni vacías', () => {
  const r = limpiarRespuestas({
    '3': '  $25.000   la lectura ', '5': 'x'.repeat(5000), '8': { seguidores: ' 10.000 ', ingresos: '', hackeo: 'no' },
    '12': 'Querida yo:\n\n\n\n\n\nfuerza\u0007', '99': 'no existe', '1': 'foto?', '6': '   ',
  })
  assert.equal(r['3'], '$25.000 la lectura')
  assert.equal(r['5'].length, 1000)
  assert.deepEqual(r['8'], { seguidores: '10.000' })
  assert.equal(r['12'], 'Querida yo:\n\n\nfuerza')
  assert.equal(r['99'], undefined)
  assert.equal(r['1'], undefined)
  assert.equal(r['6'], undefined)
  assert.deepEqual(limpiarRespuestas(null), {})
  assert.deepEqual(limpiarRespuestas('basura'), {})
})
test('contestadas: cuenta textos y fotos', () => {
  const s = contestadas({ '3': 'algo', '8': { seguidores: '1' } }, ['ruta/1', null])
  assert.deepEqual([...s].sort((a, b) => a - b), [1, 3, 8])
})
test('días para el cierre', () => {
  assert.equal(diasParaCierre(AR('2027-01-12T23:59:59')), 3)
  assert.equal(diasParaCierre(AR('2027-01-14T23:59:59')), 1)
})
