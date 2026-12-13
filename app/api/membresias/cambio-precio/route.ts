import { NextRequest, NextResponse } from 'next/server'
import { db, usuarioDeToken } from '@/lib/suscripciones'
import { aplicarPrecioNuevo, contarMiembrasDelPlan } from '@/lib/membresiaCobrosServidor'
import { esPlan } from '@/lib/membresiaCobro'

// La terapeuta cambió el precio de su membresía (igual que /api/cursos/suscripcion/cambio-curso):
//   accion 'contar'  → cuántas miembras tiene ese plan (para saber si hay que preguntarle)
//   accion 'aplicar' → el precio nuevo rige también para ellas, desde su próxima cuota o renovación
// POST {membresiaId, plan, accion, accessToken}. Solo la dueña (se revisa contra la base). El precio sale de la base.
export const dynamic = 'force-dynamic'
export const maxDuration = 26
export async function POST(req: NextRequest) {
  try {
    const c = await req.json().catch(() => ({})) as { membresiaId?: unknown; plan?: unknown; accion?: unknown; accessToken?: unknown }
    const user = await usuarioDeToken(c.accessToken)
    if (!user) return NextResponse.json({ ok: false, mensaje: 'Tu sesión venció. Volvé a entrar.' }, { status: 401 })
    const id = typeof c.membresiaId === 'string' && /^[0-9a-f-]{36}$/i.test(c.membresiaId) ? c.membresiaId : ''
    if (!id || !esPlan(c.plan)) return NextResponse.json({ ok: false, mensaje: 'Faltan datos.' }, { status: 400 })
    const { data: m } = await db().from('membresias').select('user_id').eq('id', id).maybeSingle()
    if (!m || m.user_id !== user.id) return NextResponse.json({ ok: false, mensaje: 'No tenés permiso para esto.' }, { status: 403 })
    if (c.accion === 'contar') return NextResponse.json({ ok: true, miembras: await contarMiembrasDelPlan(id, c.plan) })
    if (c.accion === 'aplicar') {
      const r = await aplicarPrecioNuevo(id, user.id, c.plan)
      return NextResponse.json(r, { status: r.ok ? 200 : 400 })
    }
    return NextResponse.json({ ok: false, mensaje: 'Faltan datos.' }, { status: 400 })
  } catch (err) {
    console.error('membresias/cambio-precio:', err)
    return NextResponse.json({ ok: false, mensaje: 'Hubo un error. Probá de nuevo.' }, { status: 500 })
  }
}
