// Tests de precios con punto de miles. Correr con: npm run test:plata
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leerPlata, mostrarPlata, posicionCursor } from './plata.ts'

test('con o sin puntos se guarda el mismo número entero', () => {
  assert.equal(leerPlata('25000'), 25000)
  assert.equal(leerPlata('25.000'), 25000)
  assert.equal(leerPlata('1.250.000'), 1250000)
})

test('centavos pegados se descartan (no multiplican por 100)', () => {
  assert.equal(leerPlata('$ 25.000,00'), 25000)
  assert.equal(leerPlata('25000.50'), 25000)
  assert.equal(leerPlata('9900,5'), 9900)
})

test('borrar un dígito mientras escribe no se confunde con centavos', () => {
  assert.equal(leerPlata('2.50'), 250)    // borró un cero de "2.500"
  assert.equal(leerPlata('25.00'), 2500)  // borró un cero de "25.000"
  assert.equal(leerPlata('2.5001'), 25001) // agregó un dígito al final
})

test('basura, vacío, negativos y gigantes', () => {
  assert.equal(leerPlata(''), null)
  assert.equal(leerPlata('abc'), null)
  assert.equal(leerPlata(null), null)
  assert.equal(leerPlata('-500'), 500)
  assert.equal(leerPlata('9999999999'), 99999999)
  assert.equal(leerPlata('007'), 7)
})

test('se muestra con punto de miles', () => {
  assert.equal(mostrarPlata(25000), '25.000')
  assert.equal(mostrarPlata(999), '999')
  assert.equal(mostrarPlata(1250000), '1.250.000')
  assert.equal(mostrarPlata(0), '0')
  assert.equal(mostrarPlata(null), '')
  assert.equal(mostrarPlata(NaN), '')
})

test('el cursor queda después del mismo dígito', () => {
  assert.equal(posicionCursor('25.000', 2), 2)
  assert.equal(posicionCursor('25.000', 3), 4)
  assert.equal(posicionCursor('25.000', 5), 6)
  assert.equal(posicionCursor('25.000', 0), 0)
})
