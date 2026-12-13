import { NextRequest, NextResponse } from 'next/server'
import { db, usuarioDeToken } from '@/lib/suscripciones'
import { confirmarPagoManual } from '@/lib/membresiaCobrosServidor'
import { leerMontoManual } from '@/lib/membresiaCobro'

// La terapeuta confirma un pago a mano de una miembra (transferencia, dólares o WhatsApp): el primero o "un mes más".
// POST {suscripcionId, monto, accessToken} → {ok, acceso_hasta?, mensaje?}. Igual que "Confirmar pago recibido" de los cursos.
// Rompe si: sesión vencida → 401 · no es su miembra → 403 (se revisa contra la base) · monto raro → 400 sin cambiar nada ·
// doble toque o dos pestañas → el servidor cambia la fecha una sola vez (la segunda recibe "ya se actualizó").
export const dynamic = 'force-dynamic'
export async function POST(req: NextRequest) {
  try {
    const c = await req.json().catch(() => ({})) as { suscripcionId?: unknown; monto?: unknown; accessToken?: unknown }
    const user = await usuarioDeToken(c.accessToken)
    if (!user) return NextResponse.json({ ok: false, mensaje: 'Tu sesión venció. Volvé a entrar.' }, { status: 401 })
    const id = typeof c.suscripcionId === 'string' && /^[0-9a-f-]{36}$/i.test(c.suscripcionId) ? c.suscripcionId : ''
    if (!id) return NextResponse.json({ ok: false, mensaje: 'Faltan datos.' }, { status: 400 })
    const { data: f } = await db().from('membresia_suscripciones').select('user_id, metodo').eq('id', id).maybeSingle()
    if (!f || f.user_id !== user.id) return NextResponse.json({ ok: false, mensaje: 'No tenés permiso para esto.' }, { status: 403 })
    const monto = leerMontoManual(c.monto, f.metodo === 'usd')
    if (monto === null) return NextResponse.json({ ok: false, mensaje: 'Escribí un monto válido, solo con números. No se hizo ningún cambio.' }, { status: 400 })
    const r = await confirmarPagoManual(id, user.id, monto)
    return NextResponse.json(r, { status: r.ok ? 200 : 409, headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('membresias/confirmar-pago:', err)
    return NextResponse.json({ ok: false, mensaje: 'Hubo un error. No se hizo ningún cambio: probá de nuevo.' }, { status: 500 })
  }
}
