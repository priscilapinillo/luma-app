// npm run test:telefono — la regla del WhatsApp que usan las reservas y los checkouts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { revisarCelular } from './telefono.ts'

const ok = (t, n) => { const r = revisarCelular(t); assert.equal(r.ok, true, `${t} debería pasar`); assert.equal(r.numero, n) }
const mal = (t, p) => { const r = revisarCelular(t); assert.equal(r.ok, false, `${t} debería fallar`); assert.equal(r.problema, p); assert.ok(r.mensaje.length > 10) }

test('números bien escritos pasan y quedan limpios', () => {
  ok('5492236789012', '5492236789012')
  ok('+54 9 223 678-9012', '5492236789012')
  ok('(549) 11.2345.6789', '5491123456789')
  ok('0054 9 11 2345 6789', '5491123456789')
  ok('59899123456', '59899123456')      // Uruguay
  ok('+34 612 345 678', '34612345678')  // España
  ok('5215512345678', '5215512345678')  // México
})
test('Argentina sin el 9 → se agrega', () => { ok('542236789012', '5492236789012'); ok('+54 11 2345 6789', '5491123456789') })
test('vacío o raro no rompe', () => { mal('', 'vacio'); mal('   ', 'vacio'); mal(null, 'vacio'); mal(undefined, 'vacio'); ok(5492236789012, '5492236789012') })
test('letras o emojis', () => { mal('223-abc-123', 'letras'); mal('549223678901😀', 'letras') })
test('empieza con 0', () => mal('02236789012', 'cero'))
test('sin código de país (el caso de la clienta)', () => { mal('2236789012', 'sin_pais'); mal('223 15 678 9012', 'sin_pais'); mal('11 15 2345 6789', 'sin_pais'); mal('12345678', 'sin_pais') })
test('le faltan dígitos', () => { mal('549223', 'corto'); mal('1234567', 'corto') })
test('dígitos de más', () => mal('5492236789012345678', 'largo'))
test('texto pegado enorme no se procesa entero', () => mal('5'.repeat(5000), 'largo'))
