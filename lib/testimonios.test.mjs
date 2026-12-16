// Tests de testimonios (validación y mensajes). Correr con: npm run test:testimonios
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validar, largo, limpiarNombre, codigoDe, mensajeError, ERROR_GENERAL, TOPES_TESTIMONIO } from './testimonios.ts'

test('largo cuenta emojis como un carácter (igual que la base)', () => {
  assert.equal(largo('🌙✨'), 2)
  assert.equal(largo('ñandú'), 5)
})

test('validar: vacío, espacios, corto, largo y justo', () => {
  assert.ok(validar('', '').errores.texto)
  assert.ok(validar('        ', null).errores.texto)
  assert.ok(validar('corto', '').errores.texto)
  assert.equal(validar('  Luma me ordenó la vida  ', '').texto, 'Luma me ordenó la vida')
  assert.equal(validar('a'.repeat(TOPES_TESTIMONIO.max), '').errores.texto, undefined)
  assert.ok(validar('a'.repeat(TOPES_TESTIMONIO.max + 1), '').errores.texto)
  assert.ok(validar('x'.repeat(50000), '').errores.texto)
  assert.equal(validar('🌙'.repeat(1200), '').errores.texto, undefined) // 1200 emojis entran (no cuentan doble)
  assert.equal(validar('Hola\n\nGracias por todo', '').texto, 'Hola\n\nGracias por todo') // saltos se respetan
  assert.equal(validar('<script>alert(1)</script> hola', '').texto, '<script>alert(1)</script> hola') // se guarda como texto
  assert.equal(validar(null, undefined).texto, '')
})

test('nombre: vacío es anónimo y tiene tope', () => {
  assert.equal(limpiarNombre('   '), null)
  assert.equal(limpiarNombre(12), null)
  assert.equal(validar('Un testimonio largo', '  Caro  ').nombre, 'Caro')
  assert.ok(validar('Un testimonio largo', 'x'.repeat(61)).errores.nombre)
  assert.equal(validar('Un testimonio largo', 'x'.repeat(60)).errores.nombre, undefined)
})

test('errores de la base a mensajes amables', () => {
  assert.equal(codigoDe('ERROR: demasiados_testimonios'), 'demasiados_testimonios')
  assert.match(mensajeError('demasiados_testimonios'), /Instagram/)
  assert.equal(mensajeError('demasiados_en_general'), ERROR_GENERAL)
  assert.equal(mensajeError('otra_cosa'), ERROR_GENERAL)
  assert.equal(mensajeError(undefined), ERROR_GENERAL)
  assert.equal(codigoDe(null), '')
})
