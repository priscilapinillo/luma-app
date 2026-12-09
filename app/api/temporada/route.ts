import { NextRequest, NextResponse } from 'next/server'
import { usuarioDelPedido } from '@/lib/sesionServidor'
import { esProfesional, vistaCapsula } from '@/lib/capsulaServidor'

// GET /api/temporada · ¿hay alguna tarjeta de temporada para mostrar en el Inicio? (nombre neutro a propósito:
// el Inicio no lleva textos ni pistas de lo que todavía no existe; si no hay nada, responde { tarjeta: null }).
// Código de tarjeta neutro: 't1' = cápsula del tiempo (desde el 1/01/2027). Así el Inicio no la nombra en su código.
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const nada = NextResponse.json({ tarjeta: null }, { headers: { 'Cache-Control': 'private, no-store' } })
  try {
    const user = await usuarioDelPedido(req)
    if (!user || !(await esProfesional(user.id))) return nada
    const v = await vistaCapsula(user.id)
    if (!v) return nada
    return NextResponse.json({
      tarjeta: 't1', fase: v.fase, cierreMs: v.cierreMs, abreMs: v.abreMs,
      estado: v.capsula?.estado || null, contestadas: v.capsula?.contestadas || 0,
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch {
    return nada
  }
}
