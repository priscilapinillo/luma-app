import { NextRequest, NextResponse } from 'next/server'
import { db, usuarioDeToken } from '@/lib/suscripciones'
import { revisarMembresia } from '@/lib/membresiaCobrosServidor'
import { tieneAccesoMembresia, esMetodoManual } from '@/lib/membresiaCobro'

// Pestaña Miembras: la lista de una membresía, solo para su dueña.
// POST {membresiaId, accessToken, revisar?: suscripcionId} → {miembras:[…], total, alDia}.
// "revisar" le pregunta a Mercado Pago por UNA miembra (botón "Revisar ahora"), así nunca se pasa del tiempo límite.
// Rompe si: membresía ajena → 404 · sesión vencida → 401 · muchas miembras → se devuelven las 500 más nuevas.
export const dynamic = 'force-dynamic'
export async function POST(req: NextRequest) {
  try {
    const c = await req.json().catch(() => ({})) as { membresiaId?: unknown; accessToken?: unknown; revisar?: unknown }
    const user = await usuarioDeToken(c.accessToken)
    if (!user) return NextResponse.json({ error: 'Tu sesión venció. Volvé a entrar.' }, { status: 401 })
    const id = typeof c.membresiaId === 'string' && /^[0-9a-f-]{36}$/i.test(c.membresiaId) ? c.membresiaId : ''
    if (!id) return NextResponse.json({ error: 'Faltan datos.' }, { status: 400 })
    const s = db()
    const { data: m } = await s.from('membresias').select('id').eq('id', id).eq('user_id', user.id).maybeSingle()
    if (!m) return NextResponse.json({ error: 'Esta membresía ya no está.' }, { status: 404 })
    if (typeof c.revisar === 'string' && /^[0-9a-f-]{36}$/i.test(c.revisar)) {
      const { data: f } = await s.from('membresia_suscripciones').select('id').eq('id', c.revisar).eq('membresia_id', id).maybeSingle()
      if (f) await revisarMembresia(f.id)
    }
    const { data, error } = await s.from('membresia_suscripciones')
      .select('id, plan, estado, monto, moneda, acceso_hasta, proximo_cobro, cancelada_por, created_at, metodo, monto_usd, aviso_pago_at, persons(nombre, apellido, email, celular)')
      .eq('membresia_id', id).or('estado.is.null,estado.neq.creando').order('created_at', { ascending: false }).limit(500)
    if (error) throw error
    const ahora = Date.now()
    const miembras = (data || [])
      .filter(f => f.estado !== null || f.acceso_hasta) // quien tocó "unirme" y nunca llegó a Mercado Pago no es miembra
      .map(f => {
        const p = (Array.isArray(f.persons) ? f.persons[0] : f.persons) as { nombre?: string; apellido?: string; email?: string; celular?: string } | null
        return {
          id: f.id, plan: f.plan, estado: f.estado, monto: f.monto == null ? null : Number(f.monto), moneda: f.moneda,
          acceso_hasta: f.acceso_hasta, proximo_cobro: f.proximo_cobro, cancelada_por: f.cancelada_por, desde: f.created_at,
          acceso: tieneAccesoMembresia(f.acceso_hasta, ahora),
          metodo: esMetodoManual(f.metodo) || f.metodo === 'mp_unico' ? f.metodo : 'mercadopago', monto_usd: f.monto_usd == null ? null : Number(f.monto_usd), aviso_pago_at: f.aviso_pago_at,
          nombre: `${p?.nombre || ''} ${p?.apellido || ''}`.trim() || 'Sin nombre', email: p?.email || '', celular: p?.celular || '',
        }
      })
    return NextResponse.json({ miembras, total: miembras.length, alDia: miembras.filter(x => x.acceso).length, porConfirmar: miembras.filter(x => x.estado === 'por_confirmar').length }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('membresias/miembras:', err)
    return NextResponse.json({ error: 'No se pudo cargar. Probá de nuevo.' }, { status: 500 })
  }
}
