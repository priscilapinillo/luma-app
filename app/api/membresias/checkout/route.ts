import { NextRequest, NextResponse } from 'next/server'
import { membresiaPublica } from '@/lib/membresiasServidor'
import { precioDelPlan, precioUsdDelPlan } from '@/lib/membresiaCobro'
import { MONEDAS_MP, db } from '@/lib/suscripciones'

// Lo que necesita el checkout (el mismo de los cursos) para cobrar una membresía publicada.
// GET ?slug=<página>&m=<membresía> → {id, nombre, user_id, planes:{mensual, anual}, mpAutomatico}
// Cada plan trae el precio de HOY (oferta incluida, calculada en el servidor), el normal y el de dólares. El cobro lo vuelve a
// calcular /api/membresias/unirme: esto es solo para mostrar.
// Rompe si: slug raro o membresía despublicada → 404 · se cae la base → 500 (el checkout muestra "reintentar").
export const dynamic = 'force-dynamic'
export async function GET(req: NextRequest) {
  try {
    const q = new URL(req.url).searchParams
    const slug = String(q.get('slug') || '').slice(0, 80), slugM = String(q.get('m') || '').slice(0, 80)
    if (!slug || !slugM) return NextResponse.json({ error: 'Faltan datos.' }, { status: 400 })
    const r = await membresiaPublica(slug, slugM)
    if (!r) return NextResponse.json({ error: 'No existe.' }, { status: 404 })
    const { m, perfil } = r
    const [{ data: tp }, { data: cred }] = await Promise.all([
      db().from('therapist_profiles').select('mp_activo').eq('user_id', m.user_id).maybeSingle(),
      db().from('mp_credenciales').select('user_id').eq('user_id', m.user_id).maybeSingle(),
    ])
    const plan = (p: 'mensual' | 'anual') => ({
      precio: precioDelPlan(m, m.venta.oferta, p),
      normal: p === 'anual' ? Number(m.precio_anual) || 0 : Number(m.precio_mensual) || 0,
      usd: precioUsdDelPlan(m, p),
    })
    const anual = plan('anual')
    return NextResponse.json({
      id: m.id, nombre: m.venta.titulo || m.nombre, user_id: m.user_id, slug: m.slug,
      imagen: m.venta.fotos[0] || '',
      planes: { mensual: plan('mensual'), anual: anual.precio > 0 ? anual : null },
      // Mercado Pago cobra solo cada mes únicamente en estas monedas; si no, se ofrecen los pagos a mano
      mpAutomatico: MONEDAS_MP.includes(String(perfil.moneda || 'ARS')),
      // Mercado Pago listo: prendido Y con token conectado (si no, no se ofrece: el pago fallaría)
      mpListo: !!tp?.mp_activo && !!cred,
      reembolsos: m.venta.reembolsos || '',
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('membresias/checkout:', err)
    return NextResponse.json({ error: 'No se pudo cargar.' }, { status: 500 })
  }
}
