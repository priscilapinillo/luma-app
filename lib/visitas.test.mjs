import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resumirVisitas, diaArgentina, normalizarOrigen, esBot } from './visitas.ts'

test('el día se cuenta en hora argentina', () => {
  assert.equal(diaArgentina(new Date('2026-12-14T02:30:00Z')), '2026-12-13') // 23:30 en Argentina
  assert.equal(diaArgentina(new Date('2026-12-14T03:30:00Z')), '2026-12-14')
})

test('orígenes raros cuentan como otro y los bots no cuentan', () => {
  assert.equal(normalizarOrigen('instagram'), 'instagram')
  assert.equal(normalizarOrigen('<script>'), 'otro')
  assert.equal(esBot('Mozilla/5.0 (compatible; Googlebot/2.1)'), true)
  assert.equal(esBot('WhatsApp/2.23.20.0'), true)
  assert.equal(esBot(''), true)
  assert.equal(esBot('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Instagram 300.0'), false)
})

test('sin visitas: todo en 0 y sin comparación', () => {
  const r = resumirVisitas([], '2026-12-05')
  assert.equal(r.mes, 0); assert.equal(r.cambio, null); assert.equal(r.porDia.length, 5); assert.equal(r.porMes.length, 12)
})

test('compara contra los mismos días del mes pasado', () => {
  const r = resumirVisitas([
    { dia: '2026-12-01', origen: 'google', visitas: 10 },
    { dia: '2026-12-03', origen: 'instagram', visitas: 20 },
    { dia: '2026-11-02', origen: 'directo', visitas: 15 },
    { dia: '2026-11-20', origen: 'directo', visitas: 100 },
  ], '2026-12-03')
  assert.equal(r.mes, 30); assert.equal(r.hoy, 20); assert.equal(r.mesPasado, 115); assert.equal(r.mesPasadoMismosDias, 15)
  assert.equal(r.cambio, 100)
  assert.deepEqual(r.porOrigen.map(o => o.origen), ['instagram', 'google'])
  assert.deepEqual(r.porDia.map(x => x.visitas), [10, 0, 20])
})

test('enero se compara con diciembre del año anterior y marzo 31 con el último día de febrero', () => {
  const e = resumirVisitas([{ dia: '2026-12-10', origen: 'x', visitas: 4 }, { dia: '2027-01-02', origen: 'x', visitas: 2 }], '2027-01-15')
  assert.equal(e.mesPasado, 4); assert.equal(e.porOrigen[0].origen, 'otro'); assert.equal(e.porMes[1].mes, '2026-12')
  const m = resumirVisitas([{ dia: '2027-02-28', origen: 'directo', visitas: 3 }], '2027-03-31')
  assert.equal(m.mesPasadoMismosDias, 3)
})

test('números raros no rompen la suma', () => {
  const r = resumirVisitas([{ dia: '2026-12-01', origen: 'directo', visitas: -5 }, { dia: '2026-12-01', origen: 'directo', visitas: NaN }, { dia: '2026-12-01', origen: 'directo', visitas: 2 }], '2026-12-01')
  assert.equal(r.mes, 2)
})
