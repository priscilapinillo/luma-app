// Tests de la parte 4 de la membresía: novedades e ingresos. Correr: npm run test:membresia
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { limpiarNovedad, limpiarLinkNovedad, sumarIngresos, MAX_NOVEDAD } from './membresiaNovedad.ts'

test('novedad: vacía o no-texto → vacía; se limpia sin perder saltos de línea', () => {
  for (const v of ['', '   ', '\n\n', null, undefined, 42, {}]) assert.equal(limpiarNovedad(v), '')
  assert.equal(limpiarNovedad('  Hola\r\nmundo  '), 'Hola\nmundo')
  assert.equal(limpiarNovedad('a\n\n\n\n\nb'), 'a\n\nb')
  assert.equal(limpiarNovedad('a\u0000b\u0007c'), 'abc')
  assert.equal(limpiarNovedad('<script>x</script>'), '<script>x</script>') // se guarda como texto; React lo escapa al mostrar
})

test('novedad: tope de 2000 letras sin partir un emoji', () => {
  assert.equal([...limpiarNovedad('a'.repeat(5000))].length, MAX_NOVEDAD)
  const r = limpiarNovedad('🌙'.repeat(2500))
  assert.equal([...r].length, MAX_NOVEDAD)
  assert.ok(r.endsWith('🌙'))
})

test('link de la novedad: solo https con dominio', () => {
  assert.equal(limpiarLinkNovedad('zoom.us/j/123'), 'https://zoom.us/j/123')
  assert.equal(limpiarLinkNovedad(' https://lumaapp.lat/x '), 'https://lumaapp.lat/x')
  for (const v of ['javascript:alert(1)', 'http://inseguro.com', 'ftp://x.com', 'data:text/html,hola', 'localhost', 'https://sinpunto', 'a'.repeat(600) + '.com'])
    assert.equal(limpiarLinkNovedad(v), null, v)
  for (const v of ['', '  ', null, undefined, 3]) assert.equal(limpiarLinkNovedad(v), null)
})

test('ingresos: pesos y dólares por separado, solo dentro del período', () => {
  const desde = new Date('2026-12-01T00:00:00'), hasta = new Date('2027-01-01T00:00:00')
  const pagos = [
    { monto: 12000, monto_usd: null, fecha: '2026-12-05T10:00:00' },
    { monto: 0, monto_usd: 15, fecha: '2026-12-10T10:00:00' },
    { monto: 12000, monto_usd: null, fecha: '2026-11-30T23:59:59' }, // mes anterior
    { monto: 12000, monto_usd: null, fecha: '2027-01-01T00:00:00' }, // justo el mes siguiente
    { monto: 'raro', monto_usd: NaN, fecha: '2026-12-11T10:00:00' }, // montos raros → 0 (pero cuenta el cobro)
    { monto: -500, monto_usd: -1, fecha: '2026-12-12T10:00:00' },
    { monto: 9999, monto_usd: 9, fecha: 'no-es-fecha' },
  ]
  assert.deepEqual(sumarIngresos(pagos, desde, hasta), { pesos: 12000, usd: 15, cant: 4 })
  assert.deepEqual(sumarIngresos([], desde, hasta), { pesos: 0, usd: 0, cant: 0 })
  assert.deepEqual(sumarIngresos([{ monto: 0.1, monto_usd: 0.2, fecha: '2026-12-02' }, { monto: 0.2, monto_usd: 0.1, fecha: '2026-12-03' }], desde, hasta), { pesos: 0.3, usd: 0.3, cant: 2 })
})
