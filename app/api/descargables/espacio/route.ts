import { NextRequest, NextResponse } from 'next/server'
import { usuarioDelPedido } from '@/lib/sesionServidor'
import { espacioDe } from '@/lib/descargables'

// Cuánto espacio usa UN descargable de la terapeuta conectada (y cuánto tiene en total): 100 MB por descargable.
export async function POST(req: NextRequest) {
  const user = await usuarioDelPedido(req)
  if (!user) return NextResponse.json({ ok: false }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  const courseId = String(b?.courseId || '')
  if (!/^[0-9a-f-]{36}$/i.test(courseId)) return NextResponse.json({ ok: false }, { status: 400 })
  // solo cuenta archivos de esta terapeuta (filtra por terapeuta_id): pedir el de otra devuelve 0, nunca datos ajenos
  const e = await espacioDe(user.id, courseId)
  return NextResponse.json({ ok: true, usado: e.usado, total: e.total })
}
