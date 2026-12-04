'use client'
// Panel de debug del Wrapped (SOLO en desarrollo: la página no lo monta si NODE_ENV === 'production',
// y la API no manda el desglose en producción). Muestra cómo se calculó el arquetipo y atajos para probar
// cada arquetipo y cada plantilla con los perfiles de ejemplo.
import { useState } from 'react'
import { PLANTILLAS_IDS, UMBRAL_EJE_ALTO, UMBRAL_MUCHO } from '@/lib/wrapped/config'
import type { Resumen } from '@/lib/wrapped/motor'
import { DEMOS } from '@/lib/wrapped/demo'

const pct = (n: number) => `${Math.round(n * 100)}%`

export default function Debug({ resumen, demo }: { resumen: Resumen; demo: boolean }) {
  const [abierto, setAbierto] = useState(true)
  const d = resumen.desglose
  const base = typeof window !== 'undefined' ? window.location.pathname : '/wrapped-brujil'
  const qs = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()
  const link = (cambios: Record<string, string | null>) => {
    const q = new URLSearchParams(qs)
    for (const [k, v] of Object.entries(cambios)) { if (v === null) q.delete(k); else q.set(k, v) }
    q.set('debug', '1')
    return `${base}?${q.toString()}`
  }
  const caja: React.CSSProperties = { position: 'fixed', zIndex: 3100, right: 8, bottom: 8, width: abierto ? 'min(360px, calc(100vw - 16px))' : 'auto', maxHeight: '55vh', overflow: 'auto', background: 'rgba(6,4,10,.94)', color: '#eee', border: '1px solid #fff3', borderRadius: 12, padding: 10, font: '11px/1.45 ui-monospace,Consolas,monospace' }
  if (!abierto) return <button style={{ ...caja, cursor: 'pointer' }} onClick={() => setAbierto(true)}>debug</button>
  const tabla = (titulo: string, total: number, filas: Resumen['desglose']['creatividad']) => (
    <div style={{ marginTop: 8 }}>
      <b>{titulo}: {pct(total)}</b> {total >= UMBRAL_EJE_ALTO ? '(alta)' : '(baja)'}
      <table style={{ width: '100%', borderCollapse: 'collapse' }}><tbody>
        {filas.map(f => (
          <tr key={f.id}><td>{f.id}</td><td style={{ textAlign: 'right' }}>{Number.isInteger(f.valor) ? f.valor : f.valor.toFixed(2)}</td>
            <td style={{ textAlign: 'right' }}>score {pct(f.score)}</td><td style={{ textAlign: 'right' }}>× {pct(f.peso)}</td><td style={{ textAlign: 'right' }}>= {pct(f.aporte)}</td></tr>
        ))}
      </tbody></table>
    </div>
  )
  return (
    <aside style={caja} aria-label="Panel de debug (solo desarrollo)">
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <b>DEBUG {demo ? '· DEMO' : '· datos reales'}</b>
        <button onClick={() => setAbierto(false)} style={{ background: 'none', border: 0, color: '#aaa', cursor: 'pointer' }}>ocultar</button>
      </div>
      <div>arquetipo: <b>{resumen.arquetipo}</b> · {resumen.nombreFinal}</div>
      <div>normalización: {resumen.modoNormalizacion} (usuarias de referencia: {d?.usuariasReferencia ?? 0}) · «mucho» ≥ {pct(UMBRAL_MUCHO)}</div>
      {d && tabla('Creatividad', resumen.creatividad, d.creatividad)}
      {d && tabla('Ejecución', resumen.ejecucion, d.ejecucion)}
      <div style={{ marginTop: 8 }}>bandas: {Object.entries(resumen.bandas).map(([k, v]) => `${k}=${v}`).join(' · ')}</div>
      {d && <div>plantillas: {Object.entries(d.puntosPlantillas).filter(([, v]) => v > 0).map(([k, v]) => `${k}=${v}`).join(' · ') || 'ninguna (Luna por defecto)'} · modo {resumen.energia.modo}</div>}
      <div style={{ marginTop: 8 }}>métricas: {JSON.stringify({ ...resumen.metricas, topServicios: resumen.metricas.topServicios.length })}</div>
      <div style={{ marginTop: 8 }}><b>Probar arquetipo:</b>{' '}
        <a href={link({ demo: null, plantilla: null })} style={{ color: '#9cf' }}>mis datos</a>
        {DEMOS.map(x => <span key={x}> · <a href={link({ demo: x })} style={{ color: '#9cf' }}>{x}</a></span>)}
      </div>
      <div><b>Probar plantilla (demo):</b>
        {PLANTILLAS_IDS.map(x => <span key={x}> · <a href={link({ demo: qs.get('demo') || 'mago', plantilla: x })} style={{ color: '#9cf' }}>{x}</a></span>)}
      </div>
    </aside>
  )
}
