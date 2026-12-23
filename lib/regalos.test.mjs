// Tests de tarjetas de regalo. Correr con: npm run test:regalos
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  limpiarCartas, limpiarTextos, queRegala, sumarMesesFecha, fechaVence, estadoRegalo, linkReserva,
  mensajeCompartir, mensajeParaTerapeuta, waNumero, acotarPorcentaje, CARTAS_DEFAULT, TITULO_DEFAULT, MENSAJE_DEFAULT,
} from './regalos.ts'

const DIA = 86400000
const ahora = Date.parse('2026-12-23T15:00:00Z') // 12:00 en Argentina

test('siempre 3 cartas, con las de Luma donde falten', () => {
  assert.deepEqual(limpiarCartas(null), CARTAS_DEFAULT)
  assert.deepEqual(limpiarCartas(['Hola', '', '   ']), ['Hola', CARTAS_DEFAULT[1], CARTAS_DEFAULT[2]])
  assert.equal(limpiarCartas(['a', 'b', 'c', 'd']).length, 3)
  assert.equal(limpiarCartas(['x'.repeat(500)])[0].length, 140)
  assert.equal(limpiarCartas([42])[0], '42')
})

test('textos vacíos usan los de Luma y los largos se recortan', () => {
  const t = limpiarTextos({ de: '  Flor  ', para: '', titulo: '', mensaje: '', cartas: undefined })
  assert.equal(t.de, 'Flor')
  assert.equal(t.para, '')
  assert.equal(t.titulo, TITULO_DEFAULT)
  assert.equal(t.mensaje, MENSAJE_DEFAULT)
  assert.equal(limpiarTextos({ para: 'A'.repeat(100) }).para.length, 60)
  assert.equal(limpiarTextos({ mensaje: 'Hola\nchau' }).mensaje, 'Hola\nchau')
})

test('qué regala, en palabras', () => {
  assert.equal(queRegala('servicio', 100, 'Lectura de tarot'), 'Una sesión de Lectura de tarot')
  assert.equal(queRegala('servicio', 100, null), 'Una sesión')
  assert.equal(queRegala('porcentaje', 30), '30% de descuento en la sesión que elijas')
  assert.equal(acotarPorcentaje(NaN), 5)
  assert.equal(acotarPorcentaje(150), 100)
})

test('vencimiento: fin de mes y hora de Argentina', () => {
  assert.equal(sumarMesesFecha('2026-01-31', 1), '2026-02-28')
  assert.equal(sumarMesesFecha('2026-12-23', 3), '2027-03-23')
  assert.equal(fechaVence('no', ahora), null)
  assert.equal(fechaVence('1', ahora), '2027-01-23')
  // 23/12 a las 01:00 UTC todavía es 22/12 en Argentina
  assert.equal(fechaVence('1', Date.parse('2026-12-23T01:00:00Z')), '2027-01-22')
})

test('estado del regalo', () => {
  assert.equal(estadoRegalo({}, [], ahora), 'disponible')
  assert.equal(estadoRegalo({ vence_el: '2026-12-23' }, [], ahora), 'disponible') // vale todo el último día
  assert.equal(estadoRegalo({ vence_el: '2026-12-22' }, [], ahora), 'vencido')
  assert.equal(estadoRegalo({ archivado: true }, [], ahora), 'archivado')
  assert.equal(estadoRegalo({}, [{ estado: 'reservado', expira_at: new Date(ahora + DIA).toISOString() }], ahora), 'reservado')
  assert.equal(estadoRegalo({}, [{ estado: 'reservado', expira_at: new Date(ahora - DIA).toISOString() }], ahora), 'disponible')
  // usado gana siempre, aunque después lo archive
  assert.equal(estadoRegalo({ archivado: true }, [{ estado: 'confirmado' }], ahora), 'usado')
})

test('links y mensajes', () => {
  assert.equal(linkReserva('flor-ajna', 'REGALOABC234', 'abc'), '/p/flor-ajna?cupon=REGALOABC234&servicio=abc')
  assert.equal(linkReserva('flor ajna', 'REGALOABC234'), '/p/flor%20ajna?cupon=REGALOABC234')
  assert.equal(mensajeCompartir('', 'https://x'), '¡Hola! Te preparé un regalo. Abrilo acá: https://x')
  assert.ok(mensajeParaTerapeuta('Flor Ajna', 'REGALOX', 'Una sesión de Tarot').startsWith('¡Hola Flor!'))
  assert.equal(waNumero('+54 9 11 1234-5678'), '5491112345678')
  assert.equal(waNumero('123'), '')
})
