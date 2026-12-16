'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// Sección "Lo que dicen las que ya la usan" de la landing (16/12). Muestra los testimonios que Priscila publicó.
//
// QUÉ HACE, PASO A PASO
// 1. Pide /api/testimonios (cache de 5 min en el servidor).
// 2. Si no hay ninguno o falla, la sección no aparece (no queda un título vacío).
// 3. Muestra tarjetas en fila con scroll horizontal (como las cartas): texto, captura de chat, o las dos cosas.
// 4. Los textos de más de 6 líneas se cortan con "Leer más", que abre el texto completo en la misma tarjeta.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// 1. Cargando → no se muestra nada (no empuja el resto de la página con un esqueleto que después desaparece).
// 2. Error o sin internet → la sección se esconde.
// 3. Cero testimonios → se esconde. Uno solo → una tarjeta, sin flechas.
// 4. 24 testimonios → fila con scroll horizontal y snap; flechas en la compu.
// 5. Texto largo → 6 líneas + "Leer más" (solo si de verdad se corta: se mide). Texto sin espacios → overflow-wrap:anywhere.
// 6. Sin nombre → "Terapeuta que usa Luma".
// 7. La imagen no carga → se esconde la imagen y queda el texto (o la tarjeta, si no tenía texto).
// 8. Imagen muy alta (captura larga) → máximo 420 px de alto, con contain: se ve entera, sin recortar.
// 9. Avigea no carga → Cormorant Garamond / serif.
// 10. Accesibilidad → lista con aria-label, botones reales con aria-expanded, foco visible, sin animaciones forzadas.
// 11. Doble toque en "Leer más" → es un interruptor (abre/cierra), no acumula nada.

type T = { id: string; tipo: 'texto' | 'imagen'; texto: string | null; nombre: string | null; imagen_url: string | null }
const FONDOS = [
  { background: '#FFFCF7', border: '1px solid #E6DCCE', color: '#27344A' },
  { background: '#27344A', color: '#F0E6D8' },
  { background: '#DCD3E6', color: '#27344A' },
]

function Tarjeta({ t, i }: { t: T; i: number }) {
  const [abierto, setAbierto] = useState(false)
  const [corta, setCorta] = useState(false)
  const [sinImagen, setSinImagen] = useState(false)
  const ref = useRef<HTMLQuoteElement>(null)
  // mide si el texto pasa de 6 líneas (solo así aparece "Leer más")
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || abierto) return
    const medir = () => setCorta(el.scrollHeight > el.clientHeight + 2)
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [abierto, t.texto])

  if (sinImagen && !t.texto) return null
  const f = FONDOS[i % FONDOS.length]
  return (
    <figure className="lt-tarjeta" style={f}>
      {t.imagen_url && !sinImagen && (
        <img src={t.imagen_url} alt={t.texto ? 'Captura del chat' : `Captura de un chat con el testimonio${t.nombre ? ' de ' + t.nombre : ''}`}
          loading="lazy" onError={() => setSinImagen(true)} className="lt-img" />
      )}
      {t.texto && (
        <>
          <blockquote ref={ref} className={'lt-texto' + (abierto ? ' abierto' : '')}>{t.texto}</blockquote>
          {(corta || abierto) && (
            <button className="lt-mas" aria-expanded={abierto} onClick={() => setAbierto(a => !a)} style={{ color: 'inherit' }}>
              {abierto ? 'Leer menos' : 'Leer más'}
            </button>
          )}
        </>
      )}
      <figcaption className="lt-nombre">{t.nombre || 'Terapeuta que usa Luma'}</figcaption>
    </figure>
  )
}

export default function TestimoniosLanding() {
  const [lista, setLista] = useState<T[]>([])
  const fila = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let vivo = true
    fetch('/api/testimonios')
      .then(r => r.json())
      .then(d => { if (vivo && d?.ok && Array.isArray(d.testimonios)) setLista(d.testimonios.filter((x: T) => x && (x.texto || x.imagen_url))) })
      .catch(() => { /* la sección queda escondida */ })
    return () => { vivo = false }
  }, [])

  if (lista.length === 0) return null
  const mover = (dir: number) => {
    const el = fila.current
    if (el) el.scrollBy({ left: dir * Math.min(el.clientWidth * .85, 420), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  return (
    <section className="ln-wrap lt" aria-label="Testimonios">
      <style>{`
        .lt{padding-top:100px;display:flex;flex-direction:column;gap:30px}
        .lt-cab{display:flex;align-items:flex-end;justify-content:space-between;gap:16px}
        .lt-flechas{display:none;gap:8px}
        .lt-flechas button{width:48px;height:48px;border-radius:50%;border:1px solid #E6DCCE;background:#FFFCF7;color:#27344A;font-size:20px;cursor:pointer}
        .lt-flechas button:focus-visible,.lt-mas:focus-visible{outline:3px solid #D6A6A5;outline-offset:3px}
        .lt-fila{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 2px 18px;scrollbar-width:thin;overscroll-behavior-x:contain}
        .lt-tarjeta{flex:0 0 min(84vw,360px);scroll-snap-align:start;margin:0;border-radius:28px;padding:24px;display:flex;flex-direction:column;gap:12px;box-shadow:0 14px 34px rgba(39,52,74,.1);box-sizing:border-box;min-width:0}
        .lt-img{display:block;width:100%;max-height:420px;object-fit:contain;border-radius:16px;background:rgba(255,255,255,.5)}
        .lt-texto{margin:0;font-size:16px;line-height:1.5;white-space:pre-line;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden}
        .lt-texto.abierto{display:block;-webkit-line-clamp:unset;overflow:visible}
        .lt-mas{align-self:flex-start;background:none;border:none;padding:6px 0;min-height:36px;font:inherit;font-size:14px;font-weight:700;text-decoration:underline;cursor:pointer}
        .lt-nombre{margin-top:auto;font-size:13.5px;font-weight:700;opacity:.85;overflow-wrap:anywhere}
        @media(min-width:900px){.lt-flechas{display:flex}}
      `}</style>
      <div className="lt-cab">
        <h2 className="ln-h2">Lo que dicen <em style={{ color: '#A65A6E' }}>las que ya la usan</em></h2>
        {lista.length > 2 && (
          <div className="lt-flechas">
            <button aria-label="Ver testimonios anteriores" onClick={() => mover(-1)}>←</button>
            <button aria-label="Ver más testimonios" onClick={() => mover(1)}>→</button>
          </div>
        )}
      </div>
      <div className="lt-fila" ref={fila} role="list" aria-label="Testimonios de terapeutas">
        {lista.map((t, i) => <div role="listitem" key={t.id} style={{ display: 'contents' }}><Tarjeta t={t} i={i} /></div>)}
      </div>
    </section>
  )
}
