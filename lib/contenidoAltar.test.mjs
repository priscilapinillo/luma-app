// Tests de Contenido del Altar (lógica pura). Correr con: npm run test:contenido-altar
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizarContenido, agregarPilar, quitarPilar, reasignarPilar, puedeBorrarPilar, duplicarPieza, filtrarPiezas,
  celdasDelMes, pilaresDelMes, avisoPilares, agregarGancho, usarGancho, filtrarGanchos, TOPES,
} from './contenidoAltar.ts'

const base = () => normalizarContenido({ items: [{ id: 'a', titulo: 'Uno', fecha: '2026-12-10', formato: 'reel', estado: 'idea' }] })

test('normalizar: datos viejos siguen andando y se completan sin perder nada', () => {
  const d = normalizarContenido({ items: [{ id: 'x', titulo: 'Vieja', fecha: '2026-12-01', formato: 'reel', estado: 'guion', nota: 'hola', doc: 'd1' }], ocultarPublicadas: true })
  assert.equal(d.items.length, 1)
  assert.equal(d.items[0].nota, 'hola')
  assert.equal(d.items[0].doc, 'd1')
  assert.equal(d.ocultarPublicadas, true)
  assert.deepEqual(d.pilares, [])
  assert.deepEqual(d.ganchos, [])
})

test('normalizar: basura, fechas inválidas, ids repetidos y pilares inexistentes', () => {
  const d = normalizarContenido({ items: [null, 5, { id: 'a', titulo: 'ok', fecha: '2026-13-45', formato: 'cualquiera', estado: '???', pilar: 'nope', embudo: 'x' }, { id: 'a', titulo: 'repetida' }] })
  assert.equal(d.items.length, 1)
  assert.equal(d.items[0].fecha, null)
  assert.equal(d.items[0].formato, 'reel')
  assert.equal(d.items[0].estado, 'idea')
  assert.equal(d.items[0].pilar, undefined)
  assert.equal(d.items[0].embudo, undefined)
  assert.deepEqual(normalizarContenido(null).items, [])
  assert.deepEqual(normalizarContenido('texto').pilares, [])
})

test('pilares: no se repiten, tienen tope y un pilar con piezas se archiva en vez de borrarse', () => {
  let d = agregarPilar(base(), 'Rituales')
  assert.ok(d)
  assert.equal(agregarPilar(d, '  rituales '), null) // mismo nombre
  const id = d.pilares[0].id
  d = { ...d, items: d.items.map(i => ({ ...i, pilar: id })) }
  assert.equal(puedeBorrarPilar(d, id), false)
  const r = quitarPilar(d, id)
  assert.equal(r.archivado, true)
  assert.equal(r.datos.pilares[0].archivado, true)
  assert.equal(r.datos.items[0].pilar, id) // la pieza no pierde su pilar
  const libre = reasignarPilar(d, id, undefined)
  assert.equal(quitarPilar(libre, id).archivado, false)
  let lleno = base()
  for (let k = 0; k < TOPES.pilares + 3; k++) lleno = agregarPilar(lleno, 'P' + k) || lleno
  assert.equal(lleno.pilares.length, TOPES.pilares)
})

test('duplicar: copia sin fecha, en Idea y sin el Documento vinculado', () => {
  const d = normalizarContenido({ items: [{ id: 'a', titulo: 'Funcionó', fecha: '2026-12-10', hora: '10:00', formato: 'carrusel', estado: 'publicado', doc: 'doc1', nota: 'guion' }] })
  const r = duplicarPieza(d, 'a')
  assert.ok(r)
  const nueva = r.datos.items.find(i => i.id === r.nueva)
  assert.equal(r.datos.items.length, 2)
  assert.equal(nueva.fecha, null)
  assert.equal(nueva.estado, 'idea')
  assert.equal(nueva.doc, undefined)
  assert.equal(nueva.nota, 'guion')
  assert.equal(nueva.formato, 'carrusel')
  assert.equal(duplicarPieza(d, 'no-existe'), null)
})

test('calendario del mes: lunes primero y semanas completas (diciembre 2026 arranca martes)', () => {
  const c = celdasDelMes(2026, 11)
  assert.equal(c.length % 7, 0)
  assert.equal(c[0].fecha, '2026-11-30') // lunes anterior
  assert.equal(c[1].fecha, '2026-12-01')
  assert.equal(c.filter(x => x.delMes).length, 31)
  assert.equal(celdasDelMes(2027, 1).filter(x => x.delMes).length, 28) // febrero 2027
})

test('pilares este mes: cuenta publicadas y agendadas del mes, sin dividir por cero', () => {
  let d = agregarPilar(agregarPilar(base(), 'Rituales'), 'Mitos')
  const [r, m] = d.pilares
  d = { ...d, pilares: [{ ...r, meta: 4 }, m], items: [
    { id: '1', titulo: 'a', fecha: '2026-12-02', formato: 'reel', estado: 'publicado', pilar: r.id },
    { id: '2', titulo: 'b', fecha: '2026-12-20', formato: 'reel', estado: 'guion', pilar: r.id },
    { id: '3', titulo: 'c', fecha: '2026-11-30', formato: 'reel', estado: 'publicado', pilar: r.id }, // otro mes
    { id: '4', titulo: 'd', fecha: null, formato: 'reel', estado: 'idea', pilar: m.id }, // sin fecha
  ] }
  const filas = pilaresDelMes(d, 2026, 11)
  assert.equal(filas[0].publicadas, 1)
  assert.equal(filas[0].agendadas, 1)
  assert.equal(filas[0].falta, 2)
  assert.equal(filas[0].estado, 'falta')
  assert.equal(filas[1].estado, 'sin_piezas')
  assert.equal(filas[1].pctPub, 0)
  assert.match(avisoPilares(filas), /Mitos/)
  assert.equal(avisoPilares([]), '')
})

test('ganchos: sin duplicados, usar en una pieza pega al principio y suma un uso una sola vez', () => {
  let d = agregarGancho(base(), 'Nadie te cuenta esto del tarot')
  assert.ok(d)
  assert.equal(agregarGancho(d, 'nadie te cuenta esto del tarot'), null)
  assert.equal(agregarGancho(d, '   '), null)
  const g = d.ganchos[0].id
  const u = usarGancho({ ...d, items: [{ ...d.items[0], nota: 'mi guion' }] }, g, 'a')
  assert.ok(u)
  assert.equal(u.items[0].nota, 'Nadie te cuenta esto del tarot\n\nmi guion')
  assert.equal(u.ganchos[0].usos, 1)
  assert.equal(usarGancho(u, g, 'a'), null) // doble toque: no suma de nuevo
  assert.equal(filtrarGanchos(u.ganchos, { uso: 'sin_usar' }).length, 0)
  assert.equal(filtrarGanchos(u.ganchos, { uso: 'usados', texto: 'TAROT' }).length, 1)
})

test('filtrar piezas por pilar, estado y texto', () => {
  const d = normalizarContenido({ pilares: [{ id: 'p', nombre: 'Rituales', color: 'cuarzo' }], items: [
    { id: '1', titulo: 'Luna llena', estado: 'guion', pilar: 'p' }, { id: '2', titulo: 'Mito', estado: 'idea' }] })
  assert.equal(filtrarPiezas(d.items, { pilar: 'p' }).length, 1)
  assert.equal(filtrarPiezas(d.items, { estado: 'idea' })[0].id, '2')
  assert.equal(filtrarPiezas(d.items, { texto: 'luna' }).length, 1)
  assert.equal(filtrarPiezas(d.items, {}).length, 2)
})

test('campos nuevos: tipo y canal se validan; formatos nuevos valen', () => {
  const d = normalizarContenido({ items: [{ id: '1', titulo: 'a', formato: 'newsletter', tipo: 'educativo', canal: 'email', embudo: 'cultivar' }, { id: '2', titulo: 'b', tipo: 'raro', canal: 'fax' }] })
  assert.equal(d.items[0].formato, 'newsletter')
  assert.equal(d.items[0].tipo, 'educativo')
  assert.equal(d.items[0].canal, 'email')
  assert.equal(d.items[1].tipo, undefined)
  assert.equal(d.items[1].canal, undefined)
  assert.equal(filtrarPiezas(d.items, { canal: 'email', embudo: 'cultivar' }).length, 1)
})

// Regresión: el nombre del pilar y el texto del gancho se normalizan en cada tecla; el espacio no se puede comer.
test('normalizar no se come el espacio mientras se escribe', () => {
  const d = normalizarContenido({ pilares: [{ id: 'p', nombre: 'Rituales ', color: 'cuarzo' }, { id: 'q', nombre: '', color: 'cuarzo' }], ganchos: [{ id: 'g', texto: 'Siempre ' }, { id: 'h', texto: '' }] })
  assert.equal(d.pilares[0].nombre, 'Rituales ')
  assert.equal(d.pilares.length, 2) // borrar todo para reescribir no hace desaparecer la tarjeta
  assert.equal(d.ganchos.find(g => g.id === 'g').texto, 'Siempre ')
  assert.equal(d.ganchos.length, 2)
  assert.equal(agregarPilar(d, 'rituales'), null) // el duplicado se detecta igual con el espacio al final
})
