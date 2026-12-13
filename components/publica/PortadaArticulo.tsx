'use client'
// Imagen del blog que no deja un cuadro roto: si no carga, desaparece (o muestra el respaldo que le pasen).
// Si falló ANTES de que la página termine de despertarse, onError ya pasó: por eso también se mira al montar.
import { useCallback, useState } from 'react'
export default function PortadaArticulo({ url, clase, perezosa, respaldo = null }: { url: string; clase?: string; perezosa?: boolean; respaldo?: React.ReactNode }) {
  const [rota, setRota] = useState(false)
  const mirar = useCallback((n: HTMLImageElement | null) => { if (n && n.complete && !n.naturalWidth) setRota(true) }, [])
  if (rota) return respaldo
  return <img ref={mirar} src={url} alt="" className={clase} loading={perezosa ? 'lazy' : undefined} decoding="async" onError={() => setRota(true)}/>
}
