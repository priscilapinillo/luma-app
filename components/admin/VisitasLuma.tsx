'use client'
// Bloque "Visitas a lumaapp.lat" en Admin → Resumen (idea 4). Mismo estilo que el resto del admin: tarjetas blancas con
// borde lila, números grandes, violeta de Luma. Un solo color para todo (es una sola serie), los orígenes con su nombre.
// QUÉ MUESTRA, PASO A PASO: 1) este mes, hoy y el mes pasado; 2) cambio contra los mismos días del mes pasado;
// 3) barras por día del mes (pasando el dedo o el mouse se ve el número); 4) de dónde llegan; 5) registro de 12 meses.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 falta el SQL → aviso con qué correr, el resto del admin sigue.  2 sin visitas todavía → texto vacío, sin gráfico.
//  3 sin mes anterior para comparar → no muestra porcentaje (nunca "Infinity%").  4 números enormes → separador de miles.
//  5 un día con muchísimas más visitas → la escala va al máximo y los días chicos igual se ven (mínimo 2 px si hay algo).
//  6 31 barras en un celu de 320 px → las barras se achican (flex) y el espacio entre ellas queda en 2 px.
//  7 teclado → cada barra se puede enfocar y muestra su número; lector de pantalla → resumen en aria-label y tabla por día.
//  8 identidad solo por color → no: los orígenes tienen el nombre escrito y el número.  9 reducir movimiento → sin animación.
// 10 datos raros (null) → todo con valores por defecto.  11 mes que cambia mientras mirás → se recalcula al recargar el panel.
import { useState } from 'react'
import type { ResumenVisitas } from '@/lib/visitas'

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const num = (n: number) => (Number(n) || 0).toLocaleString('es-AR')
const nombreMes = (k: string) => { const [a, m] = k.split('-').map(Number); return `${MESES[m - 1] || ''} ${a}` }
const tarjeta: React.CSSProperties = { background: 'white', borderRadius: '16px', padding: '16px 18px', border: '1px solid #EFE7DB' }

const CSS = `
.vl-graf{display:flex;align-items:flex-end;gap:2px;height:120px;margin-top:10px;border-bottom:1px solid #EFE7DB}
.vl-col{flex:1;min-width:0;height:100%;display:flex;align-items:flex-end;cursor:default;outline:none;border-radius:4px 4px 0 0}
.vl-col:focus-visible{box-shadow:0 0 0 2px #626B91}
.vl-bar{width:100%;background:#626B91;border-radius:4px 4px 0 0}
.vl-col.act .vl-bar{background:#27344A}
.vl-eje{display:flex;justify-content:space-between;font-size:11px;color:#6E7388;margin-top:4px}
.vl-tip{font-size:12.5px;color:#27344A;min-height:18px}
.vl-fila{display:grid;grid-template-columns:minmax(90px,130px) 1fr auto;gap:10px;align-items:center;padding:6px 0;font-size:13px}
.vl-pista{height:8px;border-radius:6px;background:#F5EEE4;overflow:hidden}
.vl-pista i{display:block;height:100%;background:#626B91;border-radius:6px}
.vl-num{font-weight:700;font-variant-numeric:tabular-nums;text-align:right}
.vl-tabla{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:8px}
.vl-tabla td{padding:4px 0;border-top:1px solid #F4F1FF}
.vl-tabla td:last-child{text-align:right;font-variant-numeric:tabular-nums}
`

export default function VisitasLuma({ v }: { v: (ResumenVisitas & { faltaSql?: undefined }) | { faltaSql: true } | undefined }) {
  const [act, setAct] = useState<number | null>(null)
  if (!v) return null
  if ('faltaSql' in v && v.faltaSql) return (
    <>
      <div className="ad-sec">Visitas a lumaapp.lat</div>
      <div style={{ ...tarjeta, background: '#FFFBEB', borderColor: '#FDE68A', fontSize: '12.5px' }}>Falta correr SQL-visitas.sql en Supabase. Desde que lo corras se empiezan a contar las visitas.</div>
    </>
  )
  const r = v as ResumenVisitas
  const porDia = r.porDia || []
  const max = Math.max(1, ...porDia.map(d => d.visitas))
  const maxOrigen = Math.max(1, ...(r.porOrigen || []).map(o => o.visitas))
  const maxMes = Math.max(1, ...(r.porMes || []).map(m => m.visitas))
  const mesActual = porDia[0]?.dia.slice(0, 7) || ''
  const [aa, mm] = mesActual.split('-').map(Number)
  const mesPasadoNombre = mm ? MESES[(mm + 10) % 12] : 'el mes pasado'
  const diaTxt = (i: number) => `${Number(porDia[i].dia.slice(8))} de ${MESES[mm - 1] || ''}`
  const sel = act ?? porDia.length - 1

  return (
    <>
      <style>{CSS}</style>
      <div className="ad-sec">Visitas a lumaapp.lat</div>
      <div className="ad-ayuda">Solo la página principal. Cuenta una visita por persona cada vez que abre el navegador (recargar no suma). No guarda quién visita.</div>
      <div className="ad-grid">
        <div style={tarjeta}>
          <div className="ad-kpi-n">{num(r.mes)}</div>
          <div className="ad-kpi-t">Este mes{mm ? ` (${MESES[mm - 1]})` : ''}</div>
          {r.cambio !== null && <div style={{ fontSize: 12, marginTop: 4, fontWeight: 700, color: r.cambio >= 0 ? '#047857' : '#B91C1C' }}>{r.cambio >= 0 ? '▲ +' : '▼ '}{r.cambio}% <span style={{ fontWeight: 500, color: '#6E7388' }}>vs. los mismos días de {mesPasadoNombre}</span></div>}
        </div>
        <div style={tarjeta}><div className="ad-kpi-n">{num(r.hoy)}</div><div className="ad-kpi-t">Hoy</div></div>
        <div style={tarjeta}><div className="ad-kpi-n">{num(r.mesPasado)}</div><div className="ad-kpi-t">Todo {mesPasadoNombre}</div></div>
      </div>

      <div style={{ ...tarjeta, marginTop: 10 }}>
        <div style={{ fontSize: 13, fontWeight: 700 }}>Por día{mm ? ` · ${MESES[mm - 1]} ${aa}` : ''}</div>
        {r.mes === 0 ? <div style={{ fontSize: 13, color: '#6E7388', marginTop: 8 }}>Todavía no hay visitas este mes.</div> : (<>
          <div className="vl-tip" aria-live="polite" style={{ marginTop: 6 }}>{porDia[sel] ? <><b>{num(porDia[sel].visitas)}</b> visita{porDia[sel].visitas !== 1 ? 's' : ''} el {diaTxt(sel)}</> : null}</div>
          <div className="vl-graf" role="img" aria-label={`Visitas por día: ${porDia.map((d, i) => `${diaTxt(i)}, ${d.visitas}`).join('; ')}`} onMouseLeave={() => setAct(null)}>
            {porDia.map((d, i) => (
              <div key={d.dia} className={`vl-col${i === sel ? ' act' : ''}`} tabIndex={0} aria-label={`${diaTxt(i)}: ${d.visitas} visitas`}
                onMouseEnter={() => setAct(i)} onFocus={() => setAct(i)} onTouchStart={() => setAct(i)}>
                <div className="vl-bar" style={{ height: d.visitas ? `max(2px, ${d.visitas / max * 100}%)` : 0 }}/>
              </div>
            ))}
          </div>
          <div className="vl-eje"><span>1</span><span>máx. {num(max)}</span><span>{porDia.length}</span></div>
          <details style={{ marginTop: 8, fontSize: 12.5 }}>
            <summary style={{ cursor: 'pointer', color: '#4C5580', fontWeight: 600 }}>Ver como tabla</summary>
            <table className="vl-tabla"><tbody>{porDia.map((d, i) => <tr key={d.dia}><td>{diaTxt(i)}</td><td>{num(d.visitas)}</td></tr>)}</tbody></table>
          </details>
        </>)}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 10, marginTop: 10 }}>
        <div style={tarjeta}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>De dónde llegan (este mes)</div>
          {(r.porOrigen || []).length === 0 ? <div style={{ fontSize: 13, color: '#6E7388' }}>Sin datos todavía.</div> : r.porOrigen.map(o => (
            <div key={o.origen} className="vl-fila">
              <span>{o.nombre}</span>
              <span className="vl-pista"><i style={{ width: `${o.visitas / maxOrigen * 100}%` }}/></span>
              <span className="vl-num">{num(o.visitas)} <span style={{ fontWeight: 500, color: '#6E7388' }}>· {Math.round(o.visitas / Math.max(1, r.mes) * 100)}%</span></span>
            </div>
          ))}
        </div>
        <div style={tarjeta}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Registro por mes</div>
          {(r.porMes || []).every(m => !m.visitas) ? <div style={{ fontSize: 13, color: '#6E7388' }}>Sin datos todavía.</div> : (r.porMes || []).map(m => (
            <div key={m.mes} className="vl-fila">
              <span style={{ textTransform: 'capitalize' }}>{nombreMes(m.mes)}</span>
              <span className="vl-pista"><i style={{ width: `${m.visitas / maxMes * 100}%` }}/></span>
              <span className="vl-num">{num(m.visitas)}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
