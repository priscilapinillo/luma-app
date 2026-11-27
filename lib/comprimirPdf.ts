// Comprime un PDF pasando cada página a una imagen JPEG liviana y armando un PDF nuevo.
// Se hace en el navegador (nada sale del dispositivo). El PDF resultante se ve y se descarga igual,
// pero el texto deja de ser seleccionable/buscable.
export const PDF_AVISO_MB = 15

export function esPdfGrande(f: { type: string; name: string; size: number }): boolean {
  return (f.type.includes('pdf') || /\.pdf$/i.test(f.name)) && f.size > PDF_AVISO_MB * 1024 * 1024
}

const LADO_MAX_PX = 1500
const CALIDAD = 0.7

export async function comprimirPdf(file: File, onProgreso?: (hecho: number, total: number) => void): Promise<File> {
  const [pdfjs, { PDFDocument }] = await Promise.all([import('pdfjs-dist'), import('pdf-lib')])
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()

  const origen = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const salida = await PDFDocument.create()
  try {
    for (let n = 1; n <= origen.numPages; n++) {
      const pagina = await origen.getPage(n)
      const base = pagina.getViewport({ scale: 1 })
      const escala = Math.min(2, LADO_MAX_PX / Math.max(base.width, base.height))
      const vista = pagina.getViewport({ scale: escala })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(vista.width)
      canvas.height = Math.ceil(vista.height)
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('No se pudo comprimir el PDF en este dispositivo.')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await pagina.render({ canvas, canvasContext: ctx, viewport: vista }).promise
      const blob: Blob | null = await new Promise(r => canvas.toBlob(r, 'image/jpeg', CALIDAD))
      canvas.width = canvas.height = 0
      pagina.cleanup()
      if (!blob) throw new Error('No se pudo comprimir el PDF en este dispositivo.')
      const img = await salida.embedJpg(new Uint8Array(await blob.arrayBuffer()))
      const p = salida.addPage([base.width, base.height])
      p.drawImage(img, { x: 0, y: 0, width: base.width, height: base.height })
      onProgreso?.(n, origen.numPages)
    }
  } finally {
    await origen.cleanup()
  }
  const bytes = await salida.save()
  const nombre = file.name.replace(/\.pdf$/i, '') + '-comprimido.pdf'
  return new File([new Uint8Array(bytes)], nombre, { type: 'application/pdf' })
}
