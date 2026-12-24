import { NextRequest, NextResponse } from 'next/server'
import { usuarioDelPedido, muyPronto } from '@/lib/sesionServidor'
import { db, crearPlanLuma, revisarPlanLuma, mpLuma } from '@/lib/planLuma'
import { estadoPlan } from '@/lib/acceso'
import { puedeCambiarTarjeta, idPlanDeVuelta } from '@/lib/cambioTarjeta'

// Cambiar la tarjeta del cobro automático (Ajustes → Tu plan). Todo lo decide el servidor con lo que dice Mercado Pago.
// - accion "link": arma la suscripción nueva del MISMO plan y devuelve el link de Mercado Pago (sin cobrar ahora si
//   le quedan días: el primer cobro sale el día que vence lo pagado).
// - accion "confirmar": a la vuelta de Mercado Pago, revisa si la tarjeta nueva ya quedó (y la vieja cancelada).
// Ver formas de romperse en lib/cambioTarjeta.ts.
export const maxDuration = 26

export async function POST(req: NextRequest) {
  try {
    const user = await usuarioDelPedido(req)
    if (!user) return NextResponse.json({ ok: false, error: 'Iniciá sesión de nuevo.' }, { status: 401 })
    const { accion, plan: planVuelta } = await req.json().catch(() => ({}))

    if (accion === 'link') {
      if (muyPronto(`cambio-tarjeta:${user.id}`, 6000)) return NextResponse.json({ ok: false, error: 'Ya lo estamos preparando, esperá unos segundos.' }, { status: 429 })
      const { data: sub } = await db().from('subscriptions').select('status, plan, trial_ends_at, current_period_ends_at, mp_subscription_id').eq('user_id', user.id).maybeSingle()
      if (!puedeCambiarTarjeta(estadoPlan(sub))) return NextResponse.json({ ok: false, error: 'No tenés un cobro automático activo para cambiarle la tarjeta.' }, { status: 400 })
      const r = await crearPlanLuma(user.id, sub?.plan === 'premium' ? 'premium' : 'basico', { cambioTarjeta: true })
      if (!r.link) return NextResponse.json({ ok: false, error: r.error || 'Mercado Pago no pudo preparar el cambio. Probá de nuevo en unos minutos.' }, { status: 400 })
      return NextResponse.json({ ok: true, link: r.link, planId: r.planId })
    }

    if (accion === 'confirmar') {
      if (muyPronto(`cambio-tarjeta-ok:${user.id}`, 3000)) return NextResponse.json({ ok: true, listo: false })
      await revisarPlanLuma(user.id)
      const { data: sub } = await db().from('subscriptions').select('mp_subscription_id, status, plan, trial_ends_at, current_period_ends_at').eq('user_id', user.id).maybeSingle()
      if (!sub?.mp_subscription_id || sub.status === 'cancelled') return NextResponse.json({ ok: true, listo: false })
      const pre = await mpLuma(`/preapproval/${encodeURIComponent(sub.mp_subscription_id)}`)
      if (!pre.ok) return NextResponse.json({ ok: true, listo: false })
      const plan = idPlanDeVuelta(planVuelta)
      // es la nueva si es del plan que se armó para el cambio; sin ese dato (otro navegador), si se autorizó hace menos de 3 horas
      const esNueva = plan ? String(pre.data?.preapproval_plan_id || '') === plan
        : Date.now() - new Date(pre.data?.date_created || 0).getTime() < 3 * 3600000
      const listo = esNueva && pre.data?.status === 'authorized'
      const est = estadoPlan(sub)
      return NextResponse.json({ ok: true, listo, proximo: est.venceEl ? est.venceEl.toISOString() : null, tipo: est.tipo })
    }

    return NextResponse.json({ ok: false, error: 'Pedido inválido.' }, { status: 400 })
  } catch (e) {
    console.error('cambiar-tarjeta:', e)
    return NextResponse.json({ ok: false, error: 'Hubo un error. Probá de nuevo en unos minutos.' }, { status: 500 })
  }
}
