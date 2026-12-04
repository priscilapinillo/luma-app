'use client'
// Hook reutilizable: una acción (botón, enlace, compartir…) que no se puede disparar dos veces mientras corre.
//
// QUÉ DEBE HACER
// 1. Al tocar: si ya hay una en curso, ignorar el toque. Si no, marcar "ocupado" y correr la acción.
// 2. Al terminar (bien o mal): liberar, con una pequeña pausa opcional para que un doble toque no la repita.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// 1-2. Dos toques o cien: el candado es un ref (se actualiza al instante, no espera a que React vuelva a dibujar).
// 3.   Mientras procesa: `ocupado` sirve para deshabilitar el botón y mostrar "Preparando…".
// 4.   La acción falla: el candado se libera en `finally`, así el botón nunca queda trabado.
// 13.  El componente se desmonta a mitad de camino (navegó a otra pantalla): no se actualiza estado de un componente muerto.
import { useCallback, useEffect, useRef, useState } from 'react'

export function useAccionUnica(pausaMs = 400) {
  const candado = useRef(false)
  const vivo = useRef(true)
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => { vivo.current = true; return () => { vivo.current = false } }, [])

  const correr = useCallback(async <T,>(accion: () => Promise<T> | T): Promise<T | undefined> => {
    if (candado.current) return undefined
    candado.current = true
    setOcupado(true)
    try {
      return await accion()
    } finally {
      setTimeout(() => {
        candado.current = false
        if (vivo.current) setOcupado(false)
      }, pausaMs)
    }
  }, [pausaMs])

  return { correr, ocupado }
}
