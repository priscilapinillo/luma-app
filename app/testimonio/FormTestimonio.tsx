'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  validar, largo, mensajeError, TOPES_TESTIMONIO, BORRADOR_TESTIMONIO, SIN_INTERNET, ERROR_GENERAL,
} from '@/lib/testimonios'

// Formulario de testimonio (16/12).
//
// QUÉ HACE, PASO A PASO
// 1. Al abrir, recupera el borrador guardado en este navegador (si cerraste o recargaste a mitad, no perdés lo escrito).
// 2. Mientras escribís, guarda el borrador (cada cambio) y muestra el contador "123 / 1200".
// 3. Al tocar "Enviar": valida en la pantalla (mismas reglas que el servidor), bloquea el botón y manda.
// 4. Si sale bien: borra el borrador y muestra "Gracias". Si falla: el texto queda, y el mensaje dice qué pasó y cómo seguir.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// 1. Doble toque o 100 toques → el botón se bloquea mientras envía (ref, no solo estado) y el servidor no duplica.
// 2. Sin internet → aviso sin borrar el texto; el botón vuelve a estar activo para reintentar.
// 3. Conexión lenta → el botón dice "Enviando…" y se corta a los 15 s con un mensaje para reintentar.
// 4. El servidor falla → mensaje general y el texto sigue ahí.
// 5. Recarga, atrás o cierre a mitad → borrador en localStorage; al volver aparece lo escrito.
// 6. Dos pestañas → cada una tiene el borrador; si mandan el mismo texto, el servidor devuelve el mismo testimonio.
// 7. localStorage bloqueado (modo privado) → try/catch: funciona igual, solo sin borrador.
// 8. Texto vacío, corto o largo → error debajo del campo, asociado con aria-describedby.
// 9. Emojis → el contador cuenta como la base (un emoji = 1).
// 10. Nombre larguísimo → tope en el campo (maxLength) + validación.
// 11. Texto sin espacios muy largo → overflow-wrap:anywhere (no rompe el ancho).
// 12. Bots → campo trampa invisible (fuera de pantalla, sin tab, aria-hidden) + 3 s mínimos.
// 13. Envío antes de 3 s → el servidor responde "Esperá un segundito" y se puede reintentar.
// 14. Tope de 3 por día → mensaje amable con Instagram.
// 15. Pantalla chica / teclado del celu → columna de 560 px máximo, textarea que crece, botón de 52 px.
// 16. La fuente Avigea no carga → cae a Cormorant Garamond / serif sin romper el diseño.
// 17. Accesibilidad → labels reales, foco visible, el resultado se anuncia (aria-live), respeta reducir movimiento.

const ESPERA_MAX_MS = 15000

export default function FormTestimonio() {
  const [texto, setTexto] = useState('')
  const [nombre, setNombre] = useState('')
  const [sitio, setSitio] = useState('')            // trampa para bots
  const [errores, setErrores] = useState<{ texto?: string; nombre?: string }>({})
  const [aviso, setAviso] = useState('')
  const [estado, setEstado] = useState<'escribiendo' | 'enviando' | 'listo'>('escribiendo')
  const enviando = useRef(false)
  const abierto = useRef(0)
  const cargado = useRef(false)

  // 1. recupera el borrador
  useEffect(() => {
    abierto.current = Date.now()
    try {
      const b = JSON.parse(localStorage.getItem(BORRADOR_TESTIMONIO) || 'null')
      if (b && typeof b.texto === 'string') setTexto(b.texto.slice(0, 5000))
      if (b && typeof b.nombre === 'string') setNombre(b.nombre.slice(0, TOPES_TESTIMONIO.nombre))
    } catch { /* sin borrador */ }
    cargado.current = true
  }, [])

  // 2. guarda el borrador (después de recuperarlo, para no pisarlo con vacío)
  useEffect(() => {
    if (!cargado.current || estado === 'listo') return
    try {
      if (texto || nombre) localStorage.setItem(BORRADOR_TESTIMONIO, JSON.stringify({ texto, nombre }))
      else localStorage.removeItem(BORRADOR_TESTIMONIO)
    } catch { /* modo privado */ }
  }, [texto, nombre, estado])

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (enviando.current) return
    const v = validar(texto, nombre)
    setErrores(v.errores)
    setAviso('')
    if (v.errores.texto || v.errores.nombre) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { setAviso(SIN_INTERNET); return }

    enviando.current = true
    setEstado('enviando')
    const corte = new AbortController()
    const reloj = setTimeout(() => corte.abort(), ESPERA_MAX_MS)
    try {
      const r = await fetch('/api/testimonios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto: v.texto, nombre: v.nombre, sitio, abierto: Date.now() - abierto.current }),
        signal: corte.signal,
      })
      const d = await r.json().catch(() => ({}))
      if (r.ok && d.ok) {
        try { localStorage.removeItem(BORRADOR_TESTIMONIO) } catch { /* nada */ }
        setEstado('listo')
        return
      }
      if (d.errores) setErrores(d.errores)
      setAviso(d.errores ? '' : d.mensaje || mensajeError(d.motivo))
      setEstado('escribiendo')
    } catch {
      setAviso(navigator.onLine === false ? SIN_INTERNET : 'Tardó demasiado o se cortó la conexión. Tu texto sigue acá, probá de nuevo.')
      setEstado('escribiendo')
    } finally {
      clearTimeout(reloj)
      enviando.current = false
    }
  }

  const cuenta = largo(texto.trim())
  const pasado = cuenta > TOPES_TESTIMONIO.max

  return (
    <main className="tt">
      <style>{`
        @font-face{font-family:'Avigea';src:url('/fonts/Avigea.ttf') format('truetype');font-display:swap}
        .tt{min-height:100vh;min-height:100dvh;background:#F5EEE4;color:#27344A;font-family:'Inter',sans-serif;padding:40px 20px 64px}
        .tt-in{max-width:560px;margin:0 auto}
        .tt-logo{font-family:'Avigea','Cormorant Garamond',serif;font-size:34px;color:#27344A;text-decoration:none}
        .tt h1{margin:26px 0 8px;font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;font-size:clamp(36px,9vw,52px);line-height:.95}
        .tt-sub{margin:0 0 24px;color:#4C5580;font-size:15.5px;line-height:1.5}
        .tt-card{background:#FFFCF7;border:1px solid #E6DCCE;border-radius:24px;padding:22px;box-shadow:0 18px 44px rgba(39,52,74,.10)}
        .tt label{display:block;font-size:14px;font-weight:700;margin:0 0 8px}
        .tt label small{font-weight:500;color:#6E7388}
        .tt textarea,.tt input{width:100%;box-sizing:border-box;border:1px solid #E6DCCE;border-radius:14px;background:#fff;color:#27344A;font:inherit;font-size:16px;padding:12px 14px;outline:none;overflow-wrap:anywhere}
        .tt textarea{min-height:180px;resize:vertical;line-height:1.5}
        .tt textarea:focus,.tt input:focus{border-color:#626B91;box-shadow:0 0 0 3px rgba(98,107,145,.18)}
        .tt-fila{display:flex;justify-content:space-between;gap:10px;margin:6px 0 18px;font-size:12.5px;color:#6E7388}
        .tt-fila .pasado{color:#A65A6E;font-weight:700}
        .tt-err{color:#A65A6E;font-size:13px;font-weight:600}
        .tt-trampa{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
        .tt-btn{width:100%;min-height:52px;border:none;border-radius:16px;background:#27344A;color:#F0E6D8;font:inherit;font-size:16px;font-weight:800;cursor:pointer;margin-top:6px}
        .tt-btn:disabled{opacity:.6;cursor:wait}
        .tt-btn:focus-visible,.tt-volver:focus-visible{outline:3px solid #D6A6A5;outline-offset:3px}
        .tt-aviso{margin:14px 0 0;padding:12px 14px;border-radius:14px;background:#F6E6E8;color:#7A3B4C;font-size:14px;line-height:1.45}
        .tt-nota{margin:16px 0 0;font-size:13px;color:#6E7388;line-height:1.5}
        .tt-gracias{text-align:center;padding:12px 4px}
        .tt-gracias h2{margin:0 0 8px;font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;font-size:38px;line-height:1}
        .tt-gracias p{margin:0 0 18px;color:#4C5580;line-height:1.5}
        .tt-volver{display:inline-flex;align-items:center;min-height:48px;padding:0 20px;border-radius:14px;background:#27344A;color:#F0E6D8;text-decoration:none;font-weight:700}
        @media (prefers-reduced-motion:no-preference){.tt-card{animation:ttEntra .5s cubic-bezier(.2,.8,.2,1) both}}
        @keyframes ttEntra{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
      `}</style>
      <div className="tt-in">
        <Link href="/" className="tt-logo">Luma</Link>
        <h1>Contame cómo te va con Luma</h1>
        <p className="tt-sub">Qué usás, qué te resolvió y qué cambió en tu trabajo. Lo leo antes de publicarlo en la página de Luma.</p>

        <div className="tt-card" aria-live="polite">
          {estado === 'listo' ? (
            <div className="tt-gracias">
              <h2>Gracias</h2>
              <p>Me llegó tu testimonio. Lo leo y, si lo publico, va a aparecer en la página de Luma.</p>
              <Link href="/" className="tt-volver">Ir a Luma</Link>
            </div>
          ) : (
            <form onSubmit={enviar} noValidate>
              <label htmlFor="tt-texto">Tu testimonio</label>
              <textarea id="tt-texto" value={texto} onChange={e => setTexto(e.target.value)}
                aria-invalid={!!errores.texto} aria-describedby="tt-texto-ayuda"
                placeholder="Por ejemplo: antes anotaba los turnos en un cuaderno y ahora…" />
              <div className="tt-fila" id="tt-texto-ayuda">
                <span className="tt-err">{errores.texto || ''}</span>
                <span className={pasado ? 'pasado' : ''}>{cuenta} / {TOPES_TESTIMONIO.max}</span>
              </div>

              <label htmlFor="tt-nombre">Tu nombre <small>(opcional: si lo dejás vacío, sale como anónimo)</small></label>
              <input id="tt-nombre" value={nombre} maxLength={TOPES_TESTIMONIO.nombre} autoComplete="name"
                onChange={e => setNombre(e.target.value)} aria-invalid={!!errores.nombre} aria-describedby="tt-nombre-ayuda"
                placeholder="Ej: Carolina, tarotista" />
              <div className="tt-fila" id="tt-nombre-ayuda"><span className="tt-err">{errores.nombre || ''}</span></div>

              <div className="tt-trampa" aria-hidden="true">
                <label htmlFor="tt-sitio">No completar</label>
                <input id="tt-sitio" tabIndex={-1} autoComplete="off" value={sitio} onChange={e => setSitio(e.target.value)} />
              </div>

              <button className="tt-btn" type="submit" disabled={estado === 'enviando'}>
                {estado === 'enviando' ? 'Enviando…' : 'Enviar testimonio'}
              </button>
              {aviso && <p className="tt-aviso" role="alert">{aviso || ERROR_GENERAL}</p>}
              <p className="tt-nota">Lo que escribís se guarda en este dispositivo hasta que lo mandes, así no se pierde si cerrás la página.</p>
            </form>
          )}
        </div>
      </div>
    </main>
  )
}
