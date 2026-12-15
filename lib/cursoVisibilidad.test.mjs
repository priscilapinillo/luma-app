// npm run test:curso-visibilidad — cursos solo para la membresía
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { visibilidadValida, seVendeSuelto, opcionActual, aplicarOpcion, textoVenta, avisoHuerfano } from './cursoVisibilidad.ts'

test('sin columna o valor raro → se vende suelto (nunca se esconde por un dato roto)', () => {
  assert.equal(visibilidadValida(undefined), 'publico'); assert.equal(visibilidadValida('x'), 'publico'); assert.equal(visibilidadValida(null), 'publico')
  assert.equal(seVendeSuelto({}), true); assert.equal(seVendeSuelto(null), true); assert.equal(seVendeSuelto({ visibilidad: 'membresia' }), false)
})
test('opción actual', () => {
  assert.equal(opcionActual('publico', 0), 'publico')
  assert.equal(opcionActual('publico', 2), 'ambas')
  assert.equal(opcionActual('membresia', 1), 'membresia')
  assert.equal(opcionActual('membresia', 0), 'membresia')
})
test('aplicar: solo membresía o ambas sin membresía elegida → no se puede', () => {
  assert.equal(aplicarOpcion('membresia', []), null)
  assert.equal(aplicarOpcion('ambas', ['', '']), null)
  assert.deepEqual(aplicarOpcion('publico', ['a']), { visibilidad: 'publico', membresias: [] })
  assert.deepEqual(aplicarOpcion('membresia', ['a', 'a']), { visibilidad: 'membresia', membresias: ['a'] })
  assert.deepEqual(aplicarOpcion('ambas', ['a', 'b']), { visibilidad: 'publico', membresias: ['a', 'b'] })
})
test('textos', () => {
  assert.equal(textoVenta('membresia', 1), 'Solo para tu membresía')
  assert.match(textoVenta('membresia', 0), /todavía no está en ninguna/)
  assert.equal(textoVenta('publico', 0), 'Para todo el público')
  assert.match(textoVenta('publico', 3), /3 membresías/)
})
test('aviso al sacarlo de su última membresía', () => {
  assert.ok(avisoHuerfano('membresia', 1)); assert.equal(avisoHuerfano('membresia', 2), null); assert.equal(avisoHuerfano('publico', 1), null)
})
