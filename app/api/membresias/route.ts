import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/planLuma'
import { calcularAcceso, pareceDesactualizado } from '@/lib/acceso'
import { tokenMPDeTerapeuta } from '@/lib/mpReservas'
import { datosMembresia, faltaParaPublicarMembresia, faltaVenta } from '@/lib/membresia'
import { slugLibre } from '@/lib/articulo'
import { MONEDAS_MP } from '@/lib/suscripciones'

// Membresías (idea 10), parte 1: publicar y despublicar. Lo decide el servidor, nunca el navegador.
// POST {accion:'publicar'|'despublicar', id, updated_at}
// QUÉ HACE: 1) revisa la sesión; 2) despublicar se puede siempre; 3) publicar pide Premium, Mercado Pago conectado
// (sin eso no se podría cobrar), los datos completos y que cada curso incluido sea de ella y esté publicado;
// 4) la dirección se arma la primera vez y después no cambia.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: doble toque → publicar dos veces deja lo mismo · membresía ajena o borrada → 404 ·
// otro dispositivo guardó algo más nuevo → 409 y se avisa · curso borrado, archivado o en borrador → se dice cuál ·
// descargable incluido → no (no tiene aula) · dos membresías con el mismo nombre → "-2" · dos publicaciones a la vez → reintenta ·
// sesión vencida → 401 con el motivo · falla la base → 500, nada a medias (un solo update).
export const dynamic = 'force-dynamic'
const SIN_CACHE = { headers: { 'Cache-Control': 'no-store' } }
const no = (error: string, status: number, extra?: object) => NextResponse.json({ ok: false, error, ...extra }, { status, ...SIN_CACHE })

export async function POST(req: NextRequest) {
  try {
    const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '')
    const s = db()
    const { data: { user } } = token ? await s.auth.getUser(token) : { data: { user: null } }
    if (!user) return no('Tu sesión venció. Volvé a entrar: lo que cargaste está guardado.', 401)

    const c = await req.json().catch(() => null) as { accion?: unknown; id?: unknown; updated_at?: unknown } | null
    const id = typeof c?.id === 'string' && /^[0-9a-f-]{36}$/i.test(c.id) ? c.id : ''
    if (!id || (c?.accion !== 'publicar' && c?.accion !== 'despublicar' && c?.accion !== 'destacar')) return no('No entendimos el pedido. Actualizá la página.', 400)

    // "Mostrar en mi página de reservas": una sola por cuenta. Primero se apagan las otras (el índice único no deja dos).
    if (c.accion === 'destacar') {
      const valor = (c as { valor?: unknown }).valor === true
      if (valor) {
        const { error: e0 } = await s.from('membresias').update({ destacada: false }).eq('user_id', user.id).eq('destacada', true).neq('id', id)
        if (e0) throw e0
      }
      const { data, error } = await s.from('membresias').update({ destacada: valor }).eq('id', id).eq('user_id', user.id).select('updated_at').maybeSingle()
      if (error) throw error
      return data ? NextResponse.json({ ok: true, updated_at: data.updated_at }, SIN_CACHE) : no('Esta membresía ya no está.', 404)
    }

    if (c.accion === 'despublicar') {
      const { data, error } = await s.from('membresias').update({ estado: 'borrador' }).eq('id', id).eq('user_id', user.id).select('updated_at').maybeSingle()
      if (error) throw error
      return data ? NextResponse.json({ ok: true, updated_at: data.updated_at }, SIN_CACHE) : no('Esta membresía ya no está.', 404)
    }

    const { data: sub } = await s.from('subscriptions').select('status, trial_ends_at, current_period_ends_at, plan, mp_subscription_id').eq('user_id', user.id).maybeSingle()
    if (calcularAcceso(sub) !== 'premium' && !(sub?.plan === 'premium' && pareceDesactualizado(sub))) return no('Las membresías son de Premium. La tuya queda guardada como borrador.', 403)

    const { data: fila, error: e1 } = await s.from('membresias').select('*').eq('id', id).eq('user_id', user.id).maybeSingle()
    if (e1) throw e1
    if (!fila) return no('Esta membresía ya no está.', 404)
    if (typeof c.updated_at === 'string' && c.updated_at !== fila.updated_at) return no('Esta membresía se cambió en otro dispositivo. Actualizá la página antes de publicar.', 409)
    const m = datosMembresia(fila)

    const { data: incl, error: e2 } = await s.from('membresia_cursos').select('course_id, courses(id, titulo, estado, tipo, user_id)').eq('membresia_id', id)
    if (e2) throw e2
    const cursos = (incl || []).map(i => (Array.isArray(i.courses) ? i.courses[0] : i.courses) as { id: string; titulo: string; estado: string; tipo?: string; user_id: string } | null)
    const malos = cursos.filter(k => !k || k.user_id !== user.id || k.estado !== 'publicado' || k.tipo === 'descargable')
    if (malos.length) return no(`Estos cursos no están publicados, así que no pueden ir en la membresía: ${malos.map(k => k?.titulo || 'un curso borrado').join(', ')}. Publicalos o sacalos.`, 400)

    const falta = [...faltaParaPublicarMembresia(m, cursos.map(k => k!.id)), ...faltaVenta(m.venta).map(x => x.texto)]
    if (falta.length) return no(falta[0], 400, { falta })
    if (!await tokenMPDeTerapeuta(user.id)) return no('Conectá tu Mercado Pago en Ajustes: sin eso no se puede cobrar la membresía.', 400)
    // el cobro automático necesita Mercado Pago prendido y una moneda que Mercado Pago cobre en automático
    const { data: pf } = await s.from('therapist_profiles').select('moneda, mp_activo').eq('user_id', user.id).maybeSingle()
    if (!pf?.mp_activo) return no('Prendé el cobro con Mercado Pago en Ajustes → Página de reservas → Cobros: sin eso no se puede cobrar la membresía.', 400)
    if (!MONEDAS_MP.includes(String(pf.moneda || 'ARS'))) return no('Mercado Pago no cobra en automático en la moneda de tu página. Cambiala en Ajustes para publicar la membresía.', 400)

    for (let intento = 0; intento < 4; intento++) {
      let slug = fila.slug as string | null
      if (!slug) {
        const { data: otras, error } = await s.from('membresias').select('slug').eq('user_id', user.id).not('slug', 'is', null)
        if (error) throw error
        slug = slugLibre(m.nombre, (otras || []).map(o => o.slug as string))
      }
      const { data: listo, error } = await s.from('membresias').update({ estado: 'publicada', slug, publicada_en: fila.publicada_en || new Date().toISOString() })
        .eq('id', id).eq('user_id', user.id).eq('updated_at', fila.updated_at).select('slug, updated_at').maybeSingle()
      if (error?.code === '23505') continue
      if (error) throw error
      if (!listo) return no('La membresía cambió mientras la publicabas. Probá de nuevo.', 409)
      return NextResponse.json({ ok: true, slug: listo.slug, updated_at: listo.updated_at }, SIN_CACHE)
    }
    return no('No se pudo armar la dirección. Probá de nuevo.', 500)
  } catch (e) {
    console.error('membresias:', e)
    return no('No se pudo. Lo que cargaste está guardado: probá de nuevo.', 500)
  }
}
