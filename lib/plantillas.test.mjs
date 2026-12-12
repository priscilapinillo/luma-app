// Tests de los colores y fondos de la página pública. Correr con: npm run test:plantillas
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { PLANTILLAS, temaPublico, temaPagina, estiloFondoValido, degradePie, degradeLateral, nombrePlantilla } from './plantillas.ts'

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const lum = c => { const f = c.map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2] }
const contraste = (a, b) => { const x = lum(a) + 0.05, y = lum(b) + 0.05; return x > y ? x / y : y / x }
const mezcla = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const todas = PLANTILLAS.flatMap(p => ['claro', 'oscuro'].map(m => [p.id, m]))
// colores planos que aparecen en un fondo: '#abc…' o los dos extremos del degradé
const extremos = f => (f.match(/#[0-9a-f]{6}/gi) || []).map(rgb)

test('estilo de fondo: vacío, raro o viejo cae a Constelaciones', () => {
  for (const v of [null, undefined, '', 'mandala', 3, {}, 'AURA']) assert.equal(estiloFondoValido(v), 'constelaciones')
  for (const v of ['constelaciones', 'herbal', 'aura']) assert.equal(estiloFondoValido(v), v)
})

test('Luma Links y la landing no cambian: temaPublico sigue con los colores de siempre', () => {
  assert.equal(temaPublico('verde', 'claro').bg, '#FBF6DF')
  assert.equal(temaPublico('aura', 'claro').bg, '#FBF8E0')
  assert.equal(temaPublico('rosa', 'oscuro').bg, '#3A2219')
  assert.equal(temaPublico('rosa', 'oscuro').nombre, 'Rosa oscuro')
})

test('Emprende no se toca y los valores rotos no rompen', () => {
  assert.equal(temaPagina('emprende', 'oscuro', 'aura').portada, null)
  assert.equal(temaPagina('emprende').bg, temaPublico('emprende').bg)
  const t = temaPagina('inventada', 'violeta', 'nada')
  assert.equal(t.id, 'luna'); assert.equal(t.modo, 'oscuro'); assert.equal(t.estilo, 'constelaciones')
})

test('roles: Verde empieza verde, Aura cálida y Rosa oscuro es Carmesí', () => {
  assert.equal(temaPagina('verde', 'claro').portada.fondo, '#C2DE9B')
  assert.equal(temaPagina('verde', 'claro').banda, '#F5ECBF')
  assert.match(temaPagina('aura', 'claro').portada.fondo, /#FFBC92.*#EEE47D/)
  assert.match(temaPagina('rosa', 'oscuro').portada.fondo, /90deg, #C25777, #0E090E/)
  assert.equal(temaPagina('rosa', 'oscuro').nombre, 'Carmesí')
  assert.equal(nombrePlantilla('rosa', 'claro'), 'Rosa')
})

test('la portada se lee en las 12: textos y botones', () => {
  for (const [id, m] of todas) {
    const p = temaPagina(id, m).portada
    assert.ok(contraste(rgb(p.boton), rgb(p.botonTxt)) >= 4.5, `botón ${id} ${m}`)
    assert.ok(contraste(rgb(p.barraBoton), rgb(p.barraBotonTxt)) >= 4.5, `botón de la barra ${id} ${m}`)
    for (const f of extremos(p.fondo)) {
      const bajo = p.pie ? mezcla(f, rgb(p.pie.color), p.pie.fuerza) : f
      for (const k of ['nombre', 'bio', 'especialidad']) {
        const c = contraste(rgb(p[k]), bajo)
        // el lado rosa pleno de Carmesí queda fuera del texto (la columna está centrada): se mide con el velo
        const c2 = p.velo ? Math.max(c, contraste(rgb(p[k]), mezcla(f, rgb(p.velo.color), p.velo.fuerza))) : c
        // claras: Priscila pidió el degradé 13% más transparente; piso 4 en el peor punto del fondo, y el texto lleva además su halo oscuro
        assert.ok(c2 >= (p.pie ? 4 : 4.5), `${k} ${id} ${m}: ${c2.toFixed(2)}`)
      }
    }
  }
})

test('el resto de la página se lee en las que cambiaron de color', () => {
  for (const [id, m] of [['verde', 'claro'], ['verde', 'oscuro'], ['aura', 'claro'], ['aura', 'oscuro'], ['rosa', 'oscuro']]) {
    const t = temaPagina(id, m)
    for (const f of ['bg', 'banda', 'superficie', 'chip']) for (const k of ['text', 'cream']) {
      const c = contraste(rgb(t[k]), rgb(t[f])); assert.ok(c >= 4.5, `${k} sobre ${f} ${id} ${m}: ${c.toFixed(2)}`)
    }
    for (const f of ['bg', 'banda', 'superficie']) for (const k of ['primary', 'textDim']) {
      const c = contraste(rgb(t[k]), rgb(t[f])); assert.ok(c >= 4, `${k} sobre ${f} ${id} ${m}: ${c.toFixed(2)}`)
    }
    for (const [a, b] of [['acento', 'sobreAcento'], ['final', 'finalTxt'], ['final', 'finalSuave'], ['ctaFinalFondo', 'ctaFinalTxt'], ['chip', 'chipTxt']]) {
      const c = contraste(rgb(t[a]), rgb(t[b])); assert.ok(c >= 4.5, `${b} sobre ${a} ${id} ${m}: ${c.toFixed(2)}`)
    }
  }
})

test('degradé del pie: empieza transparente, un solo color y nunca baja', () => {
  const d = degradePie({ color: '#191020', fuerza: 0.6 })
  const a = [...d.matchAll(/rgba\(25,16,32,([\d.]+)\)/g)].map(x => +x[1])
  assert.equal(a[0], 0); assert.equal(a.at(-1), 0.78); assert.equal(a.length, 10)
  a.reduce((x, y) => { assert.ok(y >= x); return y })
})

test('degradé lateral (compu): de transparente a pleno, sin escalón que parezca una línea', () => {
  const a = [...degradeLateral({ color: '#191020', fuerza: 0.6 }).matchAll(/rgba\(25,16,32,([\d.]+)\)/g)].map(x => +x[1])
  assert.equal(a[0], 0); assert.equal(a.at(-1), 0.54)
  const saltos = a.slice(1).map((y, i) => y - a[i])
  assert.ok(saltos.every(x => x >= 0)); assert.ok(saltos.at(-1) < 0.01 && saltos[0] < 0.01) // arranca y frena suave
})

test('existen todas las imágenes de los fondos', () => {
  const hay = f => existsSync(new URL(`../public/fondos/${f}`, import.meta.url))
  for (const f of ['grano.png', 'herbal.webp', 'constelaciones.webp']) assert.ok(hay(f), f)
  for (const [id, m] of todas) { const { clave } = temaPagina(id, m).portada; assert.ok(hay(`aura-${clave}.webp`) && hay(`aura-${clave}-ancho.webp`), clave) }
})

test('columna faltante: saca solo la que falta y no reintenta con otros errores', async () => {
  const { columnaFaltante } = await import('./columnasNuevas.ts')
  const d = { fondo_estilo: 'aura', template_modo: 'claro', bio: 'x' }
  assert.equal(columnaFaltante({ code: 'PGRST204', message: "Could not find the 'fondo_estilo' column of 'therapist_profiles' in the schema cache" }, d), 'fondo_estilo')
  assert.equal(columnaFaltante({ code: '42703', message: 'column "bio" does not exist' }, d), null)
  assert.equal(columnaFaltante({ code: '23505', message: 'duplicate key' }, d), null)
  assert.equal(columnaFaltante(null, d), null)
  assert.equal(columnaFaltante({ code: 'PGRST204', message: 'fondo_estilo column' }, { bio: 'x' }), null)
})
