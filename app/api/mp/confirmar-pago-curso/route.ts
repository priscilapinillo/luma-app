// La alumna vuelve de Mercado Pago a la página del curso: se confirma su pago (la verificación vive en lib/pagoCurso).
import { NextRequest, NextResponse } from 'next/server'
import { confirmarPagoCurso } from '@/lib/pagoCurso'

export async function POST(req: NextRequest) {
  try {
    const { enrollmentId, paymentId } = await req.json().catch(() => ({}))
    const r = await confirmarPagoCurso(String(enrollmentId || ''), String(paymentId || ''))
    return NextResponse.json(r.ok ? { ok: true } : { ok: false, motivo: r.motivo }, { status: r.status })
  } catch (err) {
    console.error('Error confirmando pago de curso:', err)
    return NextResponse.json({ ok: false, motivo: 'error_interno' }, { status: 500 })
  }
}
