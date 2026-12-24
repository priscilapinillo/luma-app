'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { verificarPlanEnVivo } from '@/lib/verificarPlan'
import { idPlanDeVuelta } from '@/lib/cambioTarjeta'
import { fechaLarga } from '@/lib/textoPlan'

const CLAVE_CAMBIO = 'luma-cambio-tarjeta' // la guarda Ajustes → Tu plan antes de ir a Mercado Pago

// Adonde vuelve la terapeuta después de pagar su plan en Mercado Pago.
// Le pregunta a Mercado Pago varias veces; apenas confirma, la lleva a su panel.
export default function ConfirmandoPagoPage() {
  const router = useRouter()
  const [estado, setEstado] = useState<'buscando' | 'listo' | 'demora' | 'sin_sesion'>('buscando')
  // cambio de tarjeta (?tarjeta=1): se confirma que quedó la NUEVA, no solo que el plan está vigente (ya lo estaba)
  const [esCambio, setEsCambio] = useState(false)
  const [proximo, setProximo] = useState<string | null>(null)

  useEffect(() => { confirmar() }, [])

  async function confirmar() {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setEstado('sin_sesion'); return }
    // pago único (un mes, anual o diferencia): vuelve con ?intento=…&payment_id=…
    let intento = '', paymentId = ''
    try { const q = new URLSearchParams(window.location.search); intento = q.get('intento') || ''; paymentId = q.get('payment_id') || q.get('collection_id') || '' } catch {}
    let tarjeta = false
    try { tarjeta = new URLSearchParams(window.location.search).get('tarjeta') === '1' } catch {}
    if (tarjeta) {
      setEsCambio(true)
      let plan: string | null = null
      try {
        const g = JSON.parse(localStorage.getItem(CLAVE_CAMBIO) || 'null')
        if (g && Date.now() - Number(g.at) < 6 * 3600000) plan = idPlanDeVuelta(g.plan)
      } catch {}
      for (let i = 0; i < 8; i++) {
        try {
          const { data: { session } } = await supabase.auth.getSession()
          const res = await fetch('/api/cuenta/cambiar-tarjeta', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ accion: 'confirmar', plan }) })
          const r = await res.json().catch(() => ({}))
          if (r.listo) {
            try { localStorage.removeItem(CLAVE_CAMBIO) } catch {}
            setProximo(r.proximo || null)
            setEstado('listo'); setTimeout(() => router.push('/settings'), 3500); return
          }
        } catch {}
        await new Promise(ok => setTimeout(ok, 5000))
      }
      setEstado('demora'); return
    }
    if (intento) {
      for (let i = 0; i < 8; i++) {
        try {
          const { data: { session } } = await supabase.auth.getSession()
          const res = await fetch('/api/plan/confirmar', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ intento, paymentId }) })
          const r = await res.json().catch(() => ({}))
          if (r.listo) { setEstado('listo'); setTimeout(() => router.push('/dashboard?pago=ok'), 1800); return }
        } catch {}
        await new Promise(ok => setTimeout(ok, 5000))
      }
      setEstado('demora'); return
    }
    for (let i = 0; i < 8; i++) {
      try {
        const r = await verificarPlanEnVivo()
        if (r.vigente) {
          setEstado('listo')
          setTimeout(() => router.push('/dashboard?pago=ok'), 1800)
          return
        }
      } catch {}
      await new Promise(ok => setTimeout(ok, 5500))
    }
    setEstado('demora')
  }

  const titulo = esCambio
    ? (estado === 'listo' ? '¡Listo! Tu tarjeta nueva quedó guardada' : estado === 'demora' ? 'Estamos confirmando tu tarjeta' : estado === 'sin_sesion' ? 'Volviste de Mercado Pago' : 'Confirmando tu tarjeta con Mercado Pago…')
    : estado === 'listo' ? '¡Listo! Tu plan está activo 💜'
    : estado === 'demora' ? 'Estamos confirmando tu pago'
    : estado === 'sin_sesion' ? '¡Gracias! Volviste de Mercado Pago'
    : 'Confirmando tu pago con Mercado Pago…'
  const texto = esCambio
    ? (estado === 'listo' ? `La anterior ya no se usa.${proximo ? ` Tu próximo cobro sale el ${fechaLarga(new Date(proximo))} con la tarjeta nueva.` : ''} Te llevamos a Ajustes.`
      : estado === 'demora' ? 'Mercado Pago todavía no nos confirmó la tarjeta nueva. Si completaste el cambio, no lo hagas de nuevo: a veces tarda unos minutos. Si no lo terminaste, tu tarjeta anterior sigue igual.'
      : estado === 'sin_sesion' ? 'Iniciá sesión en Luma para ver si quedó tu tarjeta nueva. Si no terminaste el cambio, tu tarjeta anterior sigue igual.'
      : 'No cierres esta página, tarda unos segundos.')
    : estado === 'listo' ? 'Te llevamos a tu panel.'
    : estado === 'demora' ? 'Mercado Pago todavía no nos avisó. Si completaste el pago, no pagues de nuevo: a veces tarda unos minutos. Tu plan se activa solo apenas se confirme.'
    : estado === 'sin_sesion' ? 'Si completaste el pago, ya está: no pagues de nuevo. Iniciá sesión con tu email y contraseña de Luma para ver tu plan.'
    : 'No cierres esta página, tarda unos segundos.'

  return (
    <div style={{minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',padding:'24px 16px',fontFamily:"'Jost',sans-serif",
      background:'linear-gradient(135deg,#141B28 0%,#1F2A3D 35%,#27344A 65%,#1A2232 100%)'}}>
      <div style={{maxWidth:'440px',width:'100%',background:'rgba(255,255,255,0.97)',borderRadius:'22px',padding:'32px 26px',textAlign:'center',color:'#27344A'}}>
        <div style={{fontSize:'38px',marginBottom:'12px'}}>{estado === 'listo' ? '✅' : estado === 'buscando' ? '⏳' : '💜'}</div>
        <h1 style={{fontFamily:"'Cormorant Garamond',serif",fontSize:'26px',fontWeight:500,marginBottom:'10px'}}>{titulo}</h1>
        <p style={{fontSize:'14px',color:'#4C5580',lineHeight:1.6}}>{texto}</p>
        {estado === 'demora' && (
          <div style={{display:'flex',flexDirection:'column',gap:'10px',marginTop:'20px'}}>
            <button onClick={() => { setEstado('buscando'); confirmar() }}
              style={{padding:'13px',borderRadius:'12px',border:'none',background:'linear-gradient(135deg,#27344A,#A99BB8)',color:'white',fontWeight:700,fontSize:'14px',cursor:'pointer',fontFamily:'inherit'}}>
              Volver a revisar
            </button>
            <a href={esCambio ? '/settings' : '/dashboard'} style={{fontSize:'13px',color:'#27344A',fontWeight:600}}>{esCambio ? 'Volver a Ajustes' : 'Ir a mi panel'}</a>
          </div>
        )}
        {estado === 'sin_sesion' && (
          <a href="/auth/login" style={{display:'inline-block',marginTop:'20px',padding:'13px 26px',borderRadius:'12px',background:'linear-gradient(135deg,#27344A,#A99BB8)',color:'white',fontWeight:700,fontSize:'14px',textDecoration:'none'}}>
            Iniciar sesión
          </a>
        )}
      </div>
    </div>
  )
}
