'use client'
// Vista previa de la página de ventas dentro del panel: la MISMA vista que la pública (MembresiaVista), con lo que está
// escrito en pantalla aunque no esté guardado, y los datos reales de sus cursos.
// QUÉ HACE: 1) junta los datos con su sesión (juntarDatosMembresia); 2) abre a pantalla completa, con una barra arriba
// "Vista previa" y Cerrar; 3) arriba puede elegir verla como celular o como compu (en pantallas grandes).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: doble toque en "Vista previa" → la abre una sola vez · tarda → "Armando la vista
// previa…" · falla → mensaje con Reintentar · Escape → cierra · los botones de adentro no
// navegan (previa) · el fondo del panel no se mueve mientras está abierta · foco: va a Cerrar al abrir y vuelve al botón
// al cerrar · reducir movimiento → sin animación · sin cursos todavía → igual se arma, con lo que haya.
import { useEffect, useRef, useState } from 'react'
import { Monitor, Smartphone, X } from 'lucide-react'
import MembresiaVista, { type DatosMembresiaPublica } from '@/components/publica/MembresiaVista'
import { createClient } from '@/lib/supabase'
import { juntarDatosMembresia, type PerfilMembresia } from '@/lib/membresiaDatos'
import { temaPagina } from '@/lib/plantillas'
import type { Membresia } from '@/lib/membresia'

export type PerfilPrevia = PerfilMembresia & { template: string | null; template_modo: string | null; fondo_estilo: string | null }

export default function VistaPreviaMembresia({ m, perfil, onCerrar }: { m: Membresia; perfil: PerfilPrevia; onCerrar: () => void }) {
  const [d, setD] = useState<DatosMembresiaPublica | null>(null)
  const [error, setError] = useState(false)
  const [intento, setIntento] = useState(0)
  const [ancho, setAncho] = useState<'cel' | 'compu'>('cel')
  const [ahora] = useState(() => Date.now())
  const cerrarRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let vivo = true
    juntarDatosMembresia(createClient(), m, perfil).then(x => { if (vivo) { setD(x); setError(false) } }, () => { if (vivo) setError(true) })
    return () => { vivo = false }
  }, [m, perfil, intento])

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    cerrarRef.current?.focus()
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', tecla)
    const scroll = document.body.style.overflow; document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', tecla)
      document.body.style.overflow = scroll
      antes?.focus?.()
    }
  }, [onCerrar])

  const tema = temaPagina(perfil.template, perfil.template_modo, perfil.fondo_estilo)
  return (
    <div className="vpm" role="dialog" aria-modal="true" aria-label="Vista previa de la página de ventas">
      <style>{CSS}</style>
      <div className="vpm-barra">
        <b>Vista previa</b><span>Así la ve quien entra. Lo que no guardaste también se ve acá.</span>
        <div className="vpm-anchos" role="group" aria-label="Tamaño">
          <button type="button" aria-pressed={ancho === 'cel'} onClick={() => setAncho('cel')} aria-label="Como celular"><Smartphone size={16}/></button>
          <button type="button" aria-pressed={ancho === 'compu'} onClick={() => setAncho('compu')} aria-label="Como compu"><Monitor size={16}/></button>
        </div>
        <button ref={cerrarRef} type="button" className="vpm-x" onClick={onCerrar} aria-label="Cerrar vista previa"><X size={20}/></button>
      </div>
      <div className="vpm-lienzo">
        {error ? <div className="vpm-msj">No pudimos armar la vista previa. Revisá tu conexión.<button type="button" onClick={() => { setError(false); setIntento(n => n + 1) }}>Reintentar</button></div>
          : !d ? <div className="vpm-msj">Armando la vista previa…</div>
          : <div className={`vpm-marco ${ancho}`}><MembresiaVista d={d} tema={tema} hrefUnirme="#" ahoraServidor={ahora} previa/></div>}
      </div>
    </div>
  )
}

const CSS = `
.vpm{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;background:#15131c;animation:vpmIn .22s ease}
@keyframes vpmIn{from{opacity:0}to{opacity:1}}
.vpm-barra{display:flex;align-items:center;gap:10px;padding:8px 10px 8px 16px;padding-top:calc(8px + env(safe-area-inset-top));color:#fff;font-family:inherit}
.vpm-barra b{font-size:14px;flex-shrink:0}
.vpm-barra span{flex:1;min-width:0;font-size:12px;opacity:.7;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vpm-anchos{display:none;gap:4px;padding:3px;border-radius:99px;background:rgba(255,255,255,.1)}
.vpm-anchos button{width:36px;height:32px;border:none;border-radius:99px;background:none;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;opacity:.6}
.vpm-anchos button[aria-pressed=true]{background:rgba(255,255,255,.2);opacity:1}
@media(min-width:900px){.vpm-anchos{display:flex}}
.vpm-x{width:44px;height:44px;flex-shrink:0;border:none;border-radius:50%;background:rgba(255,255,255,.12);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer}
.vpm-x:focus-visible,.vpm-anchos button:focus-visible{outline:2px solid #fff;outline-offset:2px}
.vpm-lienzo{flex:1;overflow:auto;overscroll-behavior:contain;display:flex;justify-content:center}
.vpm-marco{width:100%;min-height:100%;background:#fff}
@media(min-width:900px){.vpm-marco.cel{width:400px;margin:16px 0;border-radius:28px;overflow:hidden;min-height:auto;height:max-content}}
.vpm-msj{margin:auto;color:#fff;font-size:14px;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;padding:20px}
.vpm-msj button{min-height:44px;padding:0 18px;border:none;border-radius:12px;background:#fff;color:#111;font-weight:700;cursor:pointer}
@media(prefers-reduced-motion:reduce){.vpm{animation:none}}
`
