'use client'
// Wrapped Brujil · las 12 tarjetas a pantalla completa, con scroll vertical y "snap" tipo reels.
//
// QUÉ DEBE HACER, PASO A PASO
// 1. Mostrar una consigna por pantalla, en orden: portada → … → resumen final.
// 2. Cuando una tarjeta entra en pantalla, sus elementos aparecen escalonados en el orden de lectura:
//    símbolo y bajada → número → etiqueta → frase → detalle → "Deslizá para seguir" (animado).
// 3. Barra de progreso arriba, botón de cerrar, y teclado: ↓ / AvPág / espacio = siguiente, ↑ / RePág = anterior, Esc = cerrar.
// 4. Recordar en qué tarjeta va (en la dirección, #t-5) para que al recargar siga donde estaba.
// 5. Avisar cuándo se llegó al final (para marcar "completado") y cuándo preparar las imágenes.
//
// LAS FORMAS DE ROMPERSE Y CÓMO SE EVITA
//  1-2. Tocar "Deslizá" muchas veces: cada toque va a la tarjeta siguiente a la ACTIVA (nunca salta de más).
//  6.   Pocos datos: cada tarjeta tiene su variante "nada" con símbolo en vez de número (textos.ts).
//  7.   Números enormes o listas largas: la letra del número se achica según los dígitos; top servicios máx. 3.
//  9.   Textos larguísimos sin espacios: overflow-wrap:anywhere + corte en 2 renglones.
//  10.  Un solo diseño Blue Hour (no depende de la plantilla): tinta #27344A sobre fondos claros, contraste alto.
//  11.  Pantallas chicas, grandes, rotadas, barra del navegador que cambia el alto: 100dvh (con respaldo 100vh),
//       min-height en vez de height (si no entra, la tarjeta crece en vez de cortar) y tamaños con clamp().
//  13.  Recarga / atrás: posición en #t-N con replaceState (no llena el historial; "atrás" sale del Wrapped).
//  15.  Avigea no carga: font-display swap y respaldo Cormorant Garamond / Georgia (mismo tamaño aproximado).
//  16.  Accesibilidad: cada tarjeta es una región con título; el número se lee junto con su etiqueta;
//       aviso "Tarjeta 3 de 12" en aria-live; botones de 44 px o más; prefers-reduced-motion apaga animaciones.
//  +    La tarjeta queda a medio camino entre dos (scroll con el mouse): scroll-snap-stop: always.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PLANTILLAS } from '@/lib/plantillas'
import { ARQUETIPOS, ENERGIAS } from '@/lib/wrapped/config'
import type { Resumen } from '@/lib/wrapped/motor'
import { textosTarjetas, frasesTrabajo, TITULO_COMPARTIR, type ContenidoTarjeta, type IdTarjeta } from '@/lib/wrapped/textos'
import type { IdSimbolo } from '@/lib/wrapped/simbolos'
import Fondo, { GRANO, gradienteBlueHour } from './Fondo'
import CartaEnArco from './CartaEnArco'
import Simbolo from './Simbolo'
import Compartir from './Compartir'
import type { PaletaWrapped } from './paleta'

const SIMBOLO_TARJETA: Record<IdTarjeta, IdSimbolo> = {
  portada: 'luna', minutos: 'reloj', personas: 'circulo', servicios: 'cartas', horaBruja: 'hora', finanzas: 'moneda', cursos: 'libro', ideas: 'llama',
  pizarras: 'constelacion', guiones: 'pluma', calendario: 'fases', color: 'paleta', arquetipo: 'destello', final: 'destello',
}

/** Tamaño del número según cuántos caracteres tiene (para que 9.876.543 entre en un celular). */
function claseNumero(n: string) {
  if (/[a-z]/i.test(n.replace(/ h$/, ''))) return 'wb-num-texto'
  return n.length <= 3 ? 'wb-num-xl' : n.length <= 6 ? 'wb-num-l' : n.length <= 9 ? 'wb-num-m' : 'wb-num-s'
}

const CLAVE_TARJETA = 'luma-wrapped-tarjeta'
const reducirMovimiento = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function Experiencia({ resumen, p, onCerrar, onFinal }: {
  resumen: Resumen; p: PaletaWrapped; onCerrar: () => void; onFinal: () => void
}) {
  const tarjetas = useMemo(() => textosTarjetas(resumen), [resumen])
  const total = tarjetas.length
  const scroll = useRef<HTMLDivElement | null>(null)
  const refs = useRef<(HTMLElement | null)[]>([])
  const [activa, setActiva] = useState(0)
  const [vistas, setVistas] = useState<Set<number>>(() => new Set([0]))
  const avisoFinal = useRef(false)

  const ir = useCallback((i: number) => {
    const destino = Math.max(0, Math.min(total - 1, i))
    refs.current[destino]?.scrollIntoView({ behavior: reducirMovimiento() ? 'auto' : 'smooth', block: 'start' })
  }, [total])

  // Al entrar: ir a la tarjeta de la dirección (#t-5). Sin dirección: la última vista en este dispositivo
  // ("Seguí donde quedaste"), salvo que ya hubiera llegado al final (entonces arranca de nuevo).
  // Se calcula UNA vez al crear el componente (en desarrollo React monta los efectos dos veces, y para la
  // segunda vez la dirección ya podría estar reescrita).
  const [inicial] = useState(() => {
    if (typeof window === 'undefined') return 0
    const m = /^#t-(\d{1,2})$/.exec(window.location.hash)
    let guardada = 0
    try { guardada = Number(localStorage.getItem(CLAVE_TARJETA)) || 0 } catch {}
    const pedida = m ? Number(m[1]) - 1 : guardada >= total - 1 ? 0 : guardada
    return Math.min(total - 1, Math.max(0, pedida))
  })
  const restaurada = useRef(false)
  useEffect(() => {
    const raiz = scroll.current
    let usuariaSeMovio = false
    const marcar = () => { usuariaSeMovio = true }
    const ubicar = () => {
      const el = refs.current[inicial]
      if (!raiz || !el || inicial === 0 || usuariaSeMovio) return
      if (Math.abs(raiz.scrollTop - el.offsetTop) > 4) raiz.scrollTop = el.offsetTop
    }
    // Se ubica ya, en el próximo cuadro y cuando terminan de cargar las letras: al cargar Avigea el navegador
    // reacomoda el "snap" y podía devolverla a la primera tarjeta. Si ella ya se movió, no se la pisa.
    ubicar()
    const cuadro = requestAnimationFrame(ubicar)
    document.fonts?.ready.then(() => requestAnimationFrame(() => { ubicar(); restaurada.current = true }))
      .catch(() => { restaurada.current = true })
    if (!document.fonts) restaurada.current = true
    raiz?.addEventListener('wheel', marcar, { passive: true })
    raiz?.addEventListener('touchstart', marcar, { passive: true })
    raiz?.addEventListener('keydown', marcar)
    raiz?.focus({ preventScroll: true })
    return () => {
      cancelAnimationFrame(cuadro)
      raiz?.removeEventListener('wheel', marcar)
      raiz?.removeEventListener('touchstart', marcar)
      raiz?.removeEventListener('keydown', marcar)
    }
  }, [inicial])

  // Cuál está en pantalla: la que ocupa más de la mitad de la PANTALLA.
  // (Antes se medía qué parte de la tarjeta se veía: una tarjeta más alta que la pantalla, como la final con
  // los botones o cualquiera en un celular bajito, nunca llegaba y no se marcaba como vista.)
  useEffect(() => {
    const raiz = scroll.current
    if (!raiz || typeof IntersectionObserver === 'undefined') return
    const obs = new IntersectionObserver(entradas => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue
        const alto = e.rootBounds?.height || raiz.clientHeight || window.innerHeight
        if (e.intersectionRect.height / alto < 0.5) continue
        const i = Number((e.target as HTMLElement).dataset.indice)
        setActiva(i)
        setVistas(prev => (prev.has(i) ? prev : new Set(prev).add(i)))
      }
    }, { root: raiz, threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] })
    refs.current.forEach(el => el && obs.observe(el))
    return () => obs.disconnect()
  }, [total])

  useEffect(() => {
    // mientras vuelve a la tarjeta guardada, no pisar la dirección con la portada
    if (!restaurada.current && activa === 0 && inicial > 0) return
    try { history.replaceState(history.state, '', `${window.location.pathname}${window.location.search}#t-${activa + 1}`) } catch {}
    try { localStorage.setItem(CLAVE_TARJETA, String(activa)) } catch {}
    if (activa === total - 1 && !avisoFinal.current) { avisoFinal.current = true; onFinal() }
  }, [activa, total, onFinal, inicial])

  const alTeclado = (e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLElement && e.target.closest('button, a') && (e.key === ' ' || e.key === 'Enter')) return
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); ir(activa + 1) }
    else if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); ir(activa - 1) }
    else if (e.key === 'Home') { e.preventDefault(); ir(0) }
    else if (e.key === 'End') { e.preventDefault(); ir(total - 1) }
    else if (e.key === 'Escape') onCerrar()
  }

  const estiloColores = {
    ['--wb-fondo' as string]: p.fondo, ['--wb-texto' as string]: p.texto, ['--wb-suave' as string]: p.suave,
    ['--wb-acento' as string]: p.acento, ['--wb-label' as string]: p.label, ['--wb-chip' as string]: p.chip,
    ['--wb-brillo' as string]: p.brillo, ['--wb-superficie' as string]: p.superficie,
    ['--wb-dorado' as string]: p.dorado, ['--wb-sobre-acento' as string]: p.sobreAcento,
  }

  return (
    <div className="wb-app" style={estiloColores}>
      <header className="wb-barra">
        <div className="wb-progreso" aria-hidden="true">
          {tarjetas.map((t, i) => <i key={t.id} className={i < activa ? 'hecho' : i === activa ? 'actual' : ''} />)}
        </div>
        <button type="button" className="wb-cerrar" onClick={onCerrar} aria-label="Cerrar el Wrapped y volver al inicio">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
        </button>
      </header>
      <p className="wb-solo-lector" aria-live="polite">Tarjeta {activa + 1} de {total}</p>

      <div className="wb-scroll" ref={scroll} tabIndex={-1} onKeyDown={alTeclado} aria-label="Tu Wrapped Brujil. Usá las flechas para pasar de tarjeta.">
        {tarjetas.map((t, i) => (
          <section key={t.id} id={`t-${i + 1}`} ref={el => { refs.current[i] = el }} data-indice={i} data-visible={vistas.has(i) ? '1' : '0'}
            className={`wb-tarjeta wb-t-${t.id}`} aria-labelledby={`wb-tit-${t.id}`} aria-roledescription="tarjeta">
            <Fondo p={p} semilla={i + 1} />
            {t.id === 'final'
              ? <TarjetaFinal t={t} resumen={resumen} p={p} preparar={activa >= total - 2} onCerrar={onCerrar} />
              : <Contenido t={t} resumen={resumen} p={p} />}
            {i < total - 1 && (
              <button type="button" className="wb-seguir wb-a5" onClick={() => ir(activa + 1)} aria-label="Ir a la tarjeta siguiente">
                <span>Deslizá para seguir</span>
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}

function Contenido({ t, resumen, p }: { t: ContenidoTarjeta; resumen: Resumen; p: PaletaWrapped }) {
  const sim = SIMBOLO_TARJETA[t.id]
  if (t.id === 'arquetipo') {
    return (
      <div className="wb-contenido">
        <p className="wb-eyebrow wb-a0">{t.eyebrow}</p>
        <div className="wb-a1 wb-marco-arq"><CartaEnArco arquetipo={resumen.arquetipo} p={p} ancho="100%" /></div>
        <h2 id={`wb-tit-${t.id}`} className="wb-nombre wb-a2">{t.numero}</h2>
        <p className="wb-etiqueta wb-a3">{t.etiqueta}</p>
        <p className="wb-frase wb-a4">{t.frase}</p>
      </div>
    )
  }
  const muestra = PLANTILLAS.find(x => x.id === resumen.energia.dominante)?.muestra || []
  return (
    <div className="wb-contenido">
      <p className="wb-eyebrow wb-a0">
        <Simbolo id="destello" color={p.dorado} tam={12} /> {t.eyebrow} <Simbolo id="destello" color={p.dorado} tam={12} />
      </p>
      {t.numero
        ? <>
          {t.id !== 'portada' && <Simbolo id={sim} color={p.acento} tam={56} className="wb-a0 wb-deco" />}
          <h2 id={`wb-tit-${t.id}`} className="wb-titulo-num">
            <span className={`wb-numero wb-a1 ${claseNumero(t.numero)}`}>{t.numero}</span>
            <span className="wb-etiqueta wb-a2">{t.etiqueta}</span>
          </h2>
        </>
        : <>
          <Simbolo id={sim} color={p.acento} tam={t.id === 'portada' ? 120 : 104} className="wb-a1 wb-simbolo-grande" />
          <h2 id={`wb-tit-${t.id}`} className={`wb-etiqueta-sola wb-a2${t.id === 'portada' ? ' wb-portada' : ''}`}>{t.etiqueta}</h2>
        </>}
      <p className="wb-frase wb-a3">{t.frase}</p>
      {t.lista && t.lista.length > 0 && (
        <ol className="wb-lista wb-a4">
          {t.lista.map((x, i) => (
            <li key={i}><b aria-hidden="true">{i + 1}</b><span className="wb-lista-nombre">{x.nombre}</span><small>{x.detalle}</small></li>
          ))}
        </ol>
      )}
      {t.id === 'color' && muestra.length > 0 && (
        <div className="wb-muestras wb-a4" aria-label={`Paleta de la plantilla ${t.numero}`}>
          {muestra.map(c => <i key={c} style={{ background: c }} />)}
        </div>
      )}
      {t.detalle && <p className="wb-detalle wb-a4">{t.detalle}</p>}
      {t.privada && (
        <p className="wb-privada wb-a4"><Simbolo id="candado" color={p.acento} tam={12} /> Solo vos ves esta tarjeta. No aparece en lo que compartís.</p>
      )}
    </div>
  )
}

/**
 * Resumen final: la tarjeta para compartir ("mirá lo que dice de mí mi trabajo").
 * Arriba la carta del arquetipo en el marco en arco, debajo el nombre grande, su frase y hasta 3 frases
 * personalizadas de su año (frasesTrabajo). Es la misma composición que la imagen 9:16 que se descarga.
 */
function TarjetaFinal({ t, resumen, p, preparar, onCerrar }: { t: ContenidoTarjeta; resumen: Resumen; p: PaletaWrapped; preparar: boolean; onCerrar: () => void }) {
  const a = ARQUETIPOS[resumen.arquetipo]
  const frases = frasesTrabajo(resumen)
  return (
    <div className="wb-final">
      <div className="wb-card" style={{ background: gradienteBlueHour(p, 30) }}>
        <div className="wb-card-grano" style={{ backgroundImage: GRANO }} aria-hidden="true" />
        <p className="wb-card-frase wb-a0">{t.eyebrow}</p>
        <div className="wb-card-marco wb-a1"><CartaEnArco arquetipo={resumen.arquetipo} p={p} alto="100%" /></div>
        <h2 id={`wb-tit-${t.id}`} className="wb-card-nombre wb-a2">{a.nombre}</h2>
        <p className="wb-card-energia wb-a2">de energía {ENERGIAS[resumen.energia.dominante].adjetivo}</p>
        <p className="wb-card-cita wb-a3">{a.frase}</p>
        <p className="wb-card-titulo wb-a3">{TITULO_COMPARTIR}</p>
        <ul className="wb-logros wb-a4">
          {frases.map(f => <li key={f}><Simbolo id="destello" color={p.dorado} tam={12} /><span>{f}</span></li>)}
        </ul>
        <p className="wb-hecho wb-a4"><Simbolo id="luna" color={p.acento} tam={14} /> <small>HECHO EN</small> <b>Luma</b></p>
      </div>
      <div className="wb-a5 wb-final-acciones">
        <Compartir resumen={resumen} p={p} preparar={preparar} />
        <button type="button" className="wb-btn wb-btn-texto" onClick={onCerrar}>Volver al inicio</button>
      </div>
    </div>
  )
}
