// GET /api/cursos/membresias-del-curso?curso=<id>
// Para la página de un curso "solo para la membresía": en qué membresías PUBLICADAS está, así el botón lleva a sumarse.
// Usa la llave del servidor porque membresia_cursos solo la puede leer la terapeuta; devuelve únicamente nombre y link.
// CÓMO SE ROMPE Y CÓMO SE EVITA: id raro → lista vacía (400) · curso de otra terapeuta en una membresía ajena → se cruza por
// user_id · membresía en borrador → no se muestra · la base falla → 503 y la página muestra "solo para miembras" sin link.
import { NextRequest, NextResponse } from 'next/server'
import { supabaseServicio } from '@/lib/mpReservas'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(req: NextRequest) {
  const curso = req.nextUrl.searchParams.get('curso') || ''
  if (!UUID.test(curso)) return NextResponse.json({ membresias: [] }, { status: 400 })
  try {
    const s = supabaseServicio()
    const { data: c, error: e1 } = await s.from('courses').select('user_id').eq('id', curso).maybeSingle()
    if (e1) throw e1
    if (!c) return NextResponse.json({ membresias: [] })
    const { data, error } = await s.from('membresia_cursos').select('membresias(nombre, slug, estado, user_id)').eq('course_id', curso)
    if (error) throw error
    const membresias = (data || [])
      .map((x: any) => (Array.isArray(x.membresias) ? x.membresias[0] : x.membresias))
      .filter((m: any) => m && m.estado === 'publicada' && m.slug && m.user_id === c.user_id)
      .map((m: any) => ({ nombre: String(m.nombre || 'Membresía'), slug: String(m.slug) }))
    return NextResponse.json({ membresias }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('membresias-del-curso', e)
    return NextResponse.json({ membresias: [] }, { status: 503 })
  }
}
