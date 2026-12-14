'use client'
// Inicio del Altar de ideas (estructura 12/12/2026): un mini tablero simple que no abrume.
// Arriba «Crear»; después Atajos (Capturar idea rápido → Ideas sin fecha · Capturar gancho → Ganchos);
// 3 tarjetas (Hoy · Seguir con… · Ideas sin fecha) y el selector de páginas (Contenido · Pizarras y documentos · Cursos).
//
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
// · Doble toque en Guardar → candado mientras guarda y el campo se vacía al terminar.
// · No tiene Contenido todavía → la primera captura lo crea (Básico con su pizarra ya usada: lo explica la base).
// · Contenido abierto en otra pestaña → se guarda con la versión: si cambió, se relee y se reintenta (hasta 3 veces).
// · Llegó al límite de piezas del plan → aviso con Premium, no se pierde lo escrito.
// · Falla la carga → las tarjetas muestran "No pudimos traer…" con Reintentar.  · Sin datos → textos vacíos amables.
// · Textos largos → recorte a 2 líneas.  · Pantalla angosta → las 3 tarjetas en una columna.  · Medianoche → "Hoy" se recalcula al volver a la pestaña.
import { useContext, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Lightbulb, Anchor, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { toast } from '@/components/ToastProvider'
import { PlanAltar } from '@/components/altar/PlanAltar'
import { SelectorAltar, MenuCrear, EstilosAltar } from '@/components/altar/NavAltar'
import { LIMITES, ESTADOS, fechaLocal, mensajeAltar, nuevoId } from '@/lib/altar'
import { normalizarContenido, agregarGancho, formatoDe, ordenarDelDia, TOPES, type DatosContenido, type PiezaContenido } from '@/lib/contenidoAltar'
import { normalizar, progreso } from '@/lib/cuaderno'

type Reciente = { href: string; titulo: string; sub: string; t: number }
type Estado = { contenidoId: string | null; datos: DatosContenido | null; recientes: Reciente[] }

function haceCuanto(ms: number) {
  const min = Math.round((Date.now() - ms) / 60000)
  if (min < 1) return 'Editado recién'
  if (min < 60) return `Editado hace ${min} min`
  const h = Math.round(min / 60); if (h < 24) return `Editado hace ${h} h`
  const d = Math.round(h / 24); return d === 1 ? 'Editado ayer' : `Editado hace ${d} días`
}

export default function InicioAltar() {
  const { nivel } = useContext(PlanAltar)
  const [estado, setEstado] = useState<Estado | null>(null)
  const [error, setError] = useState(false)
  const [modo, setModo] = useState<'' | 'idea' | 'gancho'>('')
  const [texto, setTexto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [ok, setOk] = useState('')
  const [hoy, setHoy] = useState(fechaLocal())
  const candado = useRef(false)

  // trae lo del Inicio (sin tocar el estado: lo pone quien llama)
  async function traer(): Promise<Estado> {
    const s = createClient()
    const premium = nivel === 'premium'
    const [rP, rD, rC] = await Promise.all([
      s.from('pizarras').select('id, nombre, plantilla, datos, updated_at').is('borrada_en', null).order('updated_at', { ascending: false }).limit(30),
      premium ? s.from('documentos').select('id, nombre, updated_at').is('borrada_en', null).order('updated_at', { ascending: false }).limit(5) : Promise.resolve({ data: [], error: null }),
      premium ? s.from('luma_cursos_cuaderno').select('id, nombre, datos, updated_at').is('borrada_en', null).order('updated_at', { ascending: false }).limit(5) : Promise.resolve({ data: [], error: null }),
    ])
    if (rP.error) throw rP.error
    const filas = (rP.data || []) as { id: string; nombre: string; plantilla: string; datos: unknown; updated_at: string }[]
    const cont = filas.find(f => f.plantilla === 'planner') || null
    const recientes: Reciente[] = [
      ...filas.filter(f => f.plantilla !== 'planner').map(f => ({ href: `/altar/${f.id}`, titulo: `Pizarra: ${f.nombre}`, sub: '', t: new Date(f.updated_at).getTime() })),
      ...((rD.error ? [] : rD.data || []) as { id: string; nombre: string; updated_at: string }[]).map(d => ({ href: `/altar/documento/${d.id}`, titulo: `Documento: ${d.nombre}`, sub: '', t: new Date(d.updated_at).getTime() })),
      ...((rC.error ? [] : rC.data || []) as { id: string; nombre: string; datos: unknown; updated_at: string }[]).map(c => {
        const p = progreso(normalizar(c.datos).modulos)
        return { href: `/altar/curso/${c.id}`, titulo: `Curso: ${c.nombre}`, sub: p.total ? `${p.pct} % terminado` : '', t: new Date(c.updated_at).getTime() }
      }),
    ].sort((a, b) => b.t - a.t).slice(0, 3)
    return { contenidoId: cont?.id || null, datos: cont ? normalizarContenido(cont.datos) : null, recientes }
  }
  const cargar = () => traer().then(setEstado)
  useEffect(() => {
    let vivo = true
    traer().then(e => { if (vivo) setEstado(e) }, () => { if (vivo) setError(true) })
    const alVolver = () => { if (document.visibilityState === 'visible') setHoy(fechaLocal()) }
    document.addEventListener('visibilitychange', alVolver)
    return () => { vivo = false; document.removeEventListener('visibilitychange', alVolver) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se carga al entrar y cuando cambia el plan
  }, [nivel])

  // Guarda una idea o un gancho en Contenido, con la versión (si otra pestaña guardó antes, relee y reintenta).
  async function capturar() {
    const t = texto.trim()
    if (!t || !modo || candado.current) return
    candado.current = true; setGuardando(true)
    try {
      const s = createClient()
      for (let intento = 0; intento < 3; intento++) {
        const { data: fila, error: e1 } = await s.from('pizarras').select('id, datos, version').eq('plantilla', 'planner').is('borrada_en', null).order('updated_at', { ascending: false }).limit(1).maybeSingle()
        if (e1) { toast(mensajeAltar(e1).texto, 'error'); return }
        const d = normalizarContenido(fila?.datos)
        let nd: DatosContenido | null
        if (modo === 'idea') {
          if (d.items.length >= LIMITES[nivel].piezas) { toast(nivel === 'premium' ? 'Tu Contenido llegó al máximo de piezas.' : `Llegaste a las ${LIMITES.basico.piezas} piezas de Básico. Con Premium tenés muchas más.`, 'info'); return }
          nd = { ...d, items: [...d.items, { id: nuevoId(), titulo: t.slice(0, TOPES.titulo), fecha: null, formato: 'reel', estado: 'idea' } as PiezaContenido] }
        } else {
          nd = agregarGancho(d, t)
          if (!nd) { toast(d.ganchos.length >= TOPES.ganchos ? 'Llegaste al máximo de ganchos.' : 'Ese gancho ya lo tenés guardado.', 'info'); return }
        }
        if (!fila) {
          const { data, error } = await s.from('pizarras').insert({ nombre: 'Contenido', plantilla: 'planner', datos: nd }).select('id').single()
          if (error || !data) { toast(mensajeAltar(error).texto, 'error'); return }
        } else {
          const { data, error } = await s.from('pizarras').update({ datos: nd }).eq('id', fila.id).eq('version', fila.version).select('id').maybeSingle()
          if (error) { toast(mensajeAltar(error).texto, 'error'); return }
          if (!data) continue // otra pestaña guardó justo antes: se relee y se reintenta
        }
        setOk(modo === 'idea' ? 'Idea guardada en Ideas sin fecha.' : 'Gancho guardado en Ganchos.')
        setTexto(''); setModo('')
        cargar().catch(() => {})
        return
      }
      toast('Tu Contenido se está guardando en otro lado. Probá de nuevo en un momento.', 'info')
    } finally { candado.current = false; setGuardando(false) }
  }

  const d = estado?.datos
  const deHoy = d ? d.items.filter(i => i.fecha === hoy).sort(ordenarDelDia).slice(0, 3) : []
  const sinFecha = d ? d.items.filter(i => !i.fecha && i.estado !== 'publicado') : []
  const contenidoHref = estado?.contenidoId ? `/altar/${estado.contenidoId}` : '/altar/contenido'

  return (
    <div className="ai-pagina">
      <EstilosAltar/>
      <style>{`
        .ai-pagina{box-sizing:border-box;max-width:1280px;margin:0 auto;padding:30px 40px 90px;display:flex;flex-direction:column;gap:22px}
        @media(max-width:900px){.ai-pagina{padding:20px 16px 90px;gap:18px}.ai-tres{grid-template-columns:1fr !important}}
        .ai-atajos{background:#27344A;color:#F0E6D8;border-radius:28px;padding:22px 26px;box-shadow:0 10px 30px rgba(39,52,74,.18);display:flex;flex-direction:column;gap:14px}
        html.dark .ai-atajos{background:#2E3A5A}
        .ai-atajo{display:flex;align-items:center;gap:10px;min-height:52px;padding:0 22px;border-radius:999px;border:none;font:900 16px Nunito,sans-serif;cursor:pointer}
        .ai-item{display:block;background:var(--al-bg);border-radius:16px;padding:12px 14px;color:var(--al-texto);text-decoration:none;min-height:44px;box-sizing:border-box}
        .ai-item-t{font:900 14px/1.35 Nunito,sans-serif;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
        .ai-item-s{font:800 13px Nunito,sans-serif;color:var(--al-texto2);margin-top:4px}
        .ai-girar{animation:ai-g 1s linear infinite}@keyframes ai-g{to{rotate:360deg}}
        @media(prefers-reduced-motion:reduce){.ai-girar{animation:none}}
      `}</style>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 900, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--al-acento)' }}>Altar de ideas</div>
          <h1 className="al-f" style={{ margin: '4px 0 0', fontSize: 40, lineHeight: 1.1 }}>Inicio</h1>
        </div>
        <MenuCrear/>
      </div>

      <section className="ai-atajos" aria-label="Atajos">
        <div>
          <h2 className="al-f" style={{ margin: 0, fontSize: 24 }}>Atajos</h2>
          <div style={{ fontSize: 14.5, fontWeight: 700, color: '#D9D2E3', marginTop: 4 }}>Anotá en un segundo lo que se te ocurre, sin abrir nada más.</div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {([['idea', 'Capturar idea rápido', Lightbulb], ['gancho', 'Capturar gancho', Anchor]] as const).map(([m, n, Ico]) => (
            <button key={m} className="ai-atajo" aria-pressed={modo === m} onClick={() => { setModo(modo === m ? '' : m); setOk('') }}
              style={{ background: modo === m ? '#F0E6D8' : '#626B91', color: modo === m ? '#27344A' : '#FFFFFF' }}><Ico size={20}/> {n}</button>
          ))}
        </div>
        {modo && (
          <form onSubmit={e => { e.preventDefault(); capturar() }} className="luma-desplegable luma-desplegable-izq" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <label htmlFor="ai-cap" style={{ flex: '1 1 100%', fontSize: 13.5, fontWeight: 900, color: '#D9D2E3' }}>{modo === 'idea' ? 'Tu idea (va directo a Ideas sin fecha)' : 'Tu gancho (va a la pestaña Ganchos)'}</label>
            <input id="ai-cap" autoFocus value={texto} maxLength={modo === 'idea' ? TOPES.titulo : TOPES.textoGancho} onChange={e => setTexto(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') { setModo(''); setTexto('') } }}
              placeholder={modo === 'idea' ? 'Ej: mostrar cómo preparo mi mazo antes de una lectura' : 'Ej: Nadie te cuenta esto del tarot…'}
              style={{ flex: '1 1 300px', minWidth: 0, height: 48, borderRadius: 999, border: 'none', padding: '0 20px', font: '700 15px Nunito,sans-serif', background: '#FFFCF7', color: '#27344A' }}/>
            <button disabled={!texto.trim() || guardando} style={{ display: 'flex', alignItems: 'center', gap: 6, border: 'none', borderRadius: 999, padding: '0 24px', height: 48, font: '900 15px Nunito,sans-serif', background: '#D9B96E', color: '#27344A', cursor: 'pointer', opacity: !texto.trim() || guardando ? .6 : 1 }}>
              {guardando && <Loader2 size={16} className="ai-girar"/>} Guardar</button>
          </form>
        )}
        {ok && <div role="status" style={{ fontSize: 14, fontWeight: 900, color: '#D9B96E' }}>{ok} <Link href={contenidoHref} style={{ color: "#F0E6D8" }}>Ver en Contenido</Link></div>}
      </section>

      {/* pestañas (Contenido, Pizarras, Documentos, Cursos…) justo debajo del capturador: se ven sin deslizar */}
      <SelectorAltar contenidoHref={contenidoHref}/>

      {error ? (
        <div className="al-tarjeta-g" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 800, flex: 1 }}>No pudimos traer tu Altar.</span>
          <button className="al-boton al-boton-lleno" onClick={() => { setError(false); cargar().catch(() => setError(true)) }}>Reintentar</button>
        </div>
      ) : (
        <div className="ai-tres" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 16 }}>
          <Tarjeta titulo="Hoy">
            {!estado ? <Cargando/> : deHoy.length === 0 ? <Vacio>Nada agendado para hoy.</Vacio> : deHoy.map(i => (
              <Link key={i.id} href={contenidoHref} className="ai-item"><div className="ai-item-t">{i.titulo || 'Sin título'}</div><div className="ai-item-s">{formatoDe(i.formato).nombre} · {(ESTADOS.find(e => e.id === i.estado) || ESTADOS[0]).nombre}{i.hora ? ' · ' + i.hora : ''}</div></Link>
            ))}
          </Tarjeta>
          <Tarjeta titulo="Seguir con…">
            {!estado ? <Cargando/> : estado.recientes.length === 0 ? <Vacio>Cuando armes una pizarra, un documento o un curso, aparece acá.</Vacio> : estado.recientes.map(r => (
              <Link key={r.href} href={r.href} className="ai-item"><div className="ai-item-t">{r.titulo}</div><div className="ai-item-s">{r.sub || haceCuanto(r.t)}</div></Link>
            ))}
          </Tarjeta>
          <Tarjeta titulo="Ideas sin fecha">
            {!estado ? <Cargando/> : sinFecha.length === 0 ? <Vacio>No tenés ideas sueltas. Usá «Capturar idea rápido».</Vacio> : <>
              {sinFecha.slice(-2).reverse().map(i => <Link key={i.id} href={contenidoHref} className="ai-item"><div className="ai-item-t">{i.titulo || 'Sin título'}</div></Link>)}
              <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--al-texto2)' }}>{sinFecha.length} en total</div>
            </>}
          </Tarjeta>
        </div>
      )}

    </div>
  )
}

function Tarjeta({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section aria-label={titulo} style={{ background: 'var(--al-tarjeta)', border: '1.5px solid var(--al-borde)', borderRadius: 24, padding: 20, boxShadow: '0 10px 30px rgba(39,52,74,.07)', display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
      <h2 className="al-f" style={{ margin: 0, fontSize: 22 }}>{titulo}</h2>
      {children}
    </section>
  )
}
const Cargando = () => <div style={{ height: 60, borderRadius: 16, background: 'var(--al-bg)' }} aria-label="Cargando"/>
const Vacio = ({ children }: { children: React.ReactNode }) => <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--al-texto2)', lineHeight: 1.45 }}>{children}</div>
