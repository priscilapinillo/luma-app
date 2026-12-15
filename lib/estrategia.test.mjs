// Tests del Cuaderno de estrategia (lógica pura). Correr con: npm run test:estrategia
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizarContenido, agregarPilar, primeroLosPreferidos, CANALES } from './contenidoAltar.ts'
import {
  normalizarEstrategia, fraseObjetivo, avisoRitmo, celdasMapa, huecos, sumarIdeaAlMapa, frasesAGanchos,
  aplicarPreferidos, deEstaSemana, puedeEscribir, completas, ULTIMA, mensajeEstrategia,
} from './estrategia.ts'

const conPilares = () => agregarPilar(agregarPilar(normalizarContenido({}), 'Tarot sin miedo'), 'Rituales')

test('normalizar: vacío, basura y valores fuera de rango no rompen', () => {
  const d = normalizarEstrategia(null)
  assert.equal(d.paso, 1)
  assert.equal(d.terminada, false)
  assert.deepEqual(d.canales, [])
  const r = normalizarEstrategia({ paso: 99, canales: ['instagram', 'inventado', 'instagram'], ritmo: { porSemana: 'NaN', reparto: { atraer: -4, cultivar: 1e6, convertir: 2.6 } }, persona: { frases: ['a', 3, 'b'] } })
  assert.equal(r.paso, 1)
  assert.deepEqual(r.canales, ['instagram'])
  assert.deepEqual(r.ritmo, { porSemana: 0, reparto: { atraer: 0, cultivar: 50, convertir: 3 } })
  assert.deepEqual(r.persona.frases, ['a', 'b'])
})

test('la frase del objetivo se arma sola y tolera campos vacíos', () => {
  assert.equal(fraseObjetivo({ verbo: '', que: '', canal: '', medida: '', plazo: '' }), '')
  assert.equal(fraseObjetivo({ verbo: 'llegar a', que: '300 seguidoras', canal: 'instagram', medida: 'seguidoras', plazo: 'marzo' }),
    'Quiero llegar a 300 seguidoras en Instagram para marzo. Lo mido con: seguidoras.')
  assert.equal(fraseObjetivo({ verbo: 'llenar', que: '', canal: '', medida: '', plazo: '' }), 'Quiero llenar ….')
})

test('ritmo: cada una pone el suyo; solo se avisa si el reparto no cierra', () => {
  assert.equal(avisoRitmo({ porSemana: 0, reparto: { atraer: 2, cultivar: 0, convertir: 0 } }), null)
  assert.equal(avisoRitmo({ porSemana: 4, reparto: { atraer: 2, cultivar: 1, convertir: 1 } }), null)
  assert.match(avisoRitmo({ porSemana: 4, reparto: { atraer: 3, cultivar: 2, convertir: 1 } }), /Repartiste 6/)
  assert.match(avisoRitmo({ porSemana: 4, reparto: { atraer: 1, cultivar: 0, convertir: 0 } }), /Te quedan 3 piezas/)
})

test('mapa de ideas: cada idea nace como pieza sin fecha con pilar y embudo; muestra los huecos', () => {
  let c = conPilares()
  const [p1, p2] = c.pilares
  assert.equal(celdasMapa(c).length, 6)
  assert.equal(huecos(c).length, 6)
  c = sumarIdeaAlMapa(c, '  Mitos sobre la carta de la Muerte ', p1.id, 'atraer', 40)
  assert.equal(c.items.length, 1)
  assert.equal(c.items[0].fecha, null)
  assert.equal(c.items[0].titulo, 'Mitos sobre la carta de la Muerte')
  assert.equal(c.items[0].embudo, 'atraer')
  assert.equal(huecos(c).length, 5)
  assert.ok(huecos(c).some(h => h.includes('Rituales') && h.includes('Convertir')))
  assert.equal(sumarIdeaAlMapa(c, '', p2.id, 'atraer', 40), null)
  assert.equal(sumarIdeaAlMapa(c, 'x', 'no-existe', 'atraer', 40), null)
  assert.equal(sumarIdeaAlMapa(c, 'x', p2.id, 'atraer', 1), null) // tope del plan
})

test('las frases del persona pasan a Ganchos sin duplicar', () => {
  let c = normalizarContenido({})
  let r = frasesAGanchos(c, ['No sé por qué siempre elijo lo mismo', 'No sé por qué siempre elijo lo mismo', ''])
  assert.equal(r.sumadas, 1)
  r = frasesAGanchos(r.datos, ['no sé por qué siempre elijo lo mismo'])
  assert.equal(r.sumadas, 0)
  assert.equal(r.datos.ganchos.length, 1)
})

test('canales elegidos van primero en los selectores, sin sacar ninguno', () => {
  const c = aplicarPreferidos(normalizarContenido({}), normalizarEstrategia({ canales: ['whatsapp', 'tiktok'], formatos: ['carrusel'] }))
  assert.deepEqual(normalizarContenido(c).preferidos, { canales: ['whatsapp', 'tiktok'], formatos: ['carrusel'] })
  const orden = primeroLosPreferidos(CANALES, c.preferidos.canales).map(x => x.id)
  assert.deepEqual(orden.slice(0, 2), ['tiktok', 'whatsapp'])
  assert.equal(orden.length, CANALES.length)
})

test('bloqueo: terminada no se escribe salvo que la desbloquee (con la versión anterior guardada)', () => {
  assert.equal(puedeEscribir(normalizarEstrategia({})), true)
  assert.equal(puedeEscribir(normalizarEstrategia({ terminada: true })), false)
  assert.equal(puedeEscribir(normalizarEstrategia({ terminada: true, editando: true })), true)
  assert.equal(completas(normalizarEstrategia({ terminada: true }), normalizarContenido({})).length, ULTIMA)
})

test('lo que toca esta semana: lunes a domingo, cruzando de mes', () => {
  const c = normalizarContenido({ items: [
    { id: '1', titulo: 'a', fecha: '2026-11-30', formato: 'reel', estado: 'idea' }, // lunes
    { id: '2', titulo: 'b', fecha: '2026-12-06', formato: 'reel', estado: 'idea' }, // domingo
    { id: '3', titulo: 'c', fecha: '2026-12-07', formato: 'reel', estado: 'idea' }, // otra semana
    { id: '4', titulo: 'd', fecha: null, formato: 'reel', estado: 'idea' },
  ] })
  assert.deepEqual(deEstaSemana(c, '2026-12-03').map(x => x.id), ['1', '2'])
  assert.deepEqual(deEstaSemana(c, 'basura'), [])
})

test('errores de la base se explican', () => {
  assert.equal(mensajeEstrategia({ code: '42P01', message: 'relation "luma_estrategia" does not exist' }).tipo, 'falta')
  assert.equal(mensajeEstrategia({ message: 'new row violates row-level security policy' }).tipo, 'plan')
})

// ── Tu estrategia en palabras
import { textoEstrategia, enLista } from './estrategia.ts'
test('texto: vacío no inventa nada', () => {
  assert.deepEqual(textoEstrategia(normalizarEstrategia({}), { items: [], pilares: [], ganchos: [] }), [])
})
test('texto: arma frases completas y saltea lo que falta', () => {
  const d = normalizarEstrategia({
    persona: { nombre: 'Caro', edad: '34 años', situacion: 'Siente que repite historias.', deseos: 'Sentirse en paz' },
    dafo: { fortalezas: 'Explico el tarot con humor.' },
    objetivos: { atraer: { verbo: 'llegar a', que: '300 seguidoras', canal: 'instagram', medida: 'seguidoras', plazo: 'marzo' } },
    canales: ['instagram', 'whatsapp'], ritmo: { porSemana: 3, reparto: { atraer: 1, cultivar: 1, convertir: 1 } },
  })
  const c = { items: [], ganchos: [], pilares: [{ id: 'a', nombre: 'Mitos', color: 'lapislazuli' }, { id: 'b', nombre: 'Mi método', color: 'amatista' }] }
  const t = textoEstrategia(d, c).join(' ')
  assert.match(t, /hablarle a Caro, 34 años, que siente que repite historias y quiere sentirse en paz\./)
  assert.match(t, /Partís de lo que te hace única: explico el tarot con humor\./)
  assert.match(t, /2 temas: Mitos y Mi método\./)
  assert.match(t, /Tu meta: llegar a 300 seguidoras en Instagram para marzo\./)
  assert.match(t, /Publicás en Instagram y WhatsApp, 3 piezas por semana: 1 para atraer, 1 para cultivar y 1 para convertir\./)
  assert.doesNotMatch(t, /…|undefined|null|\.\./)
})
test('texto: respeta mayúsculas de redes y siglas', () => {
  const d = normalizarEstrategia({ persona: { nombre: 'Caro', dondeBusca: 'Instagram de noche', dolores: 'IG la abruma' } })
  const t = textoEstrategia(d, { items: [], pilares: [], ganchos: [] }).join(' ')
  assert.match(t, /Dónde busca respuestas: Instagram de noche\./); assert.match(t, /preocupa: IG la abruma\./)
})
test('lista en castellano', () => { assert.equal(enLista(['a']), 'a'); assert.equal(enLista(['a', 'b', 'c']), 'a, b y c'); assert.equal(enLista([' ', '']), '') })
