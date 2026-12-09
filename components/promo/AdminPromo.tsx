'use client'
// Pestaña "Promo" del Admin: estado de cada promo (pausar / reanudar), cuántos usos hay por estado,
// y la lista de usos con errores primero. Todo lo verifica el servidor (/api/admin/promo).
import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { toast } from '@/components/ToastProvider'
import { useAccionUnica } from '@/lib/useAccionUnica'

type Promo = { id: string; nombre: string; descuento: number; desde: string; hasta: string; activa: boolean; codigo: string | null }
type Uso = { id: string; promo_id: string; email: string; plan: string; monto_promo: number; monto_normal: number; estado: string; intentos: number; error: string | null; creado_en: string; aplicada_en: string | null; restaurada_en: string | null }

const ESTADOS: Record<string, { txt: string; color: string; fondo: string }> = {
  pendiente: { txt: 'Armó el pago', color: '#5B21B6', fondo: '#EDE8FF' },
  aplicada: { txt: 'Cobrada, volviendo a precio normal', color: '#92400E', fondo: '#FEF3C7' },
  restaurada: { txt: 'En orden', color: '#166534', fondo: '#DCFCE7' },
  error: { txt: 'Error: sigue con descuento', color: '#991B1B', fondo: '#FEE2E2' },
  descartada: { txt: 'Pagó precio completo', color: '#475569', fondo: '#F1F5F9' },
}
const pesos = (n: number) => '$' + Math.round(Number(n) || 0).toLocaleString('es-AR')
const fecha = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—')

async function llamar(metodo: 'GET' | 'POST', body?: unknown) {
  const { data: { session } } = await createClient().auth.getSession()
  const r = await fetch('/api/admin/promo', { method: metodo, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
  return r.json().catch(() => ({ error: 'Sin respuesta' }))
}

export default function AdminPromo() {
  const [d, setD] = useState<{ promos?: Promo[]; usos?: Uso[]; sinSQL?: boolean; error?: string } | null>(null)
  const { correr, ocupado } = useAccionUnica(500)
  const [ahora] = useState(() => Date.now())
  const cargar = useCallback(() => llamar('GET').then(setD), [])
  useEffect(() => { let vivo = true; llamar('GET').then(r => { if (vivo) setD(r) }); return () => { vivo = false } }, [])

  if (!d) return <div style={{ color: '#7C6BAA' }}>Cargando la promo…</div>
  if (d.sinSQL) return <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 16, padding: 16, fontSize: 13 }}>La promo todavía no está en la base: falta correr la sección 1 de <b>SQL-diciembre-2026.sql</b>. Mientras tanto nadie ve ni usa la promo.</div>
  if (d.error) return <div style={{ color: '#991B1B' }}>{d.error} <button onClick={cargar}>Reintentar</button></div>

  const usos = [...(d.usos || [])].sort((a, b) => (a.estado === 'error' ? -1 : 0) - (b.estado === 'error' ? -1 : 0))
  const cuenta = (e: string) => usos.filter(u => u.estado === e).length
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {(d.promos || []).map(p => {
        const vigente = p.activa && ahora >= Date.parse(p.desde) && ahora <= Date.parse(p.hasta)
        return (
          <div key={p.id} style={{ background: 'white', borderRadius: 16, padding: 16, border: '1px solid #EDE9FF', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 800 }}>{p.nombre} · {p.descuento}% en el primer cobro{p.codigo ? ` · código ${p.codigo}` : ''}</div>
              <div style={{ fontSize: 12.5, color: '#7C6BAA' }}>{fecha(p.desde)} → {fecha(p.hasta)} · {vigente ? 'Vigente ahora' : p.activa ? 'Fuera de fecha' : 'Pausada'}</div>
            </div>
            <button disabled={ocupado} onClick={() => correr(async () => {
              const r = await llamar('POST', { accion: p.activa ? 'pausar' : 'reanudar', id: p.id })
              if (r.ok) { toast(p.activa ? 'Promo pausada: nadie nuevo la ve. Los pagos ya armados se respetan.' : 'Promo reanudada.'); cargar() }
              else toast(r.error || 'No se pudo cambiar.', 'error')
            })} style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid #DDD5F5', background: p.activa ? 'white' : '#8B5CF6', color: p.activa ? '#5B21B6' : 'white', fontWeight: 700, cursor: 'pointer', minHeight: 44 }}>
              {p.activa ? 'Pausar' : 'Reanudar'}
            </button>
          </div>
        )
      })}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {Object.entries(ESTADOS).map(([k, v]) => <span key={k} style={{ fontSize: 12.5, fontWeight: 700, padding: '6px 10px', borderRadius: 99, background: v.fondo, color: v.color }}>{v.txt}: {cuenta(k)}</span>)}
      </div>
      <div style={{ background: 'white', borderRadius: 16, border: '1px solid #EDE9FF', overflow: 'hidden' }}>
        {usos.length === 0 ? <div style={{ padding: 16, fontSize: 13, color: '#7C6BAA' }}>Todavía nadie usó la promo.</div> : usos.map(u => {
          const e = ESTADOS[u.estado] || ESTADOS.pendiente
          return (
            <div key={u.id} style={{ padding: '12px 16px', borderTop: '1px solid #F3F0FF', display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', fontSize: 13 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{u.email || 'cuenta sin email'} · {u.plan === 'premium' ? 'Premium' : 'Básico'}</div>
                <div style={{ color: '#7C6BAA', fontSize: 12 }}>{pesos(u.monto_promo)} → {pesos(u.monto_normal)} · armó {fecha(u.creado_en)}{u.aplicada_en ? ` · cobró ${fecha(u.aplicada_en)}` : ''}{u.restaurada_en ? ` · precio normal ${fecha(u.restaurada_en)}` : ''}</div>
                {u.error && <div style={{ color: '#991B1B', fontSize: 12 }}>Mercado Pago: {u.error} · {u.intentos} intento(s). Se reintenta cada hora.</div>}
              </div>
              <span style={{ alignSelf: 'center', fontSize: 11.5, fontWeight: 700, padding: '4px 9px', borderRadius: 99, background: e.fondo, color: e.color }}>{e.txt}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
