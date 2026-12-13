import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/planLuma'
import { calcularAcceso, pareceDesactualizado } from '@/lib/acceso'
import { articulosPublicados, autoraDe } from '@/lib/articulosServidor'
import { datosArticulo, faltaParaPublicar, limpiarArticulo, minutosLectura, resumenAuto, slugLibre, textoDe } from '@/lib/articulo'
import { rutaPropia } from '@/lib/galeria'

// Blog (idea 9).
// GET  ?slug=  → las últimas 2 tarjetas para la página de reservas (público, solo lo publicado).
// POST {accion:'publicar'|'despublicar', id, version} → lo decide el servidor, nunca el navegador:
//   1) revisa la sesión y que sea Premium; 2) lee el borrador de la base (no acepta texto del pedido); 3) lo limpia;
//   4) guarda una copia publicada. El link se arma la primera vez y después no cambia, así lo compartido no se rompe.
// POST {accion:'acceso', id, valor:'libre'|'membresia'} → "solo para miembras" (membresía, parte 4). Se aplica al instante,
//   publicado o no. Pasarlo a miembras pide tener una membresía que incluya artículos (si no, nadie lo podría leer).
//   Volverlo libre se puede siempre. Un artículo de miembras nunca sale en la página, el blog, Google ni el mapa del sitio.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: doble toque → publicar dos veces deja lo mismo · artículo ajeno, borrado o en la
// papelera → 404 · otro dispositivo guardó algo más nuevo → 409 y se avisa, no se publica a ciegas · sin título o sin texto →
// 400 con el motivo · dos artículos con el mismo título → "-2", "-3"; si dos se publican a la vez, reintenta · portada de otra
// cuenta o de afuera → se descarta · portada vieja → se borra recién cuando la nueva quedó publicada · falla la lista → vacía,
// la página de reservas sigue igual.
export const dynamic = 'force-dynamic'
const SIN_CACHE = { headers: { 'Cache-Control': 'no-store' } }
const no = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status, ...SIN_CACHE })

export async function GET(req: NextRequest) {
  try {
    const autora = await autoraDe(req.nextUrl.searchParams.get('slug') || '')
    if (!autora) return NextResponse.json({ articulos: [], total: 0 }, SIN_CACHE)
    return NextResponse.json(await articulosPublicados(autora.user_id, 2), SIN_CACHE)
  } catch (e) {
    console.error('articulos:', e)
    return NextResponse.json({ articulos: [], total: 0 }, SIN_CACHE)
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '')
    if (!token) return no('Tu sesión venció. Volvé a entrar: lo que escribiste está guardado.', 401)
    const s = db()
    const { data: { user } } = await s.auth.getUser(token)
    if (!user) return no('Tu sesión venció. Volvé a entrar: lo que escribiste está guardado.', 401)

    const c = await req.json().catch(() => null) as { accion?: unknown; id?: unknown; version?: unknown; valor?: unknown } | null
    const id = typeof c?.id === 'string' && /^[0-9a-f-]{36}$/i.test(c.id) ? c.id : ''
    if (!id || (c?.accion !== 'publicar' && c?.accion !== 'despublicar' && c?.accion !== 'acceso')) return no('No entendimos el pedido. Actualizá la página.', 400)

    if (c.accion === 'acceso') {
      if (c.valor !== 'libre' && c.valor !== 'membresia') return no('No entendimos el pedido. Actualizá la página.', 400)
      if (c.valor === 'membresia') {
        const { data: ms, error: em } = await s.from('membresias').select('id').eq('user_id', user.id).eq('incluye_escritos', true).limit(1)
        if (em) throw em
        if (!ms?.length) return no('Primero sumá tus artículos a una membresía (Cursos → Membresías → Qué incluye).', 400)
      }
      const { data, error } = await s.from('articulos').update({ acceso: c.valor }).eq('id', id).eq('user_id', user.id).select('acceso').maybeSingle()
      if (error) throw error
      return data ? NextResponse.json({ ok: true, acceso: data.acceso }, SIN_CACHE) : no('Este artículo ya no está.', 404)
    }

    if (c.accion === 'despublicar') {
      // sacar algo de internet se puede siempre, aunque el plan haya vencido
      const { data, error } = await s.from('articulos').update({ estado: 'borrador' }).eq('id', id).eq('user_id', user.id).select('version').maybeSingle()
      if (error) throw error
      return data ? NextResponse.json({ ok: true, version: data.version }, SIN_CACHE) : no('Este artículo ya no está.', 404)
    }

    const { data: sub } = await s.from('subscriptions').select('status, trial_ends_at, current_period_ends_at, plan, mp_subscription_id').eq('user_id', user.id).maybeSingle()
    if (calcularAcceso(sub) !== 'premium' && !(sub?.plan === 'premium' && pareceDesactualizado(sub))) return no('El blog es de Premium. Tu artículo queda guardado como borrador.', 403)

    const { data: a, error: e1 } = await s.from('articulos').select('id, datos, version, slug, pub_portada, publicado_en').eq('id', id).eq('user_id', user.id).is('borrada_en', null).maybeSingle()
    if (e1) throw e1
    if (!a) return no('Este artículo ya no está. Puede que lo hayas mandado a la papelera.', 404)
    if (c.version !== a.version) return no('Hay una versión más nueva de este artículo, guardada en otro dispositivo. Actualizá la página antes de publicar.', 409)

    const d = datosArticulo(a.datos)
    const falta = faltaParaPublicar(d)
    if (falta) return no(falta === 'titulo' ? 'Falta el título.' : 'Todavía no escribiste el texto.', 400)
    const html = limpiarArticulo(d.html), texto = textoDe(html), ahora = new Date().toISOString()
    const portada = d.portada && rutaPropia(d.portada, user.id) ? d.portada : null
    const cambios = {
      estado: 'publicado', pub_titulo: d.titulo.trim(), pub_resumen: d.resumen.trim() || resumenAuto(texto), pub_inicio: resumenAuto(texto), pub_portada: portada,
      pub_html: html, pub_minutos: minutosLectura(texto), pub_version: a.version, publicado_en: a.publicado_en || ahora, pub_actualizado_en: ahora,
    }
    for (let intento = 0; intento < 4; intento++) {
      let slug = a.slug as string | null
      if (!slug) {
        const { data: otros, error } = await s.from('articulos').select('slug').eq('user_id', user.id).not('slug', 'is', null)
        if (error) throw error
        slug = slugLibre(d.titulo, (otros || []).map(o => o.slug as string))
      }
      const { data: listo, error } = await s.from('articulos').update({ ...cambios, slug }).eq('id', id).eq('user_id', user.id).eq('version', a.version).is('borrada_en', null).select('version, slug, publicado_en').maybeSingle()
      if (error?.code === '23505') continue
      if (error) throw error
      if (!listo) return no('El artículo cambió mientras lo publicabas. Probá de nuevo.', 409)
      const vieja = a.pub_portada && a.pub_portada !== portada ? rutaPropia(a.pub_portada, user.id) : null
      if (vieja) await s.storage.from('avatars').remove([vieja]).catch(() => {})
      return NextResponse.json({ ok: true, version: listo.version, slug: listo.slug, publicado_en: listo.publicado_en }, SIN_CACHE)
    }
    return no('No se pudo armar el link. Probá de nuevo.', 500)
  } catch (e) {
    console.error('articulos:', e)
    return no('No se pudo publicar. Lo que escribiste está guardado: probá de nuevo.', 500)
  }
}
