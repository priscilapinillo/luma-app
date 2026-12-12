'use client'
// Fotos de "Sobre mí" en la página de reservas (idea 8): carrusel, burbuja que escribe y visor que vuela.
// QUÉ HACE: 1) muestra 1, 2 o 3 fotos en 4:3, se deslizan con el dedo, flechas o teclado; 2) si la foto tiene texto, una
// burbuja de mensaje lo escribe letra por letra, lo deja leer y vuelve a empezar; 3) al tocar una foto, se levanta, sale un
// anillo desde el dedo y vuela al centro; 4) en el visor se desliza, se arrastra hacia abajo o se toca afuera para cerrar, y
// la foto vuelve volando a su lugar.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: 2 o 100 toques → un candado: abre una sola vez y cierra una sola vez · cerrar a mitad
// del vuelo → sale desde donde está, sin salto · foto rota → se saca; si no queda ninguna, no hay bloque vacío · foto todavía
// sin cargar → medida 4:3 hasta que llega y después se acomoda · foto muy alta o muy ancha → nunca pasa de 92% × 82% ·
// texto largo o sin espacios → tope de 60, se corta y la burbuja no cambia de ancho · temporizadores que se acumulan → uno
// por burbuja y se limpia; se pausa fuera de pantalla o en otra pestaña · rotar el celular o la barra del navegador → se
// vuelve a medir · botón atrás → cierra el visor, no la página · el fondo salta al bloquear el scroll → se compensa la barra ·
// gesto de volver de iPhone → los toques pegados al borde se ignoran · dos dedos → no mueve nada · plantilla oscura → velo y
// botones con los colores de la plantilla; burbuja siempre crema con texto oscuro · sin backdrop-filter → velo más lleno ·
// teclado y lector → foco en Cerrar, atrapado, Escape, y vuelve a la foto; el texto completo está siempre · reducir
// movimiento → texto fijo y solo un fundido · se va de la página con el visor abierto → se libera el scroll.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { momentoBurbuja, salida, tamanoVisor, type FotoSobreMi } from '@/lib/galeria'
import { alfa } from '@/lib/plantillas'

export type ColoresGaleria = { fondo: string; superficie: string; texto: string; acento: string; sobreAcento: string; foto: string }

const CONSULTA = '(prefers-reduced-motion: reduce)'
const oirReducido = (f: () => void) => { const m = window.matchMedia(CONSULTA); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }
const useReducido = () => useSyncExternalStore(oirReducido, () => window.matchMedia(CONSULTA).matches, () => false)

function Burbuja({ texto, activa, grande }: { texto: string; activa: boolean; grande?: boolean }) {
  const reducido = useReducido()
  const [m, setM] = useState({ letras: 0, visible: false })
  const letras = [...texto]
  const largo = letras.length
  useEffect(() => {
    if (!activa || reducido || !largo) return
    let ms = 0, antes = performance.now()
    const id = setInterval(() => {
      const ahora = performance.now()
      if (document.visibilityState === 'visible') ms += Math.min(ahora - antes, 200) // en otra pestaña no avanza
      antes = ahora
      const n = momentoBurbuja(ms, largo)
      setM(v => v.letras === n.letras && v.visible === n.visible ? v : n)
    }, 35)
    return () => { clearInterval(id); setM({ letras: 0, visible: false }) }
  }, [activa, reducido, largo])
  if (!texto.trim()) return null
  const n = reducido ? largo : m.letras
  return (
    <div className={`gf-b${grande ? ' grande' : ''}${(reducido ? activa : m.visible) ? ' ve' : ''}`}>
      <span className="gf-b-todo">{texto}</span>
      {/* la copia que se escribe: las letras que faltan ocupan su lugar, así ningún renglón salta */}
      <span className="gf-b-anim" aria-hidden="true">{letras.slice(0, n).join('')}{n < largo && <i/>}<b>{letras.slice(n).join('')}</b></span>
    </div>
  )
}

export default function GaleriaFotos({ fotos, nombre, colores }: { fotos: FotoSobreMi[]; nombre: string; colores: ColoresGaleria }) {
  const [rotas, setRotas] = useState<string[]>([])
  const [actual, setActual] = useState(0)
  const [aLaVista, setALaVista] = useState(false)
  const [anillo, setAnillo] = useState<{ i: number; x: number; y: number } | null>(null)
  const [visor, setVisor] = useState<number | null>(null)
  const caja = useRef<HTMLDivElement>(null), pista = useRef<HTMLDivElement>(null)
  const botones = useRef<(HTMLButtonElement | null)[]>([])
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reducido = useReducido()
  const lista = fotos.filter(f => !rotas.includes(f.url))
  const hay = lista.length > 0
  const i = Math.min(actual, Math.max(0, lista.length - 1))

  useEffect(() => {
    const el = caja.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const o = new IntersectionObserver(([e]) => setALaVista(e.isIntersecting), { threshold: 0.35 })
    o.observe(el)
    return () => o.disconnect()
  }, [hay])
  useEffect(() => () => { if (espera.current) clearTimeout(espera.current) }, [])

  const irA = useCallback((n: number, suave = true) => {
    const p = pista.current
    if (p) p.scrollTo({ left: n * p.clientWidth, behavior: suave && !window.matchMedia(CONSULTA).matches ? 'smooth' : 'instant' })
    if (!suave) setActual(n)
  }, [])

  function tocar(e: React.MouseEvent<HTMLButtonElement>, n: number) {
    if (espera.current || visor !== null) return
    const r = e.currentTarget.getBoundingClientRect()
    const conTeclado = e.detail === 0
    setAnillo({ i: n, x: conTeclado ? r.width / 2 : e.clientX - r.left, y: conTeclado ? r.height / 2 : e.clientY - r.top })
    espera.current = setTimeout(() => { espera.current = null; irA(n, false); setVisor(n) }, reducido ? 0 : 130)
  }
  const cerrado = useCallback((n: number) => { setVisor(null); setAnillo(null); setTimeout(() => botones.current[n]?.focus({ preventScroll: true }), 0) }, [])

  if (!hay) return null
  return (
    <div className="gf" ref={caja} role="group" aria-roledescription="galería" aria-label={`Fotos de ${nombre}`}
      onKeyDown={e => { if (visor !== null) return; if (e.key === 'ArrowRight' && i < lista.length - 1) { e.preventDefault(); irA(i + 1) } if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); irA(i - 1) } }}>
      <style>{css(colores)}</style>
      {/* Nunito solo para la burbuja y el visor; si no carga, se ve con la letra de la página */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Nunito:wght@700;800&display=swap"/>
      <div className="gf-marco">
        <div className="gf-pista" ref={pista} onScroll={e => { const p = e.currentTarget; if (p.clientWidth) setActual(Math.min(lista.length - 1, Math.max(0, Math.round(p.scrollLeft / p.clientWidth)))) }}>
          {lista.map((f, n) => (
            <div key={f.url} className="gf-foto">
              <button type="button" ref={el => { botones.current[n] = el }} className={anillo?.i === n ? 'toca' : ''} aria-label={`Ver en grande la foto ${n + 1} de ${lista.length}`} onClick={e => tocar(e, n)}>
                <img src={f.url} alt="" loading={n === 0 ? 'eager' : 'lazy'} decoding="async" draggable={false} style={visor === n ? { opacity: 0 } : undefined} onError={() => setRotas(r => [...r, f.url])}/>
                {anillo?.i === n && <span className="gf-anillo" style={{ left: anillo.x, top: anillo.y }}/>}
              </button>
              <Burbuja texto={f.texto} activa={aLaVista && i === n && visor === null}/>
            </div>
          ))}
        </div>
        {lista.length > 1 && <>
          <button type="button" className="gf-fl izq" aria-label="Foto anterior" disabled={i === 0} onClick={() => irA(i - 1)}><ChevronLeft size={20}/></button>
          <button type="button" className="gf-fl der" aria-label="Foto siguiente" disabled={i === lista.length - 1} onClick={() => irA(i + 1)}><ChevronRight size={20}/></button>
        </>}
      </div>
      {lista.length > 1 && (
        <div className="gf-puntos">
          {lista.map((f, n) => <button key={f.url} type="button" aria-label={`Ir a la foto ${n + 1}`} aria-current={i === n} onClick={() => irA(n)}><i/></button>)}
        </div>
      )}
      {visor !== null && <Visor fotos={lista} inicial={visor} nombre={nombre} reducido={reducido} botones={botones} alCambiar={n => { irA(n, false); setVisor(n) }} alCerrar={cerrado}/>}
    </div>
  )
}

const CURVA = 'cubic-bezier(.2,.9,.25,1)'
type PropsVisor = { fotos: FotoSobreMi[]; inicial: number; nombre: string; reducido: boolean; botones: React.RefObject<(HTMLButtonElement | null)[]>; alCambiar: (n: number) => void; alCerrar: (n: number) => void }

function Visor({ fotos, inicial: i, nombre, reducido, botones, alCambiar, alCerrar }: PropsVisor) {
  const raiz = useRef<HTMLDivElement>(null), foto = useRef<HTMLDivElement>(null), velo = useRef<HTMLDivElement>(null), cerrarBtn = useRef<HTMLButtonElement>(null)
  const [fase, setFase] = useState<'entra' | 'listo' | 'sale'>('entra')
  const [desde, setDesde] = useState(0) // de qué lado entra la foto nueva
  const [pantalla, setPantalla] = useState(() => ({ w: document.documentElement.clientWidth, h: window.innerHeight }))
  const [medidas, setMedidas] = useState<Record<string, { w: number; h: number }>>(() => {
    const r: Record<string, { w: number; h: number }> = {}
    fotos.forEach((f, n) => { const img = botones.current?.[n]?.querySelector('img'); if (img?.naturalWidth) r[f.url] = { w: img.naturalWidth, h: img.naturalHeight } })
    return r
  })
  const cerrando = useRef(false), reloj = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dedo = useRef<{ id: number; x: number; y: number; t: number; eje: '' | 'x' | 'y'; dx: number; dy: number } | null>(null)
  const f = fotos[i], nat = medidas[f.url]
  const t = tamanoVisor(nat?.w || 0, nat?.h || 0, pantalla.w, pantalla.h)

  // anima desde donde la foto esté en este instante (por eso se puede cortar un vuelo sin saltos)
  const volar = useCallback((a: { transform: string; clipPath: string }, ms: number, curva: string, al?: () => void) => {
    const el = foto.current
    if (el) {
      const cs = getComputedStyle(el), de = { transform: cs.transform, clipPath: cs.clipPath }
      el.getAnimations().forEach(x => x.cancel())
      el.style.transform = ''
      el.animate([de, a], { duration: ms, easing: curva, fill: 'forwards' })
    }
    if (reloj.current) clearTimeout(reloj.current)
    if (al) reloj.current = setTimeout(al, ms + 20)
  }, [])
  const QUIETA = { transform: 'translate(0px, 0px) scale(1)', clipPath: 'inset(0px 0px round 28px)' }

  const cerrar = () => {
    if (cerrando.current) return
    cerrando.current = true
    setFase('sale')
    if (velo.current) velo.current.style.opacity = ''
    const fin = () => { if (history.state?.lumaVisor) history.back(); alCerrar(i) }
    const mini = botones.current?.[i]?.getBoundingClientRect()
    if (reducido || !mini?.width) { reloj.current = setTimeout(fin, 170); return }
    volar(salida(mini, t, pantalla.w, pantalla.h), 350, 'cubic-bezier(.4,.1,.2,1)', fin)
  }
  const cerrarRef = useRef(cerrar)
  useEffect(() => { cerrarRef.current = cerrar })

  const cambiar = (n: number) => {
    if (cerrando.current || n < 0 || n >= fotos.length || n === i) return
    if (reloj.current) clearTimeout(reloj.current)
    setFase('listo'); setDesde(n > i ? 1 : -1); alCambiar(n)
  }

  // al abrir: vuelo, scroll bloqueado, foco adentro y "atrás" que cierra
  useEffect(() => {
    const html = document.documentElement, antes = { o: html.style.overflow, p: html.style.paddingRight }
    const barra = window.innerWidth - html.clientWidth
    html.style.overflow = 'hidden'
    if (barra > 0) html.style.paddingRight = `${barra}px`
    const mini = botones.current?.[i]?.getBoundingClientRect(), el = foto.current
    if (!reducido && el && mini?.width) el.animate([salida(mini, t, pantalla.w, pantalla.h), QUIETA], { duration: 450, easing: CURVA, fill: 'forwards' })
    reloj.current = setTimeout(() => setFase(v => v === 'entra' ? 'listo' : v), reducido ? 0 : 460)
    cerrarBtn.current?.focus({ preventScroll: true })
    if (!history.state?.lumaVisor) history.pushState({ ...history.state, lumaVisor: true }, '')
    const atras = () => { if (!history.state?.lumaVisor) cerrarRef.current() }
    const medir = () => setPantalla({ w: html.clientWidth, h: window.innerHeight })
    window.addEventListener('popstate', atras)
    window.addEventListener('resize', medir)
    return () => {
      html.style.overflow = antes.o; html.style.paddingRight = antes.p
      window.removeEventListener('popstate', atras); window.removeEventListener('resize', medir)
      if (reloj.current) clearTimeout(reloj.current)
    }
    // solo al abrir: el resto de los cambios los manejan cerrar() y cambiar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function tecla(e: React.KeyboardEvent) {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); cerrar() }
    else if (e.key === 'ArrowRight') { e.preventDefault(); cambiar(i + 1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); cambiar(i - 1) }
    else if (e.key === 'Tab') {
      const b = [...(raiz.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || [])]
      if (!b.length) return
      const k = b.indexOf(document.activeElement as HTMLButtonElement)
      e.preventDefault(); b[(k + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus()
    }
  }
  function baja(e: React.PointerEvent) {
    if (!e.isPrimary || cerrando.current || fase !== 'listo' || e.button > 0) return
    if (e.pointerType === 'touch' && (e.clientX < 18 || e.clientX > pantalla.w - 18)) return
    dedo.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, eje: '', dx: 0, dy: 0 }
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
  }
  function mueve(e: React.PointerEvent) {
    const d = dedo.current, el = foto.current
    if (!d || d.id !== e.pointerId || !el) return
    d.dx = e.clientX - d.x; d.dy = e.clientY - d.y
    if (!d.eje) {
      if (Math.hypot(d.dx, d.dy) < 8) return
      d.eje = Math.abs(d.dx) > Math.abs(d.dy) ? 'x' : 'y'
      el.getAnimations().forEach(x => x.cancel())
    }
    if (d.eje === 'x') {
      const borde = (d.dx > 0 && i === 0) || (d.dx < 0 && i === fotos.length - 1) // en la primera y la última, resiste
      el.style.transform = `translateX(${borde ? d.dx * 0.25 : d.dx}px)`
    } else {
      const b = Math.max(0, d.dy)
      el.style.transform = `translate(${d.dx * 0.4}px, ${d.dy < 0 ? d.dy * 0.2 : b}px) scale(${Math.max(0.7, 1 - b / 900)})`
      if (velo.current) velo.current.style.opacity = String(Math.max(0.25, 1 - b / 420))
    }
  }
  function suelta(e: React.PointerEvent, cancelado = false) {
    const d = dedo.current
    if (!d || d.id !== e.pointerId) return
    dedo.current = null
    if (!d.eje) return
    const ms = Math.max(1, e.timeStamp - d.t)
    if (!cancelado && d.eje === 'y' && (d.dy > 120 || (d.dy > 40 && d.dy / ms > 0.6))) { cerrar(); return }
    const sig = d.dx < 0 ? i + 1 : i - 1
    if (!cancelado && d.eje === 'x' && (Math.abs(d.dx) > 70 || (Math.abs(d.dx) > 25 && Math.abs(d.dx) / ms > 0.5)) && fotos[sig]) { cambiar(sig); return }
    if (velo.current) velo.current.style.opacity = ''
    volar(QUIETA, 320, 'cubic-bezier(.3,1.5,.5,1)')
  }

  return createPortal(
    <div ref={raiz} className={`gfv ${fase}${reducido ? ' quieto' : ''}`} role="dialog" aria-modal="true" aria-label={`Foto ${i + 1} de ${fotos.length} de ${nombre}`} onKeyDown={tecla}
      onPointerDown={baja} onPointerMove={mueve} onPointerUp={suelta} onPointerCancel={e => suelta(e, true)}>
      <div ref={velo} className="gfv-velo" onClick={cerrar}/>
      <div key={f.url} ref={foto} className={`gfv-foto${desde ? (desde > 0 ? ' der' : ' izq') : ''}`} style={{ width: t.w, height: t.h, marginLeft: -t.w / 2, marginTop: -t.h / 2 }}>
        <img src={f.url} alt={f.texto || `Foto de ${nombre}`} draggable={false} onLoad={e => { const g = e.currentTarget, m = { w: g.naturalWidth, h: g.naturalHeight }; setMedidas(v => v[f.url] ? v : { ...v, [f.url]: m }) }}/>
        <Burbuja texto={f.texto} activa={fase === 'listo'} grande/>
      </div>
      {/* los controles no arrancan un arrastre */}
      <div onPointerDown={e => e.stopPropagation()}>
        <button ref={cerrarBtn} type="button" className="gfv-x" aria-label="Cerrar la foto" onClick={cerrar}><X size={20}/></button>
        {fotos.length > 1 && (
          <div className="gfv-pie">
            <button type="button" aria-label="Foto anterior" disabled={i === 0} onClick={() => cambiar(i - 1)}><ChevronLeft size={20}/></button>
            <span className="gfv-pts" aria-hidden="true">{fotos.map((x, n) => <i key={x.url} className={n === i ? 'on' : ''}/>)}</span>
            <span className="gfv-n" aria-live="polite">{i + 1} / {fotos.length}</span>
            <button type="button" aria-label="Foto siguiente" disabled={i === fotos.length - 1} onClick={() => cambiar(i + 1)}><ChevronRight size={20}/></button>
          </div>
        )}
      </div>
    </div>, document.body)
}

const css = (c: ColoresGaleria) => `
  .gf{margin-top:24px}
  .gf-marco{position:relative;border-radius:20px;overflow:hidden;aspect-ratio:4/3;max-height:520px;width:100%;background:${c.foto};box-shadow:0 12px 26px rgba(0,0,0,.2)}
  .gf-pista{display:flex;width:100%;height:100%;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior-x:contain}
  .gf-pista::-webkit-scrollbar{display:none}
  .gf-foto{position:relative;flex:0 0 100%;height:100%;scroll-snap-align:start;scroll-snap-stop:always;overflow:hidden}
  .gf-foto>button{position:absolute;inset:0;width:100%;height:100%;border:none;padding:0;background:none;cursor:zoom-in;overflow:hidden;transition:transform .12s ease-out;-webkit-tap-highlight-color:transparent}
  .gf-foto>button.toca{transform:scale(1.02)}
  .gf-foto>button:focus-visible{outline:3px solid ${c.acento};outline-offset:-3px;border-radius:20px}
  .gf-foto img{width:100%;height:100%;object-fit:cover;display:block}
  .gf-anillo{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:3px solid ${c.acento};pointer-events:none;animation:gfAnillo .5s ease-out both}
  @keyframes gfAnillo{from{transform:scale(.1);opacity:.9}to{transform:scale(1.9);opacity:0}}
  .gf-fl{position:absolute;top:50%;margin-top:-22px;width:44px;height:44px;border-radius:50%;border:none;background:${alfa(c.superficie, 0.92)};color:${c.texto};display:none;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.18);transition:opacity .2s}
  .gf-fl.izq{left:12px}.gf-fl.der{right:12px}
  .gf-fl:disabled{opacity:0;pointer-events:none}
  .gf-fl:focus-visible,.gf-puntos button:focus-visible,.gfv button:focus-visible{outline:3px solid ${c.acento};outline-offset:2px}
  @media (hover:hover) and (pointer:fine){.gf-fl{display:flex}}
  .gf-puntos{display:flex;justify-content:center;margin-top:2px}
  .gf-puntos button{width:32px;height:44px;border:none;background:none;padding:0;display:flex;align-items:center;justify-content:center;cursor:pointer;border-radius:14px}
  .gf-puntos i,.gfv-pts i{display:block;width:8px;height:8px;border-radius:8px;background:${c.texto};opacity:.28;transition:width .25s,opacity .25s}
  .gf-puntos button[aria-current=true] i,.gfv-pts i.on{width:22px;opacity:.85}
  .gf-b{position:absolute;left:14px;bottom:18px;max-width:78%;padding:9px 14px;border-radius:18px;background:rgba(255,252,247,.96);color:#27344A;font-family:'Nunito','Inter',sans-serif;font-weight:700;font-size:14.5px;line-height:1.32;text-align:left;box-shadow:0 6px 18px rgba(0,0,0,.2);pointer-events:none;opacity:0;transform:translateY(5px) scale(.97);transform-origin:0 100%;transition:opacity .22s,transform .22s}
  .gf-b::after{content:'';position:absolute;left:11px;bottom:-6px;width:15px;height:13px;background:inherit;clip-path:path('M0 0 H15 C10 3 5 9 0 13 C2 8 2 4 0 0 Z')}
  .gf-b.ve{opacity:1;transform:none;animation:gfFlota 3s ease-in-out .25s infinite}
  @keyframes gfFlota{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
  .gf-b span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
  .gf-b-todo{opacity:0}
  .gf-b .gf-b-anim{position:absolute;inset:9px 14px}
  .gf-b-anim b{opacity:0;font-weight:inherit}
  .gf-b-anim i{display:inline-block;width:2px;height:1em;margin-right:-2px;vertical-align:-2px;background:#27344A;animation:gfCursor .7s steps(1) infinite}
  @keyframes gfCursor{50%{opacity:0}}
  .gf-b.grande{font-size:16px;left:18px;bottom:22px}
  .gfv{position:fixed;inset:0;z-index:1200;touch-action:none;overflow:hidden;user-select:none;-webkit-user-select:none;font-family:'Nunito','Inter',sans-serif}
  .gfv-velo{position:absolute;inset:0;background:${alfa(c.fondo, 0.96)};animation:gfFunde .35s ease both;transition:opacity .2s}
  @supports (backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px)){.gfv-velo{background:${alfa(c.fondo, 0.88)};-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}}
  .gfv.sale .gfv-velo{animation:gfSeVa .33s ease both}
  @keyframes gfFunde{from{opacity:0}}
  @keyframes gfSeVa{to{opacity:0}}
  .gfv-foto{position:absolute;left:50%;top:50%;clip-path:inset(0px 0px round 28px);will-change:transform;cursor:grab;background:${c.foto}}
  .gfv-foto:active{cursor:grabbing}
  .gfv-foto img{width:100%;height:100%;object-fit:cover;display:block;pointer-events:none}
  .gfv-foto.der{animation:gfDer .3s ease both}.gfv-foto.izq{animation:gfIzq .3s ease both}
  @keyframes gfDer{from{opacity:0;transform:translateX(70px)}}
  @keyframes gfIzq{from{opacity:0;transform:translateX(-70px)}}
  .gfv-x,.gfv-pie{position:absolute;background:${alfa(c.superficie, 0.95)};color:${c.texto};box-shadow:0 4px 16px rgba(0,0,0,.16);animation:gfSube .3s ease .5s both}
  .gfv-x{top:calc(14px + env(safe-area-inset-top));right:14px;width:44px;height:44px;border:none;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer}
  .gfv-pie{left:50%;bottom:calc(12px + env(safe-area-inset-bottom));translate:-50% 0;display:flex;align-items:center;gap:8px;border-radius:99px;animation-delay:.58s}
  .gfv-pie button{width:44px;height:44px;border:none;background:none;color:inherit;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer}
  .gfv-pie button:disabled{opacity:.28;cursor:default}
  .gfv-pts{display:flex;gap:6px}
  .gfv-n{font-size:13px;font-weight:800;min-width:34px;text-align:center;font-variant-numeric:tabular-nums}
  @keyframes gfSube{from{opacity:0;transform:translateY(10px) scale(.9)}}
  .gfv.sale .gfv-x,.gfv.sale .gfv-pie{animation:gfSeVa .14s ease both}
  .gfv.quieto .gfv-foto{animation:gfFunde .15s ease both}
  .gfv.quieto.sale .gfv-foto{animation:gfSeVa .15s ease both}
  @media (prefers-reduced-motion:reduce){.gf-b,.gf-foto>button,.gf-fl{transition:none}.gf-b.ve{animation:none}.gf-anillo{display:none}.gfv-x,.gfv-pie{animation:none}.gfv-velo{animation-duration:.15s}}
`
