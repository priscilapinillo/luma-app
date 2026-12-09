// Cápsula del tiempo · SOLO SERVIDOR. La hora la decide el servidor; la base no deja leer la tabla a nadie más.
//
// QUÉ DEBE HACER
// 1. ahoraCapsula(): la hora real (o, SOLO en desarrollo, CAPSULA_FECHA_SIMULADA para probar antes de enero).
// 2. Leer la cápsula de UNA profesional y devolver su contenido SOLO cuando corresponde:
//    - borrador durante la creación (1 al 15/01) → sí (la está escribiendo),
//    - cerrada antes del 1/12 → NO (solo "está guardada"),
//    - desde el 1/12 → sí (se abre).
// 3. Fotos: enlaces de subida y de vista FIRMADOS y de corta duración, en un bucket privado.
// 4. Tareas de cada hora: avisos antes del cierre, cierre automático, aviso de apertura y limpieza de fotos huérfanas.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - Fecha simulada en producción: se ignora SIEMPRE (NODE_ENV === 'production'), aunque la variable exista.
// - Alguien pide la cápsula de otra: todo se busca por el userId que validó el servidor con la sesión.
// - Borrador que quedó abierto después del 15/01 (la tarea no corrió todavía): al leerlo se cierra en el momento.
// - Tarea que corre dos veces: avisos con marcarAviso (una sola vez cada uno) y cierre con "where estado = 'borrador'".
// - Ruta de foto armada a mano para pisar fotos ajenas: la ruta tiene que empezar con userId/año/consigna-.
// - SQL sin aplicar: las consultas fallan y todo responde "no existe" (nunca rompe el Inicio).
import { db, marcarAviso, evento } from '@/lib/planLuma'
import {
  ANIO_CAPSULA, AVISOS_ANTES_DEL_CIERRE_DIAS, FECHAS_CAPSULA, FOTO_MAX_BYTES, FOTO_TIPOS, MAX_FOTOS,
  contestadas, diasParaCierre, faseCapsula, limpiarRespuestas, type FaseCapsula, type Respuestas,
} from '@/lib/capsula'

const ARRANQUE = Date.now()
/** Hora de la cápsula. CAPSULA_FECHA_SIMULADA (p. ej. 2027-01-10T12:00:00-03:00) SOLO funciona fuera de producción. */
export function ahoraCapsula(): number {
  const sim = process.env.NODE_ENV !== 'production' ? Date.parse(process.env.CAPSULA_FECHA_SIMULADA || '') : NaN
  return Number.isFinite(sim) ? sim + (Date.now() - ARRANQUE) : Date.now()
}
export const faseAhora = (): FaseCapsula => faseCapsula(ahoraCapsula())

type Fila = { id: string; user_id: string; respuestas: Respuestas; fotos: (string | null)[]; estado: 'borrador' | 'sellada'; sellada_en: string | null; sellada_auto: boolean; abre_en: string; version: number }
const BUCKET = 'capsulas'

export async function esProfesional(userId: string) {
  const { data, error } = await db().from('subscriptions').select('user_id').eq('user_id', userId).maybeSingle()
  return !error && !!data
}

async function leerFila(userId: string): Promise<Fila | null> {
  const { data, error } = await db().from('luma_capsulas').select('*').eq('user_id', userId).eq('anio', ANIO_CAPSULA).maybeSingle()
  if (error) return null
  return data as Fila | null
}

async function urlsFotos(fotos: (string | null)[]) {
  const out: (string | null)[] = []
  for (let i = 0; i < MAX_FOTOS; i++) {
    const p = Array.isArray(fotos) ? fotos[i] : null
    if (!p) { out.push(null); continue }
    const { data } = await db().storage.from(BUCKET).createSignedUrl(p, 600) // 10 minutos
    out.push(data?.signedUrl || null)
  }
  return out
}

export type VistaCapsula = {
  fase: FaseCapsula; cierreMs: number; abreMs: number
  capsula: null | { estado: 'borrador' | 'sellada'; version: number; selladaAuto: boolean; contestadas: number
    respuestas?: Respuestas; fotos?: (string | null)[] }
}

/** Lo que puede ver la dueña AHORA. null = no existe para ella (404). */
export async function vistaCapsula(userId: string): Promise<VistaCapsula | null> {
  const ahora = ahoraCapsula()
  const fase = faseCapsula(ahora)
  if (fase === 'antes') return null
  let f = await leerFila(userId)
  const base = { fase, cierreMs: FECHAS_CAPSULA.finCreacion, abreMs: FECHAS_CAPSULA.lectura }
  if (!f) return fase === 'creacion' ? { ...base, capsula: null } : null
  // se pasó el 15/01 y la tarea de cada hora todavía no la cerró: se cierra ahora
  if (f.estado === 'borrador' && fase !== 'creacion') {
    await db().from('luma_capsulas').update({ estado: 'sellada', sellada_auto: true }).eq('id', f.id).eq('estado', 'borrador')
    f = { ...f, estado: 'sellada', sellada_auto: true }
  }
  const n = contestadas(f.respuestas || {}, f.fotos || []).size
  const capsula: NonNullable<VistaCapsula['capsula']> = { estado: f.estado, version: f.version, selladaAuto: f.sellada_auto, contestadas: n }
  const puedeLeer = (f.estado === 'borrador' && fase === 'creacion') || ahora >= Date.parse(f.abre_en)
  if (puedeLeer) { capsula.respuestas = f.respuestas || {}; capsula.fotos = await urlsFotos(f.fotos || []) }
  return { ...base, capsula }
}

export async function crearCapsula(userId: string) {
  if (faseAhora() !== 'creacion') return { ok: false as const, motivo: 'cerrada' }
  const { error } = await db().from('luma_capsulas').insert({ user_id: userId, anio: ANIO_CAPSULA, abre_en: new Date(FECHAS_CAPSULA.lectura).toISOString() })
  if (error && error.code !== '23505') { console.error('capsula: crear', error.message); return { ok: false as const, motivo: 'error' } }
  return { ok: true as const }
}

/** Guardar respuestas con la versión que tenía la pantalla. Si otro dispositivo guardó antes, devuelve la otra versión. */
export async function guardarRespuestas(userId: string, respuestas: unknown, version: number) {
  if (faseAhora() !== 'creacion') return { ok: false as const, motivo: 'cerrada' }
  const limpias = limpiarRespuestas(respuestas)
  const { data, error } = await db().from('luma_capsulas').update({ respuestas: limpias })
    .eq('user_id', userId).eq('anio', ANIO_CAPSULA).eq('estado', 'borrador').eq('version', version).select('version').maybeSingle()
  if (error) { console.error('capsula: guardar', error.message); return { ok: false as const, motivo: 'error' } }
  if (!data) {
    const f = await leerFila(userId)
    if (!f || f.estado !== 'borrador') return { ok: false as const, motivo: 'cerrada' }
    return { ok: false as const, motivo: 'conflicto', otra: { respuestas: f.respuestas, version: f.version } }
  }
  return { ok: true as const, version: (data as { version: number }).version }
}

export async function sellarCapsula(userId: string) {
  if (faseAhora() !== 'creacion') return { ok: false as const, motivo: 'cerrada' }
  const { data, error } = await db().from('luma_capsulas').update({ estado: 'sellada', sellada_auto: false })
    .eq('user_id', userId).eq('anio', ANIO_CAPSULA).eq('estado', 'borrador').select('id')
  if (error) { console.error('capsula: sellar', error.message); return { ok: false as const, motivo: 'error' } }
  return { ok: true as const, yaEstaba: !data?.length }
}

const prefijoFoto = (userId: string, n: number) => `${userId}/${ANIO_CAPSULA}/${n}-`

/** Enlace firmado para SUBIR una foto (consigna 1 o 2), solo durante la creación y en borrador. */
export async function urlSubidaFoto(userId: string, n: number, tipo: string, tamano: number) {
  if (faseAhora() !== 'creacion') return { ok: false as const, motivo: 'cerrada' }
  if (n !== 1 && n !== 2) return { ok: false as const, motivo: 'datos' }
  if (!FOTO_TIPOS.includes(tipo)) return { ok: false as const, motivo: 'formato' }
  if (!(tamano > 0 && tamano <= FOTO_MAX_BYTES)) return { ok: false as const, motivo: 'pesada' }
  const f = await leerFila(userId)
  if (!f || f.estado !== 'borrador') return { ok: false as const, motivo: 'cerrada' }
  const ext = tipo === 'image/png' ? 'png' : tipo === 'image/webp' ? 'webp' : 'jpg'
  const path = `${prefijoFoto(userId, n)}${Date.now()}.${ext}`
  const { data, error } = await db().storage.from(BUCKET).createSignedUploadUrl(path)
  if (error || !data) { console.error('capsula: url subida', error?.message); return { ok: false as const, motivo: 'error' } }
  return { ok: true as const, path, token: data.token }
}

/** Después de subir: se anota la foto (y se borra la anterior de esa consigna). */
export async function confirmarFoto(userId: string, n: number, path: string) {
  if (faseAhora() !== 'creacion') return { ok: false as const, motivo: 'cerrada' }
  if ((n !== 1 && n !== 2) || typeof path !== 'string' || !path.startsWith(prefijoFoto(userId, n)) || path.includes('..')) return { ok: false as const, motivo: 'datos' }
  const f = await leerFila(userId)
  if (!f || f.estado !== 'borrador') return { ok: false as const, motivo: 'cerrada' }
  const prueba = await db().storage.from(BUCKET).createSignedUrl(path, 600)
  if (prueba.error || !prueba.data?.signedUrl) return { ok: false as const, motivo: 'no_subio' }
  const fotos = [...(Array.isArray(f.fotos) ? f.fotos : [null, null])].slice(0, MAX_FOTOS)
  while (fotos.length < MAX_FOTOS) fotos.push(null)
  const anterior = fotos[n - 1]
  fotos[n - 1] = path
  const { error } = await db().from('luma_capsulas').update({ fotos }).eq('id', f.id).eq('estado', 'borrador')
  if (error) { console.error('capsula: confirmar foto', error.message); return { ok: false as const, motivo: 'error' } }
  if (anterior && anterior !== path) await db().storage.from(BUCKET).remove([anterior]).catch(() => null)
  return { ok: true as const, url: prueba.data.signedUrl }
}

export async function quitarFoto(userId: string, n: number) {
  if (faseAhora() !== 'creacion') return { ok: false as const, motivo: 'cerrada' }
  const f = await leerFila(userId)
  if (!f || f.estado !== 'borrador' || (n !== 1 && n !== 2)) return { ok: false as const, motivo: 'cerrada' }
  const fotos = [...(Array.isArray(f.fotos) ? f.fotos : [null, null])]
  const anterior = fotos[n - 1]
  fotos[n - 1] = null
  const { error } = await db().from('luma_capsulas').update({ fotos }).eq('id', f.id).eq('estado', 'borrador')
  if (error) return { ok: false as const, motivo: 'error' }
  if (anterior) await db().storage.from(BUCKET).remove([anterior]).catch(() => null)
  return { ok: true as const }
}

/** Tareas de cada hora (idempotentes). */
export async function revisarCapsulasHora(hastaMs: number) {
  const s = db()
  const ahora = ahoraCapsula()
  const fase = faseCapsula(ahora)
  const res = { avisosCierre: 0, cerradas: 0, avisosApertura: 0, fotosBorradas: 0 }
  const queda = () => Date.now() < hastaMs
  const horaAR = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Argentina/Buenos_Aires', hour: 'numeric', hour12: false }).format(new Date(ahora)))
  const deDia = horaAR >= 9 && horaAR < 21
  try {
    if (fase === 'antes') return res
    // a) avisos 3 días y 1 día antes del cierre, a quienes la tienen en borrador
    const dias = diasParaCierre(ahora)
    if (fase === 'creacion' && deDia && AVISOS_ANTES_DEL_CIERRE_DIAS.includes(dias)) {
      const { data } = await s.from('luma_capsulas').select('user_id').eq('anio', ANIO_CAPSULA).eq('estado', 'borrador').limit(300)
      for (const f of data || []) {
        if (!queda()) break
        if (!(await marcarAviso(f.user_id, `capsula_cierre_${ANIO_CAPSULA}_${dias}d`))) continue
        try {
          const { enviarAviso } = await import('@/lib/push')
          await enviarAviso(f.user_id, dias === 1 ? 'Mañana se cierra tu cápsula del tiempo' : `En ${dias} días se cierra tu cápsula del tiempo`,
            'Si querés, terminala o cerrala vos. Si no, se cierra sola el 15 de enero a las 23:59 con lo que tengas escrito.')
        } catch {}
        await evento(f.user_id, 'capsula_por_cerrarse', { dias })
        res.avisosCierre++
      }
    }
    // b) cierre automático de los borradores pasado el 15/01 23:59
    if (fase !== 'creacion' && queda()) {
      const { data } = await s.from('luma_capsulas').update({ estado: 'sellada', sellada_auto: true })
        .eq('anio', ANIO_CAPSULA).eq('estado', 'borrador').select('id')
      res.cerradas = data?.length || 0
    }
    // c) 1 de diciembre: "tu cápsula se abre hoy"
    if (fase === 'apertura' && deDia && queda()) {
      const { data } = await s.from('luma_capsulas').select('user_id').eq('anio', ANIO_CAPSULA).eq('estado', 'sellada').limit(1000)
      for (const f of data || []) {
        if (!queda()) break
        if (!(await marcarAviso(f.user_id, `capsula_abre_${ANIO_CAPSULA}`))) continue
        try {
          const { enviarAviso } = await import('@/lib/push')
          await enviarAviso(f.user_id, 'Tu cápsula del tiempo se abre hoy', 'Hace un año te escribiste esto. Leelo de a una, sin apuro.')
        } catch {}
        await evento(f.user_id, 'capsula_se_abre', { anio: ANIO_CAPSULA })
        res.avisosApertura++
      }
    }
    // d) fotos de cápsulas borradas (cuentas borradas)
    if (queda()) {
      const { data } = await s.from('luma_capsulas_fotos_borrar').select('path').limit(50)
      const paths = (data || []).map((x: { path: string }) => x.path)
      if (paths.length) {
        const { error } = await s.storage.from(BUCKET).remove(paths)
        if (!error) { await s.from('luma_capsulas_fotos_borrar').delete().in('path', paths); res.fotosBorradas = paths.length }
      }
    }
  } catch (e) { console.error('capsula hora', e) }
  return res
}
