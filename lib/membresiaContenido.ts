// Membresía, parte 4: lo que ve la miembra adentro (novedades, artículos solo para miembras, comunidad) y las novedades
// que escribe la terapeuta. SOLO SERVIDOR (clave de servicio): las tablas no se leen desde el navegador.
//
// QUÉ HACE, PASO A PASO
//  · contenidoMiembra: busca SU persona (por la sesión, nunca por un id del navegador) → su fila en esa membresía → si
//    está al día devuelve nombre, autora, novedades, artículos y comunidad; si no, solo dice que no tiene acceso.
//  · articuloMiembra: lo mismo, más el texto de UN artículo de esa autora marcado "solo para miembras".
//  · crearNovedad / borrarNovedad / novedadesDeDuena: solo la dueña de la membresía. Al crear, avisa al celular de cada
//    miembra al día que activó los avisos (sin mail, como se decidió).
//
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
//  1 alguien que no pagó o venció pide el contenido → el acceso se decide acá con la fecha pagada: no ve nada.
//  2 manda el id de otra membresía o de otra persona → se busca por SU persona: no hay fila, no hay acceso.
//  3 pide un artículo público o de otra autora por esta vía → solo se devuelven los "membresia" de la dueña.
//  4 la membresía no incluye artículos → la lista viene vacía y el artículo da "no existe".
//  5 la terapeuta publica dos veces la misma novedad (doble toque) → si el mismo texto se guardó hace menos de 2 minutos,
//    se devuelve esa y no se avisa de nuevo.  6 spam de novedades → máximo 20 por día por membresía.
//  7 texto vacío, larguísimo o con código → se recorta a 2000 letras; se muestra como texto, nunca como HTML.
//  8 link raro (javascript:, de otra cosa) → solo https; si no, se descarta.
//  9 muchas miembras → los avisos salen de a 10 a la vez; si algún celular falla, los otros siguen.
// 10 la miembra desinstaló o bloqueó los avisos → lib/push borra ese dispositivo y sigue.
// 11 falta la tabla de novedades (SQL sin correr) → la lista viene vacía y crear avisa que falta el SQL.
// 12 se cae la base → error del servidor; la pantalla muestra "reintentar".
// 13 la terapeuta borra una novedad → desaparece para todas; el aviso que ya llegó no se puede borrar (se dice).
// 14 cambia la fecha mientras mira → el acceso se calcula en cada pedido con la hora del servidor.
import 'server-only'
import { db } from '@/lib/suscripciones'
import { datosMembresia, linkGrupoWhatsapp } from '@/lib/membresia'
import { tieneAccesoMembresia } from '@/lib/membresiaCobro'
import { enviarAviso } from '@/lib/push'
import { limpiarNovedad, limpiarLinkNovedad } from '@/lib/membresiaNovedad'

export const MAX_NOVEDADES_DIA = 20
export type Novedad = { id: string; texto: string; link: string | null; creada_at: string; avisadas?: number }
export type TarjetaMiembra = { slug: string; titulo: string; resumen: string; portada: string | null; fecha: string | null; minutos: number }

const faltaTabla = (e: { code?: string; message?: string } | null) => !!e && (e.code === '42P01' || e.code === 'PGRST205' || /membresia_novedades/.test(e.message || ''))

// ── lo que ve la miembra ───────────────────────────────────────────────────────────────────────
async function filaDeMiembra(userId: string, membresiaId: string) {
  const s = db()
  const { data: persona, error: ep } = await s.from('persons').select('id').eq('auth_user_id', userId).maybeSingle()
  if (ep) throw ep
  if (!persona) return null
  const { data: f, error } = await s.from('membresia_suscripciones').select('id, acceso_hasta, estado').eq('membresia_id', membresiaId).eq('person_id', persona.id).maybeSingle()
  if (error) throw error
  return f
}

export async function contenidoMiembra(userId: string, membresiaId: string) {
  const f = await filaDeMiembra(userId, membresiaId)
  if (!f) return { estado: 'no_es_miembra' as const }
  const s = db()
  const { data: fm, error } = await s.from('membresias').select('*').eq('id', membresiaId).maybeSingle()
  if (error) throw error
  if (!fm) return { estado: 'no_es_miembra' as const }
  const m = datosMembresia(fm)
  const { data: p } = await s.from('therapist_profiles').select('slug, nombre_profesional, avatar_url, template, template_modo').eq('user_id', m.user_id).maybeSingle()
  const base = { nombre: (m.venta as { titulo?: string })?.titulo || m.nombre, autora: p?.nombre_profesional || '', foto: p?.avatar_url || null, template: p?.template || null, template_modo: p?.template_modo || null }
  if (!tieneAccesoMembresia(f.acceso_hasta)) return { estado: 'sin_acceso' as const, ...base }

  const [nov, arts] = await Promise.all([
    s.from('membresia_novedades').select('id, texto, link, creada_at').eq('membresia_id', membresiaId).order('creada_at', { ascending: false }).limit(40),
    m.incluye_escritos
      ? s.from('articulos').select('slug, pub_titulo, pub_resumen, pub_inicio, pub_portada, pub_minutos, publicado_en').eq('user_id', m.user_id)
          .eq('estado', 'publicado').eq('acceso', 'membresia').is('borrada_en', null).not('slug', 'is', null).order('publicado_en', { ascending: false }).limit(100)
      : Promise.resolve({ data: [], error: null }),
  ])
  if (nov.error && !faltaTabla(nov.error)) throw nov.error
  if (arts.error) throw arts.error
  return {
    estado: 'ok' as const, ...base, acceso_hasta: f.acceso_hasta as string,
    novedades: (nov.error ? [] : nov.data || []) as Novedad[],
    articulos: (arts.data || []).map((a): TarjetaMiembra => ({ slug: String(a.slug), titulo: a.pub_titulo || '', resumen: a.pub_resumen || a.pub_inicio || '', portada: a.pub_portada, fecha: a.publicado_en, minutos: a.pub_minutos || 1 })),
    incluyeArticulos: m.incluye_escritos,
    whatsapp: m.whatsapp_grupo ? linkGrupoWhatsapp(m.whatsapp_grupo) || null : null,
    mail: m.mail_contacto || null,
  }
}

export async function articuloMiembra(userId: string, membresiaId: string, slug: string) {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return { estado: 'no_existe' as const }
  const f = await filaDeMiembra(userId, membresiaId)
  if (!f) return { estado: 'no_es_miembra' as const }
  if (!tieneAccesoMembresia(f.acceso_hasta)) return { estado: 'sin_acceso' as const }
  const s = db()
  const { data: fm } = await s.from('membresias').select('user_id, incluye_escritos').eq('id', membresiaId).maybeSingle()
  if (!fm?.incluye_escritos) return { estado: 'no_existe' as const }
  const [{ data: a, error }, { data: p }] = await Promise.all([
    s.from('articulos').select('slug, pub_titulo, pub_portada, pub_minutos, pub_html, publicado_en').eq('user_id', fm.user_id).eq('slug', slug)
      .eq('estado', 'publicado').eq('acceso', 'membresia').is('borrada_en', null).maybeSingle(),
    s.from('therapist_profiles').select('nombre_profesional, avatar_url, template, template_modo').eq('user_id', fm.user_id).maybeSingle(),
  ])
  if (error) throw error
  if (!a) return { estado: 'no_existe' as const }
  return {
    estado: 'ok' as const, titulo: a.pub_titulo || '', portada: a.pub_portada as string | null, html: String(a.pub_html || ''), fecha: a.publicado_en as string | null,
    minutos: a.pub_minutos || 1, autora: p?.nombre_profesional || '', foto: p?.avatar_url || null, template: p?.template || null, template_modo: p?.template_modo || null,
  }
}

// ── novedades (la terapeuta) ───────────────────────────────────────────────────────────────────
async function membresiaDeDuena(duenaId: string, membresiaId: string) {
  const { data, error } = await db().from('membresias').select('id, user_id, nombre, venta').eq('id', membresiaId).maybeSingle()
  if (error) throw error
  return data && data.user_id === duenaId ? data : null
}

export async function novedadesDeDuena(duenaId: string, membresiaId: string) {
  if (!(await membresiaDeDuena(duenaId, membresiaId))) return { ok: false as const, error: 'No es tu membresía.', status: 403 }
  const { data, error } = await db().from('membresia_novedades').select('id, texto, link, creada_at, avisadas').eq('membresia_id', membresiaId).order('creada_at', { ascending: false }).limit(60)
  if (faltaTabla(error)) return { ok: true as const, novedades: [] as Novedad[], falta_sql: true }
  if (error) throw error
  return { ok: true as const, novedades: (data || []) as Novedad[] }
}

export async function crearNovedad(duenaId: string, membresiaId: string, textoCrudo: unknown, linkCrudo: unknown) {
  const m = await membresiaDeDuena(duenaId, membresiaId)
  if (!m) return { ok: false as const, error: 'No es tu membresía.', status: 403 }
  const texto = limpiarNovedad(textoCrudo)
  if (!texto) return { ok: false as const, error: 'Escribí la novedad.', status: 400 }
  const link = limpiarLinkNovedad(linkCrudo)
  if (typeof linkCrudo === 'string' && linkCrudo.trim() && !link) return { ok: false as const, error: 'El link no es válido (tiene que empezar con https://).', status: 400 }
  const s = db()
  // doble toque: el mismo texto guardado hace menos de 2 minutos es la misma novedad
  const { data: ultimas, error: eu } = await s.from('membresia_novedades').select('id, texto, link, creada_at, avisadas')
    .eq('membresia_id', membresiaId).gt('creada_at', new Date(Date.now() - 86400000).toISOString()).order('creada_at', { ascending: false }).limit(MAX_NOVEDADES_DIA + 1)
  if (faltaTabla(eu)) return { ok: false as const, error: 'Falta correr el SQL de novedades (SQL-membresia-5.sql).', status: 503 }
  if (eu) throw eu
  const repetida = (ultimas || []).find(n => n.texto === texto && Date.now() - new Date(n.creada_at).getTime() < 120000)
  if (repetida) return { ok: true as const, novedad: repetida as Novedad, avisadas: repetida.avisadas || 0, repetida: true }
  if ((ultimas || []).length >= MAX_NOVEDADES_DIA) return { ok: false as const, error: `Llegaste al máximo de ${MAX_NOVEDADES_DIA} novedades por día. Mañana podés seguir.`, status: 429 }

  const { data: nueva, error } = await s.from('membresia_novedades').insert({ membresia_id: membresiaId, user_id: duenaId, texto, link }).select('id, texto, link, creada_at').single()
  if (error) throw error

  // aviso al celular de las miembras al día (las que activaron los avisos)
  const { data: filas } = await s.from('membresia_suscripciones').select('person_id, acceso_hasta').eq('membresia_id', membresiaId).gt('acceso_hasta', new Date().toISOString())
  const personas = (filas || []).filter(f => tieneAccesoMembresia(f.acceso_hasta)).map(f => f.person_id)
  let avisadas = 0
  if (personas.length) {
    const { data: ps } = await s.from('persons').select('auth_user_id').in('id', personas).not('auth_user_id', 'is', null)
    const usuarios = [...new Set((ps || []).map(p => p.auth_user_id as string))]
    const titulo = ((m.venta as { titulo?: string } | null)?.titulo || m.nombre || 'Tu membresía').slice(0, 60)
    const cuerpo = texto.length > 140 ? texto.slice(0, 137) + '…' : texto
    for (let i = 0; i < usuarios.length; i += 10) {
      const r = await Promise.allSettled(usuarios.slice(i, i + 10).map(u => enviarAviso(u, titulo, cuerpo, `/mi-cuenta/membresias/${membresiaId}`)))
      avisadas += r.filter(x => x.status === 'fulfilled' && x.value > 0).length
    }
    if (avisadas) await s.from('membresia_novedades').update({ avisadas }).eq('id', nueva.id)
  }
  return { ok: true as const, novedad: { ...nueva, avisadas } as Novedad, avisadas }
}

export async function borrarNovedad(duenaId: string, membresiaId: string, id: string) {
  if (!(await membresiaDeDuena(duenaId, membresiaId))) return { ok: false as const, error: 'No es tu membresía.', status: 403 }
  const { error } = await db().from('membresia_novedades').delete().eq('id', id).eq('membresia_id', membresiaId)
  if (error) throw error
  return { ok: true as const } // borrar algo que ya no estaba también es "listo" (doble toque, otra pestaña)
}
