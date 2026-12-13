// Tests del orden de las secciones de la página de reservas. Correr con: npm run test:secciones
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ORDEN_ORIGINAL, SECCIONES, ordenValido, esOrdenOriginal, ordenParaGuardar, llevarA } from './seccionesPagina.ts'
const O = [...ORDEN_ORIGINAL]

test('sin orden guardado o con basura: el de siempre', () => {
  for (const v of [null, undefined, '', 'faq', {}, 5, [], [null, 3, {}], ['blog_viejo']]) assert.deepEqual(ordenValido(v), O)
})
test('respeta el orden elegido, ignora repetidas y las que no existen', () => {
  const r = [...O].reverse()
  assert.deepEqual(ordenValido([r[0], r[0], 'xx', ...r]), r)
})
test('siempre están todas, una sola vez, aunque falte cualquiera', () => {
  for (const q of O) for (const base of [O, [...O].reverse()]) {
    const r = ordenValido(base.filter(x => x !== q))
    assert.equal(r.length, O.length); assert.equal(new Set(r).size, O.length)
  }
})
test('la que falta entra después de su vecina de siempre', () => {
  const r = ordenValido(['testimonios', 'faq', 'destacado', 'reservas', 'anuncio', 'como_funciona'])
  assert.equal(r[r.indexOf('reservas') + 1], 'membresia') // la nueva entra después de Reservas, aunque el orden se haya guardado antes de que existiera
  assert.equal(r[r.indexOf('membresia') + 1], 'sobre_mi')
  assert.equal(ordenValido(['faq'])[0], 'como_funciona')
})
test('el original se guarda vacío; otro, completo', () => {
  assert.ok(esOrdenOriginal([])); assert.deepEqual(ordenParaGuardar(O), [])
  assert.equal(ordenParaGuardar(['faq', ...O]).length, O.length)
})
test('mover: normal, bordes e índices imposibles', () => {
  const l = ['a', 'b', 'c', 'd']
  assert.deepEqual(llevarA(l, 0, 2), ['b', 'c', 'a', 'd']); assert.deepEqual(llevarA(l, 3, 0), ['d', 'a', 'b', 'c'])
  for (const [d, h] of [[0, -1], [3, 9], [9, 0], [-1, 2], [1, 1], [0, NaN]]) assert.equal(llevarA(l, d, h), l)
})
test('todas tienen nombre y color', () => { for (const id of O) assert.ok(SECCIONES[id].nombre && SECCIONES[id].color) })
