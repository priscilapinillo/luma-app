// Tests del certificado con la plantilla de la terapeuta. Correr con: npm run test:certificado
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { estiloCertificado, contraste } from './certificado.ts'
import { PLANTILLAS } from './plantillas.ts'

const todas = PLANTILLAS.flatMap(p => ['claro', 'oscuro'].map(m => [p.id, m]))

test('todos los textos se leen en todas las plantillas y modos', () => {
  for (const [id, m] of todas) {
    for (const est of ['constelaciones', 'aura']) {
      const e = estiloCertificado(id, m, est)
      assert.ok(contraste(e.cream, e.bg) >= 4.5, `${id} ${m}: texto`)
      assert.ok(contraste(e.textDim, e.bg) >= 4.5, `${id} ${m}: texto secundario`)
      assert.ok(contraste(e.primaryLight, e.bg) >= 3, `${id} ${m}: nombre de la alumna`)
      assert.ok(contraste(e.primary, e.bg) >= 3, `${id} ${m}: curso y títulos`)
    }
  }
})

test('sin la SQL nueva (sin modo ni estampa) queda oscuro y sin aura, como antes', () => {
  const e = estiloCertificado('rosa', undefined, undefined)
  assert.equal(e.claro, false)
  assert.equal(e.aura, null)
  assert.equal(e.hoja, '#0a0812')
})

test('plantilla vacía, rara o null no rompe', () => {
  for (const x of [null, undefined, '', 'inventada', 42]) {
    const e = estiloCertificado(x, 'claro', 'aura')
    assert.match(e.bg, /^#[0-9a-f]{6}$/i)
  }
})

test('modo claro: hoja clara y verificado en verde oscuro', () => {
  const e = estiloCertificado('violeta', 'claro', 'herbal')
  assert.equal(e.claro, true)
  assert.notEqual(e.hoja, '#0a0812')
  assert.equal(e.verificado, '#2F6646')
})

test('estampa aura: usa la imagen apaisada de esa plantilla y existe en /public', () => {
  for (const [id, m] of todas) {
    const e = estiloCertificado(id, m, 'aura')
    assert.ok(e.aura, `${id} ${m}`)
    assert.ok(existsSync(new URL('../public' + e.aura, import.meta.url)), `${e.aura} no existe`)
  }
  assert.equal(estiloCertificado('luna', 'oscuro', 'constelaciones').aura, null)
})
