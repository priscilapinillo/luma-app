import { NextRequest, NextResponse } from 'next/server'
import { usuarioDelPedido, muyPronto } from '@/lib/sesionServidor'
import {
  confirmarFoto, crearCapsula, esProfesional, faseAhora, guardarRespuestas, quitarFoto, sellarCapsula, urlSubidaFoto, vistaCapsula,
} from '@/lib/capsulaServidor'

// /api/capsula · la cápsula del tiempo de la profesional que pide. Antes del 1/01 responde 404 como si no existiera.
// GET  → lo que puede ver AHORA (sin contenido si está cerrada y todavía no es 1/12).
// POST { accion: 'crear' | 'guardar' | 'sellar' | 'foto_url' | 'foto_confirmar' | 'foto_quitar', ... }
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - Antes del 1/01 o sin cápsula fuera de la creación: 404 (sin texto que dé pistas).
// - Sin sesión: 401. Cuenta que no es profesional (alumna): 404.
// - Doble toque / spam: muyPronto por acción; además crear y sellar son idempotentes en la base.
// - Dos dispositivos: guardar lleva versión; si cambió, responde la otra versión para preguntar.
// - Plan vencido o de baja: NO se revisa el plan (la cápsula es un recuerdo suyo: puede escribirla y abrirla igual).
export const dynamic = 'force-dynamic'
const noExiste = () => new NextResponse(null, { status: 404 })

export async function GET(req: NextRequest) {
  try {
    if (faseAhora() === 'antes') return noExiste()
    const user = await usuarioDelPedido(req)
    if (!user) return NextResponse.json({ ok: false, motivo: 'sesion' }, { status: 401 })
    if (!(await esProfesional(user.id))) return noExiste()
    const v = await vistaCapsula(user.id)
    if (!v) return noExiste()
    return NextResponse.json({ ok: true, ...v }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    console.error('api/capsula GET', e)
    return NextResponse.json({ ok: false, motivo: 'error' }, { status: 503 })
  }
}

export async function POST(req: NextRequest) {
  try {
    if (faseAhora() === 'antes') return noExiste()
    const user = await usuarioDelPedido(req)
    if (!user) return NextResponse.json({ ok: false, motivo: 'sesion' }, { status: 401 })
    if (!(await esProfesional(user.id))) return noExiste()
    const b = await req.json().catch(() => ({}))
    const accion = String(b?.accion || '')
    if (accion !== 'guardar' && muyPronto(`capsula:${user.id}:${accion}`, 700)) return NextResponse.json({ ok: false, motivo: 'espera' }, { status: 429 })
    let r: { ok: boolean; motivo?: string; [k: string]: unknown }
    if (accion === 'crear') r = await crearCapsula(user.id)
    else if (accion === 'guardar') r = await guardarRespuestas(user.id, b.respuestas, Number(b.version))
    else if (accion === 'sellar') r = await sellarCapsula(user.id)
    else if (accion === 'foto_url') r = await urlSubidaFoto(user.id, Number(b.n), String(b.tipo || ''), Number(b.tamano))
    else if (accion === 'foto_confirmar') r = await confirmarFoto(user.id, Number(b.n), String(b.path || ''))
    else if (accion === 'foto_quitar') r = await quitarFoto(user.id, Number(b.n))
    else return NextResponse.json({ ok: false, motivo: 'datos' }, { status: 400 })
    const status = r.ok ? 200 : r.motivo === 'conflicto' ? 409 : r.motivo === 'cerrada' ? 403 : r.motivo === 'error' ? 503 : 400
    return NextResponse.json(r, { status })
  } catch (e) {
    console.error('api/capsula POST', e)
    return NextResponse.json({ ok: false, motivo: 'error' }, { status: 503 })
  }
}
