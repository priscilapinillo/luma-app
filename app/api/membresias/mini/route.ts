// GET ?slug= → la mini sección de la membresía para la página de reservas (público, solo lo publicado y marcado).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: sin slug → 400 · no hay membresía marcada, plan vencido o página apagada → null (la
// sección no aparece) · se cae la base → 500 y la página sigue sin la sección · nada privado sale de acá (ni grupo ni mail).
import { NextRequest, NextResponse } from 'next/server'
import { miniMembresia } from '@/lib/membresiasServidor'

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('slug') || ''
  if (!slug) return NextResponse.json({ membresia: null }, { status: 400 })
  try {
    return NextResponse.json({ membresia: await miniMembresia(slug), ahora: Date.now() }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ membresia: null }, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
}
