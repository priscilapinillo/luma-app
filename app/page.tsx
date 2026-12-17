'use client'

// Landing nueva (tanda 4, aprobada el 16/12/2026): bloques «¿Qué podés hacer en Luma?» con capturas reales, «No soy bruja» en cards,
// frase Blue Hour, plantillas reales en vivo, seguridad en mini bloques, testimonios flotantes y video nuevo.
// Landing de Luma · rediseño Blue Hour + Avigea (29/10).
// Mantiene: menú de entrar/registrarse, cartas apiladas con scroll, video de presentación, Instagram flotante y Meta Pixel.
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import MenuEntradas from '@/components/MenuEntradas'
import InstagramFlotante from '@/components/InstagramFlotante'
import VideoPresentacion from '@/components/VideoPresentacion'
import MetaPixel from '@/components/MetaPixel'
import ContarVisita from '@/components/landing/ContarVisita'
import { F_CURSOS, F_EBOOKS, F_DOCUMENTOS, F_PLANNER, F_PIZARRA, F_AUDIOS, F_ZOOM, F_CUPONES, F_CUADERNO_CURSO, esNueva } from '@/lib/funcionesPremium'
import { BloqueDiagnostico, LinkDiagnosticoPlanes, PopupDiagnostico } from '@/components/landing/AvisosDiagnostico'
import TestimoniosFlotantes from '@/components/landing/TestimoniosFlotantes'
import TelefonoLuma, { ESTILOS_TELEFONO } from '@/components/landing/TelefonoLuma'
import { PLANTILLAS, temaPublico, type IdPlantilla } from '@/lib/plantillas'
import { usePromo } from '@/components/promo/usePromo'
import BannerPromo, { PrecioConPromo } from '@/components/promo/BannerPromo'


const CHAU = ['Excel', 'WhatsApp', 'Drive', 'Cuadernos', 'Classroom', 'Notas del celu', 'Systeme.io', 'Linktree']

// «No soy bruja»: problemas que la terapeuta tiene sin saberlo (pedido 16/12: cards simples con tilde, en vez de cartas tarot)
const PROBLEMAS = [
  'Usás WhatsApp para agendar los turnos.',
  'Tardás 2 horas en confirmar un turno.',
  'No sabés cuánto ganás por mes.',
  'Tenés 7 links diferentes en tu bio.',
  'Si perdés el celu, perdés todo.',
  'No tenés estrategia de contenido.',
  '¿Querés vender o ya vendés cursos?',
]

const SEMANA = [
  { d: 'LUN', s: [['10:00 Sofía', '#F6E4E2', '#6E3433'], ['17:00 Ana', '#E6E9F2', '#27344A']] },
  { d: 'MAR', s: [['11:00 Clase en vivo', '#27344A', '#F0E6D8']] },
  { d: 'MIÉ', s: [['09:30 Lu', '#D8EBDD', '#24533A'], ['15:00 Carla', '#DCD3E6', '#27344A'], ['19:00 Meli', '#F6E4E2', '#6E3433']] },
  { d: 'JUE', s: [['18:00 Nueva', '#F7ECD3', '#5A4416']] },
  { d: 'VIE', s: [['10:00 Vale', '#E6E9F2', '#27344A'], ['16:00 Sofía', '#F6E4E2', '#6E3433']] },
]
const HISTORIAL = [
  { t: 'Sesión 5 · hoy', d: 'Trae la tirada del mes. Seguir con el miedo a decidir.', c: '#A65A6E' },
  { t: 'Sesión 4 · 12 oct', d: 'Salió el Loco. Habló del trabajo nuevo.', c: '#A99BB8' },
  { t: 'Sesión 3 · 28 sep', d: 'Pagó con Mercado Pago · $15.000', c: '#A99BB8' },
]
const BARRAS = [38, 52, 44, 68, 60, 92]
const ONDAS = [8, 14, 22, 30, 18, 26, 34, 20, 12, 24, 32, 16, 28, 22, 10, 26, 18, 30, 14, 22, 12, 8]

// seguridad, en chiquito (pedido 16/12): 4 mini bloques con ícono; en el celu van de 2 en 2
const PRIVACIDAD: { ic: 'candado' | 'mp' | 'escudo' | 'celus'; t: string; d: string }[] = [
  { ic: 'candado', t: 'Tu cuenta es solo tuya', d: 'Nadie más ve tus consultantes, tus notas ni tus cobros.' },
  { ic: 'mp', t: 'Mercado Pago cobra por vos', d: 'Luma nunca ve los datos de la tarjeta.' },
  { ic: 'escudo', t: 'Todo viaja protegido', d: 'Conexión segura, desde el celu o la compu.' },
  { ic: 'celus', t: 'Si perdés el celu, no perdés nada', d: 'Entrás desde otro y está todo igual.' },
]
function IconoPriv({ ic }: { ic: (typeof PRIVACIDAD)[number]['ic'] }) {
  const p = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  if (ic === 'candado') return <svg {...p}><rect x="4.5" y="10.5" width="15" height="10" rx="3" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /><circle cx="12" cy="15.5" r="1.3" /></svg>
  if (ic === 'mp') return <svg {...p}><path d="M2.5 11.5l4-3.5 3.5 1.5 3-2 4.5 1.5 4 3" /><path d="M6.5 8l5.5 6c.7.8 1.9.8 2.6 0" /><path d="M9.5 13.5l2 2" /><path d="M2.5 11.5l3 4M21.5 11.5l-3 4" /></svg>
  if (ic === 'escudo') return <svg {...p}><path d="M12 21.5s7.5-3.6 7.5-9.5V5.5L12 3 4.5 5.5V12c0 5.9 7.5 9.5 7.5 9.5z" /><path d="M8.8 12.2l2.2 2.2 4.2-4.4" /></svg>
  return <svg {...p}><rect x="2.5" y="5" width="8" height="14" rx="2" /><rect x="13.5" y="5" width="8" height="14" rx="2" /><path d="M10.5 10.5h3M12.3 9l1.2 1.5-1.2 1.5M13.5 14.5h-3M11.7 13l-1.2 1.5 1.2 1.5" /></svg>
}

// funciones nuevas de diciembre (cuando se apruebe, van a lib/funcionesPremium.ts con el resto)
const F_LOGO_FOTOS = 'Tu logo junto a tu nombre y fotos en «Sobre mí»'
const F_MEMBRESIAS = 'Membresías con cobro por mes o por año'
const F_BLOG = 'Blog con artículos que compartís en historias'
const F_ESTRATEGIA = 'Cuaderno de estrategia de contenido, con mini guía en PDF'
const NUEVAS_DIC = new Set([F_LOGO_FOTOS, F_MEMBRESIAS, F_BLOG, F_ESTRATEGIA])
const nueva = (f: string) => esNueva(f) || NUEVAS_DIC.has(f)

const PLANES = [
  { id: 'links', n: 'Luma Links', d: 'Para la que recién arranca y quiere que la conozcan.', precio: 'Gratis', per: '', cta: 'Crear gratis', href: '/links/registro',
    f: ['Las 6 plantillas, en claro y oscuro', 'Tu foto en el arco con estrellas', 'Links sin límite y descargable gratis', 'Promo «Elegí una carta»', 'Números de visitas y clics'] },
  { id: 'basico', n: 'Básico', d: 'Para la terapeuta que quiere organizarse de una vez.', precio: '$9.900', per: '/mes', cta: 'Empezar gratis', href: '/auth/register',
    f: ['Agenda y página donde reservan tus sesiones, con las 6 plantillas y 3 estampas', 'Historial de cada consultante', 'Cobros con Mercado Pago y finanzas', F_LOGO_FOTOS, 'Video de presentación y «Cómo funciona»', '3 testimonios en audio y 1 cupón', 'Una pizarra libre para tus ideas, con 6 stickers', 'Todo lo de Luma Links'] },
  { id: 'premium', n: 'Premium', d: 'Para la terapeuta que además quiere vender lo que sabe.', precio: '$28.000', per: '/mes', cta: 'Empezar gratis', href: '/auth/register',
    f: ['Todo lo del Básico', F_CURSOS, F_MEMBRESIAS, F_CUADERNO_CURSO, F_EBOOKS, F_BLOG, F_ESTRATEGIA, F_DOCUMENTOS, F_PLANNER, F_PIZARRA, F_AUDIOS, F_ZOOM, F_CUPONES] },
]

const TABLA: [string, string, string, string][] = [
  ['Página de links con las 6 plantillas', '✓', '✓', '✓'], ['Agenda y página de reservas de sesiones', '—', '✓', '✓'], ['Historial de cada consultante', '—', '✓', '✓'],
  ['Cobros con Mercado Pago y finanzas', '—', '✓', '✓'], ['Testimonios en audio', '—', '3', '15'], ['Cupones', '—', '1 para sesiones', 'Todos los que quieras'],
  ['Pizarra libre para brainstorming', '—', '1 pizarra', 'Sin límite'], ['Cuaderno para crear tu curso', '—', '—', '✓'], ['Stickers', '—', '6', 'Todos'],
  ['Planificador de contenido para redes: ideas y publicaciones', '—', 'Hasta 40', 'Hasta 1.500'],
  ['Documentos y guiones en A4, con descarga en PDF', '—', '—', '✓'], ['Venta de ebooks y archivos descargables', '—', '—', '✓'],
  ['Cursos a la venta en tu página, aula y certificados', '—', '—', '✓'], ['Membresías', '—', '—', '✓'], ['Blog con artículos', '—', '—', '✓'],
  ['Cuaderno de estrategia de contenido', '—', '—', '✓'], ['Tu logo y fotos en «Sobre mí»', '—', '✓', '✓'], ['Exámenes con corrección automática', '—', '—', '✓'], ['Encuentros por Zoom', '—', '—', '✓'],
]

const PREGUNTAS = [
  ['¿Mis consultantes los ve alguien más?', 'No. Cada cuenta está separada: ninguna otra terapeuta puede ver tus consultantes, tus notas ni tus cobros.'],
  ['¿Qué pasa cuando terminan los 7 días?', 'Elegís un plan y seguís con todo como lo dejaste. Si no elegís ninguno, no se te cobra nada.'],
  ['¿Qué pueden hacer mis consultantes en mi página?', 'Reservan y pagan sus sesiones sin crearse ninguna cuenta. Con Premium, esa misma página también vende tus cursos: tus alumnas los compran ahí y entran a su aula.'],
  ['¿Necesito saber de tecnología?', 'No. Si usás WhatsApp, podés usar Luma. Desde el Inicio te vamos guiando paso a paso.'],
  ['¿Sirve si no estoy en Argentina?', 'Sí. Tus consultantes reservan desde cualquier país. Cobrás en pesos con Mercado Pago y, si atendés afuera, en tu página podés mostrar cómo pagarte en dólares: link de pago, datos de cuenta o USDT.'],
  ['¿Puedo cancelar cuando quiera?', 'Sí, desde Mi cuenta, sin hablar con nadie. Y nunca se cobra dos veces el mismo mes.'],
  ['¿Puedo vender mis cursos?', 'Sí, con Premium: aula para tus alumnas, exámenes, certificados automáticos y encuentros por Zoom. También podés vender ebooks y archivos descargables (PDF, EPUB, audios).'],
]

// ¿Qué podés hacer en Luma? · 4 bloques con tarjetas que se deslizan para el costado.
// Cada tarjeta: imagen real (izquierda cómo se carga, derecha cómo queda, sobre fondo Aura), un título y una línea funcional.
// img: nombre del archivo en /public/landing/funciones (webp 1200x1000). null = la captura todavía no está (solo en este diseño).
type Tarjeta = { img: string | null; t: string; d: string }
type Bloque = { id: string; titulo: string; sub: string; fondo: string; tarjetas: Tarjeta[]; cta?: { txt: string; href: string } }
const BLOQUES: Bloque[] = [
  { id: 'terapeuta', titulo: 'Tu trabajo como terapeuta', sub: 'Tu página, tus turnos, tus consultantes y lo que cobrás.', fondo: 'rgba(220,211,230,.55)', tarjetas: [
    { img: 'pagina', t: 'Tu página de reservas', d: 'Elegís plantilla y colores. En un solo link ven tus servicios, reservan y pagan.' },
    { img: 'turnos', t: 'Turnos sin WhatsApp', d: 'Eligen día y hora en tu página y el turno aparece solo en tu agenda.' },
    { img: 'historial', t: 'Historial de cada consultante', d: 'Anotás qué trabajaron en cada sesión y lo tenés a mano antes de la próxima.' },
    { img: 'finanzas', t: 'Finanzas', d: 'Ves cuánto cobraste por mes, de sesiones, cursos y membresías.' },
  ] },
  { id: 'conocimiento', titulo: 'Si vendés tu conocimiento', sub: 'Cursos, membresías y archivos que se cobran y se entregan solos.', fondo: 'rgba(214,166,165,.28)', tarjetas: [
    { img: 'cursos', t: 'Cursos con aula', d: 'Armás el curso con el cuaderno guiado y lo vendés en tu página. Tus alumnas entran a su aula.' },
    { img: 'membresias', t: 'Membresías', d: 'Cobrás por mes o por año y tus miembras entran a los cursos que incluyas.' },
    { img: 'ebooks', t: 'Ebooks y descargables', d: 'Subís tu PDF, EPUB o audio y se descarga apenas pagan.' },
    { img: 'cupones', t: 'Cupones', d: 'Creás códigos de descuento para sesiones o cursos, con fecha de vencimiento.' },
    { img: 'certificados', t: 'Certificados', d: 'Cuando terminan el curso, cada alumna recibe su certificado con tu nombre.' },
  ] },
  { id: 'redes', titulo: 'Si estás en redes', sub: 'Qué publicar, dónde escribirlo y cómo mostrar lo que dicen de vos.', fondo: 'rgba(230,233,242,.9)', tarjetas: [
    { img: 'articulos', t: 'Artículos en tu blog', d: 'Escribís desde el celu y queda publicado en tu página con su propio link, así quienes lo leen lo pueden compartir en sus historias.' },
    { img: 'estrategia', t: 'Estrategia de contenido y curso guiado', d: 'Te guía paso a paso para saber qué publicar y para armar tu curso.' },
    { img: 'audios', t: 'Testimonios en audio', d: 'Subís los audios que te mandan por WhatsApp, los recortás y quedan en tu página.' },
    { img: 'herramientas', t: 'Calendario, documentos y pizarras', d: 'Planificás tus publicaciones en un calendario, escribís tus guiones y ordenás ideas en una pizarra.' },
  ] },
  { id: 'links', titulo: 'Si usás Linktree y recién empezás', sub: 'Luma Links: tu página de links gratis para siempre, sin anuncios y pensada para terapeutas holísticas.', fondo: 'rgba(247,236,211,.8)', cta: { txt: 'Crear mi página gratis', href: '/links/registro' }, tarjetas: [
    { img: 'links', t: 'Todos tus links en una página', d: 'Con tu foto, tus colores y tus redes. Lo ponés en la bio de Instagram o TikTok.' },
    { img: 'visitas', t: 'Visitas y clics', d: 'Ves cuántas personas entran y qué link tocan más.' },
  ] },
]

// Carrusel de un bloque.
// QUÉ HACE: muestra las tarjetas en una fila que se desliza con el dedo (snap a cada tarjeta); en compu suma flechas
// que avanzan de a una tarjeta y se apagan en las puntas.
// Se puede romper si: se toca la flecha muchas veces (scrollBy es idempotente: avanza hasta el final y se apaga) · no hay
// tarjetas (no se dibuja el bloque) · la imagen no carga (queda el fondo de la tarjeta, sin ícono roto: onError la oculta)
// · títulos largos (hacen salto de línea, sin cortar) · pantalla chica (tarjeta = 84vw, nunca más ancha que la pantalla)
// · pantalla enorme (tarjeta tope 420px y la fila arranca alineada al contenido) · teclado (la fila tiene foco y se mueve con
// las flechas del teclado; los botones tienen nombre) · lector de pantalla (lista con nombre del bloque) · reduced motion
// (scroll sin animación) · rotar el celu (las flechas se recalculan con el evento resize).
function BloqueFunciones({ bloque, n }: { bloque: Bloque; n: number }) {
  const filaRef = useRef<HTMLUListElement>(null)
  const [puntas, setPuntas] = useState({ ini: true, fin: false })
  useEffect(() => {
    const fila = filaRef.current
    if (!fila) return
    const medir = () => setPuntas({ ini: fila.scrollLeft < 8, fin: fila.scrollLeft + fila.clientWidth >= fila.scrollWidth - 8 })
    medir()
    fila.addEventListener('scroll', medir, { passive: true })
    window.addEventListener('resize', medir)
    return () => { fila.removeEventListener('scroll', medir); window.removeEventListener('resize', medir) }
  }, [])
  const mover = (dir: 1 | -1) => {
    const fila = filaRef.current
    if (!fila) return
    const paso = (fila.querySelector('li')?.getBoundingClientRect().width ?? 320) + 18
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    fila.scrollBy({ left: dir * paso, behavior: quieto ? 'auto' : 'smooth' })
  }
  if (bloque.tarjetas.length === 0) return null
  return (
    <div className="ln-bloque" style={{ ['--bq' as any]: bloque.fondo }}>
      <div className="ln-wrap ln-bloque-cab">
        <div className="ln-bloque-txt">
          <h3>{bloque.titulo}</h3>
          <p>{bloque.sub}</p>
        </div>
        <div className="ln-bloque-flechas">
          <button type="button" aria-label={`Ver la tarjeta anterior de ${bloque.titulo.toLowerCase()}`} disabled={puntas.ini} onClick={() => mover(-1)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg></button>
          <button type="button" aria-label={`Ver la tarjeta siguiente de ${bloque.titulo.toLowerCase()}`} disabled={puntas.fin} onClick={() => mover(1)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg></button>
        </div>
      </div>
      <ul ref={filaRef} className="ln-fila" tabIndex={0} aria-label={bloque.titulo.toLowerCase()}>
        {bloque.tarjetas.map(t => (
          <li key={t.t} className="ln-fcard">
            <div className={'ln-fcard-img' + (t.img ? '' : ' falta')}>
              {t.img
                ? <img src={`/landing/funciones/${t.img}.webp`} alt="" width={1200} height={1000} loading="lazy" decoding="async" onError={e => { e.currentTarget.style.display = 'none' }} />
                : <span>Captura en preparación</span>}
            </div>
            <div className="ln-fcard-txt"><h4>{t.t}</h4><p>{t.d}</p></div>
          </li>
        ))}
      </ul>
      <span className="ln-desliza" aria-hidden="true">Deslizá para ver más →</span>
      {bloque.cta && <div className="ln-wrap"><Link href={bloque.cta.href} className="ln-bloque-cta">{bloque.cta.txt}</Link></div>}
    </div>
  )
}

function Check() {
  return <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
}

// probador de plantillas: las 6 de verdad, en claro y oscuro, con el celular realista
function Probador() {
  const [p, setP] = useState<IdPlantilla>('rosa')
  const [modo, setModo] = useState<'claro' | 'oscuro'>('claro')
  const [fijo, setFijo] = useState(false)
  const cajaRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (fijo) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let visible = false
    const obs = new IntersectionObserver(e => { visible = e[0]?.isIntersecting ?? false }, { threshold: 0.3 })
    if (cajaRef.current) obs.observe(cajaRef.current)
    const id = setInterval(() => {
      if (!visible) return
      setP(actual => { const i = PLANTILLAS.findIndex(x => x.id === actual); return PLANTILLAS[(i + 1) % PLANTILLAS.length].id })
    }, 2600)
    return () => { clearInterval(id); obs.disconnect() }
  }, [fijo])

  const t = temaPublico(p, modo)
  return (
    <section id="plantillas" className="ln-wrap ln-prob-wrap" aria-label="Probá tu página">
      <div className="ln-prob" ref={cajaRef}>
        <div className="ln-prob-txt">
          <span className="ln-kicker claro">TU PÁGINA DE RESERVAS</span>
          <h2 className="ln-h2 claro">Elegí cómo se ve. <em>Tocá y mirá.</em></h2>
          <p className="ln-p claro">En un solo link, tus consultantes reservan sesiones y tus alumnas compran tus cursos. Elegí entre 6 plantillas, cada una en claro y oscuro, y sumale la estampa aura: tu foto va adentro del arco con estrellas.</p>
          <span className="ln-nota claro" style={{ marginTop: -8 }}>Las sesiones van desde el plan Básico. Los cursos, con Premium.</span>
          <div className="ln-prob-chips" role="radiogroup" aria-label="Plantilla">
            {PLANTILLAS.map(x => {
              const c = temaPublico(x.id, modo)
              const on = x.id === p
              return (
                <button key={x.id} type="button" role="radio" aria-checked={on} className={`ln-prob-chip${on ? ' on' : ''}`} onClick={() => { setP(x.id); setFijo(true) }}>
                  <span className="ln-prob-muestra" style={{ background: `linear-gradient(135deg, ${c.fondo} 0 50%, ${c.acento} 50% 100%)` }} />
                  <span><b>{x.nombre}</b><small>{x.desc}</small></span>
                </button>
              )
            })}
          </div>
          <div className="ln-seg" role="radiogroup" aria-label="Modo">
            {(['claro', 'oscuro'] as const).map(m => (
              <button key={m} type="button" role="radio" aria-checked={modo === m} className={modo === m ? 'on' : ''} onClick={() => { setModo(m); setFijo(true) }}>{m === 'claro' ? 'Claro' : 'Oscuro'}</button>
            ))}
          </div>
          <span className="ln-nota claro">{fijo ? `Estás viendo ${t.nombre}.` : 'Se va cambiando sola hasta que tocás una.'}</span>
        </div>
        <div className="ln-prob-tel">
          {/* la escala va en un contenedor quieto: el celular y el flotar tienen animación y la pisarían (así se superponía en el celu) */}
          {/* pantalla real: captura de la página de reservas de cada plantilla con estampa aura (public/landing/plantillas/<id>-<modo>.webp).
              La imagen baja sola (portada → cómo funciona → servicios) y al cambiar de plantilla arranca de nuevo (key).
              Si no carga, queda el color de fondo de la plantilla, sin ícono roto. Con movimiento reducido queda quieta arriba. */}
          <div className="ln-prob-esc"><div className="ln-flotar">
            <div className="ln-telreal" style={{ background: t.fondo }}>
              <span className="ln-telreal-isla" aria-hidden="true" />
              <img key={`${p}-${modo}`} src={`/landing/plantillas/${p}-${modo}.webp`} alt={`Página de reservas con la plantilla ${t.nombre} en modo ${modo}`}
                width={520} height={3376} decoding="async" onError={e => { e.currentTarget.style.visibility = 'hidden' }} />
            </div>
          </div></div>
          {/* precarga suave de las otras plantillas del mismo modo, para que el cambio sea instantáneo */}
          <div hidden>{PLANTILLAS.map(x => <link key={x.id} rel="prefetch" as="image" href={`/landing/plantillas/${x.id}-${modo}.webp`} />)}</div>
        </div>
      </div>
    </section>
  )
}

export default function LandingPage() {
  if (process.env.NODE_ENV !== 'development') return null
  return <Landing />
}

function Landing() {
  const [faq, setFaq] = useState(0)
  const [tabla, setTabla] = useState(false)
  // promo de planes (p. ej. diciembre): en la landing se muestra siempre que esté vigente (no sabemos quién mira);
  // el precio real lo decide el servidor cuando la persona arma el pago.
  const { promo, desfase, terminar } = usePromo(false)

  // aparecer al bajar (sin librerías)
  useEffect(() => {
    const els = document.querySelectorAll('.ln-aparece')
    if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('visto')); return }
    const obs = new IntersectionObserver(entradas => entradas.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visto'); obs.unobserve(e.target) } }), { threshold: 0.15 })
    els.forEach(e => obs.observe(e))
    return () => obs.disconnect()
  }, [])

  return (
    <div className="ln">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,700;9..144,800&display=swap" />
      <style>{ESTILOS_TELEFONO + `
        @font-face{font-family:'Avigea';src:url('/fonts/Avigea.ttf') format('truetype');font-display:swap}
        html{scroll-behavior:smooth}
        body{margin:0;background:#F5EEE4}
        .ln{--tinta:#27344A;--tinta2:#6E7388;--azul:#4C5580;--lav:#626B91;--rosa:#D6A6A5;--vino:#A65A6E;--crema:#F0E6D8;--card:#FFFCF7;--borde:#E6DCCE;
          background:#F5EEE4;color:var(--tinta);font-family:'Inter',sans-serif;letter-spacing:-0.01em;overflow-x:clip}
        .ln *{box-sizing:border-box}
        .ln a{color:inherit}
        .ln :is(a,button):focus-visible{outline:2px solid var(--rosa);outline-offset:3px}
        .ln-av{font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;letter-spacing:-0.025em;line-height:.9}
        .ln-wrap{max-width:1240px;margin:0 auto;padding-left:24px;padding-right:24px}
        .ln-kicker{font-size:12px;font-weight:800;letter-spacing:1.6px;color:var(--tinta2)}
        .ln-kicker.claro{color:#C9C0D9}
        .ln-h2{margin:0;font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;font-size:clamp(44px,5.6vw,74px);line-height:.88;letter-spacing:-0.025em}
        .ln-h2 em{font-style:normal;color:var(--lav)}
        .ln-h2.claro{color:var(--crema)}.ln-h2.claro em{color:var(--rosa)}
        .ln-p{margin:0;font-size:16.5px;line-height:1.38;color:var(--tinta2)}
        .ln-p.claro{color:#D9D1E4}
        .ln-nota{font-size:13px;color:var(--tinta2)}.ln-nota.claro{color:#A99BB8}
        /* celular con la captura real del probador */
        .ln-telreal{position:relative;padding-top:30px;width:290px;aspect-ratio:390/844;border-radius:48px;overflow:hidden;border:11px solid #14161C;
          box-shadow:0 0 0 1.5px #3A3D46,0 40px 80px rgba(0,0,0,.45),0 12px 24px rgba(0,0,0,.25);transition:background .4s}
        .ln-telreal img{display:block;width:100%;height:auto;animation:lnRecorrer 14s cubic-bezier(.45,0,.25,1) infinite}
        .ln-telreal-isla{position:absolute;z-index:2;top:9px;left:50%;transform:translateX(-50%);width:86px;height:24px;border-radius:99px;background:#000}
        @keyframes lnRecorrer{0%,14%{transform:translateY(0)}34%,52%{transform:translateY(-31%)}70%,86%{transform:translateY(-47%)}100%{transform:translateY(0)}}
        @keyframes lnFlotar{0%,100%{transform:translateY(0)}50%{transform:translateY(-14px)}}
        @keyframes lnFlotarGiro{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-10px) rotate(2deg)}}
        @keyframes lnCaer{0%,8%{opacity:0;transform:translateY(-34px) scale(.94)}16%,78%{opacity:1;transform:none}88%,100%{opacity:0;transform:translateY(-12px)}}
        @keyframes lnPulso{0%,100%{box-shadow:0 12px 30px rgba(0,0,0,.3),0 0 0 0 rgba(214,166,165,.55)}50%{box-shadow:0 16px 40px rgba(0,0,0,.4),0 0 0 12px rgba(214,166,165,0)}}
        @keyframes lnMarq{from{transform:translateX(0)}to{transform:translateX(-50%)}}
        @keyframes lnOnda{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}
        @keyframes lnGirar{to{transform:rotate(360deg)}}
        @keyframes lnTitila{0%,100%{opacity:.25;transform:scale(.8)}50%{opacity:1;transform:scale(1.1)}}
        @keyframes lnEntrar{from{opacity:0;transform:translateY(26px)}to{opacity:1;transform:none}}
        @keyframes lnSubraya{0%,15%{transform:scaleX(0)}45%,100%{transform:scaleX(1)}}
        @keyframes lnBarra{from{transform:scaleY(.1)}to{transform:scaleY(1)}}
        @keyframes lnCambio{from{opacity:.2;transform:scale(.97)}to{opacity:1;transform:none}}
        .ln-flotar{animation:lnFlotar 6s ease-in-out infinite}
        .ln-flotar-giro{animation:lnFlotarGiro 7s ease-in-out infinite}
        .ln-caer{animation:lnCaer 7s ease-in-out infinite}
        .ln-pulso{animation:lnPulso 2.6s ease-in-out infinite}
        .ln-titila{animation:lnTitila 2.4s ease-in-out infinite}
        .ln-entrar{animation:lnEntrar .9s cubic-bezier(.2,.8,.2,1) both}
        .ln-d1{animation-delay:.12s}.ln-d2{animation-delay:.24s}.ln-d3{animation-delay:.36s}.ln-d4{animation-delay:.48s}
        .ln-cambio{animation:lnCambio .5s ease both}
        .ln-subraya{position:relative;display:inline-block}
        .ln-subraya::after{content:'';position:absolute;left:0;right:0;bottom:.04em;height:.12em;border-radius:99px;background:var(--rosa);transform-origin:left;animation:lnSubraya 4s ease-in-out infinite alternate;z-index:-1}
        .ln-aparece{opacity:0;transform:translateY(26px);transition:opacity .8s cubic-bezier(.2,.8,.2,1),transform .8s cubic-bezier(.2,.8,.2,1)}
        .ln-aparece.visto{opacity:1;transform:none}
        .ln-btn-crema{display:inline-flex;align-items:center;justify-content:center;min-height:56px;padding:0 26px;border-radius:18px;background:var(--crema);color:var(--tinta) !important;font-size:16px;font-weight:800;text-decoration:none}
        .ln-btn-borde{display:inline-flex;align-items:center;justify-content:center;min-height:56px;padding:0 22px;border-radius:18px;border:1px solid rgba(240,230,216,.3);color:var(--crema) !important;font-size:15px;font-weight:700;text-decoration:none;transition:background .2s}
        .ln-btn-borde:hover{background:rgba(240,230,216,.08)}

        /* nav */
        .ln-nav{position:absolute;top:0;left:0;right:0;z-index:40}
        .ln-nav-in{max-width:1240px;margin:0 auto;padding:18px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px}
        .ln-logo{font-family:'Avigea','Cormorant Garamond',serif;font-size:36px;line-height:.9;color:var(--crema) !important;text-decoration:none}
        .ln-logo span{color:var(--rosa)}
        .ln-nav-links{display:flex;gap:4px;margin-left:auto}
        .ln-nav-links a{padding:10px 14px;border-radius:12px;color:#C9C0D9 !important;font-size:14px;font-weight:600;text-decoration:none;transition:background .2s,color .2s}
        .ln-nav-links a:hover{background:rgba(240,230,216,.08);color:var(--crema) !important}

        /* hero */
        .ln-hero{position:relative;padding:120px 24px 90px;color:var(--crema);border-radius:0 0 48px 48px;overflow:hidden;
          background:radial-gradient(900px 520px at 78% 40%,rgba(98,107,145,.55),transparent 70%),radial-gradient(600px 400px at 10% 90%,rgba(214,166,165,.28),transparent 70%),linear-gradient(160deg,#27344A 0%,#1F2A3D 100%)}
        .ln-estrella{position:absolute;pointer-events:none}
        .ln-hero-in{max-width:1240px;margin:0 auto;display:flex;flex-wrap:wrap;align-items:center;gap:48px}
        .ln-hero-txt{flex:1 1 480px;min-width:0;display:flex;flex-direction:column;gap:22px}
        .ln-pastilla{align-self:flex-start;display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:99px;background:rgba(240,230,216,.1);border:1px solid rgba(240,230,216,.22);font-size:13px;font-weight:600}
        .ln-pastilla i{width:7px;height:7px;border-radius:50%;background:#9FD8B0}
        .ln-h1{margin:0;font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;font-size:clamp(54px,7vw,92px);line-height:.88;letter-spacing:-0.025em;position:relative;z-index:0}
        .ln-hero-sub{margin:0;max-width:520px;font-size:18px;line-height:1.35;color:#D9D1E4}
        .ln-hero-ctas{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
        .ln-hero-trust{font-size:13px;color:#A99BB8}
        .ln-hero-vis{flex:1 1 480px;min-width:0;position:relative;height:700px}
        .ln-anillo{position:absolute;left:50%;top:50%;width:560px;height:560px;margin:-280px 0 0 -280px;border-radius:50%;border:1px dashed rgba(240,230,216,.2);animation:lnGirar 40s linear infinite}
        .ln-halo{position:absolute;left:50%;top:52%;width:420px;height:420px;margin:-210px 0 0 -210px;border-radius:50%;background:radial-gradient(circle,rgba(214,166,165,.35),transparent 65%)}
        .ln-tel-atras{position:absolute;left:0;top:70px}
        .ln-tel-atras>div{transform:perspective(1800px) rotateY(22deg) rotateX(4deg) rotateZ(-7deg) scale(.84);filter:drop-shadow(0 40px 40px rgba(0,0,0,.45)) brightness(.92)}
        .ln-tel-frente{position:absolute;right:6%;top:18px}
        .ln-tel-frente>div{transform:perspective(1800px) rotateY(-14deg) rotateX(5deg) rotateZ(3deg);filter:drop-shadow(0 60px 50px rgba(0,0,0,.5)) drop-shadow(0 18px 18px rgba(0,0,0,.3))}
        .ln-notif{position:absolute;top:4px;right:0;width:318px;padding:12px 14px;border-radius:26px;background:rgba(250,247,242,.9);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);color:#1B1B1F;box-shadow:0 24px 50px rgba(0,0,0,.35),inset 0 0 0 .5px rgba(255,255,255,.6);display:flex;gap:11px;align-items:center;z-index:3}
        .ln-notif-ic{width:40px;height:40px;border-radius:10px;background:linear-gradient(145deg,#27344A,#1F2A3D);display:flex;align-items:center;justify-content:center;flex-shrink:0;font-family:'Avigea',serif;font-size:26px;line-height:1;color:var(--crema)}
        .ln-notif-txt{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1}
        .ln-notif-top{display:flex;justify-content:space-between;font-size:11.5px;color:#6B6B73}.ln-notif-top b{letter-spacing:.04em}
        .ln-notif-txt strong{font-size:14px}.ln-notif-txt span:last-child{font-size:13px;color:#3A3A40;line-height:1.25}
        .ln-chip-cobro{position:absolute;bottom:70px;left:26%;padding:12px 16px;border-radius:20px;background:#F7ECD3;color:#5A4416;box-shadow:0 22px 44px rgba(0,0,0,.35);display:flex;gap:10px;align-items:center;z-index:3}
        .ln-chip-cobro i{width:34px;height:34px;border-radius:11px;background:#FFFCF7;display:flex;align-items:center;justify-content:center;color:#8A6A22}
        .ln-chip-cobro small{display:block;font-size:10px;font-weight:800;letter-spacing:1.2px}.ln-chip-cobro b{font:800 22px/1 'Inter',sans-serif;letter-spacing:-.03em}
        .ln-chip-curso{position:absolute;bottom:150px;right:0;padding:11px 15px;border-radius:18px;background:#DCD3E6;color:var(--tinta);box-shadow:0 22px 44px rgba(0,0,0,.35);font-size:13px;font-weight:700;display:flex;gap:8px;align-items:center;z-index:3}

        /* chau */
        .ln-chau{padding:34px 0;overflow:hidden}
        .ln-chau-t{text-align:center;font-size:13px;font-weight:700;letter-spacing:1.6px;color:var(--tinta2);margin-bottom:16px}
        .ln-marq{display:flex;gap:14px;width:max-content;animation:lnMarq 26s linear infinite}
        .ln-marq span{padding:12px 20px;border-radius:99px;background:var(--card);border:1px solid var(--borde);box-shadow:0 6px 16px rgba(39,52,74,.06);font-size:15px;font-weight:700;color:var(--tinta2);white-space:nowrap;text-decoration:line-through;text-decoration-color:var(--rosa);text-decoration-thickness:2px}

        /* «No soy bruja»: cards con tilde sobre fondo aura suave */
        .ln-adivino{position:relative;padding:90px 20px 80px;background:
          linear-gradient(#F5EEE4 0,rgba(245,238,228,0) 22%,rgba(245,238,228,0) 78%,#F5EEE4 100%),
          url('/fondos/aura-rosa-claro.webp') center/cover,#F5EEE4}
        .ln-adivino-in{max-width:560px;margin:0 auto;display:flex;flex-direction:column;align-items:center;gap:26px}
        .ln-adivino .ln-h2{text-align:center;font-size:clamp(38px,4.6vw,56px)}.ln-adivino .ln-h2 em{color:var(--vino)}
        .ln-adivino-l{list-style:none;margin:0;padding:0;width:100%;display:flex;flex-direction:column;gap:10px}
        .ln-adivino-l li{display:flex;align-items:center;gap:14px;padding:15px 18px;border-radius:20px;
          background:rgba(255,252,247,.78);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.9);
          box-shadow:0 1px 0 rgba(255,255,255,.8) inset,0 10px 26px rgba(166,90,110,.12),0 2px 6px rgba(39,52,74,.05);
          font-size:16px;font-weight:600;line-height:1.3;color:var(--tinta);overflow-wrap:anywhere}
        .ln-adivino-l i{flex-shrink:0;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;
          background:linear-gradient(135deg,#D6A6A5,#A65A6E);box-shadow:0 4px 10px rgba(166,90,110,.35)}
        .ln-adivino-l i svg{width:13px;height:13px}
        .ln-adivino-pie{margin:4px 0 0;font-size:14px;font-weight:700;color:var(--tinta2)}

        /* frase: Blue Hour, fondo crema, texto apenas inclinado y subrayado a mano en rosa */
        .ln-manif{padding:84px 22px;background:var(--card);border-top:1px solid var(--borde);border-bottom:1px solid var(--borde);text-align:center;overflow:hidden}
        .ln-manif-in{max-width:760px;margin:0 auto;transform:rotate(-2deg)}
        .ln-manif-txt{margin:0;font-family:'Avigea','Cormorant Garamond',serif;font-size:clamp(30px,3.6vw,44px);line-height:1.2;letter-spacing:-.02em;color:var(--tinta)}
        .ln-manif-txt em{font-style:normal;color:var(--lav)}
        .ln-manif-sub{position:relative;white-space:nowrap}
        .ln-manif-sub svg{position:absolute;left:-2%;bottom:-.02em;width:104%;height:.22em;overflow:visible}
        .ln-manif-sub path{fill:none;stroke:var(--rosa);stroke-width:5;stroke-linecap:round}
        .ln-manif-firma{margin:22px 0 0;font-size:15px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:var(--tinta2)}
        @media(max-width:600px){.ln-manif{padding:64px 20px}.ln-manif-sub{white-space:normal}}

        /* funciones */
        .ln-fun{padding-top:100px;padding-bottom:60px;display:flex;flex-direction:column;gap:36px}
        .ln-fun-cab{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;flex-wrap:wrap}
        .ln-fun-cab .ln-h2{max-width:640px}.ln-fun-cab .ln-p{max-width:360px}
        .ln-tiles{display:flex;flex-wrap:wrap;gap:18px}
        .ln-tile{min-width:0;border-radius:30px;box-shadow:0 14px 34px rgba(39,52,74,.08);padding:26px;display:flex;flex-direction:column;gap:16px;transition:transform .35s cubic-bezier(.2,.8,.2,1),box-shadow .35s}
        .ln-tile:hover{transform:translateY(-6px);box-shadow:0 26px 50px rgba(39,52,74,.16)}
        .ln-tile.ancha{flex:2 1 560px}.ln-tile.media{flex:1 1 340px}
        .ln-tile-k{font-size:11px;font-weight:800;letter-spacing:1.4px}
        .ln-tile h3{margin:6px 0 0;font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;font-size:38px;line-height:.9;letter-spacing:-.02em}
        .ln-semana{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
        .ln-dia{border-radius:18px;background:#FBF7F1;border:1px solid #EFE7DB;padding:10px 8px;display:flex;flex-direction:column;gap:6px;min-height:150px}
        .ln-dia>b{font-size:11px;font-weight:800;color:var(--tinta2)}
        .ln-dia span{padding:6px 7px;border-radius:10px;font-size:10.5px;font-weight:700;line-height:1.15}
        .ln-mini{border-radius:22px;background:var(--card);padding:14px;display:flex;flex-direction:column;gap:10px;box-shadow:0 10px 24px rgba(39,52,74,.1)}
        .ln-hist{display:flex;gap:10px}.ln-hist i{width:10px;height:10px;margin-top:3px;border-radius:50%;flex-shrink:0}
        .ln-hist b{display:block;font-size:12px}.ln-hist span{font-size:12px;color:var(--tinta2);line-height:1.3}
        .ln-barras{display:flex;align-items:flex-end;gap:8px;height:90px}
        .ln-barras span{flex:1;border-radius:8px 8px 4px 4px;transform-origin:bottom}
        .ln-aparece.visto .ln-barras span{animation:lnBarra 1.6s cubic-bezier(.2,.8,.2,1) both}
        .ln-onda{display:flex;align-items:center;gap:3px;height:34px;flex:1}
        .ln-onda span{width:4px;border-radius:3px;animation:lnOnda 1.1s ease-in-out infinite;transform-origin:center}
        .ln-play{width:44px;height:44px;border-radius:50%;border:none;background:var(--tinta);color:var(--crema);display:flex;align-items:center;justify-content:center;flex-shrink:0}
        .ln-arco-link{padding:12px 14px;border-radius:14px 14px 26px 26px;background:#FBF7F1;border:1px solid #EFE7DB;font:700 16px 'Cormorant Garamond',serif}

        /* probador */
        .ln-prob-wrap{padding-top:70px;padding-bottom:100px}
        .ln-prob{border-radius:40px;background:linear-gradient(160deg,#27344A,#1F2A3D);color:var(--crema);padding:54px;display:flex;flex-wrap:wrap;gap:50px;align-items:center;box-shadow:0 30px 70px rgba(39,52,74,.28)}
        .ln-prob-txt{flex:1 1 420px;min-width:0;display:flex;flex-direction:column;gap:22px}
        .ln-prob-chips{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
        .ln-prob-chip{display:flex;align-items:center;gap:10px;min-height:58px;padding:10px 12px;border-radius:16px;border:1.5px solid rgba(240,230,216,.16);background:rgba(240,230,216,.04);color:var(--crema);text-align:left;cursor:pointer;transition:all .25s;font-family:inherit}
        .ln-prob-chip:hover{border-color:rgba(240,230,216,.4)}
        .ln-prob-chip.on{border-color:var(--crema);background:rgba(240,230,216,.16);box-shadow:0 10px 24px rgba(0,0,0,.25)}
        .ln-prob-chip b{display:block;font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;font-size:22px;line-height:.9}
        .ln-prob-chip small{font-size:11px;opacity:.75}
        .ln-prob-muestra{width:30px;height:30px;border-radius:10px;flex-shrink:0;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)}
        .ln-seg{align-self:flex-start;display:flex;gap:4px;padding:5px;border-radius:16px;background:rgba(240,230,216,.08);border:1px solid rgba(240,230,216,.18)}
        .ln-seg button{min-height:44px;padding:0 20px;border-radius:12px;border:none;cursor:pointer;font:700 14px 'Inter',sans-serif;background:transparent;color:#C9C0D9;transition:all .2s}
        .ln-seg button.on{background:var(--crema);color:var(--tinta)}
        .ln-prob-tel{flex:0 1 330px;display:flex;justify-content:center}
        .ln-prob-tel .tl{filter:drop-shadow(0 40px 50px rgba(0,0,0,.5))}

        /* privacidad */
        /* seguridad en chiquito */
        .ln-seg-wrap{padding-top:70px;padding-bottom:80px;text-align:center}
        .ln-seg-t{margin:0 auto 22px;max-width:620px;font-family:'Fraunces','Cormorant Garamond',serif;font-weight:700;font-size:clamp(21px,2.2vw,26px);line-height:1.2;color:var(--tinta)}
        .ln-seg-t em{font-style:normal;color:var(--vino)}
        .ln-seg-l{list-style:none;margin:0 auto;padding:0;max-width:980px;display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
        .ln-seg-l li{display:flex;flex-direction:column;align-items:center;gap:6px;padding:18px 14px;border-radius:20px;background:var(--card);border:1px solid var(--borde);box-shadow:0 8px 20px rgba(39,52,74,.05)}
        .ln-seg-l i{width:42px;height:42px;border-radius:14px;display:flex;align-items:center;justify-content:center;margin-bottom:4px}
        .ln-seg-l .ic-candado i{background:#DCD3E6;color:#4C5580}
        .ln-seg-l .ic-mp i{background:#D9ECFA;color:#1F6FB2}
        .ln-seg-l .ic-escudo i{background:#D8EBDD;color:#2F6646}
        .ln-seg-l .ic-celus i{background:#F6E4E2;color:#A65A6E}
        .ln-seg-l b{font-size:14px;line-height:1.25;color:var(--tinta)}
        .ln-seg-l span{font-size:12.5px;line-height:1.35;color:var(--tinta2)}
        @media(max-width:760px){.ln-seg-l{grid-template-columns:1fr 1fr;gap:10px}.ln-seg-l li{padding:14px 10px}}

        /* lunes */
        .ln-lunes{padding:100px 24px;text-align:center;background:radial-gradient(700px 400px at 20% 30%,rgba(214,166,165,.35),transparent 70%),radial-gradient(700px 400px at 85% 80%,rgba(220,211,230,.8),transparent 70%),#F5EEE4}
        .ln-lunes-in{max-width:1000px;margin:0 auto;display:flex;flex-direction:column;gap:22px;align-items:center}
        .ln-lunes .ln-h2{font-size:clamp(48px,6.4vw,80px)}
        .ln-lunes p{margin:0;max-width:680px;font-size:19px;line-height:1.4;color:var(--azul)}
        .ln-lunes p b{color:var(--tinta)}.ln-lunes p .rosa{color:var(--vino);font-weight:700}
        .ln-lunes .cierre{font-family:'Avigea','Cormorant Garamond',serif;font-size:34px;line-height:.95;color:var(--lav)}


        /* planes */
        .ln-planes{padding-top:80px;padding-bottom:40px;display:flex;flex-direction:column;gap:36px}
        .ln-planes-cab{text-align:center;display:flex;flex-direction:column;gap:10px;align-items:center}
        .ln-planes-grid{display:flex;gap:18px;flex-wrap:wrap;align-items:stretch;padding-top:14px}
        .ln-plan{position:relative;flex:1 1 320px;min-width:0;border-radius:32px;padding:32px 28px;display:flex;flex-direction:column;gap:16px;transition:transform .35s cubic-bezier(.2,.8,.2,1),box-shadow .35s}
        .ln-plan:hover{transform:translateY(-6px)}
        .ln-plan.links{background:var(--card);border:1px solid var(--borde);box-shadow:0 14px 34px rgba(39,52,74,.08)}
        .ln-plan.basico{background:#DCD3E6;box-shadow:0 14px 34px rgba(39,52,74,.1)}
        .ln-plan.premium{background:linear-gradient(160deg,#27344A,#1F2A3D);color:var(--crema);box-shadow:0 26px 60px rgba(39,52,74,.35);transform:translateY(-10px)}
        .ln-plan.premium:hover{transform:translateY(-14px)}
        .ln-plan-badge{position:absolute;top:-14px;left:50%;transform:translateX(-50%);padding:7px 14px;border-radius:99px;background:var(--rosa);color:var(--tinta);font-size:12px;font-weight:800;white-space:nowrap;box-shadow:0 8px 18px rgba(0,0,0,.2)}
        .ln-plan-n{font-family:'Avigea','Cormorant Garamond',serif;font-size:40px;line-height:.9}
        .ln-plan-d{font-size:14.5px;line-height:1.35;opacity:.8}
        .ln-plan-precio{display:flex;align-items:baseline;gap:4px}.ln-plan-precio b{font:800 44px 'Inter',sans-serif;letter-spacing:-.04em}.ln-plan-precio span{font-size:14px;opacity:.7}
        .ln-promo-num{font:800 44px 'Inter',sans-serif;letter-spacing:-.04em;line-height:1}.ln-promo-per{font-size:13.5px;line-height:1.35;opacity:.8}
        .ln-plan ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:10px}
        .ln-plan li{display:flex;gap:10px;align-items:flex-start;font-size:14.5px;line-height:1.3}
        .ln-plan li i{width:20px;height:20px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:#E6E9F2;color:var(--azul)}
        .ln-plan.basico li i{background:var(--card)}.ln-plan.premium li i{background:var(--rosa);color:var(--tinta)}
        .ln-plan-btn{margin-top:auto;display:flex;align-items:center;justify-content:center;min-height:52px;border-radius:16px;font-size:15px;font-weight:800;text-decoration:none;background:#E6E9F2;color:var(--tinta) !important}
        .ln-plan.basico .ln-plan-btn{background:var(--tinta);color:var(--crema) !important}
        .ln-plan.premium .ln-plan-btn{background:var(--crema);color:var(--tinta) !important}
        .ln-plan-ej{font-size:13px;font-weight:700;color:var(--azul) !important;text-align:center}
        .ln-tabla-btn{align-self:center;display:flex;align-items:center;gap:8px;min-height:50px;padding:0 22px;border-radius:16px;border:1px solid var(--borde);background:var(--card);box-shadow:0 8px 20px rgba(39,52,74,.08);color:var(--tinta);font:700 15px 'Inter',sans-serif;cursor:pointer}
        .ln-tabla-btn svg{transition:transform .3s}.ln-tabla-btn[aria-expanded="true"] svg{transform:rotate(180deg)}
        .ln-tabla{border-radius:28px;background:var(--card);border:1px solid var(--borde);box-shadow:0 14px 34px rgba(39,52,74,.08);overflow-x:auto;animation:lnCambio .4s ease both}
        .ln-tabla table{width:100%;min-width:640px;border-collapse:collapse;font-size:14.5px}
        .ln-tabla th,.ln-tabla td{padding:13px 16px;text-align:center}
        .ln-tabla thead tr{background:#FBF7F1}.ln-tabla thead th{font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;font-size:22px}
        .ln-tabla thead th:first-child{font:800 12px 'Inter',sans-serif;letter-spacing:1.2px;color:var(--tinta2);text-align:left;padding-left:22px}
        .ln-tabla tbody tr{border-top:1px solid #EFE7DB}
        .ln-tabla tbody th{text-align:left;padding-left:22px;font-weight:600}
        .ln-tabla td{font-weight:700}.ln-tabla td.no{font-weight:500;color:#B9B3C4}.ln-tabla td.pr{color:var(--vino)}

        /* preguntas */
        .ln-faq{max-width:900px;margin:0 auto;padding:80px 24px 100px;display:flex;flex-direction:column;gap:28px}
        .ln-faq .ln-h2{text-align:center}
        .ln-faq-l{display:flex;flex-direction:column;gap:10px}
        .ln-q{border-radius:22px;background:#FBF7F1;border:1px solid #EFE7DB;transition:all .3s}
        .ln-q.on{background:var(--card);border-color:#D9CDE6;box-shadow:0 14px 30px rgba(39,52,74,.1)}
        .ln-q button{width:100%;min-height:64px;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:18px 22px;border:none;background:transparent;color:var(--tinta);text-align:left;font:700 17px 'Inter',sans-serif;letter-spacing:-.01em;cursor:pointer}
        .ln-q button i{width:34px;height:34px;border-radius:12px;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:#EFE7DB;color:var(--azul);transition:transform .3s,background .3s,color .3s}
        .ln-q.on button i{background:var(--tinta);color:var(--crema);transform:rotate(45deg)}
        .ln-q p{margin:0;padding:0 22px 20px;font-size:15.5px;line-height:1.4;color:var(--azul);animation:lnCambio .3s ease both}

        /* cierre */
        .ln-cierre{position:relative;padding:120px 24px;text-align:center;color:var(--crema);border-radius:48px 48px 0 0;overflow:hidden;background:radial-gradient(700px 420px at 50% 0%,rgba(98,107,145,.6),transparent 70%),linear-gradient(160deg,#27344A,#141B29)}
        .ln-cierre-in{max-width:900px;margin:0 auto;display:flex;flex-direction:column;gap:26px;align-items:center}
        .ln-cierre .l1{margin:0;font-family:'Avigea','Cormorant Garamond',serif;font-size:clamp(50px,6.6vw,82px);line-height:.88;letter-spacing:-.025em}
        .ln-cierre .l1 em{font-style:normal;color:var(--rosa)}
        .ln-cierre .l2{margin:0;font-family:'Avigea','Cormorant Garamond',serif;font-size:clamp(28px,3.4vw,40px);line-height:.9;color:#A99BB8}
        .ln-pie{background:#141B29;color:#A99BB8;padding:30px 24px calc(30px + env(safe-area-inset-bottom))}
        .ln-pie-in{max-width:1240px;margin:0 auto;display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:center;font-size:13.5px}
        .ln-pie a{color:#C9C0D9 !important}
        .ln-pie-links{display:flex;gap:18px;flex-wrap:wrap}

        /* botón fijo del celu */
        .ln-fijo{display:none}

        @media(max-width:1100px){.ln-hero-vis{height:620px}.ln-tel-frente{right:0}}
        @media(max-width:860px){
          .ln-nav-links{display:none}
          .ln-nav-in{padding:14px 14px;gap:8px}
          .ln-logo{font-size:30px}
          .ln-hero{padding:96px 18px 50px;border-radius:0 0 34px 34px}
          .ln-hero-in{gap:24px}
          .ln-hero-sub{font-size:16px}
          .ln-hero-vis{flex-basis:100%;height:470px}
          .ln-anillo{width:360px;height:360px;margin:-180px 0 0 -180px}
          .ln-tel-atras{left:-40px;top:60px}.ln-tel-atras>div{transform:perspective(1800px) rotateY(22deg) rotateZ(-7deg) scale(.56);transform-origin:top left}
          .ln-tel-frente{right:-30px;top:10px}.ln-tel-frente>div{transform:perspective(1800px) rotateY(-14deg) rotateX(5deg) rotateZ(3deg) scale(.66);transform-origin:top right}
          .ln-notif{width:262px;padding:10px 12px;border-radius:22px;right:0}
          .ln-chip-cobro{left:0;bottom:24px}
          .ln-chip-curso{display:none}
          .ln-prob{padding:28px 18px;border-radius:30px;gap:28px}
          .ln-prob-tel{order:-1;flex-basis:100%}
          .ln-prob-esc{transform:scale(.8);transform-origin:top center;margin-bottom:-129px}
          .ln-tile{padding:22px}
          .ln-semana{grid-template-columns:repeat(3,minmax(0,1fr))}
          .ln-semana .ln-dia:nth-child(n+4){display:none}
          .ln-planes-grid{flex-wrap:nowrap;overflow-x:auto;scroll-snap-type:x mandatory;padding:18px 4px 24px;margin:0 -24px;padding-left:24px;padding-right:24px;scrollbar-width:none}
          .ln-planes-grid::-webkit-scrollbar{display:none}
          .ln-plan{flex:0 0 86%;scroll-snap-align:center}
          .ln-plan.premium{transform:none}.ln-plan:hover,.ln-plan.premium:hover{transform:none}
          .ln-cierre{padding:80px 20px 120px;border-radius:34px 34px 0 0}
          .ln-fijo{display:flex;position:fixed;left:12px;right:84px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:200;transition:transform .35s,opacity .35s}
          .ln-fijo.oculto{transform:translateY(120%);opacity:0;pointer-events:none}
          .ln-fijo a{flex:1;min-height:54px;border-radius:18px;background:var(--tinta);color:var(--crema) !important;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:800;text-decoration:none;box-shadow:0 14px 34px rgba(39,52,74,.35)}
          .ln-pie{padding-bottom:calc(96px + env(safe-area-inset-bottom))}
        }
        @media(max-width:420px){.ln-prob-chips{grid-template-columns:repeat(2,minmax(0,1fr))}}
        /* ¿Qué podés hacer en Luma? */
        .ln-que{padding:100px 0 40px;display:flex;flex-direction:column;gap:26px}
        .ln-que-cab{text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px;margin-bottom:10px}
        .ln-que-cab .ln-p{max-width:560px}
        .ln-bloque{position:relative;padding:44px 0 40px;background:linear-gradient(180deg,transparent,var(--bq) 18%,var(--bq) 82%,transparent)}
        .ln-bloque-cab{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin-bottom:22px}
        .ln-bloque-txt{display:flex;flex-direction:column;gap:8px;min-width:0}
        .ln-bloque-txt .ln-kicker b{color:var(--vino)}
        .ln-bloque-txt h3{margin:0;font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;font-size:clamp(38px,4.4vw,56px);line-height:.9;letter-spacing:-.02em}
        .ln-bloque-txt p{margin:0;font-size:16px;line-height:1.35;color:var(--tinta2);max-width:520px}
        .ln-bloque-flechas{display:flex;gap:8px;flex-shrink:0}
        .ln-bloque-flechas button{width:48px;height:48px;border-radius:50%;border:1px solid var(--borde);background:var(--card);color:var(--tinta);display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 8px 18px rgba(39,52,74,.08);transition:opacity .2s,transform .2s}
        .ln-bloque-flechas button:hover:not(:disabled){transform:translateY(-2px)}
        .ln-bloque-flechas button:disabled{opacity:.35;cursor:default}
        .ln-fila{list-style:none;margin:0;display:flex;gap:18px;overflow-x:auto;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch;scrollbar-width:none;
          padding:6px max(24px,calc((100vw - 1240px) / 2 + 24px)) 18px;scroll-padding-inline:max(24px,calc((100vw - 1240px) / 2 + 24px))}
        .ln-fila::-webkit-scrollbar{display:none}
        .ln-fila:focus-visible{outline:2px solid var(--rosa);outline-offset:-2px;border-radius:12px}
        .ln-fcard{flex:0 0 min(84vw,420px);min-width:0;scroll-snap-align:start;border-radius:28px;background:var(--card);border:1px solid var(--borde);box-shadow:0 14px 34px rgba(39,52,74,.08);overflow:hidden;display:flex;flex-direction:column}
        .ln-fcard-img{aspect-ratio:6/5;background:linear-gradient(135deg,#DCD3E6,#F6E4E2)}
        .ln-fcard-img img{width:100%;height:100%;object-fit:cover;display:block}
        .ln-fcard-img.falta{display:flex;align-items:center;justify-content:center;background:url(/fondos/aura-violeta-claro.webp) center/cover,#DCD3E6}
        .ln-fcard-img.falta span{padding:8px 14px;border-radius:99px;background:rgba(255,252,247,.9);font-size:12.5px;font-weight:800;color:var(--azul)}
        .ln-fcard-txt{padding:18px 20px 22px;display:flex;flex-direction:column;gap:6px}
        .ln-fcard-txt h4{margin:0;font-size:18px;font-weight:800;letter-spacing:-.02em;line-height:1.2}
        .ln-fcard-txt p{margin:0;font-size:14.5px;line-height:1.38;color:var(--tinta2)}
        .ln-desliza{display:none}
        .ln-bloque-cta{display:inline-flex;align-items:center;justify-content:center;min-height:52px;margin-top:10px;padding:0 24px;border-radius:16px;background:var(--tinta);color:var(--crema) !important;font-size:15px;font-weight:800;text-decoration:none}
        @media(max-width:820px){
          .ln-que{padding-top:70px}
          .ln-bloque{padding:32px 0 26px}
          .ln-bloque-flechas{display:none}
          .ln-desliza{display:block;padding:0 24px;font-size:13px;font-weight:700;color:var(--tinta2)}
        }

        /* título largo del hero nuevo: en celu un poco más chico, así entra «emprendedora» sin tocar el borde */
        @media(max-width:480px){.ln-h1{font-size:clamp(40px,11.5vw,50px)}}

        /* planes: uno debajo del otro (tanda 4) */
        .ln-planes-grid{flex-direction:column;flex-wrap:nowrap;max-width:900px;width:100%;margin:0 auto;gap:22px}
        .ln-plan{flex:none;display:grid;grid-template-columns:minmax(0,300px) minmax(0,1fr);column-gap:40px;row-gap:12px;align-content:start}
        .ln-plan>*{grid-column:1}
        .ln-plan>ul{grid-column:2;grid-row:1 / span 7;align-self:center}
        .ln-plan.premium{transform:none}.ln-plan.premium:hover{transform:translateY(-4px)}
        .ln-plan-badge{left:28px;transform:none}
        @media(max-width:820px){
          .ln-planes-grid{overflow:visible;margin:0 auto;padding:14px 0 0;scroll-snap-type:none}
          .ln-plan{flex:none;display:flex;flex-direction:column}
        }
        @media (prefers-reduced-motion:reduce){.ln *,.ln *::before,.ln *::after{animation:none !important;transition:none !important}.ln-aparece{opacity:1;transform:none}}
      `}</style>

      <nav className="ln-nav" aria-label="Principal">
        <div className="ln-nav-in">
          <Link href="/" className="ln-logo">Luma<span>.</span></Link>
          <div className="ln-nav-links">
            <a href="#funciones">Funciones</a>
            <a href="#plantillas">Plantillas</a>
            <a href="#precio">Planes</a>
            <a href="#preguntas">Preguntas</a>
          </div>
          <MenuEntradas />
        </div>
      </nav>

      <section className="ln-hero" aria-label="Presentación">
        <span className="ln-estrella ln-titila" aria-hidden="true" style={{ top: 140, left: '6%', fontSize: 18 }}>✦</span>
        <span className="ln-estrella ln-titila ln-d2" aria-hidden="true" style={{ top: 260, left: '44%', fontSize: 12, color: '#D6A6A5' }}>✦</span>
        <span className="ln-estrella ln-titila ln-d4" aria-hidden="true" style={{ bottom: 120, left: '12%', fontSize: 14, color: '#C9C0D9' }}>✦</span>
        <div className="ln-hero-in">
          <div className="ln-hero-txt">
            <span className="ln-pastilla ln-entrar"><i aria-hidden="true" />Para terapeutas holísticas que emprenden</span>
            <h1 className="ln-h1 ln-entrar ln-d1">La herramienta de la terapeuta holística <span className="ln-subraya">emprendedora</span></h1>
            <p className="ln-hero-sub ln-entrar ln-d2">Tus sesiones son tu trabajo y tu proyecto es tu emprendimiento. Con Luma organizás tus consultantes, vendés lo que sabés y crecés en redes. Todo desde un solo lugar.</p>
            <div className="ln-hero-ctas ln-entrar ln-d3">
              <Link href="/auth/register" className="ln-btn-crema ln-pulso">Empezar gratis, 7 días sin tarjeta</Link>
              <a href="#plantillas" className="ln-btn-borde">Ver cómo queda tu página</a>
            </div>
            <span className="ln-hero-trust ln-entrar ln-d4">Sin tarjeta · Sin compromiso · Cancelás cuando quieras</span>
          </div>
          <div className="ln-hero-vis" aria-hidden="true">
            <div className="ln-anillo" />
            <div className="ln-halo" />
            <div className="ln-tel-atras ln-flotar ln-d2"><div><TelefonoLuma pantalla="reserva" /></div></div>
            <div className="ln-tel-frente ln-flotar"><div><TelefonoLuma pantalla="inicio" /></div></div>
            <div className="ln-notif ln-caer">
              <span className="ln-notif-ic">L</span>
              <span className="ln-notif-txt">
                <span className="ln-notif-top"><b>LUMA</b><span>ahora</span></span>
                <strong>Nueva reserva</strong>
                <span>Sofía reservó Lectura de tarot · jueves 18:00</span>
              </span>
            </div>
            <div className="ln-chip-cobro ln-flotar-giro">
              <i><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></i>
              <span><small>COBRO APROBADO</small><b>$15.000</b></span>
            </div>
            <div className="ln-chip-curso ln-flotar ln-d3"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="9" r="6" /><path d="M8.5 14L7 22l5-3 5 3-1.5-8" /></svg>Lu terminó tu curso</div>
          </div>
        </div>
      </section>

      <section className="ln-chau" aria-label="Lo que dejás de usar">
        <div className="ln-chau-t">CHAU A TENER TODO DESPARRAMADO EN</div>
        <div className="ln-marq" aria-hidden="true">
          {[...CHAU, ...CHAU].map((c, i) => <span key={i}>{c}</span>)}
        </div>
        <p style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{CHAU.join(', ')}</p>
      </section>

      {/* «No soy bruja»: lista de problemas con tilde. Cada card aparece al bajar (de a una) y se puede leer con lector de pantalla como lista */}
      <section className="ln-adivino" aria-labelledby="ln-adivino-t">
        <div className="ln-adivino-in">
          <h2 id="ln-adivino-t" className="ln-h2 ln-aparece">No soy bruja, pero <em>adivino lo que te pasa</em>…</h2>
          <ul className="ln-adivino-l">
            {PROBLEMAS.map((p, i) => (
              <li key={p} className="ln-aparece" style={{ transitionDelay: `${i * 70}ms` }}>
                <i aria-hidden="true"><Check /></i><span>{p}</span>
              </li>
            ))}
          </ul>
          <p className="ln-adivino-pie ln-aparece">Si te reconociste en alguna, seguí bajando.</p>
        </div>
      </section>

      {/* frase: ser terapeuta holística es también emprender y crear contenido. Colores Blue Hour de Luma, apenas inclinada y con subrayado a mano */}
      <section className="ln-manif" aria-label="Para quién es Luma">
        <div className="ln-manif-in ln-aparece">
          <p className="ln-manif-txt">
            Ser <span className="ln-manif-sub">terapeuta holística<svg viewBox="0 0 300 18" preserveAspectRatio="none" aria-hidden="true"><path d="M3 12c40-7 90-9 140-6s100 6 154-2" /></svg></span> no es solo hacer tu trabajo.
            <br />También es ser <em>emprendedora</em> y <em>creadora de contenido</em>.
          </p>
          <p className="ln-manif-firma">Esta herramienta es para vos.</p>
        </div>
      </section>

      <section id="funciones" className="ln-que" aria-labelledby="ln-que-t">
        <div className="ln-wrap ln-que-cab">
          <h2 id="ln-que-t" className="ln-h2">¿Qué podés hacer <em>en Luma?</em></h2>
          <p className="ln-p">Elegí por dónde empezar. Cada tarjeta muestra la pantalla real: a la izquierda cómo lo cargás, a la derecha cómo queda.</p>
        </div>
        {BLOQUES.map((b, i) => <BloqueFunciones key={b.id} bloque={b} n={i + 1} />)}
      </section>

      <Probador />

      {/* seguridad en chiquito: título centrado y 4 mini bloques con ícono (en fila en la compu, de 2 en 2 en el celu) */}
      <section className="ln-wrap ln-seg-wrap" aria-labelledby="ln-seg-t">
        <h3 id="ln-seg-t" className="ln-seg-t ln-aparece">Lo que escribís de cada consultante <em>lo ves solo vos.</em></h3>
        <ul className="ln-seg-l">
          {PRIVACIDAD.map((p, i) => (
            <li key={p.t} className={`ln-aparece ic-${p.ic}`} style={{ transitionDelay: `${i * 80}ms` }}>
              <i><IconoPriv ic={p.ic} /></i><b>{p.t}</b><span>{p.d}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="ln-lunes" aria-label="Lo que hace Luma por vos">
        <div className="ln-lunes-in ln-aparece">
          <h2 className="ln-h2">Vos atendés, enseñás y publicás. <span className="ln-subraya">Luma ordena, cobra y avisa.</span></h2>
          <p className="cierre">Tu emprendimiento funcionando, aunque estés en sesión.</p>
        </div>
      </section>

      <VideoPresentacion />
      <BloqueDiagnostico />

      {/* testimonios reales: se cargan de la base y se publican desde Admin › Novedades › Testimonios */}
      <TestimoniosFlotantes />

      <section id="precio" className="ln-wrap ln-planes" style={{ scrollMarginTop: 20 }} aria-label="Planes">
        <div className="ln-planes-cab">
          <h2 className="ln-h2">Elegí tu plan</h2>
          <p className="ln-p">Sin contratos. Sin sorpresas. Nunca se cobra dos veces el mismo mes.</p>
        </div>
        {promo && <BannerPromo promo={promo} desfase={desfase} onTermino={terminar} tema="dia" />}
        <div className="ln-planes-grid">
          {PLANES.map(p => (
            <article key={p.id} className={`ln-plan ${p.id}`}>
              {p.id === 'premium' && <span className="ln-plan-badge">Más completo</span>}
              <span className="ln-plan-n">{p.n}</span>
              <span className="ln-plan-d">{p.d}</span>
              {promo?.planes[p.id]
                ? <PrecioConPromo normal={promo.planes[p.id].normal} promo={promo.planes[p.id].promo} descuento={promo.descuento} claseNum="ln-promo-num" clasePer="ln-promo-per" />
                : <span className="ln-plan-precio"><b>{p.precio}</b>{p.per && <span>{p.per}</span>}</span>}
              <ul>{p.f.map(f => <li key={f}><i aria-hidden="true"><Check /></i><span>{f}{p.id !== 'links' && nueva(f) && <b style={{ marginLeft: 6, fontSize: 10, fontWeight: 800, letterSpacing: 0.6, padding: '2px 7px', borderRadius: 99, background: '#F4E3B0', color: '#6B4E12', verticalAlign: 'middle' }}>NUEVO</b>}</span></li>)}</ul>
              <Link href={p.href} className="ln-plan-btn">{p.cta}</Link>
              {p.id === 'links' && <a href="/l/priscila-43898a" target="_blank" rel="noopener noreferrer" className="ln-plan-ej">Ver página de ejemplo</a>}
            </article>
          ))}
        </div>
        <LinkDiagnosticoPlanes />
        <button type="button" className="ln-tabla-btn" aria-expanded={tabla} aria-controls="ln-tabla" onClick={() => setTabla(v => !v)}>
          {tabla ? 'Ocultar la comparación' : 'Ver todo lo que incluye cada plan'}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
        {tabla && (
          <div className="ln-tabla" id="ln-tabla">
            <table>
              <thead><tr><th scope="col">INCLUYE</th><th scope="col">Links</th><th scope="col">Básico</th><th scope="col" style={{ color: '#A65A6E' }}>Premium</th></tr></thead>
              <tbody>
                {TABLA.map(([f, a, b, c]) => (
                  <tr key={f}><th scope="row">{f}</th>{[a, b, c].map((v, i) => <td key={i} className={v === '—' ? 'no' : i === 2 ? 'pr' : ''}>{v === '—' ? <span aria-label="No incluye">—</span> : v === '✓' ? <span aria-label="Incluye">✓</span> : v}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section id="preguntas" className="ln-faq" aria-label="Preguntas frecuentes">
        <h2 className="ln-h2">Lo que seguro te preguntás</h2>
        <div className="ln-faq-l">
          {PREGUNTAS.map(([q, r], i) => {
            const on = faq === i
            return (
              <div key={q} className={`ln-q${on ? ' on' : ''}`}>
                <button type="button" aria-expanded={on} aria-controls={`ln-r-${i}`} onClick={() => setFaq(on ? -1 : i)}>
                  {q}<i aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg></i>
                </button>
                {on && <p id={`ln-r-${i}`}>{r}</p>}
              </div>
            )
          })}
        </div>
      </section>

      <InstagramFlotante />
      <MetaPixel medirClicsRegistro />
      <ContarVisita />

      <section className="ln-cierre" aria-label="Empezá hoy">
        <span className="ln-estrella ln-titila" aria-hidden="true" style={{ top: 80, left: '18%', fontSize: 16 }}>✦</span>
        <span className="ln-estrella ln-titila ln-d3" aria-hidden="true" style={{ top: 160, right: '20%', fontSize: 12, color: '#D6A6A5' }}>✦</span>
        <div className="ln-cierre-in">
          <p className="l1">Dentro de <em>7 días</em> podés tener todo resuelto.</p>
          <p className="l2">O podés seguir igual.</p>
          <Link href="/auth/register" className="ln-btn-crema ln-pulso" style={{ minHeight: 60, padding: '0 32px', fontSize: 17 }}>Empezar gratis</Link>
          <span style={{ fontSize: 13.5, color: '#A99BB8' }}>Sin tarjeta · 7 días gratis · Cancelás cuando quieras</span>
        </div>
      </section>

      <footer className="ln-pie">
        <div className="ln-pie-in">
          <span className="ln-av" style={{ fontSize: 28, color: '#F0E6D8' }}>Luma<span style={{ color: '#D6A6A5' }}>.</span></span>
          <span className="ln-pie-links"><a href="/ayuda">Ayuda</a><a href="/politica-de-privacidad">Política de privacidad</a><a href="https://www.instagram.com/luma.webapp/" target="_blank" rel="noopener noreferrer">Instagram</a></span>
          <span>Hecho en Mar del Plata</span>
        </div>
      </footer>

      <BotonFijo />
      <PopupDiagnostico />
    </div>
  )
}

// botón fijo de "Empezar gratis" en el celu: aparece después del hero y se esconde en el cierre
function BotonFijo() {
  const [ver, setVer] = useState(false)
  useEffect(() => {
    const mirar = () => {
      const y = window.scrollY
      const fin = document.documentElement.scrollHeight - window.innerHeight - 700
      setVer(y > 600 && y < fin)
    }
    mirar()
    window.addEventListener('scroll', mirar, { passive: true })
    return () => window.removeEventListener('scroll', mirar)
  }, [])
  return (
    <div className={`ln-fijo${ver ? '' : ' oculto'}`}>
      <Link href="/auth/register">Empezar gratis, 7 días</Link>
    </div>
  )
}
