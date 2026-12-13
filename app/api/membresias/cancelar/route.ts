import { NextRequest, NextResponse } from 'next/server'
import { db, usuarioDeToken } from '@/lib/suscripciones'
import { cancelarMembresia } from '@/lib/membresiaCobrosServidor'

// Cancelar una membresía: la miembra la suya, o la terapeuta la de una de sus miembras. Conserva lo pagado.
// POST {suscripcionId, accessToken}. Cualquier otra persona → 403 (se revisa contra la base, no contra el navegador).
export const dynamic = 'force-dynamic'
export async function POST(req: NextRequest) {
  try {
    const c = await req.json().catch(() => ({})) as { suscripcionId?: unknown; accessToken?: unknown }
    const user = await usuarioDeToken(c.accessToken)
    if (!user) return NextResponse.json({ ok: false, mensaje: 'Tu sesión venció. Volvé a entrar.' }, { status: 401 })
    const id = typeof c.suscripcionId === 'string' && /^[0-9a-f-]{36}$/i.test(c.suscripcionId) ? c.suscripcionId : ''
    if (!id) return NextResponse.json({ ok: false, mensaje: 'Faltan datos.' }, { status: 400 })
    const s = db()
    const { data: f } = await s.from('membresia_suscripciones').select('user_id, persons(auth_user_id)').eq('id', id).maybeSingle()
    const persona = f ? (Array.isArray(f.persons) ? f.persons[0] : f.persons) as { auth_user_id: string | null } | null : null
    const quien = f?.user_id === user.id ? 'terapeuta' : persona?.auth_user_id === user.id ? 'miembra' : null
    if (!quien) return NextResponse.json({ ok: false, mensaje: 'No tenés permiso para esto.' }, { status: 403 })
    const r = await cancelarMembresia(id, quien)
    return NextResponse.json(r, { status: r.ok ? 200 : 502 })
  } catch (err) {
    console.error('membresias/cancelar:', err)
    return NextResponse.json({ ok: false, mensaje: 'Hubo un error. Probá de nuevo en unos minutos.' }, { status: 500 })
  }
}
