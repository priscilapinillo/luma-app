'use client'
// Si un documento o una pizarra se abrió desde el cuaderno de un curso (?curso=<id>), el botón de volver lleva a ese curso
// (el curso es la "carpeta"). Si no, vuelve al Altar como siempre. Un valor raro en la dirección se ignora.
import { useEffect, useState } from 'react'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function useVolverAlCurso(): { href: string; esCurso: boolean } {
  const [curso, setCurso] = useState<string | null>(null)
  useEffect(() => {
    try {
      const c = new URLSearchParams(window.location.search).get('curso')
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (c && UUID.test(c)) setCurso(c)
    } catch {}
  }, [])
  return curso ? { href: `/altar/curso/${curso}`, esCurso: true } : { href: '/altar', esCurso: false }
}
