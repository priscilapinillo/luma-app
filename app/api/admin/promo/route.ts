import { NextRequest, NextResponse } from 'next/server'
import { esAdmin, servicio } from '@/lib/adminServidor'

// Admin › Promo (solo Priscila, verificado en el servidor con su sesión).
// GET  → las promos, cuántos usos hay por estado y la lista de usos (con el email de la cuenta, para saber quién la usó).
// POST { accion: 'pausar' | 'reanudar', id } → prende o apaga una promo. Pausar NO cambia a quien ya armó el pago.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - SQL sin aplicar → { sinSQL: true } y la pestaña lo explica.
// - Doble toque en pausar: la acción es idempotente (deja activa = false aunque ya lo estuviera).
// - Otra cuenta → 403.
export const maxDuration = 26
const faltaTabla = (e: { code?: string; message?: string } | null) => !!e && (['42P01', 'PGRST205'].includes(String(e.code)) || /does not exist|schema cache/i.test(String(e.message)))

export async function GET(req: NextRequest) {
  if (!(await esAdmin(req))) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const s = servicio()
  const [promos, usos] = await Promise.all([
    s.from('luma_promos').select('id, clave, nombre, descuento, planes, desde, hasta, activa, codigo').order('desde', { ascending: false }),
    s.from('luma_promos_usos').select('id, promo_id, user_id, plan, monto_promo, monto_normal, estado, intentos, error, creado_en, aplicada_en, restaurada_en, aviso_segundo_cobro_en')
      .order('creado_en', { ascending: false }).limit(500),
  ])
  if (faltaTabla(promos.error) || faltaTabla(usos.error)) return NextResponse.json({ sinSQL: true })
  if (promos.error || usos.error) return NextResponse.json({ error: 'No se pudo leer la promo.' }, { status: 500 })
  // emails de quienes la usaron (para que se vea quién: varias cuentas de la misma persona se notan acá)
  const ids = new Set((usos.data || []).map(u => u.user_id))
  const emails: Record<string, string> = {}
  if (ids.size) {
    for (let pagina = 1; pagina <= 25 && Object.keys(emails).length < ids.size; pagina++) {
      const { data } = await s.auth.admin.listUsers({ page: pagina, perPage: 200 })
      for (const u of data?.users || []) if (ids.has(u.id)) emails[u.id] = u.email || ''
      if ((data?.users || []).length < 200) break
    }
  }
  return NextResponse.json({ promos: promos.data, usos: (usos.data || []).map(u => ({ ...u, email: emails[u.user_id] || '' })) })
}

export async function POST(req: NextRequest) {
  if (!(await esAdmin(req))) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  if (!['pausar', 'reanudar'].includes(b?.accion) || typeof b?.id !== 'string') return NextResponse.json({ error: 'Faltan datos' }, { status: 400 })
  const { error } = await servicio().from('luma_promos').update({ activa: b.accion === 'reanudar' }).eq('id', b.id)
  if (error) return NextResponse.json({ error: 'No se pudo cambiar.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
