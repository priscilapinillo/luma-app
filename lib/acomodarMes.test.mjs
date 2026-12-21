// Tests de «Acomodar el mes». Correr con: npm run test:acomodar
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acomodarMes, repartoSemana, ordenEtapas, topeEtapa, ORDENES } from './acomodarMes.ts'
import { normalizarContenido } from './contenidoAltar.ts'

// azar fijo para que los tests den siempre lo mismo
const semilla = (s = 7) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 }
const ritmo = (porSemana, a = 1, c = 1, v = 1) => ({ porSemana, reparto: { atraer: a, cultivar: c, convertir: v } })
const base = (items = [], pilares = [{ id: 'p1', nombre: 'Tarot' }, { id: 'p2', nombre: 'Mitos' }, { id: 'p3', nombre: 'Rituales' }]) =>
  normalizarContenido({ items, pilares, ganchos: [] })
// enero 2027: arranca viernes 1
const ENE = { anio: 2027, mes0: 0, hoy: '2027-01-01', limite: 500 }
const lunesDe = f => { const x = new Date(f + 'T12:00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toISOString().slice(0, 10) }
const porSemana = items => { const m = new Map(); for (const i of items) if (i.fecha) { const k = lunesDe(i.fecha); m.set(k, [...(m.get(k) || []), i]) } return m }

test('reparto: respeta el de la estrategia y escala si no cierra', () => {
  assert.deepEqual(repartoSemana(3, { atraer: 1, cultivar: 1, convertir: 1 }), { atraer: 1, cultivar: 1, convertir: 1 })
  assert.deepEqual(repartoSemana(4, { atraer: 1, cultivar: 1, convertir: 1 }), { atraer: 2, cultivar: 1, convertir: 1 })
  assert.deepEqual(repartoSemana(5, { atraer: 0, cultivar: 0, convertir: 0 }), { atraer: 2, cultivar: 2, convertir: 1 })
})

test('reparto: nunca más de 2 de la misma etapa por semana (con ritmos de hasta 6)', () => {
  assert.deepEqual(repartoSemana(3, { atraer: 0, cultivar: 0, convertir: 3 }), { atraer: 1, cultivar: 0, convertir: 2 })
  for (let n = 1; n <= 6; n++) for (const e of Object.values(repartoSemana(n, { atraer: 0, cultivar: 0, convertir: 9 }))) assert.ok(e <= 2)
  assert.equal(topeEtapa(9), 3)
})

test('orden de etapas: nunca dos iguales seguidas si se puede', () => {
  for (let g = 0; g < ORDENES; g++) {
    const o = ordenEtapas({ atraer: 2, cultivar: 2, convertir: 1 }, g)
    assert.equal(o.length, 5)
    for (let k = 1; k < o.length; k++) assert.notEqual(o[k], o[k - 1])
  }
})

test('acomoda 3 por semana sin repetir etapa más de 2 veces y sin semanas de un solo tipo', () => {
  const p = acomodarMes(base(), { ...ENE, ritmo: ritmo(3), orden: 0, azar: semilla() })
  const semanas = porSemana(p.datos.items)
  for (const [, xs] of semanas) {
    const c = {}; for (const i of xs) c[i.embudo] = (c[i.embudo] || 0) + 1
    for (const v of Object.values(c)) assert.ok(v <= 2)
    if (xs.length >= 3) assert.ok(Object.keys(c).length >= 2, 'una semana entera de lo mismo')
  }
  // semanas completas de enero (4 al 10, 11 al 17, 18 al 24, 25 al 31) tienen 3
  for (const l of ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25']) assert.equal(semanas.get(l).length, 3)
})

test('rota pilares: nunca el mismo pilar en dos piezas seguidas', () => {
  const p = acomodarMes(base(), { ...ENE, ritmo: ritmo(4), orden: 2, azar: semilla() })
  const xs = p.datos.items.filter(i => i.fecha).sort((a, b) => a.fecha.localeCompare(b.fecha))
  for (let k = 1; k < xs.length; k++) assert.notEqual(xs[k].pilar, xs[k - 1].pilar)
})

test('no toca días pasados ni lo ya agendado', () => {
  const fija = { id: 'f1', titulo: 'Ya agendada', fecha: '2027-01-12', estado: 'listo', formato: 'reel', embudo: 'convertir' }
  const p = acomodarMes(base([fija]), { ...ENE, hoy: '2027-01-11', ritmo: ritmo(3), orden: 1, azar: semilla() })
  assert.ok(p.datos.items.every(i => !i.fecha || i.fecha >= '2027-01-11' || i.id === 'f1'))
  assert.equal(p.datos.items.find(i => i.id === 'f1').fecha, '2027-01-12')
  // la semana del 11 cuenta la fija: 2 nuevas, ninguna de convertir
  const sem = porSemana(p.datos.items).get('2027-01-11')
  assert.equal(sem.length, 3)
  assert.equal(sem.filter(i => i.embudo === 'convertir').length, 1)
})

test('usa primero las ideas sin fecha de la etapa; lo que falta queda como lugar para llenar', () => {
  const ideas = [
    { id: 'i1', titulo: 'Idea atraer', fecha: null, estado: 'idea', formato: 'reel', embudo: 'atraer', pilar: 'p1' },
    { id: 'i2', titulo: 'Idea publicada', fecha: null, estado: 'publicado', formato: 'reel', embudo: 'cultivar' },
  ]
  const p = acomodarMes(base(ideas), { ...ENE, ritmo: ritmo(3), orden: 0, azar: semilla() })
  assert.ok(p.agendadas.includes('i1'))
  assert.ok(!p.agendadas.includes('i2'))
  assert.equal(p.datos.items.find(i => i.id === 'i2').fecha, null)
  assert.ok(p.nuevas.length > 0)
  assert.ok(p.datos.items.filter(i => p.nuevas.includes(i.id)).every(i => i.lugar === true && i.embudo))
})

test('respeta el límite de piezas del plan', () => {
  const p = acomodarMes(base(), { ...ENE, limite: 4, ritmo: ritmo(3), orden: 0, azar: semilla() })
  assert.equal(p.nuevas.length, 4)
  assert.ok(p.sinLugar > 0)
  assert.match(p.aviso, /límite/)
})

test('sin ritmo, mes pasado o mes lleno: no cambia nada y avisa', () => {
  const c = base()
  assert.equal(acomodarMes(c, { ...ENE, ritmo: ritmo(0), orden: 0 }).datos, c)
  assert.match(acomodarMes(c, { ...ENE, hoy: '2027-02-01', ritmo: ritmo(3), orden: 0 }).aviso, /ya pasó/)
  const lleno = acomodarMes(c, { ...ENE, ritmo: ritmo(3), orden: 0, azar: semilla() }).datos
  const otra = acomodarMes(lleno, { ...ENE, ritmo: ritmo(3), orden: 3, azar: semilla() })
  assert.equal(otra.nuevas.length + otra.agendadas.length, 0)
  assert.match(otra.aviso, /completo/)
})

test('cada orden da una propuesta distinta', () => {
  const firmas = new Set()
  for (let o = 0; o < ORDENES; o++) {
    const p = acomodarMes(base(), { ...ENE, ritmo: ritmo(3), orden: o, azar: semilla(3) })
    firmas.add(p.datos.items.map(i => i.fecha + i.embudo).sort().join('|'))
  }
  assert.ok(firmas.size >= 4)
})

test('sin pilares funciona igual', () => {
  const p = acomodarMes(base([], []), { ...ENE, ritmo: ritmo(3), orden: 0, azar: semilla() })
  assert.ok(p.nuevas.length > 0)
  assert.ok(p.datos.items.every(i => i.pilar === undefined))
})
