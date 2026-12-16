// Tests de las tarjetas de servicios (colores, textos, precio y "ver más"). Correr con: npm run test:servicios
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hexValido, colorServicio, colorLegible, contraste, duracionTexto, lineaTipo, precioAR, cuantosVer, PASO_SERVICIOS } from './servicioTarjeta.ts'

test('color: solo hex válidos, si no el acento', () => {
  assert.equal(hexValido('#ABC'), '#aabbcc')
  assert.equal(hexValido('#12'), null)
  assert.equal(colorServicio('var(--accent)', '#B0561A'), '#b0561a')
  assert.equal(colorServicio('', '#B0561A'), '#b0561a')
  assert.equal(colorServicio(null, '#B0561A'), '#b0561a')
  assert.equal(colorServicio('#E07AB5', '#B0561A'), '#e07ab5')
})

test('color legible: amarillo claro en tarjeta clara y oscuro en tarjeta oscura llegan a 4.5', () => {
  const a = colorLegible('#F5E663', '#FFFFFF', '#4A3020')
  assert.ok(contraste(a, '#FFFFFF') >= 4.5, a)
  const b = colorLegible('#2B1A40', '#3E3122', '#FBF8E0')
  assert.ok(contraste(b, '#3E3122') >= 4.5, b)
  assert.equal(colorLegible('#4A3020', '#FFFFFF', '#000000'), '#4a3020') // ya se lee: no se toca
  assert.equal(colorLegible('#F5E663', 'linear-gradient(red, blue)', '#000'), '#F5E663') // fondo raro: sin tocar
})

test('duración y línea de tipo', () => {
  assert.equal(duracionTexto(60), '60 min')
  assert.equal(duracionTexto(45), '45 min')
  assert.equal(duracionTexto(90), '1 h 30 min')
  assert.equal(duracionTexto(120), '2 h')
  assert.equal(duracionTexto(150), '2 h 30 min')
  assert.equal(duracionTexto(null), '')
  assert.equal(duracionTexto('x'), '')
  assert.deepEqual(lineaTipo({ tipo_servicio: 'vivo', duracion_estimada: 60 }), { tipo: 'Sesión en vivo', tiempo: '60 min' })
  assert.deepEqual(lineaTipo({ tipo_servicio: 'entrega', plazo_horas: 48 }), { tipo: 'Entrega', tiempo: 'Te llega en 48 h' })
  assert.deepEqual(lineaTipo({ tipo_servicio: 'entrega', plazo_horas: null }), { tipo: 'Entrega', tiempo: '' })
  assert.deepEqual(lineaTipo({ duracion_estimada: 30 }), { tipo: 'Sesión en vivo', tiempo: '30 min' })
})

test('precio en formato argentino', () => {
  assert.equal(precioAR(40000), '40.000')
  assert.equal(precioAR(1500.5), '1500,5'.replace('1500', '1.500'))
  assert.equal(precioAR(NaN), '0')
  assert.equal(precioAR(null), '0')
})

test('ver de a 10', () => {
  assert.equal(PASO_SERVICIOS, 10)
  assert.deepEqual(cuantosVer(62, 10, false), { ver: 10, quedan: 52 })
  assert.deepEqual(cuantosVer(62, 60, false), { ver: 60, quedan: 2 })
  assert.deepEqual(cuantosVer(62, 70, false), { ver: 62, quedan: 0 })
  assert.deepEqual(cuantosVer(10, 10, false), { ver: 10, quedan: 0 })
  assert.deepEqual(cuantosVer(4, 10, false), { ver: 4, quedan: 0 })
  assert.deepEqual(cuantosVer(62, 10, true), { ver: 62, quedan: 0 })
  assert.deepEqual(cuantosVer(62, NaN, false), { ver: 10, quedan: 52 })
})
