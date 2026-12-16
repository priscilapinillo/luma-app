'use client'

// HojaInferior: la ventana flotante de Luma. Sube desde abajo hasta ~70% del alto (como el teclado
// del celular), deja ver la pantalla de atrás y baja al cerrarse. Reemplaza a los modales centrados
// con fondo oscuro. Se usa en todas las ventanas nuevas (ficha de pieza, pilares, estrategia…).
//
// QUÉ HACE, PASO A PASO
// 1. Al montarse se dibuja en un portal sobre todo, con un velo casi transparente (se sigue viendo el fondo).
// 2. La hoja entra deslizándose desde abajo (~260 ms, curva tipo resorte suave).
// 3. Mide lo que necesita su contenido, con tope de 70% del alto visible (`alto="alta"` → 88%, para editores largos).
// 4. Se cierra con: la X, Esc, tocar el velo, o arrastrar la agarradera hacia abajo (> 90 px o con velocidad).
// 5. Al cerrar, primero baja la hoja (~200 ms) y recién después avisa `onCerrar` (así la animación se ve).
// 6. El foco entra a la hoja, queda atrapado adentro (Tab/Shift+Tab) y vuelve al elemento que la abrió.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// 1. Doble toque en cerrar → `saliendo` bloquea: onCerrar se llama una sola vez.
// 2. Spam de toques sobre el velo → mismo bloqueo.
// 3. Contenido que carga después → la hoja crece sola hasta el tope y scrollea adentro.
// 4/5. Sin internet / API caída → la hoja no hace pedidos; cada contenido maneja su error.
// 6. Contenido vacío → igual se ve la agarradera, el título y la X.
// 7. Contenido enorme → scroll interno con `overscroll-behavior: contain` (no arrastra la página de atrás).
// 8. Título null/undefined → aria-label cae a "Ventana".
// 9. Título larguísimo sin espacios → `overflow-wrap:anywhere`.
// 10. Tema oscuro / otra plantilla → colores por variables (--al-tarjeta, --al-texto) con respaldo.
// 11. Pantalla chica o barra del navegador que cambia el alto → se usa `dvh` y el área segura de abajo.
//     Teclado del celular abierto (16/12) → la capa sigue a la parte VISIBLE de la pantalla (visualViewport: alto y
//     desplazamiento), así la hoja se apoya arriba del teclado y no detrás. En el iPhone el teclado no achica la
//     pantalla fija: por eso antes la hoja quedaba pegada abajo, tapada. Con teclado la hoja puede usar casi todo
//     el alto visible, y el campo enfocado se acomoda adentro de la hoja (ver 20 a 26).
// 12. Sesión vencida → no aplica a la hoja; el contenido decide.
// 13. Botón "atrás" del celular → se ignora a propósito (no se toca el historial: evita duplicar entradas).
// 14. Dos hojas abiertas → cada una tiene su z-index en orden de apertura; Esc cierra solo la de arriba.
// 15. Fuente que no carga → la hoja no depende de la fuente para su tamaño.
// 16. Accesibilidad → role=dialog, aria-modal, foco atrapado y devuelto, X de 44 px, reducir movimiento = solo fundido.
// 17. Arrastre que pelea con el scroll interno → solo se arrastra desde la agarradera/cabecera, no desde el contenido.
// 18. Scroll de la página de atrás mientras está abierta → se bloquea el scroll del body y se restaura al cerrar.
// 19. Se desmonta a mitad de la animación de salida → el temporizador se limpia.
// 20. iPhone corre la página al enfocar un campo (offsetTop > 0) → la capa usa top = offsetTop, también al scrollear.
// 21. Girar el celu con el teclado abierto → resize del visualViewport vuelve a medir.
// 22. Pasar de un campo a otro → cada focusin vuelve a acomodar; el temporizador anterior se cancela.
// 23. Campo más alto que lo visible (guion largo) → se muestra su principio, no el medio.
// 24. Campo que ya se ve → no se mueve nada (sin saltos).
// 25. Cerrar la hoja con el teclado abierto → el foco vuelve atrás y los listeners se sacan.
// 26. Navegador sin visualViewport → se usa innerHeight y top 0 (como antes).
// 27. Guardar/Cancelar (pie) → la hoja termina arriba del teclado, el pie se alcanza sin cerrarlo.

import { createPortal } from 'react-dom'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'

let contador = 0          // id creciente de cada hoja (para el z-index: la última queda arriba)
const pila: number[] = [] // hojas abiertas, en orden (Esc cierra solo la de arriba)

export default function HojaInferior({ titulo, onCerrar, children, pie, alto = 'normal', acciones }: {
  titulo?: ReactNode
  onCerrar: () => void
  // children y pie pueden ser una función que recibe `cerrar`: así un botón "Listo" de adentro también cierra con animación
  children: ReactNode | ((cerrar: () => void) => ReactNode)
  pie?: ReactNode | ((cerrar: () => void) => ReactNode) // barra fija abajo (botones principales), siempre visible
  acciones?: ReactNode      // botones chicos junto a la X
  alto?: 'normal' | 'alta'  // normal = 70%, alta = 88%
}) {
  const [montada, setMontada] = useState(false)
  const [saliendo, setSaliendo] = useState(false)
  const [arrastre, setArrastre] = useState(0)
  const [vh, setVh] = useState<number | null>(null)
  const [arriba, setArriba] = useState(0)         // desplazamiento de la parte visible (iPhone corre la página al abrir el teclado)
  const [teclado, setTeclado] = useState(false)   // teclado abierto: la parte visible es bastante más chica que la ventana
  // la hoja se dibuja en <body> (para quedar arriba de todo), así que hereda el tema de la pantalla que la abrió:
  // busca el contenedor con las variables (.altar) y repite su clase en un envoltorio transparente.
  const [tema, setTema] = useState('')
  const ancla = useRef<HTMLSpanElement>(null)
  const hoja = useRef<HTMLDivElement>(null)
  const [nivel] = useState(() => ++contador)
  const [arrastrando, setArrastrando] = useState(false)
  const salida = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inicio = useRef<{ y: number; t: number } | null>(null)
  const cerrarRef = useRef(onCerrar)
  useEffect(() => { cerrarRef.current = onCerrar }, [onCerrar])

  const cerrar = useCallback(() => {
    setSaliendo(prev => {
      if (prev) return prev
      const reducir = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      salida.current = setTimeout(() => cerrarRef.current(), reducir ? 120 : 200)
      return true
    })
  }, [])

  // montaje: portal, nivel en la pila, foco, bloqueo de scroll, alto visible con teclado
  useEffect(() => {
    pila.push(nivel)
    const t = requestAnimationFrame(() => setMontada(true))
    const previo = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const vv = window.visualViewport
    const medir = () => {
      const alto = vv ? vv.height : window.innerHeight
      setVh(alto); setArriba(vv ? Math.max(0, vv.offsetTop) : 0)
      setTeclado(!!vv && window.innerHeight - alto > 120)
    }
    medir(); vv?.addEventListener('resize', medir); vv?.addEventListener('scroll', medir)
    // al enfocar un campo de la hoja, cuando el teclado ya subió, se acomoda ADENTRO de la hoja (su cuerpo scrollea)
    let acomodo: ReturnType<typeof setTimeout> | undefined
    const alEnfocar = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null, h = hoja.current
      if (!el || !h || !h.contains(el) || !el.matches('input, textarea, select, [contenteditable="true"]')) return
      clearTimeout(acomodo)
      acomodo = setTimeout(() => {
        const cuerpo = h.querySelector<HTMLElement>('.hi-cuerpo')
        if (!el.isConnected || !cuerpo || !cuerpo.contains(el)) return
        const r = el.getBoundingClientRect(), c = cuerpo.getBoundingClientRect()
        if (r.top >= c.top + 8 && r.bottom <= c.bottom - 8) return // ya se ve entero: no se mueve
        // si no entra, se ve su principio; si entra, queda con un poco de aire abajo
        const delta = r.height > c.height - 24 ? r.top - (c.top + 12) : r.bottom < c.top ? r.top - (c.top + 12) : r.bottom - (c.bottom - 16)
        cuerpo.scrollBy({ top: delta, behavior: 'smooth' })
      }, 320)
    }
    document.addEventListener('focusin', alEnfocar)
    const leerTema = () => setTema(ancla.current?.closest('.altar') ? 'altar' : '')
    leerTema()
    const foco = setTimeout(() => {
      const h = hoja.current
      if (!h || h.contains(document.activeElement)) return
      const primero = h.querySelector<HTMLElement>('[data-autofocus], input:not([type=hidden]):not([disabled]), textarea:not([disabled])')
      ;(primero || h).focus({ preventScroll: true })
    }, 60)
    return () => {
      const i = pila.lastIndexOf(nivel); if (i >= 0) pila.splice(i, 1)
      cancelAnimationFrame(t); clearTimeout(foco)
      if (salida.current) clearTimeout(salida.current)
      vv?.removeEventListener('resize', medir); vv?.removeEventListener('scroll', medir)
      document.removeEventListener('focusin', alEnfocar); clearTimeout(acomodo)
      document.body.style.overflow = overflow
      previo?.focus?.({ preventScroll: true })
    }
  }, [nivel])

  // Esc cierra solo la de arriba; Tab queda atrapado adentro
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (pila[pila.length - 1] !== nivel) return
      if (e.key === 'Escape') { e.preventDefault(); cerrar(); return }
      if (e.key !== 'Tab' || !hoja.current) return
      const f = [...hoja.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(x => x.offsetParent !== null)
      if (!f.length) return
      const a = f[0], z = f[f.length - 1]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [cerrar, nivel])

  // arrastrar hacia abajo desde la cabecera
  const bajar = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button,a,input,select,textarea')) return
    inicio.current = { y: e.clientY, t: Date.now() }
    setArrastrando(true)
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const mover = (e: React.PointerEvent) => { if (inicio.current) setArrastre(Math.max(0, e.clientY - inicio.current.y)) }
  const soltar = (e: React.PointerEvent) => {
    if (!inicio.current) return
    const dy = e.clientY - inicio.current.y, vel = dy / Math.max(1, Date.now() - inicio.current.t)
    inicio.current = null
    setArrastrando(false)
    if (dy > 90 || vel > 0.6) cerrar(); else setArrastre(0)
  }

  if (typeof document === 'undefined') return <span ref={ancla} hidden/>
  // con teclado la hoja puede usar casi todo lo visible (si no, quedaría una franja finita arriba del teclado)
  const tope = Math.round(teclado ? (vh ?? 800) - 12 : (vh ?? 800) * (alto === 'alta' ? 0.88 : 0.7))
  const abierta = montada && !saliendo
  const etiqueta = typeof titulo === 'string' && titulo ? titulo : 'Ventana'

  return <><span ref={ancla} hidden/>{createPortal(
    <div className={tema} style={{ background: 'transparent', minHeight: 0 }}>
    <div className={'hi-capa' + (abierta ? ' hi-abierta' : '') + (teclado ? ' hi-teclado' : '')} style={{ zIndex: 400 + (nivel % 1000), top: arriba, height: vh ?? undefined }}
      onPointerDown={e => { if (e.target === e.currentTarget) cerrar() }}>
      <style>{CSS}</style>
      <div ref={hoja} role="dialog" aria-modal="true" aria-label={etiqueta} tabIndex={-1} className="hi-hoja"
        style={{ maxHeight: tope, transform: abierta ? `translateY(${arrastre}px)` : 'translateY(105%)', transition: arrastrando ? 'none' : undefined }}>
        <div className="hi-cabeza" onPointerDown={bajar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}>
          <span className="hi-agarre" aria-hidden="true"/>
          <div className="hi-fila">
            <div className="hi-titulo">{titulo}</div>
            {acciones}
            <button type="button" className="hi-x" onClick={cerrar} aria-label="Cerrar"><X size={18}/></button>
          </div>
        </div>
        <div className="hi-cuerpo">{typeof children === 'function' ? children(cerrar) : children}</div>
        {pie && <div className="hi-pie">{typeof pie === 'function' ? pie(cerrar) : pie}</div>}
      </div>
    </div>
    </div>,
    document.body
  )}</>
}

const CSS = `
.hi-capa{position:fixed;left:0;right:0;top:0;height:100%;display:flex;align-items:flex-end;justify-content:center;background:rgba(26,34,50,0);transition:background .26s ease}
.hi-capa.hi-abierta{background:rgba(26,34,50,.10)}
.hi-hoja{width:100%;max-width:680px;box-sizing:border-box;display:flex;flex-direction:column;background:var(--al-tarjeta,#FFFCF7);color:var(--al-texto,#27344A);
  border-radius:28px 28px 0 0;box-shadow:0 -10px 40px rgba(26,34,50,.18),0 -1px 0 rgba(26,34,50,.05);outline:none;
  transition:transform .26s cubic-bezier(.2,.9,.25,1);will-change:transform;padding-bottom:env(safe-area-inset-bottom)}
.hi-cabeza{padding:8px 16px 4px;touch-action:none;cursor:grab;flex-shrink:0}
.hi-agarre{display:block;width:40px;height:5px;border-radius:99px;background:var(--al-borde,#E4DCCF);margin:0 auto 6px}
.hi-fila{display:flex;align-items:center;gap:8px;min-height:44px}
.hi-titulo{flex:1;min-width:0;overflow-wrap:anywhere}
.hi-x{width:44px;height:44px;flex-shrink:0;border-radius:50%;border:none;background:var(--al-bg,#F4EFE6);color:inherit;display:grid;place-items:center;cursor:pointer}
.hi-x:focus-visible{outline:2.5px solid var(--al-acento,#626B91);outline-offset:2px}
.hi-cuerpo{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:4px 16px 14px;display:flex;flex-direction:column;gap:10px}
.hi-pie{flex-shrink:0;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 16px 12px;border-top:1px solid var(--al-borde,#E4DCCF)}
.hi-teclado .hi-hoja{padding-bottom:0}
@media(min-width:700px){.hi-hoja{margin:0 16px;border-radius:28px 28px 0 0}.hi-cabeza,.hi-cuerpo,.hi-pie{padding-left:22px;padding-right:22px}}
@media(prefers-reduced-motion:reduce){.hi-hoja{transition:opacity .12s ease !important;transform:none !important;opacity:0}.hi-abierta .hi-hoja{opacity:1}}
`
