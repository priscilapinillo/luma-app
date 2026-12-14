// La terapeuta confirmó a mano el pago de una alumna (pestaña Alumnas): se le manda el mail "Tu curso está listo".
// Solo la terapeuta dueña del curso, solo si la inscripción ya está activa, y una sola vez (lo controla mandarMailAcceso).
// Si algo falla, el acceso ya quedó dado: la pantalla no espera ni muestra error por esto.
import { NextRequest, NextResponse } from 'next/server'
import { cargarContexto, esTerapeuta, usuarioDeToken } from '@/lib/suscripciones'
import { mandarMailAcceso } from '@/lib/mailAccesoCurso'

export async function POST(req: NextRequest) {
  try {
    const { enrollmentId, accessToken } = await req.json().catch(() => ({}))
    const user = await usuarioDeToken(accessToken)
    if (!user || !enrollmentId) return NextResponse.json({ ok: false }, { status: 401 })
    const ctx = await cargarContexto(String(enrollmentId))
    if (!ctx) return NextResponse.json({ ok: false }, { status: 404 })
    if (!esTerapeuta(ctx, user.id)) return NextResponse.json({ ok: false }, { status: 403 })
    const r = await mandarMailAcceso(String(enrollmentId))
    return NextResponse.json(r)
  } catch (err) {
    console.error('mail-acceso:', err)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
