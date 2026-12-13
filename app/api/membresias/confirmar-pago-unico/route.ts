import { NextRequest, NextResponse } from 'next/server'
import { confirmarPagoUnico } from '@/lib/membresiaCobrosServidor'

// Vuelve de Mercado Pago después del pago único de la membresía (?pago=membresia&sus=<id>&payment_id=<n>).
// POST {sus, paymentId} → {ok, acceso}. No hace falta sesión: Luma le pregunta a Mercado Pago por ESE pago y solo lo cuenta
// si su referencia es de esa misma fila (un número ajeno no sirve). El mismo pago se suma una sola vez (número único en la base).
// Rompe si: datos raros → 400 · pago pendiente o rechazado → ok:false con el motivo (la pantalla lo explica) · Mercado Pago caído → 502.
export const dynamic = 'force-dynamic'
export async function POST(req: NextRequest) {
  try {
    const c = await req.json().catch(() => ({})) as { sus?: unknown; paymentId?: unknown }
    const sus = typeof c.sus === 'string' && /^[0-9a-f-]{36}$/i.test(c.sus) ? c.sus : ''
    const pago = typeof c.paymentId === 'string' || typeof c.paymentId === 'number' ? String(c.paymentId) : ''
    if (!sus || !/^\d{1,20}$/.test(pago)) return NextResponse.json({ ok: false, acceso: false, motivo: 'faltan_datos' }, { status: 400 })
    const r = await confirmarPagoUnico(sus, pago)
    return NextResponse.json(r, { status: r.motivo === 'pago_no_encontrado' ? 502 : 200, headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('membresias/confirmar-pago-unico:', err)
    return NextResponse.json({ ok: false, acceso: false, motivo: 'error_interno' }, { status: 500 })
  }
}
