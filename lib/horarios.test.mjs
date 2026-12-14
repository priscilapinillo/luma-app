// Tests de horarios de atención (lógica pura). Correr con: npm run test:horarios
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { minDe, finDe, enPalabras, opcionesHora, problemasHorario, iniciosDelDia, entraEnHorario, dentroDeHorario, horaValida } from './horarios.ts'

const F = (dia, a, b, activo = true) => ({ dia_semana: dia, hora_inicio: a, hora_fin: b, activo })
const h = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

test('horas válidas e inválidas', () => {
  assert.equal(minDe('09:30'), 570)
  assert.equal(minDe('24:00'), 1440)
  for (const x of ['', '9:00', '25:00', '24:30', '12:60', null, undefined, 'ab:cd']) assert.equal(horaValida(x), false, String(x))
})

test('00:00 como fin es medianoche', () => {
  assert.equal(finDe('00:00'), 1440)
  assert.equal(finDe('24:00'), 1440)
  assert.equal(finDe('13:00'), 780)
})

test('en palabras no confunde mañana y tarde', () => {
  assert.equal(enPalabras('04:00'), '4 de la madrugada')
  assert.equal(enPalabras('09:00'), '9 de la mañana')
  assert.equal(enPalabras('12:00'), 'mediodía')
  assert.equal(enPalabras('13:00'), '1 de la tarde')
  assert.equal(enPalabras('16:30'), '4:30 de la tarde')
  assert.equal(enPalabras('21:00'), '9 de la noche')
  assert.equal(enPalabras('24:00'), 'medianoche')
})

test('opciones: inicio de 00:00 a 23:30, fin de 00:30 a 24:00', () => {
  const ini = opcionesHora(), fin = opcionesHora(true)
  assert.equal(ini.length, 48); assert.equal(ini[0].valor, '00:00'); assert.equal(ini.at(-1).valor, '23:30')
  assert.equal(fin.length, 48); assert.equal(fin[0].valor, '00:30'); assert.equal(fin.at(-1).valor, '24:00')
  assert.match(fin.find(o => o.valor === '13:00').texto, /1 de la tarde/)
})

test('el caso real: 07–13 y 04–19 el mismo día se pisan y no se pueden guardar', () => {
  const p = problemasHorario([F(1, '07:00', '13:00'), F(1, '04:00', '19:00')])
  assert.ok(p.some(x => x.tipo === 'se_pisan' && x.bloquea && x.dia === 1))
  assert.ok(p.some(x => x.tipo === 'madrugada' && !x.bloquea))
})

test('"de 9 a 1" guardado como 09:00–01:00 se frena y sugiere las 13:00', () => {
  const p = problemasHorario([F(2, '09:00', '01:00')])
  assert.equal(p.length, 1); assert.equal(p[0].tipo, 'invertida'); assert.ok(p[0].bloquea)
  assert.match(p[0].texto, /13:00/)
})

test('hasta medianoche (00:00) es válido y da turnos', () => {
  assert.deepEqual(problemasHorario([F(0, '15:00', '00:00')]), [])
  const t = iniciosDelDia([F(0, '15:00', '00:00')], 0, 60)
  assert.equal(h(t[0]), '15:00'); assert.equal(h(t.at(-1)), '23:00')
})

test('horario cortado sin pisarse es válido', () => {
  assert.deepEqual(problemasHorario([F(3, '10:00', '13:00'), F(3, '16:00', '20:00')]), [])
  assert.deepEqual(problemasHorario([F(3, '10:00', '13:00'), F(3, '13:00', '20:00')]), []) // pegadas, no pisadas
})

test('días desactivados no se revisan ni dan turnos', () => {
  assert.deepEqual(problemasHorario([F(4, '09:00', '01:00', false)]), [])
  assert.deepEqual(iniciosDelDia([F(4, '09:00', '13:00', false)], 4, 60), [])
})

test('turnos de 9 a 13 con sesiones de 60: nunca a las 4 ni pasados de las 13', () => {
  const t = iniciosDelDia([F(1, '09:00', '13:00')], 1, 60).map(h)
  assert.deepEqual(t, ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00'])
})

test('franjas superpuestas guardadas antes: cada horario aparece una sola vez', () => {
  const t = iniciosDelDia([F(1, '09:00', '11:00'), F(1, '10:00', '12:00')], 1, 60).map(h)
  assert.equal(new Set(t).size, t.length)
})

test('servicio más largo que la franja: no hay turnos', () => {
  assert.deepEqual(iniciosDelDia([F(1, '09:00', '10:00')], 1, 90), [])
})

test('franja invertida o con hora rota: no da turnos (en vez de turnos raros)', () => {
  assert.deepEqual(iniciosDelDia([F(1, '11:00', '01:00')], 1, 60), [])
  assert.deepEqual(iniciosDelDia([F(1, 'xx', '13:00')], 1, 60), [])
})

test('servidor: el turno tiene que entrar completo en el horario', () => {
  const fr = [F(1, '09:00', '13:00')]
  assert.equal(entraEnHorario(fr, 1, 9 * 60, 60), true)
  assert.equal(entraEnHorario(fr, 1, 12 * 60, 60), true)
  assert.equal(entraEnHorario(fr, 1, 12 * 60 + 30, 60), false) // terminaría 13:30
  assert.equal(entraEnHorario(fr, 1, 4 * 60, 60), false)
  assert.equal(entraEnHorario(fr, 2, 9 * 60, 60), false) // otro día
})

test('sombreado de la Agenda', () => {
  const fr = [F(5, '15:00', '00:00')]
  assert.equal(dentroDeHorario(fr, 5, 23 * 60 + 30), true)
  assert.equal(dentroDeHorario(fr, 5, 14 * 60), false)
})
