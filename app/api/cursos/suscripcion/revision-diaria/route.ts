import { NextRequest, NextResponse } from 'next/server'
import { db, revisarSuscripcion } from '@/lib/suscripciones'
import { revisarMembresia } from '@/lib/membresiaCobrosServidor'

// Revisión automática (la llama la tarea programada de Netlify cada hora, con la clave secreta del servidor).
// Por si los avisos se pierden: anota cobros, aplica rechazos y días de gracia, cancela pendientes viejas.
// También revisa las membresías: primero las que vencen en las próximas 2 horas (así una cuota cobrada no la deja
// sin acceso), después las que más tiempo llevan sin revisarse. Corta antes del tiempo límite (no empieza otra pasados 15 s).
// Revisa de a pocas por vez (las que más tiempo llevan sin revisarse), así nunca se pasa del tiempo límite.
export const maxDuration = 26
export async function POST(req: NextRequest) {
  const clave = (req.headers.get('authorization') || '').replace('Bearer ', '')
  if (!clave || clave !== process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  try {
    const inicio = Date.now()
    const hayTiempo = () => Date.now() - inicio < 15000
    const hace6h = new Date(Date.now() - 6 * 3600000).toISOString()
    const { data: filas } = await db().from('enrollments').select('id')
      .in('suscripcion_estado', ['pendiente', 'esperando_cobro', 'activa', 'con_problemas', 'rechazada'])
      .or(`suscripcion_revisada_at.is.null,suscripcion_revisada_at.lt."${hace6h}"`)
      .order('suscripcion_revisada_at', { ascending: true, nullsFirst: true }).limit(6)
    let ok = 0
    for (const f of filas || []) { if (!hayTiempo()) break; try { await revisarSuscripcion(f.id); ok++ } catch (e) { console.error('revisión de', f.id, e) } }
    // membresías (si el SQL de la parte 3 todavía no se corrió, la consulta falla y se sigue sin romper lo de cursos)
    let membresias = 0
    try {
      const vivos = ['pendiente', 'esperando_cobro', 'activa', 'con_problemas', 'rechazada']
      const hace1h = new Date(Date.now() - 3600000).toISOString()
      const en2h = new Date(Date.now() + 2 * 3600000).toISOString()
      // pagos únicos de Mercado Pago de los últimos 3 días (por si cerró la pestaña o pagó en efectivo y se acreditó después)
      const hace3d = new Date(Date.now() - 3 * 86400000).toISOString()
      const [{ data: urgentes }, { data: resto }, { data: unicos }] = await Promise.all([
        db().from('membresia_suscripciones').select('id').in('estado', ['esperando_cobro', 'activa', 'con_problemas'])
          .lt('acceso_hasta', en2h).gt('acceso_hasta', new Date(Date.now() - 7 * 86400000).toISOString()).or(`revisada_at.is.null,revisada_at.lt."${hace1h}"`).order('acceso_hasta', { ascending: true }).limit(3),
        db().from('membresia_suscripciones').select('id').in('estado', vivos)
          .or(`revisada_at.is.null,revisada_at.lt."${hace6h}"`).order('revisada_at', { ascending: true, nullsFirst: true }).limit(4),
        db().from('membresia_suscripciones').select('id').eq('metodo', 'mp_unico').gt('aviso_pago_at', hace3d)
          .or(`revisada_at.is.null,revisada_at.lt."${hace1h}"`).order('revisada_at', { ascending: true, nullsFirst: true }).limit(3),
      ])
      const ids = [...new Set([...(urgentes || []), ...(resto || []), ...(unicos || [])].map(x => x.id as string))]
      for (const id of ids) { if (!hayTiempo()) break; try { await revisarMembresia(id); membresias++ } catch (e) { console.error('revisión de membresía', id, e) } }
    } catch (e) { console.error('revisión de membresías:', e) }
    return NextResponse.json({ ok: true, revisadas: ok, membresias })
  } catch (err) {
    console.error('revision-diaria:', err)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}