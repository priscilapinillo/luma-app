'use client'

// Puertas de entrada al diagnóstico desde la landing: bloque bajo el video, link en los planes y pop-up (una sola vez).
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { CLAVE_DIAGNOSTICO } from '@/lib/diagnostico'

const CLAVE_POPUP = 'luma-diagnostico-popup'

export function BloqueDiagnostico() {
  return (
    <section className="ln-wrap" style={{ paddingTop: 40, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }} aria-label="Diagnóstico gratis">
      <p style={{ fontSize: 17, maxWidth: 440, lineHeight: 1.5 }}>¿Todavía no sabés si Luma es para vos?</p>
      <Link href="/diagnostico" style={{ background: '#27344A', color: '#F0E6D8', borderRadius: 99, minHeight: 54, padding: '0 28px', display: 'inline-flex', alignItems: 'center', fontWeight: 700, fontSize: 16, textDecoration: 'none' }}>Hacé el diagnóstico gratis</Link>
      <span style={{ fontSize: 13.5, opacity: 0.7 }}>Te contamos qué le falta a tu consultorio para llenarse.</span>
    </section>
  )
}

export function LinkDiagnosticoPlanes() {
  return (
    <p style={{ textAlign: 'center', fontSize: 15, marginTop: 8 }}>
      ¿No sabés cuál elegir? <Link href="/diagnostico" style={{ fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 }}>Hacé el diagnóstico gratis</Link>
    </p>
  )
}

function yaVisto(): boolean {
  try { return !!localStorage.getItem(CLAVE_DIAGNOSTICO) || !!localStorage.getItem(CLAVE_POPUP) } catch { return false }
}
function marcar() { try { localStorage.setItem(CLAVE_POPUP, '1') } catch {} }

// Pop-up: aparece una sola vez, cerca del final de la página (o si el mouse sale por arriba en compu).
export function PopupDiagnostico() {
  const [ver, setVer] = useState(false)
  useEffect(() => {
    if (yaVisto()) return
    let listo = false
    const abrir = () => { if (listo || yaVisto()) return; listo = true; setVer(true); marcar() }
    const scroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight
      if (total > 800 && window.scrollY > total * 0.82) abrir()
    }
    const salir = (e: MouseEvent) => { if (e.clientY <= 0 && window.scrollY > 1200) abrir() }
    window.addEventListener('scroll', scroll, { passive: true })
    document.addEventListener('mouseleave', salir)
    return () => { window.removeEventListener('scroll', scroll); document.removeEventListener('mouseleave', salir) }
  }, [])
  useEffect(() => {
    if (!ver) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setVer(false) }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [ver])
  if (!ver) return null
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="dg-pop-t" onClick={() => setVer(false)}
      style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(18,24,40,.62)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div onClick={e => e.stopPropagation()} style={{ position: 'relative', background: '#F5EEE4', color: '#27344A', borderRadius: 28, padding: '36px 26px 28px', maxWidth: 400, width: '100%', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', boxShadow: '0 30px 80px rgba(0,0,0,.4)' }}>
        <button type="button" onClick={() => setVer(false)} aria-label="Cerrar" style={{ position: 'absolute', top: 10, right: 12, width: 44, height: 44, border: 0, background: 'transparent', fontSize: 24, color: '#27344A', cursor: 'pointer' }}>×</button>
        <span aria-hidden="true" style={{ color: '#A65A6E', fontSize: 22 }}>✦</span>
        <h2 id="dg-pop-t" style={{ fontSize: 24, lineHeight: 1.2, fontWeight: 800, margin: 0 }}>¿Qué le falta a tu consultorio para llenarse?</h2>
        <p style={{ fontSize: 16, lineHeight: 1.5, margin: 0 }}>Respondé unas preguntas, tirá las cartas y descubrí qué Luma te sirve a vos.</p>
        <Link href="/diagnostico" onClick={marcar} style={{ background: '#27344A', color: '#F0E6D8', borderRadius: 99, minHeight: 54, padding: '0 28px', display: 'inline-flex', alignItems: 'center', fontWeight: 700, fontSize: 16, textDecoration: 'none' }}>Hacé el diagnóstico gratis</Link>
        <button type="button" onClick={() => setVer(false)} style={{ border: 0, background: 'transparent', color: '#27344A', opacity: 0.7, fontSize: 14, minHeight: 44, cursor: 'pointer', textDecoration: 'underline' }}>Ahora no</button>
      </div>
    </div>
  )
}
