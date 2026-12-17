'use client'

// Testimonios de la landing, estilo "galería flotante" (pedido 16/12, referencia: video de tarjetas en el espacio).
//
// QUÉ HACE, PASO A PASO
// 1. Muestra las burbujas de mensajes reales (capturas recortadas, sin foto ni nombre) flotando a distintas profundidades.
// 2. Una queda al frente, grande y nítida; las demás quedan atrás, más chicas, borrosas y moviéndose suave.
// 3. Cada 6 segundos la de atrás que sigue viene al frente (la "cámara" avanza): todas se mueven a su nuevo lugar.
// 4. Abajo: barra de progreso por testimonio (se llena en 6 s), botones Anterior / Pausar-Seguir / Siguiente y el número.
// 5. También se cambia deslizando con el dedo, con las flechas del teclado o tocando una burbuja de atrás.
// 6. Si la sección no está en pantalla o la pestaña está oculta, el tiempo se frena solo (no se adelanta sin que la vean).
//
// LAS FORMAS DE ROMPERSE Y CÓMO SE EVITA CADA UNA
// 1. Doble toque en Siguiente: cada toque avanza uno, el índice se calcula con módulo, nunca se sale de la lista.
// 2. Spam de toques: mismo cálculo; la transición se pisa sola sin acumular timers (no hay setInterval, el tiempo es la
//    animación CSS de la barra y su onAnimationEnd).
// 3. Imagen que todavía carga: la burbuja tiene fondo gris de mensaje y alto reservado por su proporción (width/height).
// 4. Imagen que no carga: onError la saca de la lista visible; si no queda ninguna, la sección no se muestra.
// 5. Sin internet: las imágenes son estáticas del sitio; si fallan, mismo caso 4.
// 6. Sin testimonios: devuelve null (no queda una sección vacía).
// 7. Un solo testimonio: se muestra quieto, sin barra ni controles.
// 8. Muchos testimonios: solo se dibujan 7 lugares de profundidad; los demás esperan su turno (no se cargan 50 a la vez).
// 9. Testimonio muy largo (alto): la burbuja del frente tiene alto máximo y el texto entra achicándose (object-fit contain).
// 10. Pantalla chica: ancho de la burbuja = 84vw (tope 440 px); las de atrás se reparten dentro del escenario con %.
// 11. Pantalla enorme: escenario con ancho máximo y centrado.
// 12. Barra del navegador del celu que cambia el alto: el escenario usa alto fijo en px, no vh.
// 13. Recargar o volver atrás: arranca del primero; no hay estado que se duplique.
// 14. Pestaña oculta o sección fuera de pantalla: la animación de la barra se pausa (animation-play-state).
// 15. Teclado: la sección tiene foco y responde a ← →; los botones tienen nombre y aria-pressed en Pausar.
// 16. Lector de pantalla: cada imagen tiene el texto del mensaje como alt; el del frente se anuncia con aria-live
//     solo cuando está en pausa (si no, leería cada 6 s sin parar).
// 17. prefers-reduced-motion: arranca en pausa y los cambios son solo de opacidad, sin vuelo ni flotado.
// 18. Áreas táctiles: botones de 48 px.
// 19. Deslizar en el celu sin trabar el scroll vertical: solo cuenta si el movimiento es más horizontal que vertical.
// 20. Tocar una burbuja de atrás mientras vuela: se va a esa directamente (el índice es el de la burbuja, no la posición).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export type TestimonioImagen = { src: string; w: number; h: number; texto: string }

// Mensajes reales de terapeutas que usan Luma (capturas recortadas: solo la burbuja, sin foto ni nombre).
export const TESTIMONIOS_IMAGEN: TestimonioImagen[] = [
  { src: '/landing/testimonios/t4.png', w: 870, h: 1140, texto: 'Holis! Te cuento que arranqué hoy con Luma Premium y la verdad que estoy sin palabras de la emoción que me genera empezar esta nueva etapa con mi emprendimiento. Nunca me imaginé que iba a encontrar una herramienta tan completa e increíble como esta, que se adapte a lo espiritual y no solo al mercado, tener todo en un mismo lugar y tener tantas opciones de personalizarlo y hacer de Luma un espacio creativo para mí y mis consultantes. Por lo que quiero agradecerte de corazón y dejarte este testimonio para que sigas con esta maravillosidad que creaste para nosotras.' },
  { src: '/landing/testimonios/t1.png', w: 864, h: 409, texto: 'Me encanta la app, muy clara, fácil de usar. Tiene lo que necesitás. La semana pasada tuve muchas consultas y me organicé mucho mejor que con las notas que tenía en el celu (que me mareaba).' },
  { src: '/landing/testimonios/t3.png', w: 991, h: 542, texto: 'Menos mal que no abandonaste el proyecto porque Luma es excelente. A mí me resolvió un problema que tenía, y no solo por la agenda: dejé de usar otras aplicaciones (finanzas, notas) para usar Luma, y cuando sumaste los cursos me resolvió mucho más. Una aplicación para muchas funciones. ¡Ya está! Cerrame el estudio.' },
  { src: '/landing/testimonios/t2.png', w: 837, h: 300, texto: 'Yo estaba en otra y literalmente le di de baja y me anoté en la tuya porque me encantó lo práctica y hermosa que es.' },
  { src: '/landing/testimonios/t5.png', w: 864, h: 720, texto: 'Excelente atención. Ayer me registré como terapeuta en su aplicación para mejor calidad de tiempo y orden. Vi una historia: no importa que te copien, tu esencia y sobre todo tu humanidad hace la diferencia. Seguí creciendo y gracias por la herramienta que me facilita la vida (soy mamá, ama de casa y terapeuta holística a distancia).' },
]

const SEGUNDOS = 6
// lugares de profundidad para las burbujas de atrás: x/y en % del escenario, z en px (más negativo = más lejos), giro en grados
const LUGARES = [
  { x: 14, y: 18, z: -520, r: -8 },
  { x: 86, y: 22, z: -640, r: 7 },
  { x: 10, y: 78, z: -700, r: 6 },
  { x: 90, y: 76, z: -560, r: -6 },
  { x: 50, y: 8, z: -900, r: 3 },
  { x: 50, y: 94, z: -880, r: -3 },
]
// cuadraditos Aura que flotan atrás, como en la referencia (decorado, sin contenido)
const DECO = [
  { f: 'aura-rosa-claro.webp', x: 30, y: 12, z: -1100, s: 54 },
  { f: 'aura-violeta-claro.webp', x: 72, y: 10, z: -1000, s: 42 },
  { f: 'aura-carmesi-oscuro.webp', x: 4, y: 48, z: -900, s: 46 },
  { f: 'aura-aura-claro.webp', x: 96, y: 50, z: -1200, s: 50 },
  { f: 'aura-verde-claro.webp', x: 28, y: 90, z: -1000, s: 40 },
  { f: 'aura-tierra-claro.webp', x: 74, y: 92, z: -1100, s: 48 },
]

export default function TestimoniosFlotantes({ testimonios = TESTIMONIOS_IMAGEN }: { testimonios?: TestimonioImagen[] }) {
  const [rotas, setRotas] = useState<Set<string>>(new Set())
  const lista = useMemo(() => testimonios.filter(t => t.src && !rotas.has(t.src)), [testimonios, rotas])
  const n = lista.length
  const [activo, setActivo] = useState(0)
  const [pausaManual, setPausaManual] = useState(false)
  const [visible, setVisible] = useState(false)
  const [pestanaVisible, setPestanaVisible] = useState(true)
  const [quieto, setQuieto] = useState(false) // prefers-reduced-motion
  const secRef = useRef<HTMLElement>(null)
  const toque = useRef<{ x: number; y: number } | null>(null)

  // si se borra alguna (imagen rota), el índice nunca queda fuera de la lista
  const idx = n ? ((activo % n) + n) % n : 0
  const ir = useCallback((i: number) => setActivo(() => (n ? ((i % n) + n) % n : 0)), [n])
  const siguiente = useCallback(() => setActivo(a => (n ? (a + 1) % n : 0)), [n])
  const anterior = useCallback(() => setActivo(a => (n ? (a - 1 + n) % n : 0)), [n])

  useEffect(() => {
    const m = window.matchMedia('(prefers-reduced-motion: reduce)')
    setQuieto(m.matches)
    if (m.matches) setPausaManual(true)
    const vis = () => setPestanaVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', vis)
    let obs: IntersectionObserver | null = null
    if (secRef.current && 'IntersectionObserver' in window) {
      obs = new IntersectionObserver(e => setVisible(e[0]?.isIntersecting ?? false), { threshold: 0.35 })
      obs.observe(secRef.current)
    } else setVisible(true)
    return () => { document.removeEventListener('visibilitychange', vis); obs?.disconnect() }
  }, [])

  if (n === 0) return null
  const corre = n > 1 && !pausaManual && visible && pestanaVisible

  // lugar de cada burbuja según su distancia al activo: 0 = frente; 1..6 = lugares de atrás; el resto, escondidas
  const lugarDe = (i: number) => {
    const d = (i - idx + n) % n
    if (d === 0) return { estilo: { transform: 'translate(-50%,-50%) translate3d(0,0,0) rotate(0deg)', opacity: 1, filter: 'none', zIndex: 20 }, frente: true, d }
    const l = LUGARES[(d - 1) % LUGARES.length]
    const oculta = d > LUGARES.length
    return {
      estilo: {
        left: `${l.x}%`, top: `${l.y}%`,
        transform: `translate(-50%,-50%) translate3d(0,0,${l.z}px) rotate(${l.r}deg)`,
        opacity: oculta ? 0 : quieto ? 0.25 : 0.55,
        filter: `blur(${Math.round(-l.z / 260)}px)`,
        zIndex: 10 - d,
      }, frente: false, d,
    }
  }

  const alSoltar = (x: number, y: number) => {
    const t = toque.current; toque.current = null
    if (!t) return
    const dx = x - t.x, dy = y - t.y
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) { if (dx < 0) siguiente(); else anterior() }
  }

  return (
    <section ref={secRef} className={'tf' + (quieto ? ' tf-quieto' : '')} aria-roledescription="carrusel" aria-label="Lo que dicen las terapeutas que usan Luma"
      tabIndex={-1} onKeyDown={e => { if (e.key === 'ArrowRight') { e.preventDefault(); siguiente() } else if (e.key === 'ArrowLeft') { e.preventDefault(); anterior() } }}>
      <style>{CSS}</style>
      <div className="tf-cab">
        <h2 className="tf-h2">Lo que dicen las que <em>ya la usan</em></h2>
        <p className="tf-sub">Mensajes reales de terapeutas que trabajan con Luma.</p>
      </div>

      <div className="tf-escena"
        onPointerDown={e => { toque.current = { x: e.clientX, y: e.clientY } }}
        onPointerUp={e => alSoltar(e.clientX, e.clientY)}
        onPointerCancel={() => { toque.current = null }}>
        {DECO.map((d, i) => (
          <span key={i} className="tf-deco" aria-hidden="true" style={{ left: `${d.x}%`, top: `${d.y}%`, width: d.s, height: d.s, transform: `translate(-50%,-50%) translate3d(0,0,${d.z}px) rotate(${i % 2 ? 8 : -8}deg)`, backgroundImage: `url(/fondos/${d.f})`, animationDelay: `${i * -1.3}s` }} />
        ))}
        {lista.map((t, i) => {
          const { estilo, frente, d } = lugarDe(i)
          return (
            <button key={t.src} type="button" className={'tf-burbuja' + (frente ? ' frente' : '')} style={estilo as React.CSSProperties}
              tabIndex={frente ? -1 : d <= LUGARES.length ? 0 : -1} aria-hidden={!frente && d > LUGARES.length}
              aria-label={frente ? undefined : `Ver el testimonio ${i + 1}`} onClick={() => { if (!frente) ir(i) }}>
              <span className="tf-flota" style={{ animationDelay: `${i * -1.7}s` }}>
                <img src={t.src} alt={frente ? t.texto : ''} width={t.w} height={t.h} decoding="async" loading={d <= 2 ? 'eager' : 'lazy'} draggable={false}
                  onError={() => setRotas(r => new Set(r).add(t.src))} />
              </span>
            </button>
          )
        })}
      </div>

      {n > 1 && (
        <div className="tf-controles">
          <div className="tf-barras" aria-hidden="true">
            {lista.map((t, i) => (
              <span key={t.src} className="tf-barra">
                {i < idx && <i style={{ transform: 'scaleX(1)' }} />}
                {i === idx && <i key={`${idx}-${activo}`} className="corre" style={{ animationDuration: `${SEGUNDOS}s`, animationPlayState: corre ? 'running' : 'paused' }} onAnimationEnd={siguiente} />}
              </span>
            ))}
          </div>
          <div className="tf-botones">
            <button type="button" onClick={anterior} aria-label="Testimonio anterior"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg></button>
            <button type="button" className="tf-pausa" onClick={() => setPausaManual(p => !p)} aria-pressed={pausaManual} aria-label={pausaManual ? 'Seguir pasando los testimonios' : 'Pausar los testimonios'}>
              {pausaManual
                ? <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
                : <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2" /><rect x="14" y="5" width="4" height="14" rx="1.2" /></svg>}
            </button>
            <button type="button" onClick={siguiente} aria-label="Testimonio siguiente"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg></button>
            <span className="tf-num" aria-live={pausaManual ? 'polite' : 'off'}>{idx + 1} / {n}</span>
          </div>
        </div>
      )}
    </section>
  )
}

const CSS = `
.tf{position:relative;overflow:hidden;padding:90px 20px 70px;color:#F0E6D8;outline:none;
  background:radial-gradient(700px 420px at 15% 20%,rgba(214,166,165,.28),transparent 70%),radial-gradient(760px 480px at 88% 80%,rgba(98,107,145,.55),transparent 70%),linear-gradient(160deg,#27344A,#1A2233)}
.tf-cab{position:relative;z-index:30;text-align:center;display:flex;flex-direction:column;gap:10px;align-items:center}
.tf-h2{margin:0;font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;font-size:clamp(42px,5.4vw,70px);line-height:.9;letter-spacing:-.025em}
.tf-h2 em{font-style:normal;color:#D6A6A5}
.tf-sub{margin:0;font-size:15.5px;color:#C9C0D9}
.tf-escena{position:relative;max-width:1100px;height:640px;margin:20px auto 0;perspective:1100px;transform-style:preserve-3d;touch-action:pan-y;user-select:none}
.tf-burbuja{position:absolute;left:50%;top:50%;width:min(84vw,440px);padding:0;border:0;background:none;cursor:pointer;
  transition:transform 1.2s cubic-bezier(.22,.8,.2,1),opacity 1.2s ease,filter 1.2s ease,left 1.2s cubic-bezier(.22,.8,.2,1),top 1.2s cubic-bezier(.22,.8,.2,1);will-change:transform}
.tf-burbuja.frente{cursor:default}
.tf-burbuja:focus-visible{outline:2px solid #D6A6A5;outline-offset:6px;border-radius:24px}
.tf-flota{display:block;animation:tfFlota 7s ease-in-out infinite}
.tf-burbuja.frente .tf-flota{animation-duration:9s}
.tf-burbuja img{display:block;width:100%;height:auto;max-height:560px;object-fit:contain;border-radius:22px;background:#E9E9EB;box-shadow:0 30px 60px rgba(0,0,0,.35),0 8px 18px rgba(0,0,0,.2)}
.tf-deco{position:absolute;border-radius:12px;background-size:cover;background-position:center;opacity:.55;filter:blur(1px);box-shadow:0 10px 24px rgba(0,0,0,.3);animation:tfFlota 8s ease-in-out infinite}
@keyframes tfFlota{0%,100%{translate:0 0}50%{translate:0 -12px}}
.tf-controles{position:relative;z-index:30;max-width:440px;margin:18px auto 0;display:flex;flex-direction:column;gap:14px;align-items:center}
.tf-barras{display:flex;gap:6px;width:100%}
.tf-barra{flex:1;height:4px;border-radius:99px;background:rgba(240,230,216,.22);overflow:hidden}
.tf-barra i{display:block;height:100%;background:#F0E6D8;border-radius:99px;transform-origin:left;transform:scaleX(0)}
.tf-barra i.corre{animation:tfLlenar linear forwards}
@keyframes tfLlenar{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.tf-botones{display:flex;align-items:center;gap:10px}
.tf-botones button{width:48px;height:48px;border-radius:50%;border:1px solid rgba(240,230,216,.3);background:rgba(240,230,216,.08);color:#F0E6D8;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:background .2s}
.tf-botones button:hover{background:rgba(240,230,216,.18)}
.tf-botones button:focus-visible{outline:2px solid #D6A6A5;outline-offset:3px}
.tf-botones .tf-pausa{width:56px;height:56px;background:#F0E6D8;color:#27344A;border:0}
.tf-num{min-width:44px;font-size:13px;font-weight:700;color:#C9C0D9;text-align:center}
@media(max-width:820px){
  .tf{padding:70px 14px 60px}
  .tf-escena{height:560px;perspective:800px}
  .tf-burbuja img{max-height:460px}
}
.tf-quieto .tf-burbuja{transition:opacity .4s ease}
.tf-quieto .tf-flota,.tf-quieto .tf-deco{animation:none}
@media (prefers-reduced-motion:reduce){.tf-burbuja{transition:opacity .4s ease}.tf-flota,.tf-deco{animation:none}}
`
