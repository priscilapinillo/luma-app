'use client'
// ModalServicio: la ventana que se abre al tocar una tarjeta de servicio en la página de reservas (16/12).
// Se abre como la foto de "Sobre mí" (Visor de GaleriaFotos): crece desde la tarjeta hasta el centro y rebota apenas.
// La página le pasa el contenido como children, así el flujo de reserva y pago queda igual que antes.
//
// QUÉ HACE, PASO A PASO
// 1. Se dibuja en un portal sobre <body>, con z-index 1200 (arriba del botón de WhatsApp y del menú).
// 2. Bloquea el fondo como el Visor: overflow hidden en <html> y paddingRight por la barra; restaura EXACTAMENTE lo que había.
// 3. La caja nace con el tamaño y lugar de la tarjeta y crece al centro (translate + scale, 450 ms, la CURVA del Visor);
//    al llegar rebota 1 → 1.015 → 1 (320 ms) y el contenido aparece con un fundido corto, para que no se vea aplastado.
// 4. Cierra con la X, tocando el velo, con Escape o con el "atrás" del celu (pushState {lumaServicio} + popstate).
//    Vuelve hacia la tarjeta (350 ms); si la tarjeta ya no está en pantalla, se va con fundido y escala .96.
// 5. cerrarYa(despues): para "Reservar". Fundido de 150 ms, destraba el scroll ANTES de llamar a `despues`
//    (si no, el scrollIntoView al calendario no anda) y espera a que el "atrás" del historial termine.
// 6. Foco a la X al abrir, Tab no se escapa, y al cerrar el foco vuelve a la tarjeta.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// 1. Doble cierre (X + velo, Escape dos veces) → candado `cerrando`: se cierra una sola vez.
// 2. Abrir y cerrar muy rápido → si se cierra mientras crece, la animación se corta desde donde está (sin saltos).
// 3. La tarjeta salió de la pantalla (scroll, rotación) → se mide al cerrar; si no se ve, fundido en vez de volar.
// 4. La tarjeta ya no existe (se filtró la lista) → mismo fundido.
// 5. Girar el celu o cambiar el tamaño → la caja está centrada con CSS; las animaciones terminadas no dejan nada fijo.
// 6. prefers-reduced-motion → solo fundido, sin crecer ni rebotar.
// 7. Botón atrás del celu → cierra la ventana y no se va de la página; si la ventana se cerró con la X, se saca su entrada.
// 8. Recargar con la ventana abierta → la entrada del historial queda; al volver atrás no pasa nada raro (no hay ventana).
// 9. Fondo que scrollea por debajo (iOS) → velo con touch-action none y touchmove cancelado fuera de la caja.
// 10. Scroll que se pasa al fondo al llegar al final del texto → overscroll-behavior: contain en el cuerpo.
// 11. Descripción de 2000 caracteres → el cuerpo scrollea por dentro; la X y el pie (Reservar) quedan siempre visibles.
// 12. Pantalla chica → ancho min(480px, 100vw − 32px), alto min(78dvh, 680px) con 78vh de respaldo: nunca pantalla completa.
// 13. Navegador sin blur → velo .96 (más tapado) con @supports.
// 14. Lector de pantalla → role=dialog, aria-modal, aria-labelledby con el nombre del servicio.
// 15. Teclado → Tab y Shift+Tab dan la vuelta adentro; Escape cierra.
// 16. Se desmonta a mitad de animación (navegación) → se limpian relojes, listeners y el bloqueo del scroll.
// 17. Reservar con scroll bloqueado → cerrarYa destraba primero y recién después avisa.
// 18. Barra de scroll de escritorio → paddingRight compensa, el fondo no salta de lado.
// 19. Tarjeta con transform (hover) → se mide el rectángulo visible real (getBoundingClientRect).
// 20. El brillo de color que asoma por el costado generaba scroll horizontal → overflow-x: hidden en el cuerpo (solo scroll vertical).
import { createPortal } from 'react-dom'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'

const CURVA = 'cubic-bezier(.2,.9,.25,1)'
type Api = { cerrar: () => void; cerrarYa: (despues: () => void) => void }

export default function ModalServicio({ origen, tituloId, velo, veloBlur, fondo, borde, texto, onCerrado, children, pie }: {
  origen: () => HTMLElement | null    // la tarjeta que se tocó (de ahí crece y ahí vuelve)
  tituloId: string                    // id del nombre del servicio (aria-labelledby)
  velo: string; veloBlur: string     // fondo de la página al 96% (sin blur) y al 88% (con blur de 14 px)
  fondo: string; borde: string; texto: string // colores de la plantilla
  onCerrado: () => void               // cuando ya terminó de cerrarse
  children: (api: Api) => ReactNode
  pie: (api: Api) => ReactNode
}) {
  const caja = useRef<HTMLDivElement>(null), capa = useRef<HTMLDivElement>(null), xBtn = useRef<HTMLButtonElement>(null)
  const adentro = useRef<HTMLDivElement>(null)
  const cerrando = useRef(false), relojes = useRef<ReturnType<typeof setTimeout>[]>([])
  const destrabar = useRef<() => void>(() => {})
  const [visible, setVisible] = useState(false) // velo y contenido
  const reducido = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const cerradoRef = useRef(onCerrado)
  useEffect(() => { cerradoRef.current = onCerrado }, [onCerrado])
  const luego = (f: () => void, ms: number) => { relojes.current.push(setTimeout(f, ms)) }

  // desde el rectángulo de la tarjeta hasta la caja centrada
  const desdeTarjeta = useCallback(() => {
    const el = caja.current, t = origen()?.getBoundingClientRect()
    if (!el || !t || !t.width) return null
    const c = el.getBoundingClientRect()
    if (!c.width) return null
    const dentro = t.bottom > 0 && t.top < window.innerHeight && t.right > 0 && t.left < window.innerWidth
    if (!dentro) return null
    const sx = t.width / c.width, sy = t.height / c.height
    const dx = t.left + t.width / 2 - (c.left + c.width / 2), dy = t.top + t.height / 2 - (c.top + c.height / 2)
    return { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`, borderRadius: `${(26 / sx).toFixed(1)}px / ${(26 / sy).toFixed(1)}px` }
  }, [origen])

  const terminar = useCallback((despues?: () => void) => {
    destrabar.current()
    const enHistorial = !!history.state?.lumaServicio
    cerradoRef.current()
    const tarjeta = origen()
    const seguir = () => { despues?.(); if (!despues) tarjeta?.focus({ preventScroll: true }) }
    if (!enHistorial) { seguir(); return }
    // se saca la entrada del historial y recién después se sigue (si no, el "atrás" pisa el scroll al calendario)
    let listo = false
    const una = () => { if (listo) return; listo = true; window.removeEventListener('popstate', una); seguir() }
    window.addEventListener('popstate', una)
    setTimeout(una, 350)
    history.back()
  }, [origen])

  const cerrar = useCallback(() => {
    if (cerrando.current) return
    cerrando.current = true
    setVisible(false)
    const el = caja.current
    const a = !reducido && desdeTarjeta()
    if (el) {
      const cs = getComputedStyle(el), de = { transform: cs.transform, borderRadius: cs.borderRadius, opacity: cs.opacity }
      el.getAnimations().forEach(x => x.cancel())
      if (a) el.animate([de, { ...a, opacity: '1' }], { duration: 350, easing: 'cubic-bezier(.4,.1,.2,1)', fill: 'forwards' })
      else el.animate([de, { transform: 'scale(.96)', borderRadius: '26px', opacity: '0' }], { duration: reducido ? 150 : 200, easing: 'ease-out', fill: 'forwards' })
    }
    luego(() => terminar(), a ? 360 : (reducido ? 160 : 210))
  }, [desdeTarjeta, reducido, terminar])

  const cerrarYa = useCallback((despues: () => void) => {
    if (cerrando.current) return
    cerrando.current = true
    setVisible(false)
    caja.current?.getAnimations().forEach(x => x.cancel())
    caja.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-out', fill: 'forwards' })
    luego(() => terminar(despues), 150)
  }, [terminar])

  const cerrarRef = useRef(cerrar)
  useEffect(() => { cerrarRef.current = cerrar }, [cerrar])

  // al abrir: bloqueo del fondo, historial, crecer desde la tarjeta, foco
  useLayoutEffect(() => {
    const html = document.documentElement, antes = { o: html.style.overflow, p: html.style.paddingRight }
    const barra = window.innerWidth - html.clientWidth
    html.style.overflow = 'hidden'
    if (barra > 0) html.style.paddingRight = `${barra}px`
    let destrabado = false
    destrabar.current = () => { if (destrabado) return; destrabado = true; html.style.overflow = antes.o; html.style.paddingRight = antes.p }

    if (!history.state?.lumaServicio) history.pushState({ ...history.state, lumaServicio: true }, '')
    const atras = () => { if (!history.state?.lumaServicio) cerrarRef.current() }
    window.addEventListener('popstate', atras)

    const el = caja.current
    const a = !reducido && desdeTarjeta()
    if (el && a) {
      el.animate([{ ...a }, { transform: 'translate(0px, 0px) scale(1, 1)', borderRadius: '26px / 26px' }], { duration: 450, easing: CURVA })
      luego(() => { if (!cerrando.current) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.015)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(.3,1.5,.5,1)' }) }, 450)
    } else if (el) {
      el.animate([{ opacity: 0, transform: 'scale(.98)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 180, easing: 'ease-out' })
    }
    const r = requestAnimationFrame(() => setVisible(true))
    xBtn.current?.focus({ preventScroll: true })

    // iOS: arrastrar sobre el velo no mueve la página
    const capaEl = capa.current
    const quieto = (e: TouchEvent) => { if (!adentro.current?.contains(e.target as Node)) e.preventDefault() }
    capaEl?.addEventListener('touchmove', quieto, { passive: false })

    const rel = relojes.current
    return () => {
      cancelAnimationFrame(r)
      rel.forEach(clearTimeout)
      window.removeEventListener('popstate', atras)
      capaEl?.removeEventListener('touchmove', quieto)
      destrabar.current()
    }
    // solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function tecla(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); cerrar(); return }
    if (e.key !== 'Tab' || !caja.current) return
    const f = [...caja.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(x => x.offsetParent !== null)
    if (!f.length) return
    const a = f[0], z = f[f.length - 1]
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
  }

  const api: Api = { cerrar, cerrarYa }
  if (typeof document === 'undefined') return null
  return createPortal(
    <div ref={capa} className={'ms-capa' + (visible ? ' ms-ve' : '')} style={{ ['--ms-velo' as string]: velo, ['--ms-velo-b' as string]: veloBlur }}
      onPointerDown={e => { if (e.target === e.currentTarget) cerrar() }} onKeyDown={tecla}>
      <style>{CSS}</style>
      <div ref={caja} className="ms-caja" role="dialog" aria-modal="true" aria-labelledby={tituloId}
        style={{ background: fondo, borderColor: borde, color: texto }}>
        <button ref={xBtn} type="button" className="ms-x" onClick={cerrar} aria-label="Cerrar" style={{ borderColor: borde, color: texto, background: fondo }}><X size={18} strokeWidth={1.6}/></button>
        <div ref={adentro} className="ms-cuerpo">{children(api)}</div>
        <div className="ms-pie" style={{ borderColor: borde }}>{pie(api)}</div>
      </div>
    </div>,
    document.body
  )
}

const CSS = `
.ms-capa{position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;padding:16px;touch-action:none;background:transparent;transition:background .25s ease}
.ms-capa.ms-ve{background:var(--ms-velo)}
@supports ((backdrop-filter:blur(14px)) or (-webkit-backdrop-filter:blur(14px))){.ms-capa.ms-ve{background:var(--ms-velo-b);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}}
.ms-caja{position:relative;width:min(480px,calc(100vw - 32px));max-height:78vh;max-height:min(78dvh,680px);display:flex;flex-direction:column;border:0.5px solid;border-radius:26px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.28);transform-origin:center;touch-action:auto}
.ms-cuerpo{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:26px 22px 14px;opacity:0;transition:opacity .2s ease .12s}
.ms-ve .ms-cuerpo,.ms-ve .ms-pie{opacity:1}
.ms-pie{flex-shrink:0;padding:12px 22px calc(16px + env(safe-area-inset-bottom,0px));border-top:0.5px solid;opacity:0;transition:opacity .2s ease .12s}
.ms-x{position:absolute;top:12px;right:12px;z-index:2;width:40px;height:40px;border-radius:50%;border:0.5px solid;background:inherit;display:grid;place-items:center;cursor:pointer}
.ms-x:focus-visible{outline:2px solid currentColor;outline-offset:2px}
@media(prefers-reduced-motion:reduce){.ms-cuerpo,.ms-pie,.ms-capa{transition-duration:.12s;transition-delay:0s}}
`
