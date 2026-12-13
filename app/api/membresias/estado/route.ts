import { NextRequest, NextResponse } from 'next/server'
import { db, usuarioDeToken } from '@/lib/suscripciones'
import { revisarMembresia } from '@/lib/membresiaCobrosServidor'
import { resumenMiembra } from '@/lib/membresiaCobro'

// Cómo está la membresía de la miembra (le pregunta a Mercado Pago y actualiza el acceso).
// POST {membresiaId, accessToken} → {estado, plan, acceso, acceso_hasta, proximo_cobro, link, id} | {estado:null} si nunca se unió.
// Solo la propia miembra: se busca por SU persona, nunca por un id que mande el navegador.
export const dynamic = 'force-dynamic'
export async function POST(req: NextRequest) {
  try {
    const c = await req.json().catch(() => ({})) as { membresiaId?: unknown; accessToken?: unknown }
    const user = await usuarioDeToken(c.accessToken)
    if (!user) return NextResponse.json({ error: 'Tu sesión venció.' }, { status: 401 })
    const id = typeof c.membresiaId === 'string' && /^[0-9a-f-]{36}$/i.test(c.membresiaId) ? c.membresiaId : ''
    if (!id) return NextResponse.json({ error: 'Faltan datos.' }, { status: 400 })
    const s = db()
    const { data: persona } = await s.from('persons').select('id').eq('auth_user_id', user.id).maybeSingle()
    if (!persona) return NextResponse.json({ estado: null }, { headers: { 'Cache-Control': 'no-store' } })
    const { data: fila } = await s.from('membresia_suscripciones').select('*').eq('membresia_id', id).eq('person_id', persona.id).maybeSingle()
    if (!fila) return NextResponse.json({ estado: null }, { headers: { 'Cache-Control': 'no-store' } })
    // revisada hace menos de 15 segundos (muchos toques o recargas) → se responde lo guardado, sin molestar a Mercado Pago
    if (fila.revisada_at && Date.now() - new Date(fila.revisada_at).getTime() < 15000) return NextResponse.json({ id: fila.id, ...resumenMiembra(fila) }, { headers: { 'Cache-Control': 'no-store' } })
    const ctx = await revisarMembresia(fila.id)
    if (!ctx) return NextResponse.json({ estado: null })
    return NextResponse.json({ id: fila.id, ...resumenMiembra(ctx.f) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('membresias/estado:', err)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
