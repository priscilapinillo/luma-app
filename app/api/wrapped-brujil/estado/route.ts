import { NextRequest, NextResponse } from 'next/server'
import { usuarioDelPedido, muyPronto } from '@/lib/sesionServidor'
import { esEstado } from '@/lib/wrapped/motor'
import { avanzarEstado, esProfesional, leerEstado, ventanaYPeriodo } from '@/lib/wrapped/servidor'

// Estado del Wrapped de la usuaria: pendiente → visto → completado.
// GET  → { activa, estado, persistencia }   (el Inicio decide pop-up o widget)
// POST { estado } → avanza (nunca retrocede) y devuelve el estado guardado.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// 1-2. Doble toque / spam: avanzar es idempotente en la base; además, el mismo pedido repetido en 1,5 s
//      responde OK sin volver a escribir.
// 4-5. Base caída / sin internet: 503 → el navegador guarda el estado en el dispositivo y lo reintenta después.
// 8.   Estado inválido en el pedido → 400.
// 12.  Sin sesión → 401. Sin plan de profesional → 403.
// 13-14. Recarga / dos pestañas: la base guarda el más avanzado (función SQL atómica).
// 17.  Ventana cerrada → { activa: false } y no escribe nada.
// +    SQL sin aplicar → persistencia "local": el navegador usa su respaldo y todo sigue funcionando.
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const user = await usuarioDelPedido(req)
    if (!user) return NextResponse.json({ ok: false, motivo: 'sesion' }, { status: 401 })
    const { ventana, periodo } = ventanaYPeriodo()
    if (!ventana.activa) return NextResponse.json({ ok: true, activa: false })
    if (!(await esProfesional(user.id))) return NextResponse.json({ ok: true, activa: false })
    const r = await leerEstado(user.id, String(periodo.anio))
    return NextResponse.json({ ok: true, activa: true, edicion: String(periodo.anio), finMs: ventana.finMs, ...r }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (err) {
    console.error('wrapped-brujil/estado GET:', err)
    return NextResponse.json({ ok: false, motivo: 'error' }, { status: 503 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await usuarioDelPedido(req)
    if (!user) return NextResponse.json({ ok: false, motivo: 'sesion' }, { status: 401 })
    const b = await req.json().catch(() => ({}))
    if (!esEstado(b?.estado)) return NextResponse.json({ ok: false, motivo: 'datos' }, { status: 400 })
    const { ventana, periodo } = ventanaYPeriodo()
    if (!ventana.activa) return NextResponse.json({ ok: true, activa: false })
    if (!(await esProfesional(user.id))) return NextResponse.json({ ok: false, motivo: 'sin-permiso' }, { status: 403 })
    const edicion = String(periodo.anio)
    if (muyPronto(`wrapped-estado:${user.id}:${b.estado}`, 1500)) {
      return NextResponse.json({ ok: true, activa: true, edicion, ...(await leerEstado(user.id, edicion)) })
    }
    const r = await avanzarEstado(user.id, edicion, b.estado)
    return NextResponse.json({ ok: true, activa: true, edicion, ...r })
  } catch (err) {
    console.error('wrapped-brujil/estado POST:', err)
    return NextResponse.json({ ok: false, motivo: 'error' }, { status: 503 })
  }
}
