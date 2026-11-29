'use client'

// "Video" de Luma Links para el resultado del diagnóstico: un celular animado (se repite solo) que muestra la
// página real de Luma Links con zoom en la foto en arco con estrellas, en las estadísticas y en las plantillas.
// Usa los mismos colores y estructura que la página pública (/l/[slug]) y que las estadísticas del panel de Links.
// Los nombres y números son de ejemplo.
import { useEffect, useRef, useState } from 'react'
import { MessageCircle, ShoppingBag, Camera } from 'lucide-react'
import { temaPublico, alfa } from '@/lib/plantillas'

const W = 390, H = 900, FRAME_W = 260
const BASE = FRAME_W / W

// Cámara de cada escena: escala y desplazamiento de la pantalla (en píxeles del diseño)
const CAMARAS = [
  { k: BASE, x: 0, y: 0 },        // 0 · la página completa
  { k: 0.88, x: -42, y: 0 },    // 1 · zoom en la foto en arco
  { k: 0.72, x: -10, y: 0 },     // 2 · zoom en las estadísticas
  { k: 0.72, x: -10, y: -110 },    // 3 · zoom en los links (se cambian las plantillas)
]
const TEXTOS = [
  { t: 'Tu página de Luma Links', d: 'Todos tus links en un solo lugar, para poner en tu bio.' },
  { t: 'Tu foto, hecha carta', d: 'Va en un arco con marco de estrellas, del color de tu plantilla.' },
  { t: 'Mirá cuánta gente entra', d: 'Visitas, clics en cada link y de dónde viene la gente.' },
  { t: '6 plantillas, claro y oscuro', d: 'Cambiás el estilo de tu página cuando quieras.' },
]
const PLANTILLAS_DEMO: [string, string][] = [['luna', 'oscuro'], ['rosa', 'claro'], ['verde', 'claro'], ['tierra', 'oscuro']]
const DURACION = 14 // segundos que dura una vuelta

function escenaEn(t: number) { return t < 3 ? 0 : t < 6 ? 1 : t < 10 ? 2 : 3 }
function plantillaEn(t: number) { return t < 10 ? 0 : t - 10 }

export default function VideoLinks() {
  const [t, setT] = useState(0)
  const [visible, setVisible] = useState(false)
  const [quieto, setQuieto] = useState(false)
  const [conteo, setConteo] = useState(0)
  const caja = useRef<HTMLDivElement>(null)

  useEffect(() => { try { setQuieto(window.matchMedia('(prefers-reduced-motion: reduce)').matches) } catch {} }, [])
  useEffect(() => {
    const el = caja.current
    if (!el || typeof IntersectionObserver === 'undefined') { setVisible(true); return }
    const o = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.3 })
    o.observe(el)
    return () => o.disconnect()
  }, [])
  useEffect(() => {
    if (!visible || quieto) return
    const id = setInterval(() => setT(x => (x + 1) % DURACION), 1000)
    return () => clearInterval(id)
  }, [visible, quieto])

  const escena = quieto ? 0 : escenaEn(t)
  // los números de las estadísticas "suben" cuando llega esa escena
  useEffect(() => {
    if (escena !== 2) { setConteo(0); return }
    let r = 0; const ini = performance.now()
    const paso = (ahora: number) => { const p = Math.min(1, (ahora - ini) / 1300); setConteo(1 - Math.pow(1 - p, 3)); if (p < 1) r = requestAnimationFrame(paso) }
    r = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(r)
  }, [escena])

  const [plantilla, modo] = PLANTILLAS_DEMO[quieto ? 0 : plantillaEn(t)]
  const tm = temaPublico(plantilla, modo)
  const cam = CAMARAS[escena]
  const card = alfa(tm.superficie, tm.dark ? 0.72 : 0.8)
  const primary = tm.label
  const n = (x: number) => Math.round(x * conteo).toLocaleString('es-AR')

  const links = [
    { Icon: MessageCircle, tipo: 'whatsapp', titulo: 'Reservá tu lectura', num: 'I' },
    { Icon: ShoppingBag, tipo: 'tienda', titulo: 'Mi mazo y mis cursos', num: 'II' },
    { Icon: Camera, tipo: 'instagram', titulo: 'Seguime en Instagram', num: 'III' },
  ]

  return (
    <div className="vl" ref={caja}>
      <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${tm.googleFonts}&display=swap`} />
      <style>{ESTILOS}</style>

      <div className="vl-tel" role="img" aria-label="Pantalla de ejemplo de Luma Links: página con foto en arco, estadísticas y plantillas">
        <div className="vl-isla" aria-hidden="true" />
        <div className="vl-pantalla" style={{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.k})`, background: tm.bg, color: tm.cream }}>
          {/* 1 · la página pública */}
          <div className="vl-capa" style={{ opacity: escena === 2 ? 0 : 1 }}>
            <div className="vl-fondo" style={{ backgroundImage: `url('${tm.patronFondo}')`, opacity: tm.dark ? 0.22 : 0.14 }} />
            <div className="vl-contenido">
              <div className="vl-carta-wrap">
                <div className="vl-marco">
                  <div className="vl-carta" style={{ border: `2px solid ${primary}`, background: tm.foto, boxShadow: `0 0 34px 4px ${alfa(tm.acento, 0.5)}` }}>
                    <svg viewBox="0 0 100 130" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                      <defs><linearGradient id="vlfondo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#E8C9B0" /><stop offset="1" stopColor="#B98A78" /></linearGradient></defs>
                      <rect width="100" height="130" fill="url(#vlfondo)" />
                      <path d="M12 130c2-26 16-38 38-38s36 12 38 38z" fill="#3B2B4A" />
                      <rect x="42" y="74" width="16" height="22" rx="7" fill="#E9B79A" />
                      <ellipse cx="50" cy="56" rx="19" ry="23" fill="#F0C3A5" />
                      <path d="M28 58c-4-26 10-40 24-40 17 0 26 14 20 40-2-12-8-20-22-22-11 2-18 8-22 22z" fill="#2B1B2E" />
                    </svg>
                  </div>
                  <div className="vl-marco-linea" style={{ background: primary }} aria-hidden="true" />
                </div>
              </div>
              <div className="vl-nombre" style={{ fontFamily: "'Cormorant Garamond',serif" }}>Lucía Estrella</div>
              <div className="vl-profesion" style={{ color: primary }}>Tarotista</div>
              <p className="vl-bio" style={{ color: tm.textDim }}>Lecturas de tarot para decidir con calma y volver a confiar en vos.</p>
              <div className="vl-links">
                {links.map(l => (
                  <div key={l.tipo} className="vl-link" style={{ background: card, border: `1px solid ${tm.border}` }}>
                    <div className="vl-link-num" style={{ color: primary }}>✦ {l.num} ✦</div>
                    <div className="vl-link-icon" style={{ border: `1px solid ${primary}66`, boxShadow: `0 0 16px ${primary}33` }}><l.Icon size={20} color={primary} /></div>
                    <div>
                      <div className="vl-link-tipo" style={{ color: tm.textDim }}>{l.tipo}</div>
                      <div className="vl-link-titulo" style={{ color: tm.cream, fontFamily: "'Cormorant Garamond',serif" }}>{l.titulo}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 2 · las estadísticas del panel */}
          <div className="vl-capa vl-est" style={{ opacity: escena === 2 ? 1 : 0, background: '#F5EEE4', color: '#27344A' }}>
            <div className="vl-est-cab"><b>Cómo le va a tu página</b><span><i className="on">7 días</i><i>30 días</i></span></div>
            <div className="vl-est-grilla">
              <div className="vl-w" style={{ background: '#EBD3D2' }}><small>VISITAS · 30 DÍAS</small><strong>{n(128)}</strong><em>personas entraron a tu página</em></div>
              <div className="vl-w" style={{ background: '#CBD3E6' }}><small>CLICS EN TUS LINKS</small><strong>{n(46)}</strong><em>El más tocado: Reservá tu lectura</em></div>
              <div className="vl-w" style={{ background: '#DCD3E6' }}><small>TU MEJOR DÍA</small><strong className="dia">viernes</strong><em>Buen día para publicar</em></div>
              <div className="vl-w" style={{ background: '#FFFCF7', border: '1px solid #E6DCCE' }}>
                <small>DE DÓNDE VIENEN</small>
                {[['Instagram', 72], ['TikTok', 18], ['Directo', 10]].map(([o, p]) => (
                  <div key={o} className="vl-orig"><span>{o}</span><s><u style={{ width: `${Number(p) * conteo}%` }} /></s><b>{Math.round(Number(p) * conteo)}%</b></div>
                ))}
              </div>
            </div>
            <div className="vl-lista">
              <b>Lo que más tocan</b>
              {[['Reservá tu lectura', 21], ['Mi mazo y mis cursos', 14], ['Seguime en Instagram', 11]].map(([tt, c]) => (
                <div key={tt} className="vl-fila"><div><span>{tt}</span><b>{Math.round(Number(c) * conteo)}</b></div><s><u style={{ width: `${(Number(c) / 21) * 100 * conteo}%` }} /></s></div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="vl-pie">
        {escena === 3 && <div className="vl-paleta" aria-hidden="true">
          {PLANTILLAS_DEMO.map(([p, m], i) => { const c = temaPublico(p, m); return <i key={p} style={{ background: c.bg, boxShadow: i === plantillaEn(t) ? `0 0 0 2px #F0E6D8` : 'none', borderColor: c.acento }} /> })}
        </div>}
        <div className="vl-titulo">{TEXTOS[escena].t}</div>
        <div className="vl-desc">{TEXTOS[escena].d}</div>
        <div className="vl-puntos" aria-hidden="true">{TEXTOS.map((_, i) => <i key={i} className={i === escena ? 'on' : ''} />)}</div>
        <div className="vl-ej">Nombres y números de ejemplo.</div>
      </div>
    </div>
  )
}

const ESTILOS = `
.vl{display:flex;flex-direction:column;align-items:center;gap:14px}
.vl *{box-sizing:border-box;margin:0;padding:0}
.vl-tel{position:relative;width:${FRAME_W + 16}px;height:${FRAME_W * 2 + 16}px;border-radius:40px;padding:8px;background:#0F1522;box-shadow:0 30px 60px rgba(0,0,0,.45),inset 0 0 0 1.5px rgba(240,230,216,.25);overflow:hidden}
.vl-tel::before{content:'';position:absolute;inset:8px;border-radius:32px;overflow:hidden;pointer-events:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.06);z-index:4}
.vl-isla{position:absolute;top:14px;left:50%;width:70px;height:18px;margin-left:-35px;border-radius:99px;background:#0F1522;z-index:5}
.vl-pantalla{position:relative;width:${W}px;height:${H}px;transform-origin:0 0;transition:transform .9s cubic-bezier(.4,0,.2,1),background .6s ease,color .6s ease;overflow:hidden;border-radius:${Math.round(32 / BASE)}px;will-change:transform}
.vl-capa{position:absolute;inset:0;transition:opacity .6s ease}
.vl-fondo{position:absolute;inset:0;background-size:cover;background-position:center;transition:opacity .6s}
.vl-contenido{position:relative;display:flex;flex-direction:column;align-items:center;padding:40px 20px 40px;min-height:900px}
.vl-carta-wrap{width:250px;margin-bottom:14px}
.vl-marco{position:relative;width:100%;aspect-ratio:1080/1608}
.vl-carta{position:absolute;left:6.1%;width:87.8%;top:10.6%;height:78.1%;overflow:hidden;border-radius:50% 50% 0 0 / 37.7% 37.7% 0 0;transition:border-color .6s,box-shadow .6s}
.vl-marco-linea{position:absolute;inset:0;z-index:2;pointer-events:none;-webkit-mask:url('/landing/tarotista.png') center / 100% 119.4% no-repeat;mask:url('/landing/tarotista.png') center / 100% 119.4% no-repeat;transition:background .6s}
.vl-nombre{font-size:32px;font-weight:600;text-align:center;margin-bottom:2px}
.vl-profesion{font-size:12px;letter-spacing:2px;text-transform:uppercase;margin-bottom:10px;transition:color .6s}
.vl-bio{font-size:14px;text-align:center;line-height:1.6;max-width:320px;margin-bottom:24px}
.vl-links{display:flex;flex-direction:column;gap:20px;width:100%}
.vl-link{position:relative;display:flex;align-items:center;gap:16px;border-radius:20px 20px 56px 56px;padding:24px 18px 20px;min-height:88px;box-shadow:0 14px 34px rgba(0,0,0,.18);transition:background .6s,border-color .6s}
.vl-link-num{position:absolute;top:10px;left:50%;transform:translateX(-50%);font-family:'Cormorant Garamond',serif;font-size:10px;letter-spacing:3px;opacity:.75}
.vl-link-icon{width:46px;height:46px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center}
.vl-link-tipo{font-size:9px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin-bottom:3px}
.vl-link-titulo{font-size:19px;font-weight:600}
.vl-est{padding:44px 18px 0;font-family:'Inter',sans-serif}
.vl-est-cab{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}
.vl-est-cab b{font:800 18px 'Inter',sans-serif}
.vl-est-cab span{display:flex;background:#fff;border-radius:99px;padding:3px;border:1px solid #E6DCCE}
.vl-est-cab i{font:700 11px 'Inter',sans-serif;font-style:normal;padding:5px 10px;border-radius:99px;color:#6E7388}
.vl-est-cab i.on{background:#27344A;color:#F0E6D8}
.vl-est-grilla{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.vl-w{border-radius:20px;padding:14px;display:flex;flex-direction:column;gap:4px;min-height:132px}
.vl-w small{font:800 9.5px 'Inter',sans-serif;letter-spacing:1.2px;color:#4C5580}
.vl-w strong{font:800 34px 'Inter',sans-serif;line-height:1;margin-top:4px;font-variant-numeric:tabular-nums}
.vl-w strong.dia{font-size:24px;margin-top:10px}
.vl-w em{font:500 11.5px 'Inter',sans-serif;font-style:normal;color:#4C5580;line-height:1.3}
.vl-orig{display:grid;grid-template-columns:54px 1fr 28px;align-items:center;gap:6px;font:600 10.5px 'Inter',sans-serif;margin-top:6px}
.vl-orig s,.vl-fila s{display:block;height:6px;border-radius:99px;background:#E6DCCE;overflow:hidden;text-decoration:none}
.vl-orig u,.vl-fila u{display:block;height:100%;border-radius:99px;background:#626B91;text-decoration:none}
.vl-orig b{text-align:right;font-weight:800}
.vl-lista{margin-top:12px;background:#FFFCF7;border:1px solid #E6DCCE;border-radius:20px;padding:14px;display:flex;flex-direction:column;gap:10px}
.vl-lista>b{font:800 14px 'Inter',sans-serif}
.vl-fila>div{display:flex;justify-content:space-between;font:600 12px 'Inter',sans-serif;margin-bottom:4px}
.vl-pie{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;min-height:132px}
.vl-titulo{font:800 17px 'Inter',sans-serif;color:#F0E6D8}
.vl-desc{font:500 14px 'Inter',sans-serif;color:#D9D1E4;max-width:300px;line-height:1.4}
.vl-puntos{display:flex;gap:6px;margin-top:4px}
.vl-puntos i{width:7px;height:7px;border-radius:50%;background:rgba(240,230,216,.25);transition:background .3s,width .3s}
.vl-puntos i.on{background:#D6A6A5;width:20px;border-radius:99px}
.vl-paleta{display:flex;gap:8px}
.vl-paleta i{width:20px;height:20px;border-radius:50%;border:2px solid transparent}
.vl-ej{font:500 11.5px 'Inter',sans-serif;color:#A99BB8}
@media (prefers-reduced-motion:reduce){.vl-pantalla,.vl-capa{transition:none}}
`
