'use client'
// Campo de precio reutilizable: muestra "25.000" (punto de miles solo visual) y entrega 25000 (número entero).
// Lo que se guarda y lo que lee Mercado Pago es siempre el número sin puntos (lib/plata).
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// · El cursor salta al final al agregar el punto → se recoloca después del mismo dígito (posicionCursor).
// · Pegar "$ 25.000,00" → 25000 (sin multiplicar por 100).        · Letras → se ignoran.
// · Celular → inputMode="numeric": abre el teclado de números.     · Vacío → onChange(null).
// · Lector de pantalla → aria-label/label del padre; el valor se lee "25.000".
import { useLayoutEffect, useRef } from 'react'
import { leerPlata, mostrarPlata, posicionCursor } from '@/lib/plata'

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  valor: number | null | undefined
  onCambio: (n: number | null) => void
  mostrarCero?: boolean // true: el 0 se ve como "0" (ej. curso gratis). false: el 0 se ve vacío (precio todavía sin poner)
}

export default function CampoPlata({ valor, onCambio, mostrarCero = false, ...resto }: Props) {
  const ref = useRef<HTMLInputElement | null>(null)
  const cursor = useRef<number | null>(null)
  const texto = valor === null || valor === undefined || (!valor && !mostrarCero) ? '' : mostrarPlata(valor)
  useLayoutEffect(() => {
    if (cursor.current === null || !ref.current || document.activeElement !== ref.current) return
    const p = posicionCursor(texto, cursor.current)
    ref.current.setSelectionRange(p, p)
    cursor.current = null
  }, [texto])
  return (
    <input {...resto} ref={ref} type="text" inputMode="numeric" autoComplete="off" value={texto}
      onChange={e => {
        const el = e.target, pos = el.selectionStart ?? el.value.length
        cursor.current = el.value.slice(0, pos).replace(/\D/g, '').length
        onCambio(leerPlata(el.value))
      }}/>
  )
}
