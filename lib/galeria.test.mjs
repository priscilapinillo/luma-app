// Tests de la galería de "Sobre mí", el logo y los colores de las secciones. Correr con: npm run test:galeria
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fotosValidas, medioValido, mover, rutaPropia, textoFoto, urlImagen, momentoBurbuja, tamanoVisor, salida, ESCRITURA } from './galeria.ts'
import { SECCIONES } from './seccionesPagina.ts'
const U = n => `https://x.supabase.co/storage/v1/object/public/avatars/abc-1/galeria-${n}.jpg`

test('fotos: basura, links peligrosos, repetidas y de más', () => {
  for (const v of [null, undefined, 'x', {}, 3]) assert.deepEqual(fotosValidas(v), [])
  assert.deepEqual(fotosValidas([null, { url: 'javascript:alert(1)' }, { url: 'http://x.com/a.jpg' }, { url: '' }, 4]), [])
  assert.equal(fotosValidas([1, 2, 3, 4, 5].map(n => ({ url: U(n), texto: 'a' }))).length, 3)
  assert.equal(fotosValidas([{ url: U(1) }, { url: U(1), texto: 'b' }]).length, 1)
  assert.equal(fotosValidas([{ url: U(1) }])[0].texto, '')
})
test('texto de la foto: tope de 60 sin partir emojis ni saltos de línea', () => {
  assert.equal([...textoFoto('🌙'.repeat(90))].length, 60)
  assert.equal(textoFoto('hola\n\n  luna'), 'hola luna')
  assert.equal(textoFoto(null), '')
})
test('medio: vacío o raro es video, como hoy', () => {
  for (const v of [null, '', 'otro', 1]) assert.equal(medioValido(v), 'video')
  assert.equal(medioValido('fotos'), 'fotos')
})
test('mover respeta los bordes', () => {
  const l = ['a', 'b', 'c']
  assert.equal(mover(l, 0, -1), l); assert.equal(mover(l, 2, 1), l); assert.equal(mover(l, 9, -1), l)
  assert.deepEqual(mover(l, 0, 1), ['b', 'a', 'c'])
})
test('solo se borran archivos propios de logo o galería', () => {
  assert.equal(rutaPropia(U(1), 'abc-1'), 'abc-1/galeria-1.jpg')
  assert.equal(rutaPropia(U(1), 'otra'), null)
  assert.equal(rutaPropia('https://x.supabase.co/storage/v1/object/public/avatars/abc-1/avatar.jpg', 'abc-1'), null)
  assert.equal(rutaPropia('https://x.supabase.co/storage/v1/object/public/avatars/abc-1/..%2Fotra/logo-1.png', 'abc-1'), null)
  assert.equal(urlImagen('no es link'), '')
})
test('burbuja: escribe, espera, se va y vuelve a empezar', () => {
  assert.deepEqual(momentoBurbuja(0, 10), { letras: 0, visible: true })
  assert.equal(momentoBurbuja(ESCRITURA.aparecer + ESCRITURA.porLetra * 4, 10).letras, 4)
  assert.deepEqual(momentoBurbuja(4900, 60), { letras: 60, visible: true }) // el texto más largo entra en los 5 s
  assert.equal(momentoBurbuja(5100, 10).visible, false)
  assert.deepEqual(momentoBurbuja(5850, 10), { letras: 0, visible: true })
})
test('visor: entra en pantalla y sale desde la miniatura sin deformar', () => {
  for (const [a, b, w, h] of [[3000, 1000, 390, 844], [1000, 3000, 390, 844], [0, 0, 1366, 768], [800, 800, 844, 390]]) {
    const f = tamanoVisor(a, b, w, h); assert.ok(f.w <= w * 0.92 + 1 && f.h <= h * 0.82 + 1 && f.w > 0 && f.h > 0)
  }
  const s = salida({ left: 20, top: 100, width: 350, height: 263 }, { w: 359, h: 538 }, 390, 844)
  assert.match(s.transform, /^translate\(0\.0px, -190\.5px\) scale\(0\.97/); assert.doesNotMatch(s.clipPath, /NaN|Infinity/)
})
test('ninguna sección repite color', () => {
  const c = Object.values(SECCIONES).map(s => s.color)
  assert.equal(new Set(c).size, c.length)
})
