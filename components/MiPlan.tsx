'use client'

// Tarjeta "Tu plan" de Ajustes: qué plan tiene, hasta cuándo, cómo paga, sus últimos pagos
// el botón para cambiar la tarjeta del cobro automático (ver lib/cambioTarjeta.ts: paso a paso y formas de romperse)
// y el botón para cancelar el cobro automático (conserva todo hasta el último día pagado).
import { useEffect, useState } from 'react'
import HojaInferior from '@/components/HojaInferior'
import TarjetaMP, { hayTarjetaEnLuma } from '@/components/TarjetaMP'
import { useAccionUnica } from '@/lib/useAccionUnica'
import { puedeCambiarTarjeta, textoCambioTarjeta, MAX_DIAS_MP } from '@/lib/cambioTarjeta'
import { createClient } from '@/lib/supabase'
import { estadoPlan, type SubscriptionRow } from '@/lib/acceso'
import { fechaLarga, nombrePlan, etiquetaPlan } from '@/lib/textoPlan'

const PRECIO: Record<string, string> = { basico: '$9.900', premium: '$28.000' }
const MONTO: Record<string, number> = { basico: 9900, premium: 28000 }
export const CLAVE_CAMBIO = 'luma-cambio-tarjeta' // id del plan de Mercado Pago armado para el cambio (para confirmarlo a la vuelta)
const DIA = 86400000

export default function MiPlan({ sub }: { sub: SubscriptionRow | null }) {
  const e = estadoPlan(sub)
  const et = etiquetaPlan(e)
  const [pagos, setPagos] = useState<{ fecha: string; monto: number; plan: string; metodo: string; estado: string; concepto?: string | null }[]>([])
  const [confirmando, setConfirmando] = useState(false)
  const [cancelando, setCancelando] = useState(false)
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const [hojaTarjeta, setHojaTarjeta] = useState(false)
  const [errorTarjeta, setErrorTarjeta] = useState('')
  const [yendo, setYendo] = useState(false)
  const { correr } = useAccionUnica()

  // Volver con "atrás" desde Mercado Pago: Safari devuelve la página congelada (con "Redirigiendo…"). Se destraba.
  useEffect(() => {
    const alMostrar = (ev: PageTransitionEvent) => { if (ev.persisted) setYendo(false) }
    window.addEventListener('pageshow', alMostrar)
    return () => window.removeEventListener('pageshow', alMostrar)
  }, [])

  // Arma la suscripción nueva (mismo plan) y lleva a Mercado Pago. Doble toque: useAccionUnica + yendo.
  function irAMercadoPago() {
    if (yendo) return
    correr(async () => {
      setErrorTarjeta('')
      setYendo(true)
      try {
        const supabase = createClient()
        const { data: { session } } = await supabase.auth.getSession()
        if (!session) { setErrorTarjeta('Tu sesión se cerró. Volvé a iniciar sesión y probá de nuevo.'); setYendo(false); return }
        const res = await fetch('/api/cuenta/cambiar-tarjeta', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ accion: 'link' }) })
        const r = await res.json().catch(() => ({}))
        if (!r.ok || !r.link) { setErrorTarjeta(r.error || 'No pudimos preparar el cambio. Probá de nuevo en unos minutos.'); setYendo(false); return }
        try { localStorage.setItem(CLAVE_CAMBIO, JSON.stringify({ plan: r.planId || '', at: Date.now() })) } catch {}
        window.location.href = r.link
      } catch {
        setErrorTarjeta('No pudimos conectarnos. Revisá tu internet y probá de nuevo.')
        setYendo(false)
      }
    })
  }

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient()
        // "concepto" existe desde la etapa 3: si la base todavía no lo tiene, se lee como antes
        let r: any = await supabase.from('luma_pagos').select('fecha, monto, plan, metodo, estado, concepto').order('fecha', { ascending: false }).limit(6)
        if (r.error) r = await supabase.from('luma_pagos').select('fecha, monto, plan, metodo, estado').order('fecha', { ascending: false }).limit(6)
        if (r.data) setPagos(r.data as any)
      } catch {}
    })()
  }, [])

  async function cancelar() {
    if (cancelando) return
    setCancelando(true)
    setMensaje(null)
    try {
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { setMensaje({ ok: false, texto: 'Volvé a iniciar sesión.' }); return }
      const res = await fetch('/api/cuenta/cancelar-plan', { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` } })
      const r = await res.json().catch(() => ({}))
      if (r.ok) {
        setMensaje({ ok: true, texto: `Listo, cancelaste el cobro automático. No se te va a cobrar más${r.hasta ? ` y tenés todo hasta el ${fechaLarga(new Date(r.hasta))}` : ''}.` })
        setTimeout(() => window.location.reload(), 2500)
      } else {
        setMensaje({ ok: false, texto: r.error || 'No pudimos cancelar. Probá de nuevo en unos minutos.' })
      }
    } catch {
      setMensaje({ ok: false, texto: 'No pudimos conectarnos. Revisá tu internet y probá de nuevo.' })
    } finally {
      setCancelando(false)
      setConfirmando(false)
    }
  }

  const tienePlanPago = e.tipo === 'pago' || e.tipo === 'gracia' || e.tipo === 'cancelado_vigente'
  const diasPrueba = e.tipo === 'prueba' ? Math.max(0, e.dias ?? 0) : 0
  const filas: [string, string][] = []
  const ultimoAprobado = pagos.find(p => p.estado === 'aprobado')
  const esAnual = !e.automatico && ultimoAprobado?.concepto === 'anual'
  if (tienePlanPago) {
    filas.push(['Plan', esAnual ? `${nombrePlan(e)} · anual` : `${nombrePlan(e)} · ${PRECIO[e.plan]} por mes`])
    if (e.tipo === 'pago') filas.push([e.automatico ? 'Próximo cobro' : 'Pagado hasta', fechaLarga(e.venceEl)])
    if (e.tipo === 'cancelado_vigente') filas.push(['Tenés todo hasta', fechaLarga(e.venceEl)])
    if (e.tipo === 'gracia') filas.push(['Funciona hasta', fechaLarga(e.graciaHasta)])
    filas.push(['Forma de pago', e.automatico ? 'Cobro automático con Mercado Pago' : e.tipo === 'cancelado_vigente' ? 'Cobro automático cancelado' : 'Pago único (no se renueva solo)'])
  }
  if (e.tipo === 'prueba' && e.automatico) filas.push(['Primer cobro', `${fechaLarga(e.venceEl)} · ${PRECIO[e.plan]} (${nombrePlan(e)})`])
  // pagó por adelantado más de 30 días (anual): el cobro automático recién se puede activar 30 días antes de que venza
  const activarDesde = e.tipo === 'pago' && !e.automatico && e.venceEl && e.venceEl.getTime() - Date.now() > MAX_DIAS_MP * DIA
    ? new Date(e.venceEl.getTime() - MAX_DIAS_MP * DIA) : null
  if (activarDesde) filas.push(['Cobro automático', `se puede activar desde el ${fechaLarga(activarDesde)}`])
  const cambiaTarjeta = puedeCambiarTarjeta(e)

  const textoBoton = e.tipo === 'prueba'
    ? (e.automatico ? null : '✦ Elegir mi plan (el primer cobro es cuando termina la prueba)')
    : e.tipo === 'pago'
      ? (e.automatico ? (e.plan === 'basico' ? '✦ Pasar a Premium' : null) : activarDesde ? null : '✦ Activar cobro automático')
      : e.tipo === 'cancelado_vigente' ? '✦ Volver a activar el cobro automático'
      : e.tipo === 'gracia' ? (e.automatico ? null : '✦ Renovar mi plan') // con cobro automático: «Pagar con otra tarjeta» (abajo)
      : e.tipo === 'vencido' ? '✦ Renovar mi plan'
      : '✦ Elegir mi plan — desde $9.900 ARS/mes'

  return (
    <div className="subs-card">
      <div className="subs-label">Tu plan</div>
      <div className="subs-plan">{e.tipo === 'prueba' ? 'Período de prueba' : et.titulo.replace(/^[✓⚠️✦\s]+/u, '')}</div>
      <div className="subs-info">
        {e.tipo === 'prueba' ? `${diasPrueba} día${diasPrueba === 1 ? '' : 's'} restante${diasPrueba === 1 ? '' : 's'} de prueba gratis` : et.detalle}
      </div>

      {e.tipo === 'prueba' && (<>
        <div className="subs-trial-bar"><div className="subs-trial-fill" style={{ width: `${Math.max(0, Math.min(100, (7 - diasPrueba) / 7 * 100))}%` }} /></div>
        <div className="subs-trial-text">{diasPrueba} de 7 días restantes</div>
      </>)}

      {filas.length > 0 && (
        <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {filas.map(([k, v]) => (
            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '12.5px', flexWrap: 'wrap' }}>
              <span style={{ color: 'rgba(255,255,255,0.6)' }}>{k}</span>
              <span style={{ color: '#FFFFFF', fontWeight: 600, textAlign: 'right' }}>{v}</span>
            </div>
          ))}
        </div>
      )}

      {textoBoton && (
        <button onClick={() => window.location.href = '/suscripcion'}
          style={{ marginTop: '14px', width: '100%', padding: '11px', background: 'linear-gradient(135deg,var(--accent),var(--accent-2))', color: 'white', border: 'none', borderRadius: '11px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 4px 14px rgba(var(--accent-rgb),0.35)' }}>
          {textoBoton}
        </button>
      )}

      {cambiaTarjeta && (
        <button onClick={() => { setErrorTarjeta(''); setHojaTarjeta(true) }}
          style={e.tipo === 'gracia'
            ? { marginTop: '14px', width: '100%', minHeight: '44px', padding: '11px', background: 'linear-gradient(135deg,var(--accent),var(--accent-2))', color: 'white', border: 'none', borderRadius: '11px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 4px 14px rgba(var(--accent-rgb),0.35)' }
            : { marginTop: '14px', width: '100%', minHeight: '44px', padding: '10px', background: 'rgba(255,255,255,0.10)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.35)', borderRadius: '11px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
          {e.tipo === 'gracia' ? '✦ Pagar con otra tarjeta' : 'Cambiar tarjeta'}
        </button>
      )}

      {hojaTarjeta && (
        <HojaInferior titulo={e.tipo === 'gracia' ? 'Pagar con otra tarjeta' : 'Cambiar tarjeta'} onCerrar={() => { if (!yendo) setHojaTarjeta(false) }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '14px', lineHeight: 1.55 }}>
            <p style={{ margin: 0 }}>{textoCambioTarjeta(e.tipo, e.venceEl ? fechaLarga(e.venceEl) : null)}</p>
            <p style={{ margin: 0, fontSize: '13px', opacity: 0.8 }}>
              Cuando Mercado Pago confirme la tarjeta nueva, la anterior deja de usarse sola. Si no terminás el cambio, todo sigue como estaba.
              {e.tipo !== 'gracia' && ' Si en Mercado Pago ves «días gratis», no es un regalo: son los días que ya tenés pagos. Luma se paga siempre por mes adelantado.'}
            </p>
            {errorTarjeta && <div role="alert" style={{ fontSize: '13px', color: '#B91C1C' }}>{errorTarjeta}</div>}
            {hayTarjetaEnLuma() ? (
              <TarjetaMP plan={e.plan} monto={MONTO[e.plan] || 9900} cambio claro
                onListo={() => { window.location.href = '/suscripcion/confirmando?tarjeta=1' }}
                onLink={irAMercadoPago} />
            ) : (
              <button onClick={irAMercadoPago} disabled={yendo}
                style={{ width: '100%', minHeight: '48px', padding: '12px', borderRadius: '12px', border: 'none', background: '#27344A', color: '#FFFFFF', fontSize: '14px', fontWeight: 600, cursor: yendo ? 'wait' : 'pointer', fontFamily: 'inherit', opacity: yendo ? 0.7 : 1 }}>
                {yendo ? 'Abriendo Mercado Pago…' : 'Cargar tarjeta nueva en Mercado Pago'}
              </button>
            )}
          </div>
        </HojaInferior>
      )}

      {e.automatico && (
        <div style={{ marginTop: '12px' }}>
          {!confirmando ? (
            <button onClick={() => setConfirmando(true)}
              style={{ width: '100%', padding: '10px', background: 'transparent', color: 'rgba(255,255,255,0.7)', border: '1px solid rgba(255,255,255,0.25)', borderRadius: '11px', fontSize: '12.5px', cursor: 'pointer', fontFamily: 'inherit' }}>
              Cancelar cobro automático
            </button>
          ) : (
            <div style={{ border: '1px solid rgba(255,255,255,0.25)', borderRadius: '12px', padding: '12px', fontSize: '12.5px', lineHeight: 1.55, color: 'rgba(255,255,255,0.85)' }}>
              {e.tipo === 'prueba'
                ? `No se te va a cobrar nada. Tu prueba sigue hasta el ${fechaLarga(e.venceEl)}.`
                : e.tipo === 'gracia' || e.tipo === 'vencido'
                ? 'Mercado Pago no te va a cobrar más (ni la cuota que quedó pendiente). Tus datos quedan guardados y podés volver cuando quieras.'
                : `No se te va a cobrar más. Tenés todo hasta el ${fechaLarga(e.venceEl)} y después se pausa tu página de reservas. Tus datos quedan guardados.`}
              <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                <button onClick={() => setConfirmando(false)} disabled={cancelando}
                  style={{ flex: 1, padding: '9px', borderRadius: '9px', border: '1px solid rgba(255,255,255,0.35)', background: 'transparent', color: '#FFFFFF', cursor: 'pointer', fontFamily: 'inherit', fontSize: '12.5px' }}>
                  Mejor no
                </button>
                <button onClick={cancelar} disabled={cancelando}
                  style={{ flex: 1, padding: '9px', borderRadius: '9px', border: 'none', background: '#B91C1C', color: 'white', cursor: 'pointer', fontFamily: 'inherit', fontSize: '12.5px', fontWeight: 600 }}>
                  {cancelando ? 'Cancelando…' : 'Sí, cancelar'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {mensaje && (
        <div role="status" style={{ marginTop: '10px', fontSize: '12.5px', lineHeight: 1.5, color: mensaje.ok ? '#6EE7B7' : '#FCA5A5' }}>{mensaje.texto}</div>
      )}

      {pagos.length > 0 && (
        <div style={{ marginTop: '16px', borderTop: '1px solid rgba(255,255,255,0.15)', paddingTop: '12px' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'rgba(255,255,255,0.5)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Tus últimos pagos</div>
          {pagos.map((p, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', padding: '4px 0', color: p.estado === 'aprobado' ? '#FFFFFF' : 'rgba(255,255,255,0.5)' }}>
              <span>{fechaLarga(new Date(p.fecha))} · {p.plan === 'premium' ? 'Premium' : 'Básico'}{p.concepto === 'anual' ? ' anual' : p.concepto === 'diferencia' ? ' (diferencia)' : ''}{p.metodo === 'transferencia' ? ' · transferencia' : ''}</span>
              <span>${Number(p.monto).toLocaleString('es-AR')}{p.estado !== 'aprobado' ? ` (${p.estado})` : ''}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
