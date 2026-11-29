'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'
import { calcularAcceso, pareceDesactualizado } from '@/lib/acceso'
import { leerOrigen } from '@/lib/origen'
import { eventoMeta } from '@/lib/metaPixel'
import MetaPixel from '@/components/MetaPixel'
import { CLAVE_VOLVER_GOOGLE } from '@/components/AsociarGoogle'

// Después de entrar con Google: manda a cada persona a su lugar, con las mismas reglas que el inicio de sesión con email.
// Si es una cuenta nueva (sin plan, ni Luma Links, ni alumna), le activa la prueba gratis de terapeuta (la activa el servidor).
export default function ContinuarPage() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const corriendo = useRef(false)

  useEffect(() => {
    if (corriendo.current) return
    corriendo.current = true
    ;(async () => {
      try {
        // vuelta de "Asociar mi cuenta con Google" (desde Ajustes → Seguridad): se vuelve a Ajustes con el resultado
        const q = new URLSearchParams(window.location.search)
        const falla = q.get('error')
        let volver: string | null = null
        try { volver = sessionStorage.getItem(CLAVE_VOLVER_GOOGLE); sessionStorage.removeItem(CLAVE_VOLVER_GOOGLE) } catch {}
        if (volver && !(volver.startsWith('/') && !volver.startsWith('//'))) volver = null
        if (volver) {
          router.replace(volver + (volver.includes('?') ? '&' : '?') + (falla ? `google=error&motivo=${encodeURIComponent(falla)}` : 'google=asociado'))
          return
        }
        if (falla) { router.replace('/auth/login?error=google'); return }

        const supabase = createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) { router.replace('/auth/login?error=google'); return }

        // 1) terapeuta (con plan, aunque esté vencido) → su panel
        const { data: sub } = await supabase
          .from('subscriptions').select('user_id, status, plan, trial_ends_at, current_period_ends_at').eq('user_id', user.id).maybeSingle()
        if (sub) {
          if (calcularAcceso(sub) === 'sin_acceso' && !pareceDesactualizado(sub)) {
            const { data: links } = await supabase.from('luma_links_profiles').select('id').eq('auth_user_id', user.id).maybeSingle()
            if (links) { router.replace('/links/dashboard'); return }
          }
          router.replace('/dashboard'); return
        }

        // 2) cuenta de Luma Links → se entra por Luma Links
        const { data: linksProfile } = await supabase.from('luma_links_profiles').select('id').eq('auth_user_id', user.id).maybeSingle()
        if (linksProfile) {
          await supabase.auth.signOut({ scope: 'local' })
          router.replace('/auth/login?es=links'); return
        }

        // 3) alumna → sus cursos
        const { data: persona } = await supabase.from('persons').select('id').eq('auth_user_id', user.id).maybeSingle()
        if (persona) { router.replace('/mi-cuenta/cursos'); return }

        // 4) cuenta nueva (o a medio crear): se anota de qué anuncio vino y se activa la prueba gratis
        const origen = leerOrigen()
        if (origen && !(user.user_metadata as { origen?: unknown } | undefined)?.origen) {
          await supabase.auth.updateUser({ data: { origen } }).catch(() => {})
        }
        const { data: { session } } = await supabase.auth.getSession()
        if (!session) { router.replace('/auth/login?error=google'); return }
        const res = await fetch('/api/cuenta/empezar-prueba', {
          method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` },
        })
        const r = await res.json().catch(() => ({ ok: false }))
        if (!r.ok) { setError(r.error || 'No pudimos activar tu prueba. Probá de nuevo en unos minutos.'); return }
        if (!r.yaTenia) eventoMeta('CompleteRegistration', { content_name: 'Luma' })
        router.replace('/dashboard')
      } catch (e) {
        console.error(e)
        setError('No pudimos conectarnos. Revisá tu internet y probá de nuevo.')
      }
    })()
  }, [router, intento])

  const reintentar = () => { setError(''); corriendo.current = false; setIntento(n => n + 1) }

  return (
    <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F5EEE4', padding: 24, fontFamily: "'Inter', sans-serif", color: '#27344A' }}>
      <MetaPixel />
      <div style={{ textAlign: 'center', maxWidth: 360 }}>
        {error ? (
          <>
            <p role="alert" style={{ fontWeight: 700, lineHeight: 1.5 }}>{error}</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 16, flexWrap: 'wrap' }}>
              <button type="button" onClick={reintentar} style={{ padding: '12px 20px', borderRadius: 14, border: 'none', background: '#27344A', color: '#F5EEE4', fontWeight: 800, cursor: 'pointer' }}>Reintentar</button>
              <Link href="/auth/login" style={{ padding: '12px 20px', borderRadius: 14, border: '1px solid #D8CFC2', color: '#27344A', fontWeight: 700, textDecoration: 'none' }}>Volver</Link>
            </div>
          </>
        ) : (
          <p style={{ fontWeight: 700 }}>Entrando a Luma…</p>
        )}
      </div>
    </main>
  )
}
