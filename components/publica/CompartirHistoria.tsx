'use client'
// Botón "Para tu historia": arma la imagen (1080 de ancho, alto justo de la tarjeta) con la tarjeta del artículo (igual a la de la página de reservas) y
// la manda a Instagram con el menú del celular; en la compu, o si el celular no deja, la descarga.
// QUÉ HACE, PASO A PASO: 1) al tocar, abre una hoja desde abajo y arma la imagen; 2) muestra la vista previa;
// 3) "Compartir en historias" abre el menú del celular con la imagen; 4) "Descargar" la guarda; 5) recuerda que en
// Instagram se agrega el sticker de link, con un botón para copiar el link.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
// 1 doble toque → la imagen se arma una sola vez por apertura y compartir queda bloqueado mientras el menú está abierto.
// 2 tarda → "Preparando tu imagen…".  3 falla → mensaje con Reintentar.  4 cancela el menú → no pasa nada.
// 5 navegador sin compartir archivos (compu, algunos Android) → solo Descargar.  6 el menú falla → descarga y explica.
// 7 cierra la hoja a mitad → la imagen vieja se libera y no se actualiza nada.  8 sin internet → las imágenes de la página
// ya están en el navegador; si no, sale con la inicial.  9 lector de pantalla → la vista previa tiene descripción.
// 10 navegador de Instagram (no descarga bien) → el aviso dice que lo abra desde el menú del celular o con captura.
import { useEffect, useRef, useState } from 'react'
import { Download, Image as Imagen, Share2 } from 'lucide-react'
import HojaInferior from '@/components/HojaInferior'
import CompartirLink from '@/components/CompartirLink'
import { dibujarHistoriaArticulo, type DatosHistoria } from '@/lib/historiaArticulo'
import { descargarBlob, nombreArchivo } from '@/lib/pdfImagenes'

export default function CompartirHistoria({ datos, url, className, texto = 'Para tu historia' }: { datos: DatosHistoria; url: string; className?: string; texto?: string }) {
  const [abierta, setAbierta] = useState(false)
  return (<>
    <button type="button" className={className} onClick={() => setAbierta(true)}><Imagen size={16} aria-hidden="true"/> {texto}</button>
    {abierta && <Hoja datos={datos} url={url} onCerrar={() => setAbierta(false)}/>}
  </>)
}

function Hoja({ datos, url, onCerrar }: { datos: DatosHistoria; url: string; onCerrar: () => void }) {
  const [img, setImg] = useState<{ blob: Blob; vista: string } | null>(null)
  const [error, setError] = useState(false)
  const [intento, setIntento] = useState(0)
  const [puede, setPuede] = useState(false)
  const [aviso, setAviso] = useState('')
  const candado = useRef(false)
  const nombre = `${nombreArchivo(datos.titulo) || 'articulo'}-historia.png`
  const t = datos.tema

  useEffect(() => {
    let vivo = true, vista = ''
    dibujarHistoriaArticulo(datos).then(blob => {
      if (!vivo) return
      vista = URL.createObjectURL(blob); setImg({ blob, vista })
      try { setPuede(typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([blob], nombre, { type: 'image/png' })] })) } catch { setPuede(false) }
    }, () => { if (vivo) setError(true) })
    return () => { vivo = false; if (vista) URL.revokeObjectURL(vista) }
  }, [datos, nombre, intento])

  async function compartir() {
    if (!img || candado.current) return
    candado.current = true
    try { await navigator.share({ files: [new File([img.blob], nombre, { type: 'image/png' })] }) }
    catch (e) {
      if ((e as { name?: string })?.name !== 'AbortError') { descargarBlob(img.blob, nombre); setAviso('Tu celular no dejó compartirla directo: la descargamos. Subila desde Instagram, en Tu historia.') }
    } finally { candado.current = false }
  }
  const boton = (lleno: boolean): React.CSSProperties => ({ flex: '1 1 170px', minHeight: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 99, border: lleno ? 'none' : `1.5px solid ${t.acento}`, background: lleno ? t.acento : 'transparent', color: lleno ? t.sobreAcento : 'inherit', font: '800 15px Nunito, system-ui, sans-serif', cursor: 'pointer', padding: '0 18px' })

  return (
    <HojaInferior titulo="Compartir en tu historia" alto="alta" onCerrar={onCerrar}>
      <div style={{ width: '100%', maxWidth: 300, minHeight: 200, margin: '0 auto', borderRadius: 18, overflow: 'hidden', flexShrink: 0, background: t.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 10px 30px rgba(20,14,26,.15)' }}>
        {img ? <img src={img.vista} alt={`Imagen para la historia: ${datos.titulo}`} style={{ width: '100%', height: 'auto', display: 'block' }}/>
          : error ? <button type="button" onClick={() => { setError(false); setIntento(n => n + 1) }} style={{ ...boton(true), flex: 'none' }}>Reintentar</button>
          : <span style={{ color: t.cream, font: '700 13px Nunito, system-ui, sans-serif', opacity: .8 }}>Preparando tu imagen…</span>}
      </div>
      {error && <div role="alert" style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.5, textAlign: 'center' }}>No se pudo armar la imagen en este navegador. Probá de nuevo o desde Chrome o Safari.</div>}
      {img && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, flexShrink: 0 }}>
        {puede && <button type="button" style={boton(true)} onClick={compartir}><Share2 size={17}/> Compartir en historias</button>}
        <button type="button" style={boton(!puede)} onClick={() => descargarBlob(img.blob, nombre)}><Download size={17}/> Descargar imagen</button>
      </div>}
      {aviso && <div role="status" style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.5 }}>{aviso}</div>}
      <div style={{ fontSize: 13.5, lineHeight: 1.5, fontWeight: 600, opacity: .85 }}>En Instagram, agregá el sticker de <b>Link</b> y pegá la dirección del artículo para que puedan leerlo con un toque.</div>
      <div style={{ display: 'flex', flexShrink: 0 }}><CompartirLink url={url} soloCopiar texto="Copiar link del artículo" className="ch-copiar"/></div>
      <style>{`.ch-copiar{min-height:46px;display:flex;align-items:center;gap:8px;padding:0 16px;border-radius:99px;border:1.5px solid currentColor;background:none;color:inherit;font:800 14px Nunito,system-ui,sans-serif;cursor:pointer}`}</style>
    </HojaInferior>
  )
}
