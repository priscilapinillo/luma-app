'use client'
// Hook: ¿hay promo de planes ahora? Pide /api/promo (con la sesión si `conSesion`, para saber si ESTA cuenta puede usarla).
//
// QUÉ DEBE HACER
// 1. Traer la promo y la hora del servidor; calcular el desfase con el reloj del aparato (así el reloj no depende del celu).
// 2. Volver a preguntar al volver a la pestaña si pasaron más de 5 minutos (por si se pausó o venció).
// 3. `terminar()`: cuando el reloj llega a cero, la promo se apaga sola en la pantalla, sin recargar.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - Sin internet / error → sin promo (se ven los precios de siempre). Nunca bloquea la página.
// - Respuesta lenta: mientras carga, `promo` es null y la página muestra los precios normales (no "salta" a promo después
//   de haber mostrado nada raro: el bloque de promo entra con una transición suave).
// - Reloj del celu adelantado/atrasado: desfase = horaServidor − horaAparato (corrigiendo la mitad del viaje de ida y vuelta).
// - Desmontado a mitad del pedido: no se actualiza un componente muerto.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'

export type DatosPromo = {
  activa: true; hasta: number; nombre: string; descuento: number
  planes: Record<string, { normal: number; promo: number }>
  elegible: boolean | null
}

export function usePromo(conSesion = false) {
  const [promo, setPromo] = useState<DatosPromo | null>(null)
  const [desfase, setDesfase] = useState(0)
  const ultima = useRef(0)
  const vivo = useRef(true)

  // pide la promo y devuelve una función que la aplica (así el estado se actualiza en el .then, no dentro del efecto)
  const pedir = useCallback(async (): Promise<() => void> => {
    ultima.current = Date.now()
    try {
      const headers: Record<string, string> = {}
      if (conSesion) {
        const { data } = await createClient().auth.getSession().catch(() => ({ data: { session: null } }))
        if (data.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`
      }
      const t0 = Date.now()
      const r = await fetch('/api/promo', { headers, cache: 'no-store' })
      const j = await r.json().catch(() => null)
      const t1 = Date.now()
      return () => {
        if (!vivo.current) return
        if (j && Number.isFinite(j.ahora)) setDesfase(j.ahora - (t0 + t1) / 2)
        setPromo(j?.activa && Number.isFinite(j.hasta) ? (j as DatosPromo) : null)
      }
    } catch { return () => { if (vivo.current) setPromo(null) } }
  }, [conSesion])
  const cargar = useCallback(() => pedir().then(aplicar => aplicar()), [pedir])

  useEffect(() => {
    vivo.current = true
    cargar()
    const alVolver = () => { if (document.visibilityState === 'visible' && Date.now() - ultima.current > 5 * 60000) cargar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { vivo.current = false; document.removeEventListener('visibilitychange', alVolver) }
  }, [cargar])

  const terminar = useCallback(() => setPromo(null), [])
  return { promo, desfase, terminar, recargar: cargar }
}
