'use client'
// Wrapped Brujil en el Inicio (dashboard): pop-up de la primera vez + widget chiquito para abrirlo cuando quiera.
//
// QUÉ DEBE HACER, PASO A PASO
// 1. Si la ventana está cerrada: no mostrar nada (ni pedir nada a la API).
// 2. Si es la primera vez (sin estado): pop-up "Tu Wrapped Brujil ya está listo" con "Ver" y "Ver más tarde".
//    - "Ver" → estado "visto" y abre /wrapped-brujil.
//    - "Ver más tarde" (o Esc, o tocar afuera) → estado "pendiente": el pop-up no vuelve, queda el widget.
// 3. Con estado: widget que dice "Te espera" (pendiente), "Seguí donde quedaste" (visto) o "Volver a verlo" (completado).
//
// LAS FORMAS DE ROMPERSE Y CÓMO SE EVITA
//  1-2. Doble toque o spam en "Ver" / "Ver más tarde": useAccionUnica + botones deshabilitados mientras procesa.
//  3.   Cargando: no se muestra nada hasta saber el estado (así el pop-up no aparece y desaparece).
//  4-5. API caída / sin internet: no se insiste con el pop-up; queda el widget "pendiente" (decidirInicio).
//  10.  Tema claro u oscuro del panel: la tarjeta usa la paleta Blue Hour de noche con texto crema (contraste fijo).
//  11.  Pantallas: el pop-up entra en 320 px de ancho y en celular acostado (scroll interno si hace falta).
//  12.  Sesión vencida: la API dice 401 → no se muestra nada (el Inicio ya maneja la sesión).
//  13.  Recarga a mitad: el estado se guarda en el dispositivo ANTES de pedirle nada a la base.
//  14.  Dos pestañas: si elige en una, el pop-up se cierra en la otra (BroadcastChannel / storage).
//  16.  Accesibilidad: role="dialog" + aria-modal, foco en "Ver", Tab no se escapa del pop-up, Esc = más tarde,
//       botones de 48 px, sin animaciones si se pide menos movimiento.
//  17.  La ventana termina con el Inicio abierto: el chequeo por minuto hace desaparecer el widget.
import { useCallback, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAccionUnica } from '@/lib/useAccionUnica'
import { decidirInicio, type EstadoWrapped } from '@/lib/wrapped/motor'
import { edicionActual, reiniciarEstadoLocal, useEstadoWrapped, useVentanaWrapped } from '@/lib/wrapped/cliente'
import Simbolo from './Simbolo'
import { GRANO } from './Fondo'

// Paleta Blue Hour de noche (tokens del panel: #27344A, #4C5580, #A99BB8, #D6A6A5, dorado #C9A55C, crema #F5EEE4)
const NOCHE = 'radial-gradient(ellipse 70% 80% at 85% 10%, rgba(214,166,165,.35), transparent 65%), linear-gradient(135deg, #1F2A3D, #27344A 45%, #4C5580)'
const CREMA = '#F5EEE4', DORADO = '#E2C58B', LAVANDA = '#C9BEDA'

export default function WrappedInicio() {
  const router = useRouter()
  const ventana = useVentanaWrapped()
  const { estado, cargando, sinConexion, activaServidor, avanzar } = useEstadoWrapped(ventana === true)
  const { correr, ocupado } = useAccionUnica(700)
  const verRef = useRef<HTMLButtonElement | null>(null)

  // Solo en desarrollo: /dashboard?wrapped=reiniciar borra el estado guardado en este dispositivo (para volver a ver el pop-up).
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return
    const q = new URLSearchParams(window.location.search)
    if (q.get('wrapped') === 'reiniciar') { reiniciarEstadoLocal(); q.delete('wrapped'); history.replaceState(null, '', `${location.pathname}${q.toString() ? `?${q}` : ''}`); location.reload() }
  }, [])

  const { popup, widget } = decidirInicio({ ventanaActiva: ventana === true && activaServidor, cargando, estado, sinConexion })

  // desdeElPrincipio: "Ver" y "Volver a verlo" arrancan en la portada; "Seguir" retoma la última tarjeta vista.
  const abrir = (desdeElPrincipio: boolean) => correr(async () => {
    avanzar('visto') // queda guardado en el dispositivo al instante; la base se actualiza en segundo plano
    router.push(desdeElPrincipio ? '/wrapped-brujil#t-1' : '/wrapped-brujil')
  })
  const masTarde = useCallback(() => correr(() => avanzar('pendiente')), [correr, avanzar])

  useEffect(() => {
    if (!popup) return
    verRef.current?.focus()
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') masTarde() }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [popup, masTarde])

  if (popup) {
    return (
      <div className="wbi-fondo" onClick={masTarde}>
        <div role="dialog" aria-modal="true" aria-labelledby="wbi-titulo" aria-describedby="wbi-texto" className="wbi-pop"
          onClick={e => e.stopPropagation()}
          onKeyDown={e => {
            if (e.key !== 'Tab') return
            const bs = Array.from(e.currentTarget.querySelectorAll('button'))
            const i = bs.indexOf(document.activeElement as HTMLButtonElement)
            e.preventDefault(); bs[(i + (e.shiftKey ? -1 : 1) + bs.length) % bs.length]?.focus()
          }}
          style={{ background: NOCHE }}>
          <div className="wbi-grano" style={{ backgroundImage: GRANO }} aria-hidden="true" />
          <Estrellitas />
          <Simbolo id="luna" color={DORADO} tam={58} className="wbi-luna" />
          <p className="wbi-eyebrow">Wrapped Brujil {edicionActual()}</p>
          <h2 id="wbi-titulo" className="wbi-titulo">Tu Wrapped Brujil ya está listo</h2>
          <p id="wbi-texto" className="wbi-texto">Tu año en Luma, leído como una tirada: tus minutos, tu hora bruja, tu arquetipo y tu energía.</p>
          <div className="wbi-botones">
            <button ref={verRef} type="button" className="wbi-btn wbi-ver" onClick={() => abrir(true)} disabled={ocupado}>Ver</button>
            <button type="button" className="wbi-btn wbi-luego" onClick={masTarde} disabled={ocupado}>Ver más tarde</button>
          </div>
        </div>
        <style>{ESTILOS}</style>
      </div>
    )
  }

  if (!widget) return null
  const txt: Record<EstadoWrapped, { titulo: string; accion: string }> = {
    pendiente: { titulo: 'Tu Wrapped Brujil te espera', accion: 'Ver ahora' },
    visto: { titulo: 'Seguí donde quedaste', accion: 'Seguir' },
    completado: { titulo: 'Tu Wrapped Brujil', accion: 'Volver a verlo' },
  }
  return (
    <>
      <button type="button" className="wbi-widget" style={{ background: NOCHE }} onClick={() => abrir(widget !== 'visto')} disabled={ocupado}
        aria-label={`${txt[widget].titulo}. ${txt[widget].accion}`}>
        <span className="wbi-grano" style={{ backgroundImage: GRANO }} aria-hidden="true" />
        <span className="wbi-w-icono" aria-hidden="true"><Simbolo id="hora" color={DORADO} tam={26} /></span>
        <span className="wbi-w-textos">
          <small>Wrapped Brujil {edicionActual()}{widget === 'pendiente' ? ' · pendiente' : ''}</small>
          <b>{txt[widget].titulo}</b>
        </span>
        <span className="wbi-w-accion">{txt[widget].accion}
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      </button>
      <style>{ESTILOS}</style>
    </>
  )
}

function Estrellitas() {
  const pts = [[12, 18, 1.4], [86, 14, 1.8], [72, 34, 1], [20, 70, 1.2], [90, 78, 1.5], [48, 10, 1], [8, 44, 1], [62, 86, 1.1]]
  return (
    <svg className="wbi-estrellas" width="100%" height="100%" aria-hidden="true">
      {pts.map(([x, y, r], i) => <circle key={i} cx={`${x}%`} cy={`${y}%`} r={r * 1.4} fill={i % 3 ? CREMA : DORADO} opacity={0.5 + (i % 3) * 0.15} />)}
    </svg>
  )
}

const ESTILOS = `
@font-face{font-family:'Avigea';src:url('/fonts/Avigea.ttf') format('truetype');font-display:swap}
.wbi-fondo{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(15,20,32,.62);backdrop-filter:blur(5px);overflow-y:auto}
.wbi-pop{position:relative;overflow:hidden;width:100%;max-width:380px;border-radius:26px;padding:30px 24px 22px;text-align:center;color:${CREMA};box-shadow:0 30px 80px rgba(0,0,0,.45);animation:wbi-entrar .5s cubic-bezier(.2,.7,.2,1) both;margin:auto}
.wbi-grano{position:absolute;inset:0;opacity:.16;mix-blend-mode:overlay;background-size:160px;pointer-events:none}
.wbi-estrellas{position:absolute;inset:0;pointer-events:none}
.wbi-pop>*:not(.wbi-grano):not(.wbi-estrellas){position:relative}
.wbi-luna{filter:drop-shadow(0 0 18px rgba(226,197,139,.55));margin:0 auto 6px;display:block}
.wbi-eyebrow{margin:6px 0 0;font:700 11px Inter,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:${DORADO}}
.wbi-titulo{margin:10px 0 0;font-family:'Avigea','Cormorant Garamond',Georgia,serif;font-weight:400;font-size:clamp(34px,10vw,44px);line-height:.95;color:${CREMA}}
.wbi-texto{margin:12px auto 0;max-width:30ch;font:400 14.5px/1.5 Inter,sans-serif;color:${LAVANDA}}
.wbi-botones{display:flex;flex-direction:column;gap:8px;margin-top:22px}
.wbi-btn{min-height:48px;border-radius:999px;font:700 15px Inter,sans-serif;cursor:pointer}
.wbi-ver{border:0;background:${DORADO};color:#1F2A3D}
.wbi-luego{border:1px solid rgba(245,238,228,.35);background:transparent;color:${CREMA}}
.wbi-btn:focus-visible,.wbi-widget:focus-visible{outline:3px solid ${DORADO};outline-offset:3px}
.wbi-btn:disabled,.wbi-widget:disabled{opacity:.6;cursor:progress}
.wbi-widget{position:relative;overflow:hidden;width:100%;display:flex;align-items:center;gap:12px;min-height:60px;margin:0 0 14px;padding:10px 14px;border:0;border-radius:18px;color:${CREMA};text-align:left;cursor:pointer;font-family:Inter,sans-serif;box-shadow:0 8px 24px rgba(31,42,61,.22)}
.wbi-widget>*:not(.wbi-grano){position:relative}
.wbi-w-icono{width:40px;height:40px;flex-shrink:0;border-radius:12px;display:grid;place-items:center;background:rgba(245,238,228,.1);border:1px solid rgba(226,197,139,.4)}
.wbi-w-textos{flex:1;min-width:0;display:flex;flex-direction:column}
.wbi-w-textos small{font-size:10px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:${DORADO}}
.wbi-w-textos b{font-family:'Avigea','Cormorant Garamond',Georgia,serif;font-weight:400;font-size:22px;line-height:1.05;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wbi-w-accion{display:flex;align-items:center;gap:4px;flex-shrink:0;font-size:12.5px;font-weight:700;color:${CREMA};padding:8px 12px;border-radius:999px;background:rgba(245,238,228,.12)}
@media (max-width:360px){.wbi-w-accion{padding:8px}.wbi-w-textos b{font-size:19px}}
@keyframes wbi-entrar{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.wbi-pop{animation:none}}
`
