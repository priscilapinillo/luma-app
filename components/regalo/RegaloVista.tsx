'use client'
// Página del regalo (/regalo/[clave]) con la plantilla de la terapeuta + marco de arco + personalidad Luma.
//
// QUÉ HACE, PASO A PASO
// 1. Portada: fondo de la plantilla, arco con la foto de la terapeuta, "Un regalo para vos" y un sobre cerrado
//    con el nombre de quien recibe. Al tocar «Abrir tu cartita» el sobre se abre y sale la cartita (mensaje + firma).
// 2. Al bajar: «Elegí una carta». Tres cartas boca abajo se reparten. Al elegir una se da vuelta y muestra su mensaje;
//    las otras dos se van. La elección se guarda (al recargar sigue la misma).
// 3. Al bajar: el regalo (un ticket): qué regala, con quién, el código, hasta cuándo vale y los botones
//    Reservar con mi regalo · Copiar código · Guardar como imagen · Escribirle por WhatsApp.
// 4. Pie: «Con cariño, <de>» y Luma.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// 1. Doble toque en una carta → la elección se bloquea al primer toque (ya no se puede cambiar).
// 2. Spam en Copiar / Guardar imagen → Guardar queda deshabilitado mientras arma la imagen; Copiar es instantáneo.
// 3. Carga → la página llega armada del servidor (no hay "cargando"); las imágenes tienen color de fondo debajo.
// 4. Falla copiar (permiso o navegador viejo) → se selecciona el código y se avisa "copialo a mano".
// 5. Falla armar o bajar la imagen → aviso con salida (sacarle captura); en celular usa compartir si existe.
// 6. Sin internet al tocar Reservar → es un link común: el navegador muestra su aviso; el regalo no se gasta.
// 7. Regalo usado / vencido / archivado → no se muestra el código ni Reservar; se ofrece escribirle a la terapeuta.
// 8. Nombres o mensajes larguísimos o sin espacios → overflow-wrap:anywhere y tamaños que se achican (clamp).
// 9. Nombres vacíos → textos sin nombre ("Para vos"), nunca "undefined".
// 10. Plantilla clara u oscura, cualquiera → todos los colores salen del tema de la terapeuta (mismos contrastes
//     que su página); las cartas y el ticket tienen fondo propio para que el texto siempre se lea.
// 11. Pantalla chica, enorme, girada o barra del celular que cambia el alto → dvh, grid que se apila, tamaños clamp.
// 12. Sin foto → la inicial dentro del arco. Foto que no carga → se oculta y queda el degradé.
// 13. Fuente que no carga (Avigea, Caveat) → cae a Cormorant / cursiva del sistema sin romper el diseño.
// 14. Recargar o volver atrás → la carta elegida y el sobre abierto se recuerdan (localStorage, por regalo).
// 15. Dos pestañas → cada una lee lo guardado al abrir; elegir en una no rompe la otra.
// 16. Accesibilidad → botones reales, aria-pressed en las cartas, foco visible, lector de pantalla lee el mensaje de
//     la carta, áreas de 44 px; "reducir movimiento" → sin giros, sin flotar, sin parallax (aparece todo directo).
// 17. Vence mientras la mira → al tocar Reservar, la página de reservas vuelve a revisar el cupón en el servidor.
// 18. Navegador sin IntersectionObserver → todo se muestra de entrada.
// 19. localStorage bloqueado (modo privado) → funciona igual, solo no recuerda.
import { useCallback, useEffect, useRef, useState } from 'react'
import FondoPortada from '@/components/publica/FondoPortada'
import { toast } from '@/components/ToastProvider'
import { temaPagina, alfa, mezclar, degradePie, degradeLateral } from '@/lib/plantillas'
import { fechaLarga, linkReserva, mensajeParaTerapeuta, NOMBRE_ESTADO } from '@/lib/regalos'
import type { VistaRegalo } from '@/lib/regalosServidor'

const AVIGEA = "'Avigea','Cormorant Garamond',serif"
const MANO = "'Caveat','Cormorant Garamond',cursive"
const DESTELLOS = [
  { top: '12%', left: '8%', s: 16, d: '0s', c: '✦' }, { top: '22%', left: '88%', s: 12, d: '1.2s', c: '✧' },
  { top: '64%', left: '6%', s: 10, d: '.6s', c: '✧' }, { top: '78%', left: '92%', s: 15, d: '2s', c: '✦' },
  { top: '40%', left: '50%', s: 9, d: '1.6s', c: '·' }, { top: '8%', left: '60%', s: 11, d: '.3s', c: '✧' },
]

function leer(k: string) { try { return localStorage.getItem(k) } catch { return null } }
function guardar(k: string, v: string) { try { localStorage.setItem(k, v) } catch {} }

// Dorso de carta (luna creciente, arco y estrellas: el sello de Luma). Usa el par fondo/texto de la franja final
// de la plantilla, que siempre tiene buen contraste (claro sobre oscuro o al revés), más un brillo del acento.
function Dorso({ n, tinta, fondo, brillo }: { n: number; tinta: string; fondo: string; brillo: string }) {
  const m = `rg-luna-${n}`, g = `rg-brillo-${n}`
  const estrella = (x: number, y: number, r: number) => `M${x} ${y - r * 2} L${x + r * .45} ${y - r * .45} L${x + r * 2} ${y} L${x + r * .45} ${y + r * .45} L${x} ${y + r * 2} L${x - r * .45} ${y + r * .45} L${x - r * 2} ${y} L${x - r * .45} ${y - r * .45} Z`
  return (
    <svg viewBox="0 0 200 300" width="100%" height="100%" aria-hidden="true" style={{ display: 'block' }}>
      <defs>
        <radialGradient id={g} cx="50%" cy="48%" r="62%">
          <stop offset="0%" stopColor={brillo} stopOpacity=".38" />
          <stop offset="100%" stopColor={brillo} stopOpacity="0" />
        </radialGradient>
        <mask id={m}><rect width="200" height="300" fill="#000" /><circle cx="100" cy="150" r="25" fill="#fff" /><circle cx="111" cy="142" r="22" fill="#000" /></mask>
      </defs>
      <rect width="200" height="300" rx="16" fill={fondo} />
      <rect width="200" height="300" rx="16" fill={`url(#${g})`} />
      <rect x="9" y="9" width="182" height="282" rx="11" fill="none" stroke={tinta} strokeWidth="1.6" opacity=".9" />
      <rect x="15" y="15" width="170" height="270" rx="8" fill="none" stroke={tinta} strokeWidth=".7" opacity=".5" />
      <path d="M50 236 V128 a50 50 0 0 1 100 0 V236" fill="none" stroke={tinta} strokeWidth="1.4" opacity=".85" />
      <path d="M58 236 V130 a42 42 0 0 1 84 0 V236" fill="none" stroke={tinta} strokeWidth=".6" opacity=".5" />
      <line x1="44" y1="236" x2="156" y2="236" stroke={tinta} strokeWidth="1.2" opacity=".8" />
      <rect width="200" height="300" fill={tinta} mask={`url(#${m})`} />
      {[[100, 96, 5], [76, 196, 3.5], [126, 200, 3], [100, 218, 2.4], [38, 54, 3.4], [162, 54, 3.4], [38, 252, 3], [162, 252, 3], [140, 118, 2], [64, 122, 2]].map(([x, y, r], i) => (
        <path key={i} d={estrella(x, y, r)} fill={tinta} opacity={i < 4 ? .95 : .7} />
      ))}
      {[[24, 24], [176, 24], [24, 276], [176, 276]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.6" fill={tinta} opacity=".8" />)}
    </svg>
  )
}

export default function RegaloVista({ r }: { r: VistaRegalo }) {
  const t = temaPagina(r.terapeuta.template, r.terapeuta.modo, r.terapeuta.estilo)
  const pd = t.portada
  // Colores del ticket del regalo y del sobre de la cartita. En plantillas oscuras el ticket va en tonos CLAROS (papel crema con un toque del
  // acento), no del color del fondo: así se lee como una tarjeta de verdad. Los adornos usan una versión profunda del
  // acento para que contrasten sobre el papel claro. En plantillas claras queda igual que antes.
  const tk = t.dark
    ? { sup: '#FFFCF7', texto: '#2B2333', suave: '#5F566B', label: mezclar(t.acento, '#1E1428', .45), chip: mezclar(t.acento, '#FFFFFF', .86), chipTxt: '#2B2333', papel: mezclar(t.acento, '#FFF8F0', .9) }
    : { sup: t.superficie, texto: t.cream, suave: t.text, label: t.label, chip: t.chip, chipTxt: t.chipTxt, papel: t.superficie }
  const dibujo = pd?.dibujo ?? t.label
  // mismo cuidado de lectura que la página de reservas: degradé (claras) o velo (oscuras) detrás del texto de la portada
  const velo = pd?.velo && (t.estilo === 'aura' || pd.fondo !== t.bg) ? pd.velo : null
  const kCarta = `regalo-carta-${r.clave}`, kSobre = `regalo-sobre-${r.clave}`
  const [elegida, setElegida] = useState<number | null>(null)
  const [sobreAbierto, setSobreAbierto] = useState(false)
  const [armandoImg, setArmandoImg] = useState(false)
  const [quieto, setQuieto] = useState(false) // prefers-reduced-motion
  const raiz = useRef<HTMLDivElement>(null)
  const estrellas = useRef<HTMLDivElement>(null)
  const regaloRef = useRef<HTMLElement>(null)
  const codigoRef = useRef<HTMLSpanElement>(null)
  // TICKET BRUJIL. QUÉ HACE: marco de aura que gira, sello con texto en círculo, chispas que suben, estrellas en las
  // esquinas que titilan, fases de la luna, el código que aparece letra por letra y un estallido de estrellas al copiar.
  // En compu, el ticket se inclina siguiendo el mouse con un brillo que lo acompaña.
  // FORMAS DE ROMPERSE: · navegador sin @property → el aura queda quieta (se ve igual de linda, sin girar).
  // · copiar 100 veces → cada toque reinicia el mismo estallido (key nueva), no se acumulan nodos; el "¡Copiado!" se
  //   limpia con un solo temporizador. · se desmonta con el temporizador vivo → se limpia. · dedo en el celu → no se inclina
  //   (solo mouse), así no pelea con el scroll. · reducir movimiento → sin giro, sin chispas, sin inclinación y el código
  //   se ve entero de entrada. · código largo → las letras siguen cortando con overflow-wrap. · tema oscuro/claro → todo
  //   sale de los colores de la plantilla (acento y label). · lector de pantalla → los adornos son aria-hidden y el código
  //   se lee por su aria-label, no letra por letra.
  const auraRef = useRef<HTMLDivElement>(null)
  const [chispazo, setChispazo] = useState(0)
  const [copiado, setCopiado] = useState(false)
  const copiadoT = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (copiadoT.current) clearTimeout(copiadoT.current) }, [])
  function inclinar(e: React.PointerEvent<HTMLDivElement>) {
    if (quieto || e.pointerType !== 'mouse' || !auraRef.current) return
    const b = auraRef.current.getBoundingClientRect()
    const x = Math.min(1, Math.max(0, (e.clientX - b.left) / (b.width || 1))), y = Math.min(1, Math.max(0, (e.clientY - b.top) / (b.height || 1)))
    const st = auraRef.current.style
    st.setProperty('--ry', `${((x - .5) * 10).toFixed(2)}deg`); st.setProperty('--rx', `${((.5 - y) * 8).toFixed(2)}deg`)
    st.setProperty('--bx', `${(x * 100).toFixed(1)}%`); st.setProperty('--by', `${(y * 100).toFixed(1)}%`); st.setProperty('--bo', '1')
  }
  function soltar() {
    const st = auraRef.current?.style; if (!st) return
    st.setProperty('--rx', '0deg'); st.setProperty('--ry', '0deg'); st.setProperty('--bo', '0')
  }

  // lo recordado (carta elegida y sobre) + reducir movimiento
  useEffect(() => {
    const c = Number(leer(kCarta)); if (c >= 0 && c <= 2 && leer(kCarta) !== null) setElegida(c)
    if (leer(kSobre) === '1') setSobreAbierto(true)
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    setQuieto(!!mq?.matches)
    const cambio = () => setQuieto(!!mq?.matches)
    mq?.addEventListener?.('change', cambio)
    return () => mq?.removeEventListener?.('change', cambio)
  }, [kCarta, kSobre])

  // aparecer al bajar (IntersectionObserver). Sin soporte → todo visible.
  useEffect(() => {
    const els = raiz.current?.querySelectorAll('.rg-aparece') || []
    if (!('IntersectionObserver' in window) || quieto) { els.forEach(e => e.classList.add('visto')); return }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visto'); io.unobserve(e.target) } }), { threshold: 0.18 })
    els.forEach(e => io.observe(e))
    return () => io.disconnect()
  }, [quieto, elegida])

  // parallax suave de las estrellas y barra de avance (un solo listener, con requestAnimationFrame)
  useEffect(() => {
    if (quieto) return
    let pedido = 0
    const mover = () => {
      pedido = 0
      const y = window.scrollY
      if (estrellas.current) estrellas.current.style.transform = `translate3d(0, ${y * -0.12}px, 0)`
      const total = document.documentElement.scrollHeight - window.innerHeight
      raiz.current?.style.setProperty('--avance', String(total > 0 ? Math.min(1, y / total) : 0))
    }
    const alScroll = () => { if (!pedido) pedido = requestAnimationFrame(mover) }
    window.addEventListener('scroll', alScroll, { passive: true })
    mover()
    return () => { window.removeEventListener('scroll', alScroll); if (pedido) cancelAnimationFrame(pedido) }
  }, [quieto])

  function abrirSobre() {
    if (sobreAbierto) return
    setSobreAbierto(true); guardar(kSobre, '1')
  }

  function elegir(i: number) {
    if (elegida !== null) return // una sola vez: el destino no se cambia
    setElegida(i); guardar(kCarta, String(i))
    // después del giro, invita a bajar al regalo
    setTimeout(() => regaloRef.current?.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' }), quieto ? 300 : 1900)
  }

  async function copiar() {
    if (!r.codigo) return
    try {
      await navigator.clipboard.writeText(r.codigo)
      setChispazo(n => n + 1); setCopiado(true)
      if (copiadoT.current) clearTimeout(copiadoT.current)
      copiadoT.current = setTimeout(() => setCopiado(false), 1800)
      toast('Código copiado')
    } catch {
      const sel = window.getSelection(); const rango = document.createRange()
      if (codigoRef.current && sel) { rango.selectNodeContents(codigoRef.current); sel.removeAllRanges(); sel.addRange(rango) }
      toast('No se pudo copiar solo: copialo a mano', 'error')
    }
  }

  const guardarImagen = useCallback(async () => {
    if (armandoImg) return
    setArmandoImg(true)
    try {
      const blob = await dibujarImagen(r, t)
      const archivo = new File([blob], `regalo-${(r.para || 'para-vos').toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.png`, { type: 'image/png' })
      const nav: any = navigator
      if (nav.canShare?.({ files: [archivo] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
        try { await nav.share({ files: [archivo], title: r.titulo }); return } catch (e: any) { if (e?.name === 'AbortError') return }
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = archivo.name; document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
      toast('Imagen guardada')
    } catch (e) {
      console.error('regalo imagen:', e)
      toast('No pudimos armar la imagen. Probá sacarle una captura a tu regalo.', 'error')
    } finally { setArmandoImg(false) }
  }, [armandoImg, r, t])

  const usable = r.estado === 'disponible' || r.estado === 'reservado'
  const hrefReserva = usable && r.codigo && r.reservable ? linkReserva(r.terapeuta.slug, r.codigo, r.servicio?.id) : ''
  const hrefWa = r.terapeuta.whatsapp
    ? `https://wa.me/${r.terapeuta.whatsapp}?text=${encodeURIComponent(usable && r.codigo ? mensajeParaTerapeuta(r.terapeuta.nombre, r.codigo, r.que) : `¡Hola${r.terapeuta.nombre ? ` ${r.terapeuta.nombre.split(' ')[0]}` : ''}! Te escribo por el regalo que recibí.`)}`
    : ''
  const inicial = (r.terapeuta.nombre || '✦').charAt(0).toUpperCase()
  const oscuro = t.final // banda de las cartas: el color más profundo de la plantilla

  return (
    <div ref={raiz} className="rg" style={{ ['--avance' as any]: 0 }}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat:wght@500;600&display=swap" />
      <style>{`
        @font-face{font-family:'Avigea';src:url('/fonts/Avigea.ttf') format('truetype');font-display:swap}
        .rg{--fondo:${t.bg};--sup:${t.superficie};--texto:${t.cream};--suave:${t.text};--label:${t.label};--acento:${t.acento};--sobre:${t.sobreAcento};
          --chip:${t.chip};--dibujo:${dibujo};--oscuro:${oscuro};--oscuro-txt:${t.finalTxt};--oscuro-suave:${t.finalSuave};
          background:var(--fondo);color:var(--texto);font-family:'Inter',sans-serif;min-height:100vh;min-height:100dvh;overflow-x:hidden}
        .rg *{box-sizing:border-box}
        .rg-barra{position:fixed;top:0;left:0;height:3px;width:100%;transform-origin:left;transform:scaleX(var(--avance));background:var(--acento);z-index:50;pointer-events:none}
        .rg-aparece{opacity:0;transform:translateY(28px);transition:opacity .9s ease,transform .9s cubic-bezier(.2,.8,.2,1)}
        .rg-aparece.visto{opacity:1;transform:none}
        /* ── portada ── */
        .rg-hero{position:relative;isolation:isolate;min-height:100vh;min-height:100dvh;display:grid;grid-template-columns:1fr;align-items:center;justify-items:center;gap:20px;padding:56px 20px 90px;background:${pd?.fondo ?? t.bg};overflow:hidden}
        .rg-destello{position:absolute;color:var(--dibujo);opacity:.8;animation:rgTitila 3.4s ease-in-out infinite;pointer-events:none;z-index:0}
        @keyframes rgTitila{0%,100%{opacity:.25;transform:scale(.85)}50%{opacity:.95;transform:scale(1.1)}}
        .rg-arco{position:relative;width:min(64vw,250px);aspect-ratio:1080/1608;z-index:1;animation:rgFlota 7s ease-in-out infinite}
        @keyframes rgFlota{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
        .rg-arco-foto{position:absolute;left:6.1%;width:87.8%;top:10.6%;height:78.1%;border-radius:50% 50% 0 0 / 37.7% 37.7% 0 0;overflow:hidden;background:${t.foto};border:2px solid var(--dibujo);box-shadow:0 0 34px 4px ${alfa(t.acento, .5)},0 0 70px 10px ${alfa(t.acento, .22)};display:flex;align-items:center;justify-content:center}
        .rg-arco-foto img{width:100%;height:100%;object-fit:cover;display:block}
        .rg-arco-inicial{font-family:${AVIGEA};font-size:72px;color:${t.fotoTxt}}
        .rg-arco-linea{position:absolute;inset:0;z-index:2;pointer-events:none;background:var(--dibujo);-webkit-mask:url('/landing/tarotista.png') center / 100% 119.4% no-repeat;mask:url('/landing/tarotista.png') center / 100% 119.4% no-repeat}
        .rg-hero-txt::before{content:'';position:absolute;z-index:-1;pointer-events:none;${pd?.pie ? `left:-100vw;right:-100vw;top:-150px;bottom:-1200px;background:${degradePie(pd.pie)}` : velo ? `left:-30%;right:-30%;top:-22%;bottom:-22%;background:radial-gradient(closest-side,${alfa(velo.color, velo.fuerza + 0.1)} 0%,${alfa(velo.color, velo.fuerza)} 62%,${alfa(velo.color, 0)} 100%)` : 'display:none'}}
        .rg-hero-txt{position:relative;max-width:520px;width:100%;text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px;color:${pd?.nombre ?? t.cream}}
        .rg-firma-terapeuta{font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${pd?.especialidad ?? t.label};overflow-wrap:anywhere}
        .rg-titulo{font-family:${AVIGEA};font-weight:400;font-size:clamp(40px,10vw,76px);line-height:.98;margin:0;overflow-wrap:anywhere;text-wrap:balance}
        .rg-para{font-family:'Cormorant Garamond',serif;font-style:italic;font-size:clamp(20px,4.6vw,26px);color:${pd?.bio ?? t.text};margin:0;overflow-wrap:anywhere}
        /* sobre */
        .rg-sobre{--sup:${tk.sup};--chip:${mezclar(tk.chip, tk.label, .12)};--texto:${tk.texto};position:relative;width:min(100%,360px);margin-top:10px;perspective:900px;transition:margin-top .7s cubic-bezier(.3,.7,.2,1)}
        .rg-sobre.abierto{margin-top:100px}
        .rg-sobre-cuerpo{position:relative;height:150px;border-radius:14px;background:linear-gradient(175deg,${tk.sup},${tk.papel});box-shadow:0 18px 40px rgba(0,0,0,.22);overflow:visible}
        .rg-sobre-solapa{position:absolute;left:0;right:0;top:0;height:92px;transform-origin:top;transition:transform .7s cubic-bezier(.3,.7,.2,1) .05s;z-index:3;filter:drop-shadow(0 4px 6px rgba(0,0,0,.12))}
        .rg-sobre-solapa::before{content:'';position:absolute;inset:0;background:var(--chip);clip-path:polygon(0 0,100% 0,50% 100%);border-radius:14px 14px 0 0}
        .rg-sobre-sello{position:absolute;left:50%;top:70px;transform:translate(-50%,-50%);width:46px;height:46px;border-radius:50%;background:var(--acento);color:var(--sobre);display:flex;align-items:center;justify-content:center;font-size:20px;z-index:4;box-shadow:0 4px 10px rgba(0,0,0,.25);transition:opacity .3s}
        .rg-sobre-para{position:absolute;left:0;right:0;bottom:16px;text-align:center;font-family:${MANO};font-size:26px;color:var(--texto);z-index:2;padding:0 16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .rg-carta{position:relative;z-index:1;margin:0 auto;width:92%;background:#FFFCF6;color:#3A2E2A;border-radius:12px;padding:22px 22px 18px;box-shadow:0 14px 30px rgba(0,0,0,.18);text-align:center;transition:transform .9s cubic-bezier(.2,.8,.2,1) .35s,opacity .5s .35s;transform:translateY(40px);opacity:0;position:absolute;left:4%;top:20px;visibility:hidden;pointer-events:none}
        .rg-sobre.abierto .rg-sobre-solapa{transform:rotateX(180deg);z-index:0}
        .rg-sobre.abierto .rg-sobre-sello{opacity:0}
        .rg-sobre.abierto .rg-carta{transform:translateY(-96px);opacity:1;position:relative;left:auto;top:auto;visibility:visible;pointer-events:auto;margin-bottom:-80px}
        .rg-carta p{font-family:'Cormorant Garamond',serif;font-style:italic;font-size:19px;line-height:1.45;margin:0 0 10px;white-space:pre-line;overflow-wrap:anywhere}
        .rg-carta-firma{font-family:${MANO};font-size:26px;color:${tk.label};overflow-wrap:anywhere}
        .rg-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 22px;border-radius:999px;border:none;font-family:inherit;font-size:15px;font-weight:700;cursor:pointer;text-decoration:none;transition:transform .15s,box-shadow .2s,opacity .2s}
        .rg-btn:focus-visible,.rg-elegir:focus-visible{outline:3px solid var(--acento);outline-offset:3px}
        .rg-btn:active{transform:scale(.97)}
        .rg-btn[disabled]{opacity:.6;cursor:default}
        .rg-btn-pri{background:${pd?.boton ?? t.acento};color:${pd?.botonTxt ?? t.sobreAcento};box-shadow:0 10px 24px ${alfa(t.acento, .35)}}
        .rg-btn-sec{background:transparent;color:inherit;border:1.5px solid currentColor}
        .rg-bajar{position:absolute;bottom:22px;left:50%;transform:translateX(-50%);z-index:2;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:${alfa(pd?.nombre ?? t.cream, .7)};text-decoration:none;animation:rgBaja 2.2s ease-in-out infinite}
        @keyframes rgBaja{0%,100%{transform:translate(-50%,0)}50%{transform:translate(-50%,7px)}}
        @media(min-width:900px){.rg-hero{grid-template-columns:auto 1fr;padding:60px 8vw;gap:6vw}.rg-hero-txt{text-align:left;align-items:flex-start}.rg-arco{width:min(28vw,330px)}.rg-sobre{margin-left:0}
          ${pd?.pie ? `.rg-hero-txt::before{top:-100vh;bottom:-100vh;left:-500px;right:-100vw;background:${degradeLateral(pd.pie)}}.rg-titulo,.rg-para,.rg-firma-terapeuta{text-shadow:0 0 3px ${alfa(pd.pie.color, .45)},0 0 18px ${alfa(pd.pie.color, .6)}}` : ''}}
        /* ── cartas ── */
        .rg-cartas{position:relative;isolation:isolate;background:radial-gradient(ellipse at 50% 30%,${alfa(t.acento, .28)},transparent 60%),var(--oscuro);color:var(--oscuro-txt);padding:90px 20px 110px;text-align:center;overflow:hidden}
        .rg-estrellas{position:absolute;inset:-40% 0 -40% 0;z-index:-1;pointer-events:none;background-image:radial-gradient(1.4px 1.4px at 12% 18%,var(--oscuro-txt),transparent),radial-gradient(1px 1px at 72% 12%,var(--oscuro-txt),transparent),radial-gradient(1.2px 1.2px at 38% 64%,var(--oscuro-txt),transparent),radial-gradient(1px 1px at 86% 52%,var(--oscuro-txt),transparent),radial-gradient(1.6px 1.6px at 58% 86%,var(--oscuro-txt),transparent),radial-gradient(1px 1px at 22% 82%,var(--oscuro-txt),transparent);background-size:340px 340px;opacity:.55}
        .rg-h2{font-family:${AVIGEA};font-weight:400;font-size:clamp(34px,8vw,56px);margin:0 0 8px;line-height:1.05}
        .rg-sub{font-family:'Cormorant Garamond',serif;font-style:italic;font-size:19px;color:var(--oscuro-suave);margin:0 0 44px}
        .rg-mesa{display:flex;justify-content:center;align-items:center;gap:clamp(10px,3vw,28px);perspective:1200px;min-height:clamp(250px,60vw,330px)}
        .rg-elegir{position:relative;width:clamp(92px,26vw,180px);aspect-ratio:2/3;border:none;padding:0;background:none;cursor:pointer;border-radius:16px;transform-style:preserve-3d;transition:transform 1.1s cubic-bezier(.25,.8,.25,1),width 1.1s cubic-bezier(.25,.8,.25,1),opacity .6s,filter .3s;-webkit-tap-highlight-color:transparent}
        .rg-elegir .cara{position:absolute;inset:0;border-radius:16px;backface-visibility:hidden;-webkit-backface-visibility:hidden;box-shadow:0 18px 36px rgba(0,0,0,.35);overflow:hidden}
        .rg-elegir .frente{transform:rotateY(180deg);background:#FFFCF6;color:#3A2E2A;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:8%;padding:16% 13%;container-type:size;border:1.5px solid ${alfa(t.label, .5)}}
        .rg-elegir .frente::before{content:'';position:absolute;inset:7px;border:1px solid ${alfa(t.label, .45)};border-radius:11px;pointer-events:none}
        .rg-frente-deco{font-size:clamp(16px,13cqw,26px);line-height:1;flex-shrink:0;color:${t.label}}
        .rg-frente-txt{font-family:'Cormorant Garamond',serif;font-style:italic;font-size:clamp(12px,11.5cqw,23px);line-height:1.3;overflow-wrap:anywhere;text-wrap:balance;text-align:center}
        .rg-mesa .rg-elegir.rg-aparece{transform:translateY(60px) rotate(var(--giro));opacity:0}
        .rg-mesa .rg-elegir.rg-aparece.visto{transform:rotate(var(--giro));opacity:1;transition-delay:var(--demora)}
        .rg-mesa.sin-elegir .rg-elegir.visto{animation:rgFlotaCarta 5s ease-in-out infinite;animation-delay:var(--demora)}
        @keyframes rgFlotaCarta{0%,100%{translate:0 0}50%{translate:0 -10px}}
        .rg-mesa.sin-elegir .rg-elegir:hover,.rg-mesa.sin-elegir .rg-elegir:focus-visible{filter:drop-shadow(0 0 18px ${alfa(t.acento, .7)})}
        .rg-mesa.con-elegida .rg-elegir.otra{opacity:0;transform:translateY(40px) scale(.85) rotate(var(--giro));pointer-events:none}
        .rg-mesa.con-elegida .rg-elegir.esta{transform:rotateY(180deg);width:clamp(200px,60vw,290px);z-index:2;animation:none}
        .rg-mesa.con-elegida{gap:0}
        .rg-mesa.con-elegida .rg-elegir.otra{width:0;margin:0}
        .rg-luz{position:absolute;left:50%;top:50%;width:420px;height:420px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(${alfa(t.acento, .45)},transparent 65%);opacity:0;transition:opacity 1.2s .6s;pointer-events:none;z-index:-1}
        .rg-mesa.con-elegida ~ .rg-luz,.rg-cartas.con-elegida .rg-luz{opacity:1}
        .rg-tras{margin-top:70px;font-size:14px;color:var(--oscuro-suave);min-height:20px}
        /* ── regalo ── */
        .rg-regalo{position:relative;padding:90px 20px 70px;background:var(--fondo);scroll-margin-top:0}
        .rg-ticket{--sup:${tk.sup};--texto:${tk.texto};--suave:${tk.suave};--label:${tk.label};--chip:${tk.chip};position:relative;max-width:460px;margin:0 auto;background:linear-gradient(170deg,${tk.sup},${tk.papel});border-radius:22px;box-shadow:0 26px 60px rgba(0,0,0,.18);overflow:hidden;color:var(--texto)}
        .rg-ticket-arriba{position:relative;padding:30px 26px 24px;text-align:center;background:linear-gradient(160deg,${alfa(t.acento, .16)},transparent 70%)}
        .rg-ticket-arriba::after{content:'';position:absolute;top:0;left:-60%;width:40%;height:100%;background:linear-gradient(100deg,transparent,${alfa('#FFFFFF', .45)},transparent);transform:skewX(-18deg)}
        .rg-aura.visto .rg-ticket-arriba::after{animation:rgBrillo 1.6s .6s ease-out 1 forwards}
        @keyframes rgBrillo{to{left:130%}}
        .rg-lazo{width:56px;height:56px;margin:0 auto 12px;border-radius:50%;background:var(--acento);color:var(--sobre);display:flex;align-items:center;justify-content:center;font-size:24px;box-shadow:0 8px 18px ${alfa(t.acento, .35)}}
        .rg-etq{font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--label)}
        .rg-que{font-family:${AVIGEA};font-weight:400;font-size:clamp(28px,7.6vw,40px);line-height:1.08;margin:10px 0 6px;overflow-wrap:anywhere;text-wrap:balance}
        .rg-con{font-size:14px;color:var(--suave);overflow-wrap:anywhere}
        .rg-corte{position:relative;height:0;border-top:2px dashed ${alfa(tk.texto, .2)};margin:0 22px}
        .rg-corte::before,.rg-corte::after{content:'';position:absolute;top:-13px;width:24px;height:24px;border-radius:50%;background:var(--fondo)}
        .rg-corte::before{left:-35px}.rg-corte::after{right:-35px}
        .rg-ticket-abajo{padding:22px 24px 26px;display:flex;flex-direction:column;gap:12px;align-items:stretch;text-align:center}
        .rg-codigo{display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--chip);color:${tk.chipTxt};border-radius:14px;padding:8px 8px 8px 16px}
        .rg-codigo > span{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:clamp(13.5px,4.1vw,19px);font-weight:700;letter-spacing:.08em;white-space:nowrap;min-width:0;overflow:hidden;text-overflow:clip;text-align:left;user-select:all}
        .rg-codigo button{min-height:44px;padding:0 12px;white-space:nowrap;flex-shrink:0;border-radius:10px;border:none;background:var(--sup);color:var(--texto);font-weight:700;font-family:inherit;font-size:13px;cursor:pointer}
        .rg-vence{font-size:12.5px;color:var(--suave)}
        .rg-fila{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .rg-fila .rg-btn{font-size:13.5px;padding:0 10px;min-height:46px}
        .rg-aviso{padding:14px;border-radius:14px;background:var(--chip);color:${tk.chipTxt};font-size:14px;line-height:1.45}
        .rg-sello{position:absolute;top:18px;right:-34px;transform:rotate(35deg);background:var(--label);color:var(--sup);font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;padding:6px 40px}
        .rg-como{max-width:460px;margin:26px auto 0;font-size:13px;color:var(--suave);line-height:1.6;text-align:center}
        /* ── ticket brujil ── */
        @property --rg-ang{syntax:'<angle>';inherits:false;initial-value:0deg}
        .rg-aura{position:relative;max-width:466px;margin:0 auto;padding:3px;border-radius:25px;perspective:1100px;
          background:conic-gradient(from var(--rg-ang),${alfa(t.acento, .12)},${t.acento} 12%,${alfa(t.label, .95)} 20%,${alfa(t.acento, .12)} 34%,${alfa(t.acento, .12)} 62%,${t.label} 72%,${t.acento} 80%,${alfa(t.acento, .12)} 94%);animation:rgGira 10s linear infinite}
        .rg-aura::before{content:'';position:absolute;inset:-14px;border-radius:40px;background:inherit;filter:blur(24px);opacity:.4;z-index:-1;animation:rgLatido 4s ease-in-out infinite}
        @keyframes rgGira{to{--rg-ang:360deg}}
        @keyframes rgLatido{0%,100%{opacity:.28}50%{opacity:.55}}
        .rg-aura .rg-ticket{max-width:none;transform:rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg));transition:transform .3s ease-out}
        .rg-brillo{position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at var(--bx,50%) var(--by,0%),rgba(255,255,255,.35),transparent 46%);mix-blend-mode:soft-light;opacity:var(--bo,0);transition:opacity .3s;z-index:4}
        .rg-marco{position:absolute;inset:9px;border:1px solid ${alfa(tk.label, .32)};border-radius:16px;pointer-events:none;z-index:1}
        .rg-esq{position:absolute;width:18px;height:18px;color:${tk.label};z-index:2;pointer-events:none;display:flex}
        .rg-esq svg{width:100%;height:100%;animation:rgTitila 3.2s ease-in-out infinite}
        .rg-esq.a{top:1px;left:1px}.rg-esq.b{top:1px;right:1px}.rg-esq.c{bottom:1px;left:1px}.rg-esq.d{bottom:1px;right:1px}
        .rg-esq.b svg{animation-delay:.8s}.rg-esq.c svg{animation-delay:1.6s}.rg-esq.d svg{animation-delay:2.4s}
        @keyframes rgTitila{0%,100%{opacity:.5;transform:scale(.8) rotate(0deg)}50%{opacity:1;transform:scale(1.12) rotate(45deg)}}
        .rg-ticket-arriba > :not(.rg-constel){position:relative}
        .rg-constel{position:absolute;inset:0;width:100%;height:100%;color:${tk.label};opacity:.28;pointer-events:none}
        .rg-constel circle{animation:rgTitila 2.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
        .rg-constel circle:nth-child(3n){animation-delay:.9s}.rg-constel circle:nth-child(3n+1){animation-delay:1.7s}
        .rg-emblema{position:relative;width:104px;height:104px;margin:0 auto 10px;display:flex;align-items:center;justify-content:center}
        .rg-emblema .rg-lazo{margin:0;position:relative;z-index:1}
        .rg-anillo{position:absolute;inset:0;width:100%;height:100%;color:${tk.label};animation:rgGiraAnillo 26s linear infinite}
        .rg-anillo text{font-size:8.6px;font-weight:700;letter-spacing:.18em;fill:currentColor}
        @keyframes rgGiraAnillo{to{transform:rotate(360deg)}}
        .rg-chispa{position:absolute;left:50%;top:50%;width:7px;height:7px;margin:-3.5px;background:${tk.label};clip-path:polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%);opacity:0;animation:rgSube 4.2s ease-out infinite;pointer-events:none}
        @keyframes rgSube{0%{transform:translate(0,0) scale(.3);opacity:0}15%{opacity:1}100%{transform:translate(var(--x),-110px) scale(1.1) rotate(160deg);opacity:0}}
        .rg-fases{display:flex;justify-content:center;align-items:center;gap:9px;margin:14px 0 0}
        .rg-fases i{width:9px;height:9px;border-radius:50%;border:1px solid ${alfa(tk.label, .8)};background:linear-gradient(90deg,${tk.label} var(--l),transparent var(--l))}
        .rg-fases i:nth-child(3){width:12px;height:12px;background:${tk.label};box-shadow:0 0 10px ${alfa(tk.label, .7)}}
        .rg-letra{display:inline-block;opacity:0}
        .rg-aura.visto .rg-letra{animation:rgLetra .7s cubic-bezier(.2,.8,.2,1) forwards}
        @keyframes rgLetra{from{opacity:0;filter:blur(6px);transform:translateY(7px)}to{opacity:1;filter:none;transform:none}}
        .rg-codigo{position:relative;overflow:hidden}
        .rg-codigo::after{content:'';position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%,${alfa('#FFFFFF', .28)} 50%,transparent 65%);transform:translateX(-100%);animation:rgReflejo 5s 2.4s ease-in-out infinite;pointer-events:none}
        @keyframes rgReflejo{0%{transform:translateX(-100%)}30%,100%{transform:translateX(100%)}}
        .rg-codigo button{position:relative;overflow:visible;transition:transform .15s}
        .rg-codigo button:active{transform:scale(.95)}
        .rg-estallido{position:absolute;left:50%;top:50%;pointer-events:none}
        .rg-estallido i{position:absolute;width:8px;height:8px;margin:-4px;background:${t.acento};clip-path:polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%);animation:rgEstalla .75s ease-out forwards}
        .rg-estallido i:nth-child(even){background:${tk.label};width:6px;height:6px;margin:-3px}
        @keyframes rgEstalla{from{transform:rotate(var(--a)) translateY(0) scale(1);opacity:1}to{transform:rotate(var(--a)) translateY(-38px) scale(.2);opacity:0}}
        /* ── pie ── */
        .rg-pie{background:var(--oscuro);color:var(--oscuro-txt);text-align:center;padding:64px 20px 40px}
        .rg-luna{font-size:30px;color:var(--oscuro-suave)}
        .rg-carino{font-family:${MANO};font-size:clamp(30px,8vw,40px);margin:6px 0 26px;overflow-wrap:anywhere}
        .rg-luma{font-size:12px;color:var(--oscuro-suave);text-decoration:none;opacity:.85}
        .rg-luma b{font-family:${AVIGEA};font-weight:400;font-size:16px;letter-spacing:.02em}
        @media(prefers-reduced-motion:reduce){
          .rg *{animation:none !important;transition:none !important}
          .rg-aparece{opacity:1;transform:none}
          .rg-letra{opacity:1}
          .rg-chispa{display:none}
          .rg-mesa .rg-elegir.rg-aparece{transform:rotate(var(--giro));opacity:1}
        }
      `}</style>

      <div className="rg-barra" aria-hidden="true" />

      {/* 1 · PORTADA */}
      <section className="rg-hero">
        {pd && <FondoPortada portada={pd} estilo={t.estilo} />}
        {DESTELLOS.map((d, i) => (
          <span key={i} className="rg-destello" aria-hidden="true" style={{ top: d.top, left: d.left, fontSize: d.s, animationDelay: d.d }}>{d.c}</span>
        ))}
        <div className="rg-arco">
          <div className="rg-arco-foto">
            {r.terapeuta.foto
              ? <img src={r.terapeuta.foto} alt={r.terapeuta.nombre} onError={e => { (e.target as HTMLImageElement).style.display = 'none' }} />
              : <span className="rg-arco-inicial" aria-hidden="true">{inicial}</span>}
          </div>
          <div className="rg-arco-linea" aria-hidden="true" />
        </div>
        <div className="rg-hero-txt">
          {r.terapeuta.nombre && <div className="rg-firma-terapeuta">{t.deco} {r.terapeuta.nombre}</div>}
          <h1 className="rg-titulo">{r.titulo}</h1>
          <p className="rg-para">{r.para ? `Para ${r.para}` : 'Para vos'}{r.de ? `, de ${r.de}` : ''}</p>
          <div className={`rg-sobre${sobreAbierto ? ' abierto' : ''}`}>
            <div className="rg-sobre-cuerpo">
              <div className="rg-sobre-solapa" aria-hidden="true" />
              <div className="rg-sobre-sello" aria-hidden="true">{t.deco}</div>
              {!sobreAbierto && <div className="rg-sobre-para" aria-hidden="true">{r.para || 'Para vos'}</div>}
            </div>
            <div className="rg-carta" aria-hidden={!sobreAbierto} id="rg-cartita">
              <p>{r.mensaje}</p>
              {r.de && <div className="rg-carta-firma">{r.de}</div>}
            </div>
          </div>
          {!sobreAbierto
            ? <button type="button" className="rg-btn rg-btn-pri" onClick={abrirSobre} aria-controls="rg-cartita" aria-expanded={false}>Abrir tu cartita</button>
            : <div style={{ height: 8 }} />}
        </div>
        <a href="#rg-cartas" className="rg-bajar" aria-label="Bajar a elegir una carta">Deslizá <span aria-hidden="true">↓</span></a>
      </section>

      {/* 2 · ELEGÍ UNA CARTA */}
      <section id="rg-cartas" className={`rg-cartas${elegida !== null ? ' con-elegida' : ''}`}>
        <div ref={estrellas} className="rg-estrellas" aria-hidden="true" />
        <h2 className="rg-h2 rg-aparece">Elegí una carta</h2>
        <p className="rg-sub rg-aparece">{elegida === null ? 'Confiá en tu intuición, ya sabés cuál es.' : 'Este es tu mensaje.'}</p>
        <div className={`rg-mesa ${elegida === null ? 'sin-elegir' : 'con-elegida'}`} role="group" aria-label="Tres cartas boca abajo">
          {r.cartas.map((texto, i) => {
            const esta = elegida === i
            return (
              <button key={i} type="button"
                className={`rg-elegir rg-aparece${elegida !== null ? (esta ? ' esta' : ' otra') : ''}`}
                style={{ ['--giro' as any]: `${(i - 1) * 7}deg`, ['--demora' as any]: `${i * 0.18}s` }}
                onClick={() => elegir(i)} disabled={elegida !== null && !esta} aria-pressed={esta}
                aria-label={esta ? `Tu carta: ${texto}` : `Carta ${['de la izquierda', 'del medio', 'de la derecha'][i]}, boca abajo. Elegirla`}>
                <span className="cara"><Dorso n={i} tinta={t.finalTxt} fondo={t.final} brillo={t.acento} /></span>
                <span className="cara frente" aria-hidden={!esta}>
                  <span className="rg-frente-deco">{t.deco}</span>
                  <span className="rg-frente-txt">{texto}</span>
                </span>
              </button>
            )
          })}
        </div>
        <div className="rg-luz" aria-hidden="true" />
        <div className="rg-tras" aria-live="polite">{elegida !== null ? 'Seguí bajando: tu regalo te espera ↓' : ''}</div>
      </section>

      {/* 3 · EL REGALO */}
      <section ref={regaloRef} className="rg-regalo" aria-labelledby="rg-que">
        <div className="rg-aura rg-aparece" ref={auraRef} onPointerMove={inclinar} onPointerLeave={soltar}>
        <div className="rg-ticket">
          <div className="rg-brillo" aria-hidden="true" />
          <div className="rg-marco" aria-hidden="true" />
          {(['a', 'b', 'c', 'd'] as const).map(k => <span key={k} className={`rg-esq ${k}`} aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M8 0 L9.3 6.7 L16 8 L9.3 9.3 L8 16 L6.7 9.3 L0 8 L6.7 6.7Z" fill="currentColor" /></svg></span>)}
          {!usable && <div className="rg-sello">{NOMBRE_ESTADO[r.estado]}</div>}
          <div className="rg-ticket-arriba">
            <svg className="rg-constel" viewBox="0 0 400 220" preserveAspectRatio="none" aria-hidden="true">
              <g stroke="currentColor" strokeWidth=".8" fill="none"><path d="M30 40 L78 22 L120 52 L96 92" /><path d="M300 30 L338 58 L372 34 L360 96 L318 110" /></g>
              <g fill="currentColor"><circle cx="30" cy="40" r="2" /><circle cx="78" cy="22" r="2.4" /><circle cx="120" cy="52" r="1.8" /><circle cx="96" cy="92" r="2" /><circle cx="300" cy="30" r="2" /><circle cx="338" cy="58" r="2.6" /><circle cx="372" cy="34" r="1.8" /><circle cx="360" cy="96" r="2" /><circle cx="318" cy="110" r="1.6" /><circle cx="200" cy="18" r="1.4" /><circle cx="60" cy="150" r="1.4" /><circle cx="350" cy="170" r="1.4" /></g>
            </svg>
            <div className="rg-emblema" aria-hidden="true">
              <svg className="rg-anillo" viewBox="0 0 100 100">
                <defs><path id={`rg-circ-${r.clave}`} d="M50,50 m-42,0 a42,42 0 1,1 84,0 a42,42 0 1,1 -84,0" /></defs>
                <text><textPath href={`#rg-circ-${r.clave}`} textLength="262" lengthAdjust="spacing">✦ HECHO CON INTENCIÓN ✦ SOLO PARA VOS </textPath></text>
              </svg>
              <div className="rg-lazo">{t.deco}</div>
              {[-34, -14, 6, 22, 38].map((x, i) => <span key={i} className="rg-chispa" style={{ ['--x' as string]: `${x}px`, animationDelay: `${i * .8}s` }} />)}
            </div>
            <div className="rg-etq">Tu regalo</div>
            <div className="rg-que" id="rg-que">{r.que}</div>
            <div className="rg-con">
              {r.terapeuta.nombre ? `con ${r.terapeuta.nombre}` : ''}
              {r.servicio?.duracion ? ` · ${r.servicio.duracion} min` : ''}
            </div>
            <div className="rg-fases" aria-hidden="true">{['0%', '50%', '', '50%', '100%'].map((l, i) => <i key={i} style={{ ['--l' as string]: l || '0%', ...(i === 3 ? { transform: 'scaleX(-1)' } : {}) }} />)}</div>
          </div>
          <div className="rg-corte" aria-hidden="true" />
          <div className="rg-ticket-abajo">
            {usable && r.codigo ? (<>
              <div className="rg-codigo">
                <span ref={codigoRef} aria-label={`Código ${r.codigo.split('').join(' ')}`}>{r.codigo.split('').map((ch, i) => <span key={i} className="rg-letra" aria-hidden="true" style={{ animationDelay: `${.5 + i * .06}s` }}>{ch}</span>)}</span>
                <button type="button" onClick={copiar} aria-live="polite">
                  {copiado ? '¡Copiado!' : 'Copiar código'}
                  {chispazo > 0 && <span key={chispazo} className="rg-estallido" aria-hidden="true">{[0, 45, 90, 135, 180, 225, 270, 315].map(a => <i key={a} style={{ ['--a' as string]: `${a}deg` }} />)}</span>}
                </button>
              </div>
              <div className="rg-vence">{r.vence ? `Vale hasta el ${fechaLarga(r.vence)}` : 'Sin fecha de vencimiento'} · se usa una vez</div>
              {hrefReserva
                ? <a className="rg-btn rg-btn-pri" href={hrefReserva}>Reservar con mi regalo</a>
                : <div className="rg-aviso">Para usarlo, escribile a {r.terapeuta.nombre || 'tu terapeuta'} y coordinen la sesión.</div>}
              <div className="rg-fila">
                <button type="button" className="rg-btn rg-btn-sec" onClick={guardarImagen} disabled={armandoImg}>{armandoImg ? 'Armando…' : 'Guardar imagen'}</button>
                {hrefWa
                  ? <a className="rg-btn rg-btn-sec" href={hrefWa} target="_blank" rel="noopener noreferrer">Escribirle</a>
                  : <button type="button" className="rg-btn rg-btn-sec" onClick={copiar}>Copiar código</button>}
              </div>
            </>) : (<>
              <div className="rg-aviso">
                {r.estado === 'usado' ? 'Este regalo ya se usó. ¡Ojalá lo hayas disfrutado!'
                  : r.estado === 'vencido' ? `Este regalo venció${r.vence ? ` el ${fechaLarga(r.vence)}` : ''}. Si querés, escribile y lo charlan.`
                  : 'Este regalo ya no está disponible. Si tenés dudas, escribile.'}
              </div>
              {hrefWa && <a className="rg-btn rg-btn-pri" href={hrefWa} target="_blank" rel="noopener noreferrer">Escribirle por WhatsApp</a>}
            </>)}
          </div>
        </div>
        </div>
        {usable && hrefReserva && (
          <p className="rg-como rg-aparece">
            Al tocar «Reservar con mi regalo» se abre la página de {r.terapeuta.nombre || 'tu terapeuta'} con tu código ya puesto.
            Elegí el día y el horario, completá tus datos y listo{r.tipo === 'servicio' ? ': no tenés que pagar nada.' : '.'}
          </p>
        )}
      </section>

      {/* 4 · PIE */}
      <footer className="rg-pie">
        <div className="rg-luna" aria-hidden="true">☾</div>
        <div className="rg-carino">Con cariño{r.de ? `, ${r.de}` : ''}</div>
        <a className="rg-luma" href="https://lumaapp.lat" target="_blank" rel="noopener noreferrer">Hecho con <b>Luma</b></a>
      </footer>
    </div>
  )
}

// ── imagen para guardar (1080×1350, sin fotos externas: así nunca falla por permisos de imágenes) ──
async function dibujarImagen(r: VistaRegalo, t: ReturnType<typeof temaPagina>): Promise<Blob> {
  try { await Promise.all([document.fonts.load("64px 'Avigea'"), document.fonts.load("italic 40px 'Cormorant Garamond'"), document.fonts.load("48px 'Caveat'")]) } catch {}
  const W = 1080, H = 1350
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const x = c.getContext('2d'); if (!x) throw new Error('sin canvas')
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, t.final); g.addColorStop(1, t.dark ? t.bg : t.label)
  x.fillStyle = g; x.fillRect(0, 0, W, H)
  // estrellas fijas (sin azar: siempre la misma imagen)
  x.fillStyle = t.finalTxt
  for (let i = 0; i < 70; i++) { const px = (i * 137) % W, py = (i * 263) % H; x.globalAlpha = 0.15 + (i % 5) * 0.08; x.beginPath(); x.arc(px, py, 1 + (i % 3), 0, Math.PI * 2); x.fill() }
  x.globalAlpha = 1
  // ticket
  const tx = 110, ty = 300, tw = W - 220, th = 760
  x.fillStyle = t.superficie; redondo(x, tx, ty, tw, th, 40); x.fill()
  x.textAlign = 'center'
  const centro = W / 2
  x.fillStyle = t.finalTxt; x.font = "700 30px Inter, sans-serif"; x.fillText((r.terapeuta.nombre || '').toUpperCase().slice(0, 40), centro, 150)
  x.font = "86px Avigea, 'Cormorant Garamond', serif"; lineas(x, r.titulo, centro, 245, W - 160, 90, 1)
  x.fillStyle = t.label; x.font = "700 28px Inter, sans-serif"; x.fillText('TU REGALO', centro, ty + 90)
  x.fillStyle = t.cream; x.font = "64px Avigea, 'Cormorant Garamond', serif"
  const yQue = lineas(x, r.que, centro, ty + 180, tw - 100, 72, 3)
  x.fillStyle = t.text; x.font = "italic 40px 'Cormorant Garamond', serif"
  x.fillText(`${r.para ? `Para ${r.para}` : 'Para vos'}${r.de ? `, de ${r.de}` : ''}`.slice(0, 60), centro, yQue + 70)
  // corte
  x.strokeStyle = alfa(t.cream, 0.2); x.setLineDash([16, 12]); x.lineWidth = 3; x.beginPath(); x.moveTo(tx + 40, ty + 470); x.lineTo(tx + tw - 40, ty + 470); x.stroke(); x.setLineDash([])
  if (r.codigo) {
    x.fillStyle = t.chip; redondo(x, tx + 70, ty + 520, tw - 140, 110, 24); x.fill()
    x.fillStyle = t.chipTxt; x.font = "700 52px Menlo, Consolas, monospace"; x.fillText(r.codigo, centro, ty + 593)
    x.fillStyle = t.text; x.font = "30px Inter, sans-serif"; x.fillText(r.vence ? `Vale hasta el ${fechaLarga(r.vence)}` : 'Sin fecha de vencimiento', centro, ty + 690)
  }
  x.fillStyle = t.finalTxt; x.font = "56px Caveat, cursive"; x.fillText(`Con cariño${r.de ? `, ${r.de}` : ''}`.slice(0, 40), centro, H - 150)
  x.globalAlpha = 0.75; x.font = "28px Inter, sans-serif"; x.fillText('Hecho con Luma', centro, H - 80); x.globalAlpha = 1
  return await new Promise<Blob>((ok, mal) => c.toBlob(b => b ? ok(b) : mal(new Error('toBlob')), 'image/png'))
}
function redondo(x: CanvasRenderingContext2D, a: number, b: number, w: number, h: number, r: number) {
  x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath()
}
// texto en varias líneas (corta palabras larguísimas); devuelve el y de la última línea
function lineas(x: CanvasRenderingContext2D, texto: string, cx: number, y: number, ancho: number, alto: number, max: number): number {
  const palabras = String(texto || '').split(/\s+/).flatMap(p => { const out: string[] = []; let s = p; while (x.measureText(s).width > ancho && s.length > 4) { let k = s.length; while (k > 1 && x.measureText(s.slice(0, k)).width > ancho) k--; out.push(s.slice(0, k)); s = s.slice(k) } out.push(s); return out })
  const filas: string[] = []; let fila = ''
  for (const p of palabras) { const prueba = fila ? `${fila} ${p}` : p; if (x.measureText(prueba).width > ancho && fila) { filas.push(fila); fila = p } else fila = prueba }
  if (fila) filas.push(fila)
  const vis = filas.slice(0, max); if (filas.length > max) vis[max - 1] = vis[max - 1].replace(/.{0,2}$/, '…')
  vis.forEach((f, i) => x.fillText(f, cx, y + i * alto))
  return y + (vis.length - 1) * alto
}
