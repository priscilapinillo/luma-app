'use client'
// Altar de ideas › Contenido: hay UNO por cuenta. Esta dirección abre el que ya existe o lo crea la primera vez,
// y reemplaza la dirección (así el botón «atrás» no vuelve a esta pantalla de paso).
// Se rompe si: falla la red o la base → mensaje con Reintentar; Básico con su única pizarra ya usada → lo explica la base.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { datosIniciales, mensajeAltar, NOMBRES_PLANTILLA } from '@/lib/altar'

export default function AbrirContenido() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const s = createClient()
      const { data: ya, error: e1 } = await s.from('pizarras').select('id').eq('plantilla', 'planner').is('borrada_en', null).order('updated_at', { ascending: false }).limit(1).maybeSingle()
      if (!vivo) return
      if (e1) { setError(mensajeAltar(e1).texto); return }
      if (ya) { router.replace(`/altar/${ya.id}`); return }
      const { data, error } = await s.from('pizarras').insert({ nombre: NOMBRES_PLANTILLA.planner, plantilla: 'planner', datos: datosIniciales('planner') }).select('id').single()
      if (!vivo) return
      if (error || !data) { setError(mensajeAltar(error).texto); return }
      router.replace(`/altar/${data.id}`)
    })().catch(() => { if (vivo) setError('No pudimos abrir tu Contenido. Probá de nuevo.') })
    return () => { vivo = false }
  }, [intento, router])
  return (
    <div style={{ padding: '80px 20px', textAlign: 'center', color: 'var(--al-texto2)', fontWeight: 700 }}>
      {error ? <>
        <div style={{ marginBottom: 14, color: 'var(--al-texto)' }}>{error}</div>
        <button onClick={() => { setError(''); setIntento(n => n + 1) }} style={{ height: 44, padding: '0 20px', borderRadius: 22, border: 'none', background: 'var(--al-acento)', color: 'var(--al-sobre-acento)', font: '900 14px Nunito,sans-serif', cursor: 'pointer', marginRight: 10 }}>Reintentar</button>
        <Link href="/altar" style={{ color: 'var(--al-acento)', fontWeight: 900 }}>Volver al Inicio</Link>
      </> : 'Abriendo tu Contenido…'}
    </div>
  )
}
