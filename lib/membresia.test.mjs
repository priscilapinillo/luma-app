import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leerPrecio, ahorroAnual, linkGrupoWhatsapp, mailValido, datosMembresia, faltaParaPublicarMembresia, formatoPrecio } from './membresia.ts'

test('leerPrecio entiende puntos, comas y basura', () => {
  assert.equal(leerPrecio('12.000'), 12000)
  assert.equal(leerPrecio('12.000,50'), 12000.5)
  assert.equal(leerPrecio('12,000.50'), 12000.5)
  assert.equal(leerPrecio('12,5'), 12.5)
  assert.equal(leerPrecio('$ 8500'), 8500)
  for (const v of ['', 'abc', -3, NaN, null, undefined, Infinity]) assert.equal(leerPrecio(v), 0)
  assert.equal(leerPrecio(1e12), 100_000_000)
})

test('ahorroAnual: % entero, 0 si no conviene o falta algo', () => {
  assert.equal(ahorroAnual(10000, 100000), 16)
  assert.equal(ahorroAnual(10000, 120000), 0)
  assert.equal(ahorroAnual(10000, 130000), 0)
  assert.equal(ahorroAnual(0, 50000), 0)
  assert.equal(ahorroAnual(10000, null), 0)
  assert.equal(ahorroAnual(10000, 1), 99)
})

test('link de grupo de WhatsApp', () => {
  assert.equal(linkGrupoWhatsapp('chat.whatsapp.com/AbCdEfGhIj12'), 'https://chat.whatsapp.com/AbCdEfGhIj12')
  assert.equal(linkGrupoWhatsapp('https://chat.whatsapp.com/AbCdEfGhIj12?mode=r'), 'https://chat.whatsapp.com/AbCdEfGhIj12')
  for (const v of ['javascript:alert(1)', 'https://wa.me/549111', 'https://chat.whatsapp.com.malo.com/AbCdEfGhIj12', '']) assert.equal(linkGrupoWhatsapp(v), '')
})

test('mail', () => {
  assert.ok(mailValido('lola@luna.com'))
  assert.ok(!mailValido('lola@luna'))
  assert.ok(!mailValido('lo la@luna.com'))
})

test('qué falta para publicar', () => {
  const m = datosMembresia({ nombre: 'Círculo', precio_mensual: 10000 })
  assert.deepEqual(faltaParaPublicarMembresia(m, ['a', 'b']), [])
  assert.equal(faltaParaPublicarMembresia(m, ['a', 'a']).length, 1, 'cursos repetidos cuentan una vez')
  assert.deepEqual(faltaParaPublicarMembresia({ ...m, incluye_escritos: true }, ['a']), [])
  assert.deepEqual(faltaParaPublicarMembresia({ ...m, incluye_escritos: true }, []), [])
  assert.ok(faltaParaPublicarMembresia({ ...m, precio_anual: 130000 }, ['a', 'b'])[0].includes('anual'))
  const vacia = faltaParaPublicarMembresia(datosMembresia(null), [])
  assert.equal(vacia.length, 3)
  assert.ok(faltaParaPublicarMembresia({ ...m, whatsapp_grupo: 'hola' }, ['a', 'b'])[0].includes('WhatsApp'))
})

test('datos viejos o raros no rompen', () => {
  const d = datosMembresia({ nombre: 'x'.repeat(300), precio_mensual: '9.999', estado: 'cualquiera' })
  assert.equal(d.nombre.length, 60); assert.equal(d.precio_mensual, 9999); assert.equal(d.estado, 'borrador'); assert.equal(d.precio_anual, null)
})

test('formato de precio', () => {
  assert.equal(formatoPrecio(12000), '$12.000')
  assert.equal(formatoPrecio(12.5, 'USD'), 'US$12,5')
  assert.equal(formatoPrecio(NaN), '$0')
})
