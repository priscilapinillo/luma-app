'use client'
// Tarjeta de temporada del Inicio. Pregunta al servidor si hay algo de temporada para esta cuenta (/api/temporada)
// y, SOLO si hay, descarga y muestra la tarjeta. Si no hay nada (lo normal), no muestra nada ni ocupa lugar.
// A propósito no tiene textos propios: lo que todavía no existe no deja pistas en el código del Inicio.
import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { createClient } from '@/lib/supabase'

const TarjetaCapsula = dynamic(() => import('@/components/capsula/TarjetaCapsula'), { ssr: false })

export type DatosTemporada = { tarjeta: 't1'; fase: 'creacion' | 'guardada' | 'apertura'; cierreMs: number; abreMs: number; estado: 'borrador' | 'sellada' | null; contestadas: number }

export default function TarjetaTemporada() {
  const [d, setD] = useState<DatosTemporada | null>(null)
  useEffect(() => {
    let vivo = true
    createClient().auth.getSession().then(async ({ data }) => {
      const t = data.session?.access_token
      if (!t) return
      const r = await fetch('/api/temporada', { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' }).catch(() => null)
      const j = r ? await r.json().catch(() => null) : null
      if (vivo && j?.tarjeta === 't1') setD(j)
    }, () => {})
    return () => { vivo = false }
  }, [])
  if (!d) return null
  return <TarjetaCapsula d={d} />
}
