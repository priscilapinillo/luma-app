'use client'
// Compartir un link: abre el menú del celular; si no existe, lo copia. Reutilizable.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: cancela el menú → no pasa nada · navegador sin compartir → copia · sin permiso para
// copiar (http, webview de Instagram) → copia a la antigua y, si tampoco, muestra el link para copiarlo a mano · doble toque →
// se bloquea mientras el menú está abierto · "Copiado" vuelve solo al texto normal · sale de la página antes → no se rompe.
import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Share2 } from 'lucide-react'

export default function CompartirLink({ url, titulo, className, soloCopiar, texto }: { url: string; titulo?: string; className?: string; soloCopiar?: boolean; texto?: string }) {
  const [estado, setEstado] = useState<'' | 'copiado' | 'mano'>('')
  const candado = useRef(false), reloj = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (reloj.current) clearTimeout(reloj.current) }, [])

  async function copiar() {
    let ok = false
    try { await navigator.clipboard.writeText(url); ok = true } catch {
      try {
        const t = document.createElement('textarea'); t.value = url; t.style.cssText = 'position:fixed;opacity:0'
        document.body.appendChild(t); t.select(); ok = document.execCommand('copy'); t.remove()
      } catch {}
    }
    setEstado(ok ? 'copiado' : 'mano')
    if (reloj.current) clearTimeout(reloj.current)
    if (ok) reloj.current = setTimeout(() => setEstado(''), 2200)
  }
  async function tocar() {
    if (candado.current) return
    candado.current = true
    try {
      if (!soloCopiar && typeof navigator.share === 'function') {
        try { await navigator.share({ title: titulo, url }) } catch (e) { if ((e as Error)?.name !== 'AbortError') await copiar() }
      } else await copiar()
    } finally { candado.current = false }
  }
  if (estado === 'mano') return <input readOnly value={url} aria-label="Link para copiar" className={className} style={{ minWidth: 0, cursor: 'text' }} onFocus={e => e.currentTarget.select()}/>
  return (
    <button type="button" className={className} onClick={tocar} aria-live="polite">
      {estado === 'copiado' ? <><Check size={17}/>Link copiado</> : soloCopiar ? <><Copy size={17}/>{texto || 'Copiar link'}</> : <><Share2 size={17}/>{texto || 'Compartir'}</>}
    </button>
  )
}
