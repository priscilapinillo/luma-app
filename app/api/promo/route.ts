import { NextRequest, NextResponse } from 'next/server'
import { PRECIOS } from '@/lib/planLuma'
import { usuarioDelPedido } from '@/lib/sesionServidor'
import { ahoraPromo, elegibilidad, promoAutomatica } from '@/lib/promoServidor'
import { montoConDescuento, promoAplicaAPlan } from '@/lib/promo'

// GET /api/promo → ¿hay promo de planes ahora? Liviano, para el reloj y los precios de las pantallas.
// Devuelve la HORA DEL SERVIDOR (el reloj calcula con ese desfase: no se confía en la hora del celu).
// Con sesión (Bearer), además dice si ESTA cuenta puede usarla. Sin sesión (landing): elegible = null.
// Lo que se muestra acá es solo informativo: el precio real lo decide crearPlanLuma al armar el pago.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - SQL sin aplicar o base caída → { activa: false } (la página muestra los precios de siempre).
// - Muchas visitas a la landing → consulta liviana con caché corta en memoria (30 s) para la parte pública.
// - Sesión vencida → se responde como sin sesión (elegible = null), nunca error.
// - Nunca devuelve el código de una promo ni datos de otras cuentas.
export const dynamic = 'force-dynamic'

let cache: { t: number; valor: Awaited<ReturnType<typeof promoAutomatica>> } | null = null

// SOLO EN DESARROLLO: PROMO_DEMO=1 en .env.local muestra la promo de diciembre aunque el SQL no esté aplicado,
// para ver el reloj y los precios en localhost. Es SOLO visual: el cobro real (crearPlanLuma) nunca la usa.
// En producción se ignora siempre.
const DEMO = process.env.NODE_ENV !== 'production' && process.env.PROMO_DEMO === '1'
const PROMO_DEMO = { id: 'demo', clave: 'demo', nombre: 'Promo de diciembre', descuento: 50, planes: ['basico', 'premium'],
  desde: '2026-12-01T00:00:00-03:00', hasta: '2026-12-31T23:59:59-03:00', activa: true, solo_nunca_pago: true, solo_primer_cobro: true, codigo: null }

export async function GET(req: NextRequest) {
  const ahora = ahoraPromo()
  try {
    if (!cache || ahora - cache.t > 30000) cache = { t: ahora, valor: await promoAutomatica(ahora) }
    let promo = cache.valor || (DEMO && Date.parse(PROMO_DEMO.hasta) >= ahora && Date.parse(PROMO_DEMO.desde) <= ahora ? PROMO_DEMO : null)
    // si la promo de la caché ya venció en estos 30 s, no se muestra
    if (promo && Date.parse(promo.hasta) < ahora) promo = null
    if (!promo) return NextResponse.json({ activa: false, ahora }, { headers: { 'Cache-Control': 'no-store' } })

    const planes: Record<string, { normal: number; promo: number }> = {}
    for (const p of ['basico', 'premium']) {
      if (promoAplicaAPlan(promo, p)) planes[p] = { normal: PRECIOS[p], promo: montoConDescuento(PRECIOS[p], promo.descuento) }
    }
    let elegible: boolean | null = null
    if (req.headers.get('authorization')) {
      const user = await usuarioDelPedido(req).catch(() => null)
      if (user) elegible = promo.id === 'demo' ? true : (await elegibilidad(user.id, ahora)).elegible
    }
    return NextResponse.json({
      activa: true, ahora, hasta: Date.parse(promo.hasta), nombre: promo.nombre, descuento: promo.descuento, planes, elegible,
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('api/promo:', e)
    return NextResponse.json({ activa: false, ahora }, { headers: { 'Cache-Control': 'no-store' } })
  }
}
