'use client'
// Logo chiquito sobre la foto de perfil (idea 1). Se ve antes del nombre en la barra de la página de reservas.
// QUÉ HACE: 1) círculo abajo a la derecha de la foto; 2) si no hay logo, una pregunta: "¿Tenés un logo? Ponelo acá";
// 3) tocar el círculo abre la galería del celular; 4) con logo, tocarlo muestra Cambiar y Quitar; 5) se guarda solo.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: doble toque o subir dos a la vez → se bloquea mientras sube, con ruedita · cancela el
// selector → no pasa nada · elige dos veces el mismo archivo → el campo se limpia · foto rara, pesada o sin internet →
// mensaje claro y queda el logo anterior · link roto → vuelve el ícono de cámara · logo transparente → queda transparente, sin fondo ni sombra · logo no cuadrado → entra entero y centrado, con un aviso que recomienda uno cuadrado ·
// cierra la pregunta → no vuelve en ese dispositivo · sin localStorage → se puede cerrar igual · sale de la pantalla
// mientras sube → no se rompe · quitar sin querer → se puede volver a subir; el archivo se borra recién al guardar ·
// teclado y lector → botones con nombre, Escape cierra el menú · celular chico → la pregunta va abajo, no tapa campos.
import { useEffect, useRef, useState } from 'react'
import { Camera, X } from 'lucide-react'
import { subirImagenPerfil } from '@/lib/imagenesPerfil'
import { toast } from '@/components/ToastProvider'

const CLAVE = 'luma-logo-pregunta'

export default function LogoMini({ foto, logo, alCambiar, children }: { foto: React.ReactNode; logo: string; alCambiar: (url: string) => void; children: React.ReactNode }) {
  const campo = useRef<HTMLInputElement>(null)
  const candado = useRef(false), vivo = useRef(true)
  const [subiendo, setSubiendo] = useState(false)
  const [menu, setMenu] = useState(false)
  const [pregunta, setPregunta] = useState(false)
  const [roto, setRoto] = useState('')

  useEffect(() => {
    vivo.current = true
    const id = setTimeout(() => { try { setPregunta(!localStorage.getItem(CLAVE)) } catch { setPregunta(true) } }, 0)
    return () => { vivo.current = false; clearTimeout(id) }
  }, [])
  useEffect(() => {
    if (!menu) return
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [menu])

  function cerrarPregunta() { setPregunta(false); try { localStorage.setItem(CLAVE, 'cerrada') } catch {} }
  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || candado.current) return
    candado.current = true; setSubiendo(true); setMenu(false)
    try {
      // ¿es cuadrado? (si no se puede medir, no se avisa nada)
      let alargado = false
      try { const b = await createImageBitmap(file); alargado = Math.max(b.width, b.height) / Math.min(b.width, b.height) > 1.25; b.close() } catch {}
      const url = await subirImagenPerfil(file, 'logo')
      if (!vivo.current) return
      alCambiar(url); cerrarPregunta()
      toast(alargado ? 'Listo. Tu logo no es cuadrado: entra entero en el círculo, pero se ve más chico. Si tenés uno cuadrado, se va a ver mejor.' : 'Tu logo ya está en la barra de tu página.', 'success')
    } catch (err) { toast(err instanceof Error ? err.message : 'No se pudo subir el logo.', 'error') }
    finally { candado.current = false; if (vivo.current) setSubiendo(false) }
  }
  const hay = !!logo && roto !== logo

  return (
    <div className="avatar-wrap lm">
      <style>{`
        .lm{flex-wrap:wrap}
        .lm-foto{position:relative;flex-shrink:0}
        .lm-btn{position:absolute;right:-9px;bottom:-9px;width:44px;height:44px;border:none;background:none;padding:0;cursor:pointer;display:flex;align-items:center;justify-content:center}
        .lm-btn>span{width:32px;height:32px;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#FFFCF7;color:#27344A;border:2px solid var(--bg-card);box-shadow:0 3px 10px rgba(var(--shadow-rgb),.28);transition:transform .18s}
        .lm-btn .lm-con{background:none;border-color:transparent;box-shadow:none}
        .lm-btn:active>span{transform:scale(.92)}
        .lm-btn:focus-visible{outline:none}.lm-btn:focus-visible>span{outline:2px solid var(--accent);outline-offset:1px}
        .lm-btn img{width:100%;height:100%;object-fit:cover;object-position:center;display:block}
        .lm-gira{width:15px;height:15px;border-radius:50%;border:2px solid #C9C0D9;border-top-color:#27344A;animation:lmGira .8s linear infinite}
        @keyframes lmGira{to{transform:rotate(360deg)}}
        .lm-datos{flex:1;min-width:160px}
        .lm-globo{position:relative;flex-basis:100%;margin-top:-2px;display:flex}
        .lm-globo>div{position:relative;display:flex;align-items:center;gap:4px;margin-left:30px;background:var(--saludo-bg);color:var(--text-primary);border-radius:16px;padding:0 4px 0 14px;font-size:13px;font-weight:700;animation:lmEntra .3s cubic-bezier(.3,1.3,.5,1) both}
        .lm-globo>div::before{content:'';position:absolute;left:16px;top:-6px;width:14px;height:14px;background:inherit;border-radius:3px;transform:rotate(45deg)}
        .lm-globo button{position:relative;min-height:44px;border:none;background:none;color:inherit;font:inherit;cursor:pointer;padding:0 8px}
        .lm-globo .lm-x{width:44px;display:flex;align-items:center;justify-content:center;padding:0;opacity:.7}
        .lm-globo .lm-quitar{color:#A24B47}
        html.dark .lm-globo .lm-quitar{color:#F0B0AB}
        @keyframes lmEntra{from{opacity:0;transform:translateY(-6px) scale(.96)}to{opacity:1;transform:none}}
        @media (prefers-reduced-motion:reduce){.lm-globo>div{animation:none}.lm-btn>span{transition:none}}
      `}</style>
      <div className="lm-foto">
        {foto}
        <button type="button" className="lm-btn" disabled={subiendo} aria-expanded={hay ? menu : undefined}
          aria-label={subiendo ? 'Subiendo tu logo' : hay ? 'Tu logo: cambiar o quitar' : 'Subir tu logo'}
          onClick={() => hay ? setMenu(m => !m) : campo.current?.click()}>
          <span className={hay && !subiendo ? "lm-con" : undefined}>{subiendo ? <i className="lm-gira"/> : hay ? <img src={logo} alt="" onError={() => setRoto(logo)}/> : <Camera size={15}/>}</span>
        </button>
        <input ref={campo} type="file" accept="image/*" hidden onChange={elegir}/>
      </div>
      <div className="lm-datos">{children}</div>
      {hay && menu && !subiendo && (
        <div className="lm-globo"><div>
          <button type="button" onClick={() => campo.current?.click()}>Cambiar logo</button>
          <button type="button" className="lm-quitar" onClick={() => { setMenu(false); alCambiar(''); toast('Quitaste tu logo.', 'success') }}>Quitar</button>
        </div></div>
      )}
      {!hay && pregunta && !subiendo && (
        <div className="lm-globo"><div>
          <button type="button" style={{ padding: 0 }} onClick={() => campo.current?.click()}>¿Tenés un logo? Ponelo acá (mejor cuadrado)</button>
          <button type="button" className="lm-x" aria-label="Cerrar la pregunta del logo" onClick={cerrarPregunta}><X size={15}/></button>
        </div></div>
      )}
    </div>
  )
}
