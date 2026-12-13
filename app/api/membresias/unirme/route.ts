import { NextRequest, NextResponse } from 'next/server'
import { usuarioDeToken } from '@/lib/suscripciones'
import { crearOReutilizarMembresia } from '@/lib/membresiaCobrosServidor'
import { esPlan } from '@/lib/membresiaCobro'

// La miembra toca "Pagar con Mercado Pago": crea su suscripción o devuelve la que ya tiene.
// POST {membresiaId, plan:'mensual'|'anual', accessToken}. El precio lo calcula el servidor (nunca viene del navegador).
// Rompe si: sesión vencida → 401 · datos raros → 400 · falla la base o Mercado Pago → mensaje claro, nada a medias.
export const dynamic = 'force-dynamic'
export async function POST(req: NextRequest) {
  try {
    const c = await req.json().catch(() => ({})) as { membresiaId?: unknown; plan?: unknown; accessToken?: unknown }
    const user = await usuarioDeToken(c.accessToken)
    if (!user) return NextResponse.json({ estado: 'no_autorizado', mensaje: 'Tu sesión venció. Volvé a entrar e intentá de nuevo.' }, { status: 401 })
    const id = typeof c.membresiaId === 'string' && /^[0-9a-f-]{36}$/i.test(c.membresiaId) ? c.membresiaId : ''
    if (!id || !esPlan(c.plan)) return NextResponse.json({ estado: 'error', mensaje: 'Faltan datos. Recargá la página.' }, { status: 400 })
    const origen = req.headers.get('origin') || new URL(req.url).origin
    return NextResponse.json(await crearOReutilizarMembresia(id, user.id, c.plan, origen), { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('membresias/unirme:', err)
    return NextResponse.json({ estado: 'error', mensaje: 'Hubo un error. Probá de nuevo en unos minutos.' }, { status: 500 })
  }
}
