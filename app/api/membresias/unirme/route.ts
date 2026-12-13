import { NextRequest, NextResponse } from 'next/server'
import { usuarioDeToken } from '@/lib/suscripciones'
import { crearOReutilizarMembresia, avisarPagoManual, crearPagoUnico } from '@/lib/membresiaCobrosServidor'
import { esPlan, esMetodoManual } from '@/lib/membresiaCobro'

// La miembra toca "Pagar con Mercado Pago": crea su suscripción o devuelve la que ya tiene.
// POST {membresiaId, plan:'mensual'|'anual', accessToken, metodo?}. El precio lo calcula el servidor (nunca viene del navegador).
// metodo 'transferencia' | 'usd' | 'whatsapp' → avisa que pagó por fuera (queda por confirmar, sin acceso hasta que la terapeuta confirme).
// metodo 'mp_unico' → link de pago único de Mercado Pago por el período (acepta dinero en cuenta), sin renovación automática.
// Rompe si: sesión vencida → 401 · datos raros → 400 · falla la base o Mercado Pago → mensaje claro, nada a medias.
export const dynamic = 'force-dynamic'
export async function POST(req: NextRequest) {
  try {
    const c = await req.json().catch(() => ({})) as { membresiaId?: unknown; plan?: unknown; accessToken?: unknown; metodo?: unknown }
    const user = await usuarioDeToken(c.accessToken)
    if (!user) return NextResponse.json({ estado: 'no_autorizado', mensaje: 'Tu sesión venció. Volvé a entrar e intentá de nuevo.' }, { status: 401 })
    const id = typeof c.membresiaId === 'string' && /^[0-9a-f-]{36}$/i.test(c.membresiaId) ? c.membresiaId : ''
    if (!id || !esPlan(c.plan)) return NextResponse.json({ estado: 'error', mensaje: 'Faltan datos. Recargá la página.' }, { status: 400 })
    if (c.metodo !== undefined && c.metodo !== 'mercadopago' && c.metodo !== 'mp_unico' && !esMetodoManual(c.metodo)) return NextResponse.json({ estado: 'error', mensaje: 'Faltan datos. Recargá la página.' }, { status: 400 })
    const origen = req.headers.get('origin') || new URL(req.url).origin
    if (c.metodo === 'mp_unico') return NextResponse.json(await crearPagoUnico(id, user.id, c.plan, origen), { headers: { 'Cache-Control': 'no-store' } })
    if (esMetodoManual(c.metodo)) return NextResponse.json(await avisarPagoManual(id, user.id, c.plan, c.metodo), { headers: { 'Cache-Control': 'no-store' } })
    return NextResponse.json(await crearOReutilizarMembresia(id, user.id, c.plan, origen), { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('membresias/unirme:', err)
    return NextResponse.json({ estado: 'error', mensaje: 'Hubo un error. Probá de nuevo en unos minutos.' }, { status: 500 })
  }
}
