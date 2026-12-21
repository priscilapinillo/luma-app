// Tests del orden de servicios. Correr con: npm run test:orden-servicios
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ordenarServicios, moverServicio, cambiosDeOrden, ordenNuevo } from './ordenServicios.ts'

const s = (id, orden, created_at = '2026-01-01', activo = true) => ({ id, orden, created_at, nombre: id, activo })
const ids = xs => xs.map(x => x.id).join(',')

test('ordena por orden y deja al final los que no tienen, por fecha', () => {
  const l = [s('c', null, '2026-03-01'), s('a', 2), s('b', 1), s('d', undefined, '2026-02-01')]
  assert.equal(ids(ordenarServicios(l)), 'b,a,d,c')
})

test('sin ningún orden (antes del SQL): orden de creación como siempre', () => {
  assert.equal(ids(ordenarServicios([s('x', null, '2026-05-01'), s('y', null, '2026-04-01')])), 'y,x')
})

test('valores raros no rompen el orden', () => {
  const l = [s('a', 'hola'), s('b', NaN, '2025-01-01'), s('c', -3, '2027-01-01'), s('d', 1)]
  assert.equal(ordenarServicios(l)[0].id, 'd')
  assert.equal(ordenarServicios(null).length, 0)
})

test('empate de orden: desempata por fecha y nombre (no baila)', () => {
  assert.equal(ids(ordenarServicios([s('b', 1, '2026-01-02'), s('a', 1, '2026-01-02'), s('c', 1, '2026-01-01')])), 'c,a,b')
})

test('subir y bajar entre activos renumera 1..n', () => {
  const l = [s('a', 1), s('b', 2), s('c', 3)]
  const r = moverServicio(l, 'c', -1)
  assert.equal(ids(r), 'a,c,b')
  assert.deepEqual(r.map(x => x.orden), [1, 2, 3])
  assert.equal(ids(moverServicio(r, 'a', 1)), 'c,a,b')
})

test('no se puede subir el primero ni bajar el último ni mover uno que no existe', () => {
  const l = [s('a', 1), s('b', 2)]
  assert.equal(moverServicio(l, 'a', -1), null)
  assert.equal(moverServicio(l, 'b', 1), null)
  assert.equal(moverServicio(l, 'z', 1), null)
})

test('los inactivos quedan después y no cuentan para subir o bajar', () => {
  const l = [s('a', 1), s('x', 2, '2026-01-01', false), s('b', 3)]
  const r = moverServicio(l, 'b', -1)
  assert.equal(ids(r), 'b,a,x')
  assert.equal(r.find(x => x.id === 'x').orden, 3)
})

test('cambiosDeOrden devuelve solo lo que cambió', () => {
  const l = [s('a', 1), s('b', 2), s('c', 3)]
  assert.deepEqual(cambiosDeOrden(l, moverServicio(l, 'c', -1)), [{ id: 'c', orden: 2 }, { id: 'b', orden: 3 }])
  // servicios viejos sin orden: al primer movimiento se les pone a todos
  const viejos = [s('a', null, '2026-01-01'), s('b', null, '2026-01-02')]
  assert.equal(cambiosDeOrden(viejos, moverServicio(viejos, 'b', -1)).length, 2)
})

test('un servicio nuevo va al final', () => {
  assert.equal(ordenNuevo([s('a', 1), s('b', 7), s('c', null)]), 8)
  assert.equal(ordenNuevo([]), 1)
})
