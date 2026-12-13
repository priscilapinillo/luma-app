import { NextRequest, NextResponse } from 'next/server'
import { db, usuarioDeToken } from '@/lib/suscripciones'
import { revisarMembresia } from '@/lib/membresiaCobrosServidor'
import { resumenMiembra, ESTADOS_VIVOS_MEMBRESIA } from '@/lib/membresiaCobro'
import { linkGrupoWhatsapp } from '@/lib/membresia'

// Mi cuenta → mis membresías. POST {accessToken} → {membresias:[…]}.
// QUÉ HACE: busca las membresías de SU persona (nunca por un id del navegador), revisa con Mercado Pago las que hace más de
// 10 minutos que no se revisan (máximo 3 por vez, para no tardar) y devuelve nombre, estado, fechas y link de pago.
// El grupo de WhatsApp y el mail de contacto van SOLO si está al día (el link nunca sale del servidor para quien no pagó).
// CÓMO SE PUEDE ROMPER: sin sesión → 401 · sin persona → lista vacía · falla Mercado Pago → se devuelve lo último guardado.
export const dynamic = 'force-dynamic'
export async function POST(req: NextRequest) {
  try {
    const c = await req.json().catch(() => ({})) as { accessToken?: unknown }
    const user = await usuarioDeToken(c.accessToken)
    if (!user) return NextResponse.json({ error: 'Tu sesión venció.' }, { status: 401 })
    const s = db()
    const { data: persona } = await s.from('persons').select('id').eq('auth_user_id', user.id).maybeSingle()
    if (!persona) return NextResponse.json({ membresias: [] })
    const { data: filas, error } = await s.from('membresia_suscripciones').select('id, estado, revisada_at, acceso_hasta')
      .eq('person_id', persona.id).order('created_at', { ascending: false }).limit(30)
    if (error) throw error
    const hace10 = Date.now() - 600000
    const revisar = (filas || []).filter(f => ESTADOS_VIVOS_MEMBRESIA.includes(String(f.estado)) && (!f.revisada_at || new Date(f.revisada_at).getTime() < hace10)).slice(0, 3)
    for (const f of revisar) { try { await revisarMembresia(f.id) } catch (e) { console.error('mias: revisar', f.id, e) } }

    const ids = (filas || []).filter(f => f.estado || f.acceso_hasta).map(f => f.id)
    if (!ids.length) return NextResponse.json({ membresias: [] })
    const { data: todas } = await s.from('membresia_suscripciones').select('*').in('id', ids)
    const mIds = [...new Set((todas || []).map(f => f.membresia_id))]
    const { data: ms } = await s.from('membresias').select('id, nombre, slug, estado, user_id, whatsapp_grupo, mail_contacto, venta').in('id', mIds)
    const uIds = [...new Set((ms || []).map(m => m.user_id))]
    // los datos de pago son los mismos que ya muestra su checkout público; solo se mandan a quien paga a mano
    const { data: perfiles } = await s.from('therapist_profiles').select('user_id, slug, nombre_profesional, whatsapp, alias_pago, cbu, titular_cuenta, banco, acepta_transferencia').in('user_id', uIds)
    const ahora = Date.now()
    const membresias = (todas || []).map(f => {
      const m = (ms || []).find(x => x.id === f.membresia_id)
      const p = (perfiles || []).find(x => x.user_id === m?.user_id)
      const r = resumenMiembra(f, ahora)
      const url = p?.slug && m?.slug && m.estado === 'publicada' ? `/p/${encodeURIComponent(p.slug)}/membresia/${m.slug}` : null
      return {
        id: f.id, membresia_id: f.membresia_id, ...r,
        nombre: (m?.venta as { titulo?: string } | null)?.titulo || m?.nombre || 'Membresía', autora: p?.nombre_profesional || '',
        url, checkout: url ? `${url}/checkout` : null,
        whatsapp: r.acceso && m?.whatsapp_grupo ? linkGrupoWhatsapp(m.whatsapp_grupo) || null : null,
        mail: r.acceso && m?.mail_contacto ? m.mail_contacto : null,
        aviso: typeof f.aviso === 'string' && f.aviso ? f.aviso : null, // "el precio de tu membresía cambia a…"
        pago: r.metodo !== 'mercadopago' && r.metodo !== 'mp_unico' && p ? { // paga a pago con Mercado Pago: renueva desde el checkout
          whatsapp: p.whatsapp || null,
          alias: p.acepta_transferencia ? p.alias_pago || null : null, cbu: p.acepta_transferencia ? p.cbu || null : null,
          titular: p.titular_cuenta || null, banco: p.banco || null,
        } : null,
      }
    })
    return NextResponse.json({ membresias }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('membresias/mias:', err)
    return NextResponse.json({ error: 'No se pudo cargar.' }, { status: 500 })
  }
}
