'use client'
// Tarjeta de Ajustes → Seguridad: asociar la cuenta de Luma (la de siempre) con una cuenta de Google.
// Es la MISMA cuenta de Luma: el plan, los pagos y los datos no cambian. Solo suma una forma más de entrar.
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'

export const CLAVE_VOLVER_GOOGLE = 'luma-google-next'

const MOTIVOS: Record<string, string> = {
  identity_already_exists: 'Esa cuenta de Google ya está asociada a otra cuenta de Luma. Probá con otra cuenta de Google.',
  access_denied: 'Cancelaste el paso con Google, así que no se asoció nada.',
}

export default function AsociarGoogle({ emailCuenta }: { emailCuenta: string }) {
  const [googleEmail, setGoogleEmail] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [ocupada, setOcupada] = useState(false)
  const [ok, setOk] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const g = q.get('google')
    if (g === 'asociado') setOk(true)
    if (g === 'error') setError(MOTIVOS[q.get('motivo') || ''] || 'No pudimos asociar tu cuenta con Google. Probá de nuevo en unos minutos.')
    if (g) { // se limpia la dirección para que el aviso no vuelva a salir al recargar
      q.delete('google'); q.delete('motivo')
      const resto = q.toString()
      window.history.replaceState(null, '', window.location.pathname + (resto ? `?${resto}` : ''))
    }
    ;(async () => {
      try {
        const { data: { user } } = await createClient().auth.getUser()
        const id = user?.identities?.find(i => i.provider === 'google')
        setGoogleEmail(id ? String((id.identity_data as { email?: string } | undefined)?.email || 'tu cuenta de Google') : null)
      } catch {} finally { setCargando(false) }
    })()
  }, [])

  async function asociar() {
    setOcupada(true); setError(''); setOk(false)
    try { sessionStorage.setItem(CLAVE_VOLVER_GOOGLE, '/settings?tab=seguridad') } catch {}
    const { error: e } = await createClient().auth.linkIdentity({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback`, queryParams: { prompt: 'select_account' } },
    })
    if (e) {
      console.error('linkIdentity:', e.message)
      try { sessionStorage.removeItem(CLAVE_VOLVER_GOOGLE) } catch {}
      setError('No pudimos asociar tu cuenta con Google ahora. Probá de nuevo en unos minutos.')
      setOcupada(false)
    }
  }

  const caja = { borderRadius: 12, padding: '12px 14px', fontSize: 13, lineHeight: 1.55 } as const
  return (
    <div className="s-card">
      <div className="s-card-title">Entrar con Google</div>

      {ok && <div role="status" style={{ ...caja, background: 'rgba(62,125,87,0.12)', color: '#2F6B49', fontWeight: 700, marginBottom: 12 }}>✓ Listo, tu cuenta quedó asociada con Google.</div>}
      {error && <div role="alert" style={{ ...caja, background: 'rgba(180,35,24,0.10)', color: '#B42318', fontWeight: 700, marginBottom: 12 }}>{error}</div>}

      {cargando ? (
        <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Cargando…</div>
      ) : googleEmail ? (
        <>
          <div style={{ ...caja, background: 'rgba(62,125,87,0.12)', color: '#2F6B49', fontWeight: 700 }}>✓ Tu cuenta está conectada con Google: {googleEmail}</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, marginTop: 12 }}>
            <b>Cómo entrar:</b> en la pantalla de inicio de sesión tocá <b>«Continuar con Google»</b> y elegí <b>{googleEmail}</b>. Tu contraseña de siempre sigue funcionando también.
          </div>
        </>
      ) : (
        <>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            Asociá una cuenta de Google para entrar a Luma con un toque, sin escribir tu contraseña. Es <b>tu misma cuenta de Luma</b>: el mismo plan, los mismos pagos y los mismos datos. No se crea nada nuevo.
          </div>
          <ol style={{ margin: '12px 0', paddingLeft: 20, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
            <li>Tocá <b>«Asociar mi cuenta con Google»</b>.</li>
            <li>Google te va a pedir que elijas una cuenta. Elegí la que vas a usar para entrar a Luma. Puede tener un email distinto al de Luma{emailCuenta ? <> (<b>{emailCuenta}</b>)</> : null}: igual queda asociada a esta cuenta.</li>
            <li>Listo. Desde ahora, en el inicio de sesión tocás <b>«Continuar con Google»</b> y entrás acá.</li>
          </ol>
          <div style={{ ...caja, background: 'rgba(214,166,165,0.18)', color: 'var(--text-primary)', marginBottom: 14 }}>
            <b>Importante:</b> para entrar elegí siempre esa misma cuenta de Google. Si en el inicio de sesión usás otra cuenta de Google distinta, se crea una cuenta de Luma nueva y vacía, y no vas a ver tus datos.
          </div>
          <button type="button" className="save-btn" onClick={asociar} disabled={ocupada}>{ocupada ? 'Conectando con Google…' : 'Asociar mi cuenta con Google'}</button>
        </>
      )}
    </div>
  )
}
