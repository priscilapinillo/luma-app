// Wrapped Brujil · lado servidor (solo se importa desde app/api/wrapped-brujil). Usa la clave de servidor:
// por eso CADA consulta filtra por la usuaria del pedido, que se valida con su sesión (nunca con lo que mande el navegador).
//
// QUÉ DEBE HACER
// 1. Leer las filas crudas de UNA profesional (sesiones, servicios, pizarras, documentos, plantillas) y pasarlas al motor.
// 2. Traer los deciles de todas las usuarias (función SQL que devuelve solo números) con caché de 6 horas.
// 3. Leer y avanzar el estado pendiente / visto / completado.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - Más de 1000 sesiones (límite de Supabase por consulta): se pide de a páginas, con tope de 50 páginas.
// - Una tabla o función que todavía no existe (SQL sin aplicar): se detecta y se usa el respaldo
//   (umbrales fijos / estado en el dispositivo) en vez de fallar.
// - La base tarda o falla: los errores suben a la API, que responde un mensaje claro con "reintentar".
// - Muchas recargas seguidas: el resumen de cada usuaria queda 2 minutos en memoria (no se recalcula en cada F5).
// - Privacidad: de los pacientes solo se lee patient_id para CONTAR; nunca nombres. El resumen que sale no tiene ids.
// - Dos pestañas escribiendo el estado a la vez: la función SQL lo resuelve en una sola operación (gana el más avanzado).
import { db } from '@/lib/planLuma'
import { ANIO_ENV, VENTANA_ENV } from './config.ts'
import {
  armarResumen, calcularCursos, calcularFinanzas, calcularMetricas, esEstado, estadoVentana, periodoResumen,
  type EstadoWrapped, type PizarraCruda, type Referencias, type Resumen, type SesionCruda,
} from './motor.ts'

export function ventanaYPeriodo(ahora = Date.now()) {
  return {
    ventana: estadoVentana(ahora, VENTANA_ENV.inicio, VENTANA_ENV.fin),
    periodo: periodoResumen(ahora, ANIO_ENV, VENTANA_ENV.inicio),
  }
}

/** Errores que significan "esto todavía no existe en la base" (falta correr SQL-wrapped-brujil.sql). */
export function faltaSQL(e: { code?: string; message?: string } | null | undefined) {
  if (!e) return false
  return ['42P01', '42883', 'PGRST202', 'PGRST205'].includes(String(e.code)) || /does not exist|schema cache|Could not find/i.test(String(e.message))
}

// ── referencias (deciles de todas) ──────────────────────────────────────────────────────────────
let cacheRefs: { clave: string; t: number; valor: Referencias } | null = null
const SEIS_HORAS = 6 * 3600000
export async function referencias(desde: string, hasta: string): Promise<Referencias> {
  const clave = `${desde}|${hasta.slice(0, 7)}` // por mes: alcanza para comparar y no recalcula a cada rato
  if (cacheRefs && cacheRefs.clave === clave && Date.now() - cacheRefs.t < SEIS_HORAS) return cacheRefs.valor
  const { data, error } = await db().rpc('wrapped_brujil_referencias', { p_desde: desde, p_hasta: hasta })
  if (error) {
    if (!faltaSQL(error)) console.error('wrapped referencias:', error.message)
    return null // respaldo: umbrales absolutos
  }
  const valor = data && typeof data === 'object' ? (data as Referencias) : null
  cacheRefs = { clave, t: Date.now(), valor }
  return valor
}

// ── datos de una profesional ────────────────────────────────────────────────────────────────────
const cacheResumen = new Map<string, { t: number; r: Resumen }>()
const DOS_MIN = 120000

// Todas sus sesiones (de siempre): el motor filtra el año para las tarjetas de trabajo, y finanzas usa todo
// ("desde que usás Luma"). De las pacientes solo se pide patient_id, para contar.
async function sesionesDe(userId: string): Promise<SesionCruda[]> {
  const s = db()
  const filas: SesionCruda[] = []
  for (let pagina = 0; pagina < 50; pagina++) {
    const { data, error } = await s.from('sessions')
      .select('fecha, hora, duracion, servicio_nombre, service_id, patient_id, estado_sesion, tipo_servicio, estado_pago, precio, sena, moneda, precio_usd')
      .eq('user_id', userId)
      .order('fecha', { ascending: true }).range(pagina * 1000, pagina * 1000 + 999)
    if (error) throw new Error('sesiones: ' + error.message)
    filas.push(...((data || []) as SesionCruda[]))
    if (!data || data.length < 1000) break
  }
  return filas
}

export async function resumenDeUsuaria(userId: string, periodo: { anio: number; desde: string; hasta: string }): Promise<Resumen> {
  const clave = `${userId}|${periodo.hasta}`
  const guardado = cacheResumen.get(clave)
  if (guardado && Date.now() - guardado.t < DOS_MIN) return guardado.r

  const s = db()
  const [sesiones, servicios, pizarras, documentos, perfil, links, refs, cursos, inscripciones, pagosCursos] = await Promise.all([
    sesionesDe(userId),
    s.from('services').select('id, nombre').eq('user_id', userId),
    s.from('pizarras').select('plantilla, datos').eq('user_id', userId).is('borrada_en', null),
    s.from('documentos').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('borrada_en', null),
    s.from('therapist_profiles').select('nombre_profesional, template, template_modo').eq('user_id', userId).maybeSingle(),
    s.from('luma_links_profiles').select('template, template_modo').eq('auth_user_id', userId).maybeSingle(),
    referencias(periodo.desde, periodo.hasta),
    s.from('courses').select('estado').eq('user_id', userId),
    s.from('enrollments').select('person_id, estado').eq('terapeuta_id', userId).limit(20000),
    s.from('course_payments').select('monto, monto_usd, fecha').eq('terapeuta_id', userId).limit(20000),
  ])
  if (pizarras.error) throw new Error('pizarras: ' + pizarras.error.message)
  // servicios, documentos y Luma Links son opcionales: si fallan, se cuentan como vacíos (la tarjeta celebra igual)
  const nombresServicios: Record<string, string> = {}
  for (const x of (servicios.data || []) as { id: string; nombre: string }[]) if (x?.id) nombresServicios[x.id] = x.nombre

  const metricas = calcularMetricas({
    sesiones, pizarras: (pizarras.data || []) as PizarraCruda[],
    documentos: documentos.error ? 0 : documentos.count, nombresServicios, periodo,
  })
  // finanzas y cursos: si alguna tabla falla, esa parte queda vacía (su tarjeta celebra igual) y el resto sigue
  metricas.finanzas = calcularFinanzas({ sesiones, pagosCursos: pagosCursos.error ? [] : pagosCursos.data })
  metricas.cursos = calcularCursos({
    cursos: cursos.error ? [] : cursos.data, inscripciones: inscripciones.error ? [] : inscripciones.data,
    pagosCursos: pagosCursos.error ? [] : pagosCursos.data,
  })
  const p = perfil.data as { nombre_profesional?: string; template?: string; template_modo?: string } | null
  const l = links.data as { template?: string; template_modo?: string } | null
  const r = armarResumen({
    anio: periodo.anio, nombre: p?.nombre_profesional, metricas, refs,
    usos: {
      paginaReservas: p ? { template: p.template, modo: p.template_modo } : null,
      lumaLinks: l ? { template: l.template, modo: l.template_modo } : null,
    },
  })
  if (cacheResumen.size > 500) cacheResumen.clear()
  cacheResumen.set(clave, { t: Date.now(), r })
  return r
}

export async function esProfesional(userId: string) {
  const { data, error } = await db().from('subscriptions').select('user_id').eq('user_id', userId).maybeSingle()
  return !error && !!data
}

// ── estado ──────────────────────────────────────────────────────────────────────────────────────
export type RespuestaEstado = { estado: EstadoWrapped | null; persistencia: 'base' | 'local' }

export async function leerEstado(userId: string, edicion: string): Promise<RespuestaEstado> {
  const { data, error } = await db().from('wrapped_brujil_estado').select('estado').eq('user_id', userId).eq('edicion', edicion).maybeSingle()
  if (error) {
    if (faltaSQL(error)) return { estado: null, persistencia: 'local' }
    throw new Error('estado: ' + error.message)
  }
  return { estado: esEstado(data?.estado) ? data.estado : null, persistencia: 'base' }
}

export async function avanzarEstado(userId: string, edicion: string, estado: EstadoWrapped): Promise<RespuestaEstado> {
  const { data, error } = await db().rpc('wrapped_brujil_avanzar', { p_user: userId, p_edicion: edicion, p_estado: estado })
  if (error) {
    if (faltaSQL(error)) return { estado, persistencia: 'local' }
    throw new Error('avanzar: ' + error.message)
  }
  return { estado: esEstado(data) ? data : estado, persistencia: 'base' }
}
