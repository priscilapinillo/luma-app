// Tests del cuaderno para crear un curso (lógica pura). Correr con: npm run test:cuaderno
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizar, guardarIdea, volverAVersion, ideaActual, sumarRescatada, tacharRescatada, restaurar, guardarObjetivo,
  cambiarCantidad, moverModulo, enlazarClase, soltarClase, sumarClase, descartarClase, moverClase, idsDelCuaderno, estadoClase, tacharClase, progreso, registrarDuda, rachaNoConvence, limpiarTexto, TOPES, alternarFormato,
} from './cuaderno.ts'

const F = '2026-12-08T12:00:00Z'

test('datos rotos o viejos no rompen nada', () => {
  for (const x of [null, undefined, 'hola', 5, [], { idea: 'x', modulos: [null, { id: 'a', ref: { tipo: 'cualquiera', id: 1 } }], forma: { cantidad: 99 } }]) {
    const d = normalizar(x)
    assert.equal(d.etapa >= 1 && d.etapa <= 7, true)
    assert.ok(Array.isArray(d.idea) && Array.isArray(d.modulos) && Array.isArray(d.descartados))
  }
  const d = normalizar({ modulos: [{ id: 'a', ref: { tipo: 'cualquiera', id: '1' } }], forma: { cantidad: 99 } })
  assert.equal(d.modulos[0].ref, null)
  assert.equal(d.forma.cantidad, 20)
})
test('limpiar texto: espacios, control, tope', () => {
  assert.equal(limpiarTexto('  hola   \n mundo\u0007 ', 50), 'hola mundo')
  assert.equal(limpiarTexto('   ', 50), '')
  assert.equal(limpiarTexto('x'.repeat(500), TOPES.idea).length, 200)
  assert.equal(limpiarTexto('<script>alert(1)</script>', 100), '<script>alert(1)</script>') // se guarda como TEXTO
})
test('la chispa: no crea versión igual ni vacía; volver crea una nueva', () => {
  let d = normalizar({})
  d = guardarIdea(d, 'Curso de péndulo', F)
  d = guardarIdea(d, 'Curso de péndulo  ', F)
  d = guardarIdea(d, '   ', F)
  assert.equal(d.idea.length, 1)
  d = guardarIdea(d, 'Péndulo para madres', F)
  d = volverAVersion(d, 0, F)
  assert.equal(d.idea.length, 3)
  assert.equal(ideaActual(d), 'Curso de péndulo')
  assert.equal(d.idea[1].t, 'Péndulo para madres') // nunca pisa ni borra
})
test('la chispa: tope de versiones conserva la primera y las últimas', () => {
  let d = normalizar({})
  for (let i = 0; i < 40; i++) d = guardarIdea(d, `idea ${i}`, F)
  assert.equal(d.idea.length, TOPES.versiones)
  assert.equal(d.idea[0].t, 'idea 0')
  assert.equal(ideaActual(d), 'idea 39')
})
test('ideas rescatadas: sin duplicados, tope, tachar va al cajón y se restaura en su lugar', () => {
  let d = normalizar({})
  d = sumarRescatada(d, 'limpiezas').datos
  d = sumarRescatada(d, 'mamás con poco tiempo').datos
  d = sumarRescatada(d, 'audio').datos
  assert.equal(sumarRescatada(d, 'LIMPIEZAS').motivo, 'repetida')
  assert.equal(sumarRescatada(d, '  ').motivo, 'vacia')
  const id = d.rescatadas[1].id
  d = tacharRescatada(d, id, F)
  assert.deepEqual(d.rescatadas.map(r => r.t), ['limpiezas', 'audio'])
  assert.equal(d.descartados.length, 1)
  d = restaurar(d, id)
  assert.deepEqual(d.rescatadas.map(r => r.t), ['limpiezas', 'mamás con poco tiempo', 'audio'])
  assert.equal(d.descartados.length, 0)
  let lleno = normalizar({})
  for (let i = 0; i < 105; i++) lleno = sumarRescatada(lleno, `idea ${i}`).datos
  assert.equal(lleno.rescatadas.length, TOPES.rescatadas)
})
test('objetivo: se guarda incompleto, no vacío, y reescribir suma versión', () => {
  let d = normalizar({})
  d = guardarObjetivo(d, { curso: 'péndulo', para: '', ensena: '' }, F)
  assert.equal(d.objetivo.length, 1)
  d = guardarObjetivo(d, { curso: '', para: '', ensena: '' }, F)
  assert.equal(d.objetivo.length, 1)
  d = guardarObjetivo(d, { curso: 'péndulo', para: 'madres', ensena: '' }, F)
  assert.equal(d.objetivo.length, 2)
})
test('la forma: formatos ninguno/uno/varios', () => {
  let d = normalizar({})
  d = alternarFormato(alternarFormato(d, 'vivo'), 'audio')
  assert.deepEqual(d.forma.formatos, ['vivo', 'audio'])
  d = alternarFormato(d, 'vivo')
  assert.deepEqual(d.forma.formatos, ['audio'])
})
test('módulos: subir suma vacíos; bajar con contenido pregunta y no borra', () => {
  let d = cambiarCantidad(normalizar({}), 7, F).datos
  assert.equal(d.modulos.length, 7)
  const m7 = d.modulos[6].id
  d = sumarClase(d, m7).datos
  d = enlazarClase(d, m7, d.modulos[6].clases[0].id, { tipo: 'documento', id: 'doc-1' })
  const r = cambiarCantidad(d, 5, F)
  assert.equal(r.conContenido.length, 1)
  assert.equal(r.datos.modulos.length, 7) // sin confirmar no cambia nada
  const ok = cambiarCantidad(d, 5, F, true).datos
  assert.equal(ok.modulos.length, 5)
  assert.equal(ok.descartados[0].modulo.clases[0].ref.id, 'doc-1')
  const vuelta = restaurar(ok, ok.descartados[0].id)
  assert.equal(vuelta.modulos.length, 6)
  assert.equal(vuelta.modulos[5].clases[0].ref.id, 'doc-1')
  assert.equal(cambiarCantidad(normalizar({}), 0, F).datos.modulos.length, 1)
  assert.equal(cambiarCantidad(normalizar({}), 500, F).datos.modulos.length, 20)
})
test('clases: cada clase con su documento o pizarra; cambiar de tipo guarda el anterior; uno solo por clase', () => {
  let d = cambiarCantidad(normalizar({}), 1, F).datos
  const m = d.modulos[0].id
  d = sumarClase(sumarClase(d, m).datos, m).datos
  const [a, b] = d.modulos[0].clases.map(c => c.id)
  d = enlazarClase(d, m, a, { tipo: 'documento', id: 'd1' })
  d = enlazarClase(d, m, a, { tipo: 'pizarra', id: 'p1' })
  assert.deepEqual(d.modulos[0].clases[0].ref, { tipo: 'pizarra', id: 'p1' })
  assert.deepEqual(d.modulos[0].clases[0].anteriores, [{ tipo: 'documento', id: 'd1' }])
  assert.equal(enlazarClase(d, m, b, { tipo: 'pizarra', id: 'p1' }), d) // ya está en otra clase
  d = enlazarClase(d, m, a, { tipo: 'pizarra', id: 'p1' }) // doble toque: igual
  assert.equal(d.modulos[0].clases[0].anteriores.length, 1)
  assert.deepEqual([...idsDelCuaderno(d)].sort(), ['d1', 'p1'])
  d = soltarClase(d, m, a)
  assert.equal(d.modulos[0].clases[0].ref, null)
  d = moverClase(d, m, b, -1)
  assert.equal(d.modulos[0].clases[0].id, b)
})
test('clases: sacar una con algo va al cajón y vuelve a su lugar; una vacía se quita sin más', () => {
  let d = cambiarCantidad(normalizar({}), 1, F).datos
  const m = d.modulos[0].id
  d = sumarClase(sumarClase(d, m).datos, m).datos
  const [a, b] = d.modulos[0].clases.map(c => c.id)
  d = enlazarClase(d, m, a, { tipo: 'documento', id: 'd1' })
  d = descartarClase(d, m, b, F)
  assert.equal(d.descartados.length, 0)
  d = descartarClase(d, m, a, F)
  assert.equal(d.modulos[0].clases.length, 0)
  assert.equal(d.descartados[0].tipo, 'clase')
  assert.deepEqual([...idsDelCuaderno(d)], ['d1']) // en el cajón también es del curso (no aparece suelta en el Altar)
  d = restaurar(d, a)
  assert.equal(d.modulos[0].clases[0].ref.id, 'd1')
})
test('cuadernos de antes (documento por módulo) pasan a "Clase 1" sin perder nada, siempre con el mismo id', () => {
  const viejo = { modulos: [{ id: 'm1', titulo: 'Intro', ref: { tipo: 'documento', id: 'dv' }, anteriores: [] }] }
  const d1 = normalizar(viejo), d2 = normalizar(viejo)
  assert.equal(d1.modulos[0].clases.length, 1)
  assert.equal(d1.modulos[0].clases[0].ref.id, 'dv')
  assert.equal(d1.modulos[0].clases[0].id, d2.modulos[0].clases[0].id)
  assert.equal(d1.modulos[0].ref, null)
})
test('dudas: un registro por día y racha de "no me convence"', () => {
  let d = normalizar({})
  d = registrarDuda(d, '2026-12-05', 2)
  d = registrarDuda(d, '2026-12-06', 2)
  d = registrarDuda(d, '2026-12-07', 0)
  d = registrarDuda(d, '2026-12-07', 2, 'hoy no')
  assert.equal(d.dudas.length, 3)
  assert.equal(d.dudas[2].nota, 'hoy no')
  assert.equal(rachaNoConvence(d), 3)
  d = registrarDuda(d, '2026-12-09', 2) // se saltó un día: la racha vuelve a empezar
  assert.equal(rachaNoConvence(d), 1)
})

test('clases: etiqueta de proceso y avance al 100 % (las tachadas no cuentan)', () => {
  let d = cambiarCantidad(normalizar({}), 1, F).datos
  const m = d.modulos[0].id
  for (let i = 0; i < 4; i++) d = sumarClase(d, m).datos
  const ids = d.modulos[0].clases.map(c => c.id)
  assert.equal(d.modulos[0].clases[0].estado, 'pendiente')
  assert.deepEqual(progreso(d.modulos), { total: 4, terminadas: 0, pct: 0 })
  d = estadoClase(d, m, ids[0], 'terminada')
  d = estadoClase(d, m, ids[1], 'grabado')
  d = estadoClase(d, m, ids[2], 'cualquiera')
  assert.equal(d.modulos[0].clases[2].estado, 'pendiente')
  assert.deepEqual(progreso(d.modulos), { total: 4, terminadas: 1, pct: 25 })
  d = tacharClase(d, m, ids[3])
  assert.equal(d.modulos[0].clases[3].tachada, true)
  assert.deepEqual(progreso(d.modulos), { total: 3, terminadas: 1, pct: 33 })
  for (const id of ids.slice(1, 3)) d = estadoClase(d, m, id, 'terminada')
  assert.equal(progreso(d.modulos).pct, 100)
  assert.deepEqual(progreso([]), { total: 0, terminadas: 0, pct: 0 })
  const raro = normalizar({ modulos: [{ id: 'x', clases: [{ id: 'y', estado: 'no-existe', tachada: 'si' }] }] })
  assert.equal(raro.modulos[0].clases[0].estado, 'pendiente')
  assert.equal(raro.modulos[0].clases[0].tachada, false)
})
