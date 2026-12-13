import { NextRequest, NextResponse } from 'next/server'
import { usuarioDeToken } from '@/lib/suscripciones'
import { contenidoMiembra, articuloMiembra } from '@/lib/membresiaContenido'
import { limpiarArticulo } from '@/lib/articulo'

// Lo que ve la miembra adentro de su membresía. POST {membresiaId, accessToken, articulo?}
//  · sin `articulo` → {estado:'ok', nombre, autora, novedades, articulos, whatsapp, mail} | {estado:'sin_acceso'|'no_es_miembra'}
//  · con `articulo` (slug) → {estado:'ok', titulo, html, …} | {estado:'no_existe'|'sin_acceso'|'no_es_miembra'}
// El acceso lo decide el servidor (lib/membresiaContenido). Rompe si: sin sesión → 401 · datos raros → 400 ·
// se cae la base → 500 (la pantalla ofrece reintentar). Nunca se guarda en caché (es contenido pago).
export const dynamic = 'force-dynamic'
const SIN_CACHE = { headers: { 'Cache-Control': 'private, no-store' } }
export async function POST(req: NextRequest) {
  try {
    const c = await req.json().catch(() => ({})) as { membresiaId?: unknown; accessToken?: unknown; articulo?: unknown }
    const user = await usuarioDeToken(c.accessToken)
    if (!user) return NextResponse.json({ estado: 'sin_sesion', error: 'Tu sesión venció. Volvé a entrar.' }, { status: 401, ...SIN_CACHE })
    const id = typeof c.membresiaId === 'string' && /^[0-9a-f-]{36}$/i.test(c.membresiaId) ? c.membresiaId : ''
    if (!id) return NextResponse.json({ estado: 'error', error: 'Faltan datos.' }, { status: 400, ...SIN_CACHE })
    if (typeof c.articulo === 'string') {
      const a = await articuloMiembra(user.id, id, c.articulo)
      // se limpia otra vez al entregarlo (aunque ya se guardó limpio): el texto se muestra como HTML
      return NextResponse.json(a.estado === 'ok' ? { ...a, html: limpiarArticulo(a.html) } : a, SIN_CACHE)
    }
    return NextResponse.json(await contenidoMiembra(user.id, id), SIN_CACHE)
  } catch (err) {
    console.error('membresias/contenido:', err)
    return NextResponse.json({ estado: 'error', error: 'No se pudo cargar.' }, { status: 500, ...SIN_CACHE })
  }
}
