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

import { datosVenta, ofertaVigente, preciosHoy, faltaVenta, preguntasDeLuma } from './membresia.ts'

test('datosVenta limpia y corta todo', () => {
  const v = datosVenta({ fotos: ['https://a/x.jpg', 'javascript:1', 3, 'https://b', 'https://c', 'https://d'], titulo: '  hola   mundo ', beneficios: ['', 'uno', ' ', 'dos', 'tres', 'cuatro'], preguntas: [{ p: 'a', r: '' }, { p: 'b', r: 'c' }], boton: 'x'.repeat(40) })
  assert.deepEqual(v.fotos, ['https://a/x.jpg', 'https://b', 'https://c'])
  assert.equal(v.titulo, 'hola mundo'); assert.deepEqual(v.beneficios, ['uno', 'dos', 'tres']); assert.equal(v.preguntas.length, 1); assert.equal(v.boton.length, 25)
  assert.deepEqual(datosVenta(null).beneficios, []); assert.equal(datosVenta('basura').oferta, null)
  assert.equal(datosVenta({ sobre: ' Uno\r\n\n\n\nDos ' }).sobre, 'Uno\n\nDos'); assert.equal(datosVenta({ sobre: 'x'.repeat(6000) }).sobre.length, 5000)
})

test('oferta: vigente, vencida, más cara o sin fecha', () => {
  const m = { precio_mensual: 10000, precio_anual: 100000 }, ahora = Date.parse('2026-12-13T12:00:00Z')
  const o = datosVenta({ oferta: { mensual: 8000, anual: 120000, hasta: '2026-12-20T00:00:00Z' } }).oferta
  assert.deepEqual(ofertaVigente(m, o, ahora), { mensual: 8000, anual: null, hasta: '2026-12-20T00:00:00.000Z' })
  assert.equal(ofertaVigente(m, o, Date.parse('2026-12-21T00:00:00Z')), null)
  assert.equal(datosVenta({ oferta: { mensual: 8000, hasta: 'mañana' } }).oferta, null)
  assert.equal(ofertaVigente(m, datosVenta({ oferta: { mensual: 12000, hasta: '2026-12-20' } }).oferta, ahora), null)
  const p = preciosHoy(m, o, ahora)
  assert.equal(p.mensual, 8000); assert.equal(p.mensualAntes, 10000); assert.equal(p.anual, 100000); assert.equal(p.anualAntes, null)
  assert.equal(preciosHoy(m, o, Date.parse('2027-01-01')).mensual, 10000)
})

test('qué falta en la página de ventas', () => {
  assert.deepEqual(faltaVenta(datosVenta({})).map(f => f.campo), ['fotos', 'titulo', 'gancho', 'beneficios'])
  assert.deepEqual(faltaVenta(datosVenta({ fotos: ['https://x'], titulo: 'a', gancho: 'b', beneficios: ['c'] })), [])
})

test('preguntas de Luma: la del anual solo si hay anual', () => {
  assert.equal(preguntasDeLuma({ precio_anual: null }, '').length, 4)
  assert.equal(preguntasDeLuma({ precio_anual: 100 }, '').length, 5)
})
