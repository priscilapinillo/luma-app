// Mercado Pago avisa acá cuando se aprueba el pago de un curso, aunque la alumna haya cerrado la página antes de volver
// (antes, si no volvía, pagaba y se quedaba sin acceso hasta mandarle el comprobante a la terapeuta).
// No confía en lo que llega: confirmarPagoCurso le pregunta a Mercado Pago por ESE pago y revisa inscripción y monto.
// Avisos repetidos o simultáneos con la vuelta de la alumna: el pago se anota una sola vez (lo frena la base).
// Siempre responde 200: si no, Mercado Pago reintenta sin parar.
import { NextRequest, NextResponse } from 'next/server'
import { confirmarPagoCurso } from '@/lib/pagoCurso'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams
    const enrollmentId = params.get('enrollment_id') || ''
    const body = await req.json().catch(() => ({} as any))
    const tipo = body?.type || body?.topic || params.get('type') || params.get('topic')
    const paymentId = body?.data?.id || params.get('data.id') || params.get('id')
    if (UUID.test(enrollmentId) && paymentId && /^\d+$/.test(String(paymentId)) && (!tipo || tipo === 'payment')) {
      const r = await confirmarPagoCurso(enrollmentId, String(paymentId))
      if (!r.ok) console.warn('webhook-curso: no se confirmó', { enrollmentId, paymentId, motivo: r.motivo })
      // algo pasajero (la base o Mercado Pago no respondieron): 500 para que Mercado Pago reintente el aviso
      if (r.status >= 500) return NextResponse.json({ reintentar: true }, { status: 500 })
    }
  } catch (err) {
    console.error('webhook-curso: error inesperado', err)
    return NextResponse.json({ reintentar: true }, { status: 500 })
  }
  return NextResponse.json({ recibido: true })
}

export async function GET() {
  return NextResponse.json({ ok: true })
}
