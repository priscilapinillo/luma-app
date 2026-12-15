'use client'
// Aviso de una sola vez (idea 2, diciembre): cambiaron los colores de la portada y hay fondos para elegir.
// QUÉ HACE: 1) mira si la cuenta es anterior al cambio y tiene página; 2) espera a que no haya otro aviso pendiente;
// 3) muestra la tarjeta (a Rosa oscuro le cuenta que ahora es Carmesí); 4) al cerrar o tocar un botón, no vuelve nunca.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: doble toque al cerrar → la tarjeta ya no está · otro celular → queda guardado en la
// cuenta · sin localStorage (modo privado) → usa la cuenta · sin internet o sesión vencida → no aparece y prueba la próxima
// vez · dos avisos encimados → espera al de plantillas · cuenta nueva o sin página → no se muestra · cuenta Emprende → no le
// cambió nada, no se muestra · se va de la pantalla → se corta el temporizador · celular chico → los botones bajan de renglón ·
// lector de pantalla → role status y botón con nombre · reducir movimiento → usa la clase común que ya lo respeta.
import { useEffect, useState } from 'react'
import { Palette, X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { temaPagina } from '@/lib/plantillas'
import { CLAVE as CLAVE_PLANTILLAS, FECHA_RENOVACION } from '@/components/AvisoPlantillas'

const CLAVE = 'luma-aviso-portadas'
// EL DÍA DEL DEPLOY: poner esa fecha. Las cuentas creadas después ya nacen con las portadas nuevas.
const FECHA_PORTADAS = new Date('2026-12-14T23:59:59-03:00').getTime()
const leer = (k: string) => { try { return !!localStorage.getItem(k) } catch { return false } }

export default function AvisoPortadas() {
  const [datos, setDatos] = useState<{ carmesi: boolean; slug: string } | null>(null)

  useEffect(() => {
    let vivo = true
    let timer: ReturnType<typeof setInterval> | null = null
    async function revisar() {
      if (leer(CLAVE)) return
      try {
        const supabase = createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user || !vivo || user.user_metadata?.aviso_portadas === 'visto') return
        const creada = new Date(user.created_at).getTime()
        if (creada > FECHA_PORTADAS) return
        const { data: perfil } = await supabase.from('therapist_profiles').select('template, template_modo, slug').eq('user_id', user.id).maybeSingle()
        if (!perfil?.slug || !vivo) return
        const t = temaPagina(perfil.template, perfil.template_modo)
        if (!t.portada) return
        const mostrar = () => { if (vivo) setDatos({ carmesi: t.nombre === 'Carmesí', slug: perfil.slug }) }
        const libre = () => creada > FECHA_RENOVACION || user.user_metadata?.aviso_plantillas === 'visto' || leer(CLAVE_PLANTILLAS)
        if (libre()) mostrar()
        else timer = setInterval(() => { if (libre()) { if (timer) clearInterval(timer); mostrar() } }, 1500)
      } catch {}
    }
    revisar()
    return () => { vivo = false; if (timer) clearInterval(timer) }
  }, [])

  if (!datos) return null

  const cerrar = () => {
    setDatos(null)
    try { localStorage.setItem(CLAVE, 'visto') } catch {}
    createClient().auth.updateUser({ data: { aviso_portadas: 'visto' } }).catch(() => {})
  }

  return (
    <div role="status" className="luma-desplegable" style={{ position: 'fixed', zIndex: 450, left: 12, right: 12, top: 'calc(12px + env(safe-area-inset-top))', margin: '0 auto', maxWidth: 440,
      background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 18, padding: '14px 16px', boxShadow: '0 18px 44px rgba(var(--shadow-rgb),0.22)', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <span style={{ width: 36, height: 36, borderRadius: 12, background: 'var(--saludo-bg)', color: 'var(--saludo-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Palette size={18}/></span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--text-primary)' }}>{datos.carmesi ? 'Tu Rosa oscuro ahora es Carmesí' : 'Tu página tiene portada nueva'}</div>
        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5, marginTop: 2 }}>
          {datos.carmesi ? 'La portada pasa del rosa carmesí al negro, con botones lila. ' : 'Mejoramos los colores para que tu nombre se lea mejor. '}
          También podés elegir el fondo: Constelaciones, Herbal o Aura. Tus textos, servicios y fotos siguen igual.
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          <a href={`/p/${datos.slug}`} target="_blank" rel="noopener noreferrer" onClick={cerrar} style={{ padding: '7px 14px', borderRadius: 10, background: 'var(--accent)', color: 'white', fontWeight: 700, fontSize: 12.5, textDecoration: 'none' }}>Ver mi página</a>
          <a href="/settings?bloque=diseno" onClick={cerrar} style={{ padding: '7px 12px', borderRadius: 10, border: '1px solid var(--border)', color: 'var(--text-primary)', fontWeight: 600, fontSize: 12.5, textDecoration: 'none' }}>Elegir fondo</a>
        </div>
      </div>
      <button onClick={cerrar} aria-label="Cerrar" style={{ border: 'none', background: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2 }}><X size={16}/></button>
    </div>
  )
}
