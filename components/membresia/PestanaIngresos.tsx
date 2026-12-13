'use client'
// Pestaña "Ingresos" de la membresía: cuánto entró, sin cuentas a mano.
// QUÉ HACE: 1) lee los cobros de ESTA membresía (la base solo le muestra los suyos); 2) arriba: este mes, el mes pasado y
// los últimos 12 meses, en pesos y en dólares por separado (nunca se suman); 3) cuánto por cada forma de pago;
// 4) los últimos cobros con fecha, monto, forma y si fue alta o renovación; 5) link a Finanzas, donde también suman.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 cargando → esqueleto.  2 falla o sin internet → mensaje y "Reintentar".  3 sin cobros → estado vacío que explica.
//  4 montos null, NaN o negativos → cuentan como 0.  5 fechas inválidas → no entran en ningún mes.
//  6 muchísimos cobros → se traen los últimos 1000 y la lista muestra 30.  7 números enormes → formato con puntos, sin cortar.
//  8 dólares → aparte, con "US$".  9 devoluciones → el servidor ya borró el cobro devuelto: no suma.
// 10 el mes se calcula con la hora de su dispositivo (como Finanzas) → cruzar la medianoche cambia de mes sin romper.
// 11 tema claro u oscuro → variables del panel.  12 lector de pantalla → cifras con su etiqueta en texto.
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Wallet } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { formatoPrecio } from '@/lib/membresia'
import { sumarIngresos } from '@/lib/membresiaNovedad'

type Pago = { id: string; monto: number | null; monto_usd: number | null; moneda: string | null; metodo: string | null; tipo: string | null; fecha: string; meses: number | null }
const METODO: Record<string, string> = { mercadopago: 'Mercado Pago', transferencia: 'Transferencia', usd: 'Dólares', whatsapp: 'Coordinado por WhatsApp' }
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0 }

export default function PestanaIngresos({ membresiaId, moneda }: { membresiaId: string; moneda: string }) {
  const [pagos, setPagos] = useState<Pago[] | null>(null)
  const [error, setError] = useState('')
  const traer = useCallback(async () => {
    setError('')
    try {
      const { data, error } = await createClient().from('membresia_pagos').select('id, monto, monto_usd, moneda, metodo, tipo, fecha, meses')
        .eq('membresia_id', membresiaId).order('fecha', { ascending: false }).limit(1000)
      if (error) { setError('No se pudieron cargar los ingresos.'); return }
      setPagos((data || []) as Pago[])
    } catch { setError('Se cortó la conexión. Revisá tu internet.') }
  }, [membresiaId])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar al abrir la pestaña
  useEffect(() => { setPagos(null); void traer() }, [traer])

  const r = useMemo(() => {
    if (!pagos) return null
    const hoy = new Date(), ini = new Date(hoy.getFullYear(), hoy.getMonth(), 1), sig = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1)
    const ant = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1), anio = new Date(hoy.getFullYear(), hoy.getMonth() - 11, 1)
    const porMetodo: Record<string, { pesos: number; usd: number }> = {}
    for (const p of pagos) { const k = p.metodo || 'mercadopago'; porMetodo[k] ??= { pesos: 0, usd: 0 }; porMetodo[k].pesos += num(p.monto); porMetodo[k].usd += num(p.monto_usd) }
    return { mes: sumarIngresos(pagos, ini, sig), pasado: sumarIngresos(pagos, ant, ini), anio: sumarIngresos(pagos, anio, sig), porMetodo }
  }, [pagos])

  // solo dólares → solo dólares (nunca "$0 + US$15"); los dos → pesos + dólares chicos al lado
  const cifra = (x: { pesos: number; usd: number }) => x.pesos === 0 && x.usd > 0 ? <>{formatoPrecio(x.usd, 'USD')}</> : <>{formatoPrecio(x.pesos, moneda)}{x.usd > 0 && <small> + {formatoPrecio(x.usd, 'USD')}</small>}</>
  if (error) return <section className="pi-caja pi-centro" role="alert"><style>{CSS}</style><p>{error}</p><button type="button" className="em-b" onClick={() => void traer()}>Reintentar</button></section>
  if (!pagos || !r) return <section className="pi-caja" aria-busy="true" aria-label="Cargando ingresos"><style>{CSS}</style><i className="pi-sk"/><i className="pi-sk"/></section>
  return (
    <div className="pi">
      <style>{CSS}</style>
      {pagos.length === 0 ? <section className="pi-caja pi-centro"><Wallet size={26}/><p>Todavía no hay cobros. Cuando una miembra pague (Mercado Pago o un pago que confirmes), aparece acá y en Finanzas.</p></section> : <>
        <section className="pi-caja pi-res">
          <div><span>Este mes</span><b>{cifra(r.mes)}</b><span>{r.mes.cant === 1 ? '1 cobro' : `${r.mes.cant} cobros`}</span></div>
          <div><span>Mes pasado</span><b>{cifra(r.pasado)}</b><span>{r.pasado.cant === 1 ? '1 cobro' : `${r.pasado.cant} cobros`}</span></div>
          <div className="pi-ancho"><span>Últimos 12 meses</span><b>{cifra(r.anio)}</b></div>
        </section>
        <section className="pi-caja">
          <h3 className="pi-h3">Por forma de pago</h3>
          <dl className="pi-dl">{Object.entries(r.porMetodo).map(([k, v]) => <div key={k}><dt>{METODO[k] || k}</dt><dd>{cifra(v)}</dd></div>)}</dl>
        </section>
        <section className="pi-caja">
          <h3 className="pi-h3">Últimos cobros</h3>
          <ul className="pi-lista">{pagos.slice(0, 30).map(p => {
            const d = new Date(p.fecha)
            return <li key={p.id}><span>{Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' })} · {METODO[p.metodo || 'mercadopago'] || p.metodo} · {p.tipo === 'alta' ? 'Alta' : 'Renovación'}{(p.meses || 1) >= 12 ? ' · anual' : ''}</span>
              <b>{num(p.monto_usd) > 0 ? formatoPrecio(num(p.monto_usd), 'USD') : formatoPrecio(num(p.monto), p.moneda || moneda)}</b></li>
          })}</ul>
        </section>
      </>}
      <Link href="/finances" className="pi-fin">Ver todo en Finanzas →</Link>
    </div>
  )
}

const CSS = `
.pi{display:flex;flex-direction:column;gap:12px}
.pi-caja{background:var(--bg-card);border:.5px solid var(--border-light);border-radius:18px;padding:14px}
.pi-centro{display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;color:var(--text-muted);font-size:13.5px;line-height:1.5;padding:26px 16px}
.pi-centro p{margin:0;max-width:360px}
.pi-res{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.pi-res div{display:flex;flex-direction:column;gap:2px;min-width:0}
.pi-ancho{grid-column:1/-1}
.pi-res b{font-size:22px;line-height:1.15;color:var(--text-primary);overflow-wrap:anywhere}
.pi-res b small{font-size:13px;font-weight:700}
.pi-res span{font-size:12px;color:var(--text-muted)}
.pi-h3{margin:0 0 10px;font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--text-muted)}
.pi-dl{display:flex;flex-direction:column;gap:8px;margin:0}
.pi-dl div{display:flex;justify-content:space-between;gap:12px;font-size:13.5px}
.pi-dl dt{color:var(--text-muted)}.pi-dl dd{margin:0;font-weight:700;text-align:right;overflow-wrap:anywhere}
.pi-lista{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.pi-lista li{display:flex;justify-content:space-between;gap:12px;padding:9px 0;font-size:13px;min-width:0}
.pi-lista li+li{border-top:.5px solid var(--border-light)}
.pi-lista span{color:var(--text-muted);min-width:0;overflow-wrap:anywhere}
.pi-lista b{color:var(--text-primary);white-space:nowrap}
.pi-fin{align-self:flex-start;display:inline-flex;align-items:center;min-height:44px;font-size:13.5px;font-weight:700;color:var(--text-primary)}
.pi-sk{display:block;height:54px;border-radius:12px;background:var(--bg-input);margin:4px 0}
`
