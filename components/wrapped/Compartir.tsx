'use client'
// Botones para compartir el Wrapped como imagen 9:16 (historias): A) minutos + top servicios, B) arquetipo.
//
// QUÉ DEBE HACER, PASO A PASO
// 1. Cuando la tarjeta final está cerca, preparar las dos imágenes en segundo plano (así al tocar "Compartir"
//    el menú del celular abre al instante: Safari exige que share() se llame enseguida después del toque).
// 2. "Compartir": si el navegador puede compartir archivos → navigator.share({ files }). Si no → descarga.
// 3. "Descargar": baja el PNG con nombre claro.
//
// LAS FORMAS DE ROMPERSE Y CÓMO SE EVITA
//  1-2. Doble toque / spam: useAccionUnica bloquea mientras procesa (y el botón queda deshabilitado).
//  3.   Todavía preparando: botón con "Preparando tu imagen…" y aria-busy.
//  4.   La exportación falla (memoria, canvas): mensaje claro + "Reintentar" que vuelve a dibujar.
//  5.   Sin internet: no hace falta red (todo se dibuja en el teléfono; las fuentes ya están cargadas).
//  +    Navegador sin Web Share o sin archivos (compu, Firefox): solo se muestra "Descargar".
//  +    La usuaria cancela el menú de compartir (AbortError): no pasa nada, ni error ni descarga.
//  +    Permiso denegado / share falla (NotAllowedError, etc.): se descarga y se explica cómo subirla.
//  +    Imagen vieja (cambió la plantilla en otra pestaña): se rearma si cambia el resumen o la paleta.
//  +    La carta (el gatito) no se puede dibujar en ese celular: se reintenta 3 veces con otros formatos
//       (lib/wrapped/imagen.ts) y, si igual falla, NO se entrega una imagen incompleta: aparece "Reintentar".
//  16.  Accesibilidad: botones reales, 48 px de alto, foco visible, avisos en aria-live.
//  +    Privacidad: la imagen solo lleva números agregados y nombres de SUS servicios.
import { useEffect, useRef, useState } from 'react'
import { useAccionUnica } from '@/lib/useAccionUnica'
import { descargarBlob } from '@/lib/pdfImagenes'
import { dibujarCompartible, nombreImagen, type FormatoCompartir } from '@/lib/wrapped/imagen'
import type { Resumen } from '@/lib/wrapped/motor'
import type { PaletaWrapped } from './paleta'

type Estado = { blob: Blob | null; error: boolean }

export default function Compartir({ resumen, p, preparar }: { resumen: Resumen; p: PaletaWrapped; preparar: boolean }) {
  const [imgs, setImgs] = useState<Record<FormatoCompartir, Estado>>({ arquetipo: { blob: null, error: false }, minutos: { blob: null, error: false } })
  const [aviso, setAviso] = useState('')
  const [puedeCompartir, setPuedeCompartir] = useState(false)
  const [intento, setIntento] = useState(0)
  const { correr, ocupado } = useAccionUnica(600)
  const vivo = useRef(true)
  useEffect(() => () => { vivo.current = false }, [])

  useEffect(() => {
    if (!preparar) return
    let cancelado = false
    ;(async () => {
      for (const f of ['arquetipo', 'minutos'] as FormatoCompartir[]) {
        try {
          // hasta 3 intentos: si la carta (el gatito) no se pudo dibujar, se vuelve a armar la imagen
          let blob: Blob | null = null
          for (let vez = 1; vez <= 3 && !blob; vez++) {
            try { blob = await dibujarCompartible(f, resumen, p) } catch (e) {
              if (vez === 3 || cancelado) throw e
              await new Promise(ok => setTimeout(ok, 800 * vez))
            }
          }
          if (cancelado || !blob) return
          setImgs(prev => ({ ...prev, [f]: { blob, error: false } }))
          if (f === 'arquetipo') {
            try {
              const archivo = new File([blob], nombreImagen(f, resumen.anio), { type: 'image/png' })
              setPuedeCompartir(typeof navigator.canShare === 'function' && navigator.canShare({ files: [archivo] }))
            } catch { setPuedeCompartir(false) }
          }
        } catch (e) {
          console.error('wrapped imagen:', e)
          if (!cancelado) setImgs(prev => ({ ...prev, [f]: { blob: null, error: true } }))
        }
      }
    })()
    return () => { cancelado = true }
  }, [preparar, resumen, p, intento])

  const compartir = (f: FormatoCompartir) => correr(async () => {
    const blob = imgs[f].blob
    if (!blob) return
    const nombre = nombreImagen(f, resumen.anio)
    setAviso('')
    if (!puedeCompartir) { descargarBlob(blob, nombre); setAviso('Listo, la imagen se descargó. Subila a tu historia desde Instagram.'); return }
    try {
      await navigator.share({ files: [new File([blob], nombre, { type: 'image/png' })], title: 'Mi Wrapped Brujil' })
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return // cerró el menú: no pasa nada
      descargarBlob(blob, nombre)
      if (vivo.current) setAviso('Tu celular no dejó compartir directo, así que descargamos la imagen. Subila desde Instagram, en Tu historia.')
    }
  })

  const descargar = (f: FormatoCompartir) => correr(() => {
    const blob = imgs[f].blob
    if (!blob) return
    descargarBlob(blob, nombreImagen(f, resumen.anio))
    setAviso('Listo, la imagen se descargó.')
  })

  const hayError = imgs.arquetipo.error || imgs.minutos.error
  const boton = (f: FormatoCompartir, texto: string, principal: boolean) => {
    const lista = !!imgs[f].blob
    return (
      <div className="wb-comp-fila" key={f}>
        <button type="button" className={principal ? 'wb-btn wb-btn-principal' : 'wb-btn'} disabled={!lista || ocupado} aria-busy={!lista && !imgs[f].error}
          onClick={() => compartir(f)}>
          {lista ? texto : imgs[f].error ? 'No se pudo armar la imagen' : 'Preparando tu imagen…'}
        </button>
        {puedeCompartir && (
          <button type="button" className="wb-btn wb-btn-icono" disabled={!lista || ocupado} onClick={() => descargar(f)} aria-label={`Descargar imagen: ${texto}`}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="wb-compartir" style={{ ['--wb-acento' as string]: p.acento }}>
      {boton('arquetipo', puedeCompartir ? 'Compartir mi arquetipo' : 'Descargar mi arquetipo', true)}
      {boton('minutos', puedeCompartir ? 'Compartir mis minutos' : 'Descargar mis minutos', false)}
      {hayError && <button type="button" className="wb-btn wb-btn-texto" onClick={() => {
        setImgs({ arquetipo: { blob: null, error: false }, minutos: { blob: null, error: false } })
        setIntento(n => n + 1)
      }}>Reintentar las imágenes</button>}
      <p className="wb-aviso" role="status" aria-live="polite">{aviso}</p>
    </div>
  )
}
