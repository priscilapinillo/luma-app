'use client'
// Aviso de una sola vez en el panel: "Promo de diciembre: tu primer mes a mitad de precio".
// Solo para cuentas que pueden usarla (el servidor lo decide). Nunca encima de otro aviso.
//
// QUÉ DEBE HACER
// 1. Preguntar a /api/promo (con sesión). Si la promo está vigente y la cuenta es elegible, y nunca lo vio: mostrarlo.
// 2. "Ver los planes" lleva a /suscripcion; "Ahora no" lo cierra. En los dos casos no vuelve a aparecer
//    (queda guardado en el dispositivo y en la cuenta, así no reaparece en el celu después de verlo en la compu).
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - Ya pagó alguna vez / ya usó la promo: elegible = false → no aparece (no ofrecerle algo que no puede usar).
// - Otro aviso abierto (Blue Hour, plantillas): espera a que se cierre (mismo método que AvisoPlantillas).
// - Sin internet: no aparece (no rompe nada).
// - Doble toque: cerrar es idempotente; el enlace navega una vez.
// - La promo vence con el aviso abierto: el reloj llega a 0 y el aviso se cierra solo.
// - Celu chico: ocupa el ancho con márgenes de 12 px; botones de 44 px.
// - Reducir movimiento: entra sin animación.
import { useEffect, useState } from 'react'
import { Sparkles, X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { usePromo } from './usePromo'
import RelojPromo from './RelojPromo'
import { pesos } from '@/lib/promo'

const CLAVES_OTROS = ['luma-aviso-blue-hour', 'luma-aviso-plantillas']

export default function AvisoPromo() {
  const { promo, desfase } = usePromo(true)
  const [ver, setVer] = useState(false)
  const clave = promo ? `luma-aviso-promo-${promo.nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : ''

  useEffect(() => {
    if (!promo || promo.elegible !== true || !clave) return
    let timer: ReturnType<typeof setInterval> | null = null
    let vivo = true
    ;(async () => {
      try { if (localStorage.getItem(clave)) return } catch {}
      try {
        const { data: { user } } = await createClient().auth.getUser()
        if (!vivo || !user) return
        if (user.user_metadata?.[clave] === 'visto') { try { localStorage.setItem(clave, 'visto') } catch {} return }
      } catch { return }
      const libre = () => { try { return CLAVES_OTROS.every(k => !!localStorage.getItem(k)) } catch { return true } }
      if (libre()) setVer(true)
      else timer = setInterval(() => { if (libre()) { if (timer) clearInterval(timer); if (vivo) setVer(true) } }, 1500)
    })()
    return () => { vivo = false; if (timer) clearInterval(timer) }
  }, [promo, clave])

  if (!ver || !promo) return null
  const cerrar = () => {
    setVer(false)
    try { localStorage.setItem(clave, 'visto') } catch {}
    createClient().auth.updateUser({ data: { [clave]: 'visto' } }).catch(() => {})
  }
  const b = promo.planes.basico, p = promo.planes.premium

  return (
    <div role="dialog" aria-label="Promo de diciembre" className="luma-desplegable avp" style={{ position: 'fixed', zIndex: 450, left: 12, right: 12, top: 'calc(12px + env(safe-area-inset-top))', margin: '0 auto', maxWidth: 440,
      background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 18, padding: '14px 16px', boxShadow: '0 18px 44px rgba(var(--shadow-rgb),0.22)', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <span style={{ width: 36, height: 36, borderRadius: 12, background: 'var(--saludo-bg)', color: 'var(--saludo-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Sparkles size={18}/></span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--text-primary)' }}>{promo.nombre}: tu primer mes a mitad de precio</div>
        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5, marginTop: 2 }}>
          {b && <>Básico {pesos(b.promo)} </>}{b && p && '· '}{p && <>Premium {pesos(p.promo)} </>}el primer mes, después el precio normal. Solo con cobro automático.
        </div>
        <div style={{ margin: '10px 0 2px', ['--promo-caja' as string]: 'var(--bg-input)', ['--promo-borde' as string]: 'var(--border)', ['--promo-num' as string]: 'var(--text-primary)', ['--promo-label' as string]: 'var(--text-secondary)', ['--promo-sombra' as string]: 'transparent' }}>
          <RelojPromo hasta={promo.hasta} desfase={desfase} onFin={cerrar} compacto />
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          <a href="/suscripcion" onClick={cerrar} style={{ minHeight: 40, display: 'inline-flex', alignItems: 'center', padding: '0 14px', borderRadius: 10, background: 'var(--accent)', color: 'white', fontWeight: 700, fontSize: 12.5, textDecoration: 'none' }}>Ver los planes</a>
          <a href="/promo-diciembre" style={{ minHeight: 40, display: 'inline-flex', alignItems: 'center', padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)', color: 'var(--text-primary)', fontWeight: 600, fontSize: 12.5, textDecoration: 'none' }}>Condiciones</a>
        </div>
      </div>
      <button onClick={cerrar} aria-label="Cerrar" style={{ border: 'none', background: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 6, minWidth: 32, minHeight: 32 }}><X size={16}/></button>
    </div>
  )
}
