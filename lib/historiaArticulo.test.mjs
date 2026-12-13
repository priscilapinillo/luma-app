// Corte de renglones de la imagen para historias: medir = 1 unidad por letra.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { renglones } from './historiaArticulo.ts'
const m = s => [...s].length

test('entra en un renglón', () => assert.deepEqual(renglones(m, 'Hola mundo', 20, 3), ['Hola mundo']))
test('reparte en renglones sin pasarse del ancho', () => {
  const r = renglones(m, 'uno dos tres cuatro cinco seis', 10, 5)
  assert.ok(r.every(l => m(l) <= 10)); assert.equal(r.join(' '), 'uno dos tres cuatro cinco seis')
})
test('si sobra texto, el último lleva puntos suspensivos', () => {
  const r = renglones(m, 'uno dos tres cuatro cinco seis siete ocho', 10, 2)
  assert.equal(r.length, 2); assert.ok(r[1].endsWith('…')); assert.ok(m(r[1]) <= 10)
})
test('palabra larguísima sin espacios se corta por letras', () => {
  const r = renglones(m, 'a'.repeat(50), 10, 3)
  assert.equal(r.length, 3); assert.ok(r.every(l => m(l) <= 10)); assert.ok(r[2].endsWith('…'))
})
test('texto vacío no rompe', () => assert.deepEqual(renglones(m, '   ', 10, 2), []))
