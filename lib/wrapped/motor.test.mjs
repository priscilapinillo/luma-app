// Tests del Wrapped Brujil: cálculo del arquetipo, estados del pop-up, flag de fechas, métricas y textos.
// Correr con:  npm run test:wrapped
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  estadoVentana, periodoResumen, calcularMetricas, normalizar, banda, elegirArquetipo, calcularEnergia,
  combinarEstados, decidirInicio, armarResumen, fechaArgentina, METRICAS_VACIAS,
} from './motor.ts'
import { textosTarjetas, duracionAmigable } from './textos.ts'
import { METRICAS_DEMO, DEMOS, usoDemo } from './demo.ts'
import { PLANTILLAS_IDS } from './config.ts'

const AR = (s) => Date.parse(s + '-03:00') // hora de Argentina

// ── Flag de fechas ─────────────────────────────────────────────────────────────────────────────
test('ventana: abierta dentro del rango, cerrada antes y después', () => {
  assert.equal(estadoVentana(AR('2026-12-04T00:00:00'), '2026-12-04', '2026-12-18').activa, true)
  assert.equal(estadoVentana(AR('2026-12-03T23:59:59'), '2026-12-04', '2026-12-18').motivo, 'antes')
  assert.equal(estadoVentana(AR('2026-12-19T00:00:00'), '2026-12-04', '2026-12-18').motivo, 'despues')
})
test('ventana: el último día es inclusivo hasta las 23:59:59.999 de Argentina (cruce de medianoche)', () => {
  assert.equal(estadoVentana(AR('2026-12-18T23:59:59.999'), '2026-12-04', '2026-12-18').activa, true)
  // 23:30 en Argentina ya es el día siguiente en UTC: no tiene que cerrarse antes de tiempo
  assert.equal(estadoVentana(Date.parse('2026-12-19T02:30:00Z'), '2026-12-04', '2026-12-18').activa, true)
  assert.equal(estadoVentana(Date.parse('2026-12-19T03:00:00Z'), '2026-12-04', '2026-12-18').activa, false)
})
test('ventana: menos de 7 días, fechas vacías, inválidas o invertidas → cerrada', () => {
  assert.equal(estadoVentana(AR('2026-12-05T12:00:00'), '2026-12-04', '2026-12-09').motivo, 'corta')
  assert.equal(estadoVentana(AR('2026-12-05T12:00:00'), '2026-12-04', '2026-12-10').activa, true) // justo 7 días
  assert.equal(estadoVentana(Date.now(), '', '').motivo, 'sin-fechas')
  assert.equal(estadoVentana(Date.now(), undefined, null).activa, false)
  assert.equal(estadoVentana(Date.now(), '2026-02-30', '2026-03-30').motivo, 'sin-fechas')
  assert.equal(estadoVentana(Date.now(), '2026-12-18', '2026-12-04').activa, false)
  assert.equal(estadoVentana(NaN, '2026-12-04', '2026-12-18').activa, false)
})
test('período: del 1/1 al día de hoy en Argentina; año configurable', () => {
  assert.deepEqual(periodoResumen(AR('2026-12-10T10:00:00'), '2026', '2026-12-04'), { anio: 2026, desde: '2026-01-01', hasta: '2026-12-10' })
  assert.deepEqual(periodoResumen(AR('2027-01-03T10:00:00'), '', '2026-12-28'), { anio: 2026, desde: '2026-01-01', hasta: '2026-12-31' })
  assert.equal(fechaArgentina(Date.parse('2026-12-11T02:00:00Z')), '2026-12-10')
})

// ── Estados del pop-up / widget ────────────────────────────────────────────────────────────────
test('pop-up: solo la primera vez, y nunca con la ventana cerrada o cargando', () => {
  assert.deepEqual(decidirInicio({ ventanaActiva: true, cargando: false, estado: null }), { popup: true, widget: null })
  assert.deepEqual(decidirInicio({ ventanaActiva: true, cargando: false, estado: 'pendiente' }), { popup: false, widget: 'pendiente' })
  assert.deepEqual(decidirInicio({ ventanaActiva: true, cargando: false, estado: 'completado' }), { popup: false, widget: 'completado' })
  assert.deepEqual(decidirInicio({ ventanaActiva: false, cargando: false, estado: null }), { popup: false, widget: null })
  assert.deepEqual(decidirInicio({ ventanaActiva: true, cargando: true, estado: null }), { popup: false, widget: null })
  assert.deepEqual(decidirInicio({ ventanaActiva: true, cargando: false, estado: null, sinConexion: true }), { popup: false, widget: 'pendiente' })
})
test('estados: nunca retroceden (dos pestañas, recarga, respaldo local)', () => {
  assert.equal(combinarEstados('completado', 'pendiente'), 'completado')
  assert.equal(combinarEstados('pendiente', 'visto'), 'visto')
  assert.equal(combinarEstados(null, undefined, 'basura'), null)
  assert.equal(combinarEstados('visto', 'visto'), 'visto') // idempotente
})

// ── Métricas ───────────────────────────────────────────────────────────────────────────────────
const periodo = { desde: '2026-01-01', hasta: '2026-12-10' }
test('métricas: vacías y con basura no rompen', () => {
  assert.deepEqual(calcularMetricas({ periodo }), METRICAS_VACIAS)
  const m = calcularMetricas({
    periodo, documentos: NaN,
    sesiones: [null, {}, { fecha: '' }, { fecha: '2026-13-01' }, { fecha: '2026-05-05T10:00:00', duracion: NaN, estado_sesion: null }],
    pizarras: [null, { plantilla: 'libre', datos: null }, { plantilla: 'planner', datos: { items: 'no' } }, { plantilla: 'banco' }],
  })
  assert.equal(m.sesiones, 1)
  assert.equal(m.minutos, 60) // duración inválida → 60 por defecto
  assert.equal(m.pizarras, 1)
  assert.equal(m.guiones, 0)
})
test('métricas: cuentan solo lo del período, sin canceladas; personas sin duplicar', () => {
  const s = (fecha, extra = {}) => ({ fecha, hora: fecha.slice(11, 16), duracion: 60, patient_id: 'p1', servicio_nombre: 'Tarot', estado_sesion: 'confirmada', ...extra })
  const m = calcularMetricas({
    periodo,
    sesiones: [
      s('2026-03-03T19:00:00'), s('2026-03-10T19:00:00', { patient_id: 'p2' }), s('2026-03-17T19:00:00', { duracion: 90 }),
      s('2026-03-18T10:00:00', { estado_sesion: 'cancelada' }), s('2025-12-31T10:00:00'), s('2026-12-20T10:00:00'), // fuera
      s('2026-04-01T11:00:00', { servicio_nombre: 'Reiki', tipo_servicio: 'entrega', duracion: 5000 }),
    ],
  })
  assert.equal(m.sesiones, 4)
  assert.equal(m.minutos, 60 + 60 + 90 + 600) // tope de 10 h por sesión
  assert.equal(m.personas, 2)
  assert.deepEqual(m.topServicios, [{ nombre: 'Tarot', cantidad: 3 }, { nombre: 'Reiki', cantidad: 1 }])
  assert.deepEqual(m.horaBruja, { dia: 1, hora: 19, cantidad: 3 }) // martes 19 h (la entrega no cuenta)
})
test('métricas: top servicios usa el nombre actual del servicio y desempata alfabéticamente', () => {
  const m = calcularMetricas({
    periodo, nombresServicios: { a: 'Tarot (nuevo nombre)' },
    sesiones: [
      { fecha: '2026-02-02', service_id: 'a', servicio_nombre: 'Tarot viejo' },
      { fecha: '2026-02-03', servicio_nombre: 'Zodíaco' }, { fecha: '2026-02-04', servicio_nombre: 'Astrología' },
    ],
  })
  assert.deepEqual(m.topServicios.map(x => x.nombre), ['Astrología', 'Tarot (nuevo nombre)', 'Zodíaco'])
  assert.equal(m.horaBruja, null) // sin horarios suficientes
})
test('métricas: calendario (planificado vs publicado), ideas, pizarras y semanas', () => {
  const m = calcularMetricas({
    periodo, documentos: 3,
    pizarras: [
      { plantilla: 'libre', datos: { piezas: [1, 2, 3], flechas: [1] } },
      { plantilla: 'libre', datos: { piezas: [1] } },
      { plantilla: 'banco', datos: { items: [{ id: 1 }, { id: 2 }] } },
      { plantilla: 'planner', datos: { items: [
        { fecha: '2026-06-01', estado: 'publicado' }, { fecha: '2026-06-02', estado: 'idea' }, // misma semana
        { fecha: '2026-06-15', estado: 'listo' }, { fecha: null, estado: 'publicado' }, { fecha: null, estado: 'idea' },
        { fecha: '2025-06-01', estado: 'publicado' }, // otro año
      ] } },
    ],
  })
  assert.equal(m.pizarras, 2)
  assert.equal(m.conexiones, 5)
  assert.equal(m.ideas, 8)
  assert.equal(m.planificados, 4)
  assert.equal(m.publicados, 2)
  assert.equal(m.semanasActivas, 2)
  assert.equal(m.guiones, 3)
  assert.ok(m.publicados <= m.planificados)
})

// ── Normalización ──────────────────────────────────────────────────────────────────────────────
test('normalización: absoluta si hay pocas usuarias, percentil si hay suficientes', () => {
  assert.equal(normalizar('pizarras', 0, null).score, 0)
  assert.equal(normalizar('pizarras', 6, null).score, 1)
  assert.equal(normalizar('pizarras', 600, null).score, 1)
  const pocas = { n: 5, deciles: { pizarras: [0, 0, 0, 0, 1, 1, 2, 3, 5] } }
  assert.equal(normalizar('pizarras', 3, pocas).modo, 'absoluto')
  const muchas = { n: 200, deciles: { pizarras: [0, 0, 0, 0, 1, 1, 2, 3, 5] } }
  const s = normalizar('pizarras', 2, muchas)
  assert.equal(s.modo, 'percentil')
  assert.ok(s.score >= 0.7 && s.score <= 0.8, `score ${s.score}`)
  assert.ok(normalizar('pizarras', 50, muchas).score <= 1)
  assert.equal(normalizar('pizarras', NaN, muchas).score, 0)
  // deciles rotos → respaldo absoluto
  assert.equal(normalizar('pizarras', 2, { n: 200, deciles: { pizarras: [1, 2] } }).modo, 'absoluto')
})
test('bandas: 0 es "nada", el resto se reparte entre poco y mucho', () => {
  assert.equal(banda({ valor: 0, score: 0, modo: 'absoluto' }), 'nada')
  assert.equal(banda({ valor: 1, score: 0.1, modo: 'absoluto' }), 'poco')
  assert.equal(banda({ valor: 9, score: 0.9, modo: 'absoluto' }), 'mucho')
})

// ── Arquetipo y energía ────────────────────────────────────────────────────────────────────────
test('arquetipo: los cuatro cuadrantes', () => {
  assert.equal(elegirArquetipo(0.8, 0.8, 4), 'emperatriz')
  assert.equal(elegirArquetipo(0.8, 0.2, 4), 'mago')
  assert.equal(elegirArquetipo(0.1, 0.8, 0), 'carro')
  assert.equal(elegirArquetipo(0.2, 0.8, 1), 'carro') // casi sin creatividad también es El Carro
  assert.equal(elegirArquetipo(0.4, 0.8, 2), 'loco')
  assert.equal(elegirArquetipo(0, 0, 0), 'loco')
})
test('arquetipo: cada perfil de ejemplo cae donde corresponde (y es determinístico)', () => {
  const esperado = { emperatriz: 'emperatriz', mago: 'mago', carro: 'carro', loco: 'loco', vacia: 'loco', enorme: 'emperatriz' }
  for (const id of DEMOS) {
    const r1 = armarResumen({ anio: 2026, metricas: METRICAS_DEMO[id], refs: null, usos: usoDemo('luna', 'oscuro') })
    const r2 = armarResumen({ anio: 2026, metricas: METRICAS_DEMO[id], refs: null, usos: usoDemo('luna', 'oscuro') })
    assert.equal(r1.arquetipo, esperado[id], id)
    assert.deepEqual(r1, r2)
    assert.ok(r1.creatividad >= 0 && r1.creatividad <= 1 && r1.ejecucion >= 0 && r1.ejecucion <= 1)
  }
})
test('energía: dominante, secundaria, modo oscuro y valores raros', () => {
  const a = calcularEnergia({ paginaReservas: { template: 'rosa', modo: 'claro' }, lumaLinks: { template: 'verde', modo: 'claro' } })
  assert.equal(a.dominante, 'rosa'); assert.equal(a.secundaria, 'verde'); assert.equal(a.modo, 'claro')
  const b = calcularEnergia({ paginaReservas: { template: 'tierra', modo: 'oscuro' } })
  assert.equal(b.dominante, 'tierra'); assert.equal(b.secundaria, 'luna') // el modo oscuro suma energía oscura
  const c = calcularEnergia({ paginaReservas: { template: 'emprende' }, lumaLinks: { template: 'cualquiera' } })
  assert.equal(c.dominante, 'luna'); assert.equal(c.secundaria, null)
  assert.equal(calcularEnergia({}).dominante, 'luna')
  const d = calcularEnergia({ paginaReservas: { template: 'aura', modo: 'claro' }, lumaLinks: { template: 'aura', modo: 'oscuro' } })
  assert.equal(d.dominante, 'aura'); assert.equal(d.modo, 'claro') // manda la página de reservas (pesa más)
})
test('nombre final: arquetipo + energía', () => {
  const r = armarResumen({ anio: 2026, metricas: METRICAS_DEMO.mago, refs: null, usos: usoDemo('luna', 'oscuro') })
  assert.equal(r.nombreFinal, 'El Mago de energía mística')
})

// ── Textos: regla de oro ───────────────────────────────────────────────────────────────────────
const PROHIBIDAS = /\b(apenas|falt[aóo]\w*|todav[ií]a|a[uú]n no|deber[ií]as|mejorar|solamente|s[oó]lo|sin nada|nadie|ning[uú]n[ao]?|cero|0 )\b/i
test('textos: ninguna variante sugiere que algo falta, para todos los perfiles y plantillas', () => {
  for (const id of DEMOS) for (const p of PLANTILLAS_IDS) for (const modo of ['claro', 'oscuro']) {
    const r = armarResumen({ anio: 2026, nombre: 'Luna Estrella', metricas: METRICAS_DEMO[id], refs: null, usos: usoDemo(p, modo) })
    for (const t of textosTarjetas(r)) {
      const todo = [t.eyebrow, t.numero, t.etiqueta, t.frase, t.detalle, ...(t.lista || []).map(x => x.detalle)].filter(Boolean).join(' | ')
      assert.ok(!PROHIBIDAS.test(todo), `${id}/${p}/${t.id}: "${todo}"`)
      assert.ok(!/NaN|undefined|null|Infinity/.test(todo), `${id}/${t.id}: valor roto en "${todo}"`)
      assert.ok(!/\p{Extended_Pictographic}/u.test(todo), `${id}/${t.id}: emoji en "${todo}"`)
    }
  }
})
test('textos: 14 tarjetas en el orden pedido', () => {
  const r = armarResumen({ anio: 2026, metricas: METRICAS_DEMO.emperatriz, refs: null, usos: usoDemo('rosa', 'claro') })
  assert.deepEqual(textosTarjetas(r).map(t => t.id), ['portada', 'minutos', 'personas', 'servicios', 'horaBruja', 'finanzas', 'cursos', 'ideas', 'pizarras', 'guiones', 'calendario', 'color', 'arquetipo', 'final'])
})
test('duración amigable: días y medio, horas, minutos', () => {
  assert.equal(duracionAmigable(18000), '12 días y medio')
  assert.equal(duracionAmigable(1440 * 1.5), 'un día y medio')
  assert.equal(duracionAmigable(1440 * 1.9), '2 días')
  assert.equal(duracionAmigable(120), '2 horas')
  assert.equal(duracionAmigable(30), '30 minutos')
  assert.equal(duracionAmigable(NaN), '1 minuto')
})

test('frases del trabajo: celebratorias, sin ceros ni datos vacíos, máximo 3', async () => {
  const { frasesTrabajo } = await import('./textos.ts')
  for (const id of DEMOS) {
    const r = armarResumen({ anio: 2026, metricas: METRICAS_DEMO[id], refs: null, usos: usoDemo('rosa', 'claro') })
    const f = frasesTrabajo(r)
    assert.ok(f.length >= 2 && f.length <= 3, `${id}: ${f.length}`)
    for (const x of f) {
      assert.ok(!PROHIBIDAS.test(x), `${id}: "${x}"`)
      assert.ok(!/NaN|undefined|null/.test(x), `${id}: "${x}"`)
      assert.ok(x.length <= 90, `${id}: muy larga "${x}"`)
    }
  }
  const r = armarResumen({ anio: 2026, metricas: METRICAS_DEMO.emperatriz, refs: null, usos: usoDemo('rosa', 'claro') })
  assert.equal(frasesTrabajo(r)[0], 'Escuché 18.000 minutos a mis clientas, con mucho amor.')
})

// ── Finanzas (privadas) y cursos ───────────────────────────────────────────────────────────────
test('finanzas: mismas reglas que la pantalla de Finanzas (pagado + señas + cursos; USD aparte; sin canceladas)', async () => {
  const { calcularFinanzas } = await import('./motor.ts')
  const f = calcularFinanzas({
    sesiones: [
      { fecha: '2026-10-05T10:00:00', estado_pago: 'pagado', precio: 20000 },
      { fecha: '2026-11-05T10:00:00', estado_pago: 'pagado', precio: 30000 },
      { fecha: '2026-11-06T10:00:00', estado_pago: 'señado', precio: 30000, sena: 10000 },
      { fecha: '2026-11-07T10:00:00', estado_pago: 'pendiente', precio: 99999 },
      { fecha: '2026-11-08T10:00:00', estado_pago: 'pagado', precio: 50000, estado_sesion: 'cancelada' },
      { fecha: '2026-11-09T10:00:00', estado_pago: 'pagado', moneda: 'USD', precio: 0, precio_usd: 40 },
      { fecha: 'basura', estado_pago: 'pagado', precio: 'NaN' }, null,
    ],
    pagosCursos: [{ monto: 15000, fecha: '2026-11-20T15:00:00+00:00' }, { monto: 0, monto_usd: 25, fecha: '2026-11-21T00:00:00Z' }],
  })
  assert.equal(f.cobradoSesiones, 60000)
  assert.equal(f.cobradoCursos, 15000)
  assert.equal(f.cobrado, 75000)
  assert.equal(f.usd, 65)
  assert.deepEqual(f.mejorMes, { mes: '2026-11', monto: 55000 })
  assert.equal(f.sesionesCobradas, 3)
  const vacia = calcularFinanzas({})
  assert.equal(vacia.cobrado, 0); assert.equal(vacia.mejorMes, null)
})
test('cursos: personas con acceso (activa o baja) sin duplicar; ventas con monto', async () => {
  const { calcularCursos } = await import('./motor.ts')
  const c = calcularCursos({
    cursos: [{ estado: 'publicado' }, { estado: 'borrador' }, null],
    inscripciones: [{ person_id: 'a', estado: 'activa' }, { person_id: 'a', estado: 'baja' }, { person_id: 'b', estado: 'baja' }, { person_id: 'c', estado: 'pendiente_pago' }],
    pagosCursos: [{ monto: 100 }, { monto: 0, monto_usd: 10 }, { monto: 0 }],
  })
  assert.deepEqual(c, { creados: 2, publicados: 1, alumnas: 2, ventas: 2 })
})
test('privacidad: la plata NUNCA aparece en lo que se comparte; la tarjeta de finanzas está marcada como privada', async () => {
  const { frasesTrabajo } = await import('./textos.ts')
  for (const id of DEMOS) {
    const r = armarResumen({ anio: 2026, metricas: METRICAS_DEMO[id], refs: null, usos: usoDemo('luna', 'oscuro') })
    for (const f of frasesTrabajo(r)) assert.ok(!/[$]|USD|cobr|pesos/i.test(f), `${id}: "${f}"`)
    const fin = textosTarjetas(r).find(t => t.id === 'finanzas')
    assert.equal(fin.privada, true, id)
    const final = textosTarjetas(r).find(t => t.id === 'final')
    assert.ok(!/[$]|USD/.test(JSON.stringify(final)), id)
  }
})
