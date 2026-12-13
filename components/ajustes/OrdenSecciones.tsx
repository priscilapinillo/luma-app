'use client'
// Ordenar las secciones de la página de reservas (idea 11), con un mini mapa que se mueve a la par.
// QUÉ HACE: 1) una fila por sección, en el orden de la página; portada y cierre fijas; 2) se mueve arrastrando los 6 puntitos
// o con las flechas; 3) el interruptor la prende o apaga; 4) tocar el nombre baja hasta sus campos; 5) el mini mapa muestra
// la página en chiquito con los mismos colores; 6) "Volver al orden original" y "Ver mi página" (antes guarda lo pendiente).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: 2 o 100 toques en una flecha → cada toque mueve un lugar y en el borde no hace nada ·
// dos dedos o botón derecho → solo cuenta el primero · soltar afuera, llamada entrante o gesto del sistema → si se cancela,
// vuelve a su lugar · arrastrar en el celular sin querer al deslizar → solo se arrastra desde los puntitos, el resto de la
// fila deja bajar la página · lista más alta que la pantalla → al llegar al borde, la página baja sola · orden guardado raro
// o incompleto → lo arregla ordenValido · sección prendida pero vacía → dice "Falta completar" y en el mapa se ve apagada ·
// volver al original sin querer → pide un segundo toque · "Ver mi página" con cambios sin guardar → primero guarda; si no
// pudo, avisa y no abre la vieja · ventana bloqueada por el navegador → avisa · sin dirección → el botón no aparece ·
// nombres largos en 320 px → bajan de renglón · teclado → flechas en los puntitos, el foco no se pierde · lector de
// pantalla → anuncia el lugar nuevo · reducir movimiento → cambia sin animación · modo oscuro → colores del panel.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ExternalLink, GripVertical, Lock, RotateCcw } from 'lucide-react'
import { SECCIONES, esOrdenOriginal, llevarA, ORDEN_ORIGINAL, type IdOrdenable } from '@/lib/seccionesPagina'

export type EstadoSeccion = { activa: boolean; completa: boolean; alCambiar?: (v: boolean) => void; texto?: string }
type Props = { orden: IdOrdenable[]; estado: Record<IdOrdenable, EstadoSeccion>; alOrdenar: (o: IdOrdenable[]) => void; alVer?: () => void; viendo: boolean; irA: (id: IdOrdenable) => void }

const quieto = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const CURVA = 'cubic-bezier(.2,.9,.25,1)'
// alto de cada bloque en el mini mapa, parecido a lo que ocupa de verdad
const ALTO: Record<IdOrdenable, number> = { como_funciona: 9, destacado: 17, reservas: 32, membresia: 17, sobre_mi: 21, blog: 17, anuncio: 14, testimonios: 15, faq: 12 }

export default function OrdenSecciones({ orden, estado, alOrdenar, alVer, viendo, irA }: Props) {
  const raiz = useRef<HTMLDivElement>(null)
  const antes = useRef<Map<Element, number> | null>(null)
  const arr = useRef<{ id: IdOrdenable; puntero: number; y0: number; scroll0: number; y: number; desde: number; hasta: number; tops: number[]; altos: number[]; caja: HTMLElement | null; raf: number } | null>(null)
  const [arrastrando, setArrastrando] = useState<IdOrdenable | null>(null)
  const [aviso, setAviso] = useState('')
  const [seguro, setSeguro] = useState(false)

  useEffect(() => { if (!seguro) return; const id = setTimeout(() => setSeguro(false), 4000); return () => clearTimeout(id) }, [seguro])
  useEffect(() => () => { if (arr.current) cancelAnimationFrame(arr.current.raf) }, [])

  // animación: se anota dónde estaba cada fila y cada bloque del mapa, y después del cambio viajan desde ahí
  const piezas = () => [...(raiz.current?.querySelectorAll<HTMLElement>('[data-pieza]') || [])]
  function anotar() { antes.current = quieto() ? null : new Map(piezas().map(e => [e, e.getBoundingClientRect().top])) }
  useLayoutEffect(() => {
    const m = antes.current
    antes.current = null
    if (!m) return
    piezas().forEach(e => {
      const a = m.get(e)
      if (a === undefined) return
      const d = a - e.getBoundingClientRect().top
      if (Math.abs(d) > 0.5) e.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 320, easing: CURVA })
    })
  })

  function poner(nuevo: IdOrdenable[], id?: IdOrdenable) {
    if (nuevo === orden) return
    anotar()
    alOrdenar(nuevo)
    setAviso(id ? `${SECCIONES[id].nombre} quedó en el lugar ${nuevo.indexOf(id) + 1} de ${nuevo.length}.` : 'Volviste al orden original.')
  }
  const correr = (id: IdOrdenable, paso: 1 | -1) => { const i = orden.indexOf(id); poner(llevarA(orden, i, i + paso), id) }

  // ── arrastre: la fila sigue al dedo y las demás le hacen lugar ──
  const filas = () => orden.map(id => raiz.current?.querySelector<HTMLElement>(`[data-fila="${id}"]`)).filter((e): e is HTMLElement => !!e)
  const scrollDe = (caja: HTMLElement | null) => caja ? caja.scrollTop : window.scrollY
  function limpiar() { filas().forEach(e => { e.style.transform = ''; e.style.transition = '' }) }

  function agarra(e: React.PointerEvent<HTMLElement>, id: IdOrdenable) {
    if (!e.isPrimary || e.button > 0 || arr.current) return
    const fs = filas()
    if (fs.length !== orden.length) return
    let caja: HTMLElement | null = raiz.current?.parentElement || null
    while (caja && !(/(auto|scroll)/.test(getComputedStyle(caja).overflowY) && caja.scrollHeight > caja.clientHeight + 4)) caja = caja.parentElement
    if (caja === document.documentElement || caja === document.body) caja = null
    const rs = fs.map(f => f.getBoundingClientRect()), i = orden.indexOf(id)
    arr.current = { id, puntero: e.pointerId, y0: e.clientY, y: e.clientY, scroll0: scrollDe(caja), desde: i, hasta: i, tops: rs.map(r => r.top), altos: rs.map(r => r.height), caja, raf: 0 }
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
    setArrastrando(id)
    const paso = () => {
      const a = arr.current
      if (!a) return
      const arriba = a.caja ? a.caja.getBoundingClientRect().top : 0, abajo = a.caja ? a.caja.getBoundingClientRect().bottom : window.innerHeight
      const empuje = a.y < arriba + 70 ? -7 : a.y > abajo - 90 ? 7 : 0
      if (empuje && a.y !== a.y0) { if (a.caja) a.caja.scrollTop += empuje; else window.scrollBy({ top: empuje, behavior: 'instant' }) }
      acomodar()
      a.raf = requestAnimationFrame(paso)
    }
    arr.current.raf = requestAnimationFrame(paso)
  }
  function acomodar() {
    const a = arr.current
    if (!a) return
    const fs = filas(), n = fs.length
    const sep = n > 1 ? a.tops[1] - a.tops[0] - a.altos[0] : 0
    const min = a.tops[0] - a.tops[a.desde], max = a.tops[n - 1] + a.altos[n - 1] - a.tops[a.desde] - a.altos[a.desde]
    const dy = Math.max(min - 12, Math.min(max + 12, a.y - a.y0 + scrollDe(a.caja) - a.scroll0))
    const centro = a.tops[a.desde] + a.altos[a.desde] / 2 + dy
    let h = a.desde
    for (let i = 0; i < n; i++) {
      const c = a.tops[i] + a.altos[i] / 2
      if (i < a.desde && centro < c) { h = i; break }
      if (i > a.desde && centro > c) h = i
    }
    a.hasta = h
    fs.forEach((f, i) => {
      if (i === a.desde) { f.style.transition = 'none'; f.style.transform = `translateY(${dy}px) scale(1.02)`; return }
      const lugar = i > a.desde && i <= h ? -1 : i < a.desde && i >= h ? 1 : 0
      f.style.transition = quieto() ? 'none' : `transform .22s ${CURVA}`
      f.style.transform = lugar ? `translateY(${lugar * (a.altos[a.desde] + sep)}px)` : ''
    })
  }
  function suelta(e: React.PointerEvent, cancelada = false) {
    const a = arr.current
    if (!a || a.puntero !== e.pointerId) return
    a.y = cancelada ? a.y0 : e.clientY
    if (!cancelada) acomodar()
    cancelAnimationFrame(a.raf)
    arr.current = null
    anotar()
    limpiar()
    setArrastrando(null)
    if (!cancelada && a.hasta !== a.desde) { const nuevo = llevarA(orden, a.desde, a.hasta); alOrdenar(nuevo); setAviso(`${SECCIONES[a.id].nombre} quedó en el lugar ${a.hasta + 1} de ${nuevo.length}.`) }
  }

  const original = esOrdenOriginal(orden)
  return (
    <div className="os" ref={raiz}>
      <style>{CSS}</style>
      <div className="os-arriba">
        <div className="os-mapa" aria-hidden="true">
          <div className="os-m-fija" style={{ height: 34 }}><i/><b/><b/></div>
          {orden.map(id => (
            <div key={id} data-pieza className={`os-m${estado[id].activa && estado[id].completa ? '' : ' off'}${arrastrando === id ? ' lleva' : ''}`} style={{ '--sec': SECCIONES[id].color, height: ALTO[id] } as React.CSSProperties}/>
          ))}
          <div className="os-m-fija" style={{ height: 12 }}><b/></div>
        </div>
        <div className="os-intro">
          <div className="os-t">Ordená tu página</div>
          <p>Arrastrá de los puntitos o usá las flechas. Tocá un nombre para ir a sus datos.</p>
          <div className="os-bot">
            {alVer && <button type="button" className="os-ver" onClick={alVer} disabled={viendo} aria-busy={viendo}><ExternalLink size={14}/>{viendo ? 'Guardando…' : 'Ver mi página'}</button>}
            {!original && (
              <button type="button" className={`os-orig${seguro ? ' seguro' : ''}`} onClick={() => { if (!seguro) { setSeguro(true); return } setSeguro(false); poner([...ORDEN_ORIGINAL]) }}>
                <RotateCcw size={14}/>{seguro ? '¿Volver? Tocá otra vez' : 'Volver al orden original'}
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="os-fija"><Lock size={13}/> Portada <span>siempre arriba</span></div>
      <ol className={`os-lista${arrastrando ? ' moviendo' : ''}`}>
        {orden.map((id, i) => {
          const s = SECCIONES[id], e = estado[id]
          return (
            <li key={id} data-fila={id} data-pieza className={`os-fila${e.activa ? '' : ' off'}${arrastrando === id ? ' lleva' : ''}`} style={{ '--sec': s.color } as React.CSSProperties}>
              <button type="button" className="os-grip" aria-label={`Mover ${s.nombre}, lugar ${i + 1} de ${orden.length}. Usá las flechas del teclado o arrastrá`}
                onPointerDown={ev => agarra(ev, id)} onPointerMove={ev => { if (arr.current?.puntero === ev.pointerId) arr.current.y = ev.clientY }}
                onPointerUp={ev => suelta(ev)} onPointerCancel={ev => suelta(ev, true)} onContextMenu={ev => ev.preventDefault()}
                onKeyDown={ev => { if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') { ev.preventDefault(); correr(id, ev.key === 'ArrowUp' ? -1 : 1) } }}><GripVertical size={17}/></button>
              <button type="button" className="os-nom" onClick={() => irA(id)}>
                {s.nombre}
                <small className={e.activa && !e.completa ? 'falta' : ''}>{e.texto ? e.texto : !e.alCambiar ? 'Siempre visible' : !e.activa ? 'Desactivada' : e.completa ? 'Activa' : 'Falta completar'}</small>
              </button>
              {e.alCambiar && <button type="button" className="sc-sw" role="switch" aria-checked={e.activa} aria-label={`Mostrar ${s.nombre} en tu página`} onClick={() => e.alCambiar?.(!e.activa)}><i/></button>}
              {/* aria-disabled y no disabled: al llegar al borde, el foco del teclado no se pierde */}
              <button type="button" className="os-fl" aria-label={`Subir ${s.nombre}`} aria-disabled={i === 0} onClick={() => correr(id, -1)}><ArrowUp size={17}/></button>
              <button type="button" className="os-fl" aria-label={`Bajar ${s.nombre}`} aria-disabled={i === orden.length - 1} onClick={() => correr(id, 1)}><ArrowDown size={17}/></button>
            </li>
          )
        })}
      </ol>
      <div className="os-fija"><Lock size={13}/> Cierre <span>siempre abajo</span></div>
      <div className="os-voz" role="status">{aviso}</div>
    </div>
  )
}

const CSS = `
  .os{margin-bottom:18px}
  .os-arriba{display:flex;gap:16px;align-items:center;margin-bottom:12px}
  .os-mapa{width:92px;flex-shrink:0;border-radius:16px;padding:6px;background:var(--bg-card);border:1.5px solid var(--border);box-shadow:0 6px 18px rgba(var(--shadow-rgb),.12);display:flex;flex-direction:column;gap:3px}
  .os-m{border-radius:5px;background:var(--sec);transition:opacity .25s}
  /* en oscuro se aclaran: el azul de Reservas es casi igual al fondo del panel */
  html.dark .os-m,html.dark .os-fila::before{background:color-mix(in srgb,var(--sec) 62%,#E9E3EF)}
  .os-m.off{opacity:.2}
  .os-m.lleva{outline:2px solid var(--accent);outline-offset:1px}
  .os-m-fija{border-radius:5px;background:var(--accent-light);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}
  .os-m-fija:first-child{border-radius:10px 10px 5px 5px}
  .os-m-fija i{width:10px;height:12px;border-radius:6px 6px 2px 2px;background:var(--accent-soft)}
  .os-m-fija b{width:30px;height:2px;border-radius:2px;background:var(--accent-soft)}
  .os-intro{flex:1;min-width:0}
  .os-t{font-size:15px;font-weight:800;color:var(--text-primary);font-family:'Manrope',sans-serif}
  .os-intro p{font-size:12px;line-height:1.45;color:var(--text-secondary);margin:3px 0 8px}
  .os-bot{display:flex;flex-wrap:wrap;gap:6px}
  .os-bot button{min-height:44px;display:inline-flex;align-items:center;gap:6px;border-radius:13px;border:none;padding:0 13px;font:inherit;font-size:12.5px;font-weight:800;cursor:pointer}
  .os-ver{background:var(--accent-light);color:var(--text-primary)}
  .os-ver:disabled{opacity:.6;cursor:default}
  .os-orig{background:none;color:var(--text-secondary);box-shadow:inset 0 0 0 1px var(--border)}
  .os-orig.seguro{background:#A24B47;color:#fff;box-shadow:none}
  .os-fija{display:flex;align-items:center;gap:7px;min-height:38px;padding:0 14px;border-radius:13px;border:1px dashed var(--border);font-size:12.5px;font-weight:700;color:var(--text-secondary)}
  .os-fija span{font-weight:500;font-size:11.5px}
  .os-lista{list-style:none;margin:6px 0;padding:0;display:flex;flex-direction:column;gap:6px}
  .os-fila{position:relative;display:flex;align-items:center;min-height:56px;border-radius:15px;background:var(--bg-input);border:1px solid var(--border);overflow:hidden}
  .os-fila::before{content:'';position:absolute;left:0;top:0;bottom:0;width:5px;background:var(--sec)}
  @supports (background:color-mix(in srgb,red,blue)){
    .os-fila{background:color-mix(in srgb,var(--sec) 15%,var(--bg-card));border-color:color-mix(in srgb,var(--sec) 38%,var(--bg-card))}
    .os-fila.off{background:color-mix(in srgb,var(--sec) 5%,var(--bg-card));border-color:color-mix(in srgb,var(--sec) 20%,var(--bg-card))}
    .os-nom small{color:color-mix(in srgb,var(--text-primary) 80%,var(--bg-card))}
  }
  .os-fila.off::before{opacity:.4}
  .os-fila.lleva{z-index:5;box-shadow:0 14px 30px rgba(var(--shadow-rgb),.28)}
  .os-grip{width:40px;min-height:56px;margin-left:3px;flex-shrink:0;display:flex;align-items:center;justify-content:center;border:none;background:none;color:var(--text-secondary);cursor:grab;touch-action:none;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}
  .os-fila.lleva .os-grip{cursor:grabbing}
  .os-nom{flex:1;min-width:0;min-height:50px;border:none;background:none;padding:4px 2px;text-align:left;font:inherit;font-size:13px;font-weight:800;line-height:1.25;color:var(--text-primary);cursor:pointer;overflow-wrap:break-word}
  .os-nom small{display:block;font-size:11px;font-weight:600;margin-top:1px}
  .os-nom small.falta{color:#8A4B12;font-weight:800}
  html.dark .os-nom small.falta{color:#FFD08A}
  .os-fl{width:44px;height:50px;flex-shrink:0;border:none;background:none;color:var(--text-primary);display:flex;align-items:center;justify-content:center;cursor:pointer;border-radius:12px;-webkit-tap-highlight-color:transparent}
  .os-fl:active{transform:scale(.88)}
  .os-fl[aria-disabled=true]{opacity:.25;cursor:default;transform:none}
  .os button:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
  .os-voz{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  .os-lista.moviendo{user-select:none;-webkit-user-select:none}
  @media(min-width:768px){.os-grip{width:44px}}
  @media (prefers-reduced-motion:reduce){.os-m,.os-fl{transition:none}.os-fl:active{transform:none}}
`
