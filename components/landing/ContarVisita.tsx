'use client'
// Avisa "hubo una visita" a /api/visita, una vez por sesión del navegador. No muestra nada en pantalla.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: recargar o volver atrás → sessionStorage: no suma de nuevo · navegador que no
// deja usar sessionStorage (modo privado viejo) → se cuenta igual, una vez por carga · sin sendBeacon → fetch keepalive ·
// sin internet → se pierde esa visita sin error · la compu de desarrollo o una vista previa de Netlify → solo cuenta en
// lumaapp.lat · navegador automatizado (pruebas) → navigator.webdriver no cuenta · nunca frena ni retrasa la landing.
import { useEffect } from 'react'
import { origenDeVisita } from '@/lib/linksUtil'

export default function ContarVisita() {
  useEffect(() => {
    try {
      if (!/^(www\.)?lumaapp\.lat$/.test(location.hostname) || navigator.webdriver) return
      try { if (sessionStorage.getItem('luma-visita')) return; sessionStorage.setItem('luma-visita', '1') } catch {}
      const cuerpo = JSON.stringify({ origen: origenDeVisita() })
      if (!(navigator.sendBeacon && navigator.sendBeacon('/api/visita', new Blob([cuerpo], { type: 'application/json' }))))
        void fetch('/api/visita', { method: 'POST', body: cuerpo, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {})
    } catch {}
  }, [])
  return null
}
