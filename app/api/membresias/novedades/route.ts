import { NextRequest, NextResponse } from 'next/server'
import { usuarioDeToken } from '@/lib/suscripciones'
import { novedadesDeDuena, crearNovedad, borrarNovedad } from '@/lib/membresiaContenido'

// Novedades de la membresía, del lado de la terapeuta. POST {accion:'listar'|'crear'|'borrar', membresiaId, accessToken, texto?, link?, id?}
// Solo la dueña (se revisa en el servidor con su sesión). Crear avisa al celular de las miembras al día.
// Rompe si: sin sesión → 401 · no es su membresía → 403 · texto vacío o link inválido → 400 · más de 20 por día → 429 ·
// falta el SQL → 503 con el aviso · se cae la base → 500.
export const dynamic = 'force-dynamic'
export const maxDuration = 26 // muchas miembras: los avisos salen de a 10
export async function POST(req: NextRequest) {
  try {
    const c = await req.json().catch(() => ({})) as { accion?: unknown; membresiaId?: unknown; accessToken?: unknown; texto?: unknown; link?: unknown; id?: unknown }
    const user = await usuarioDeToken(c.accessToken)
    if (!user) return NextResponse.json({ ok: false, error: 'Tu sesión venció. Volvé a entrar: lo que escribiste sigue acá.' }, { status: 401 })
    const uuid = (v: unknown) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : ''
    const id = uuid(c.membresiaId)
    if (!id) return NextResponse.json({ ok: false, error: 'Faltan datos.' }, { status: 400 })
    const r = c.accion === 'listar' ? await novedadesDeDuena(user.id, id)
      : c.accion === 'crear' ? await crearNovedad(user.id, id, c.texto, c.link)
      : c.accion === 'borrar' && uuid(c.id) ? await borrarNovedad(user.id, id, uuid(c.id))
      : { ok: false as const, error: 'No entendimos el pedido.', status: 400 }
    return NextResponse.json(r, { status: 'status' in r && r.status ? r.status : 200, headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('membresias/novedades:', err)
    return NextResponse.json({ ok: false, error: 'No se pudo guardar. Probá de nuevo.' }, { status: 500 })
  }
}
