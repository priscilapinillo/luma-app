'use client'
// Aviso de UNA sola vez por cuenta: ahora se puede entrar con Google. Se anota como visto en el mismo momento
// en que aparece (en la cuenta, para que no vuelva a salir en otro dispositivo, y en este navegador).
// No aparece si la cuenta ya está asociada con Google, si es de las últimas 24 horas, ni mientras el aviso de Blue Hour siga abierto.
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import { createClient } from '@/lib/supabase'

const CLAVE = 'luma-aviso-google'
const CLAVE_BLUE_HOUR = 'luma-aviso-blue-hour'

export default function AvisoGoogle() {
  const router = useRouter()
  const [ver, setVer] = useState(false)

  useEffect(() => {
    ;(async () => {
      try {
        if (localStorage.getItem(CLAVE)) return
        if (!localStorage.getItem(CLAVE_BLUE_HOUR)) return // el otro aviso va primero
        const supabase = createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return
        if ((user.user_metadata as { aviso_google_visto?: boolean } | undefined)?.aviso_google_visto) { localStorage.setItem(CLAVE, 'visto'); return }
        if (user.identities?.some(i => i.provider === 'google')) return
        if (Date.now() - Date.parse(user.created_at) < 24 * 3600000) return
        setVer(true)
        localStorage.setItem(CLAVE, 'visto')
        await supabase.auth.updateUser({ data: { aviso_google_visto: true } }).catch(() => {})
      } catch {}
    })()
  }, [])

  if (!ver) return null
  const cerrar = () => setVer(false)
  const asociar = () => { setVer(false); router.push('/settings?tab=seguridad') }
  return (
    <div role="status" className="luma-desplegable" style={{ position: 'fixed', zIndex: 450, left: 12, right: 12, top: 'calc(12px + env(safe-area-inset-top))', margin: '0 auto', maxWidth: 420,
      background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 18, padding: '14px 16px', boxShadow: '0 18px 44px rgba(var(--shadow-rgb),0.22)', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--text-primary)' }}>Ahora podés entrar con Google</div>
        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5, marginTop: 2 }}>Asociá tu cuenta de Google y entrá sin escribir la contraseña. Es tu misma cuenta, con tu plan y tus datos. Lo encontrás siempre en Ajustes → Seguridad.</div>
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          <button onClick={asociar} style={{ padding: '7px 14px', borderRadius: 10, border: 'none', background: 'var(--accent)', color: 'white', fontWeight: 700, fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit' }}>Asociar mi cuenta</button>
          <button onClick={cerrar} style={{ padding: '7px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 600, fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit' }}>Ahora no</button>
        </div>
      </div>
      <button onClick={cerrar} aria-label="Cerrar" style={{ border: 'none', background: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2 }}><X size={16}/></button>
    </div>
  )
}
