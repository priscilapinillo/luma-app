'use client'

import { useState } from 'react'
import { comprimirPdf } from '@/lib/comprimirPdf'

// Aparece cuando se elige un PDF de más de 15 MB. Ofrece comprimirlo ahora, subirlo igual o cancelar.
export default function AvisoPdfGrande({ archivo, onListo, onCancelar }: {
  archivo: File
  onListo: (f: File) => void
  onCancelar: () => void
}) {
  const [progreso, setProgreso] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const mb = (n: number) => (n / 1024 / 1024).toFixed(1).replace('.', ',')

  async function comprimir() {
    setError(null)
    setProgreso('Comprimiendo…')
    try {
      const f = await comprimirPdf(archivo, (h, t) => setProgreso(`Comprimiendo página ${h} de ${t}…`))
      if (f.size >= archivo.size) { setError('No se logró achicarlo. Probá volver a exportarlo liviano desde Canva.'); setProgreso(null); return }
      onListo(f)
    } catch (e) {
      console.error(e)
      setError('No se pudo comprimir este PDF. Probá volver a exportarlo liviano desde Canva.')
      setProgreso(null)
    }
  }

  const btn = { padding: '6px 11px', borderRadius: '8px', fontSize: '11px', fontWeight: 700, cursor: progreso ? 'wait' : 'pointer', fontFamily: 'inherit' } as const
  return (
    <div role="alert" style={{ marginTop: '8px', padding: '10px 12px', borderRadius: '10px', border: '0.5px solid var(--border)', background: 'var(--bg-card)', fontSize: '11px', color: 'var(--text-primary)', lineHeight: 1.5 }}>
      <div style={{ fontWeight: 700, marginBottom: '4px' }}>Este PDF pesa {mb(archivo.size)} MB</div>
      <div style={{ color: 'var(--text-muted)', marginBottom: '8px' }}>
        Podés comprimirlo ahora (queda como imágenes de las páginas: se ve y se descarga igual, pero no se puede buscar ni copiar el texto).
        Si es de Canva, también podés volver a exportarlo liviano desde Canva (Compartir → Descargar → PDF → Comprimir archivo) y subirlo de nuevo.
      </div>
      {progreso ? <div style={{ fontWeight: 600 }}>{progreso}</div> : (
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button type="button" onClick={comprimir} style={{ ...btn, border: 'none', color: 'white', background: 'linear-gradient(135deg,var(--accent),var(--accent-2))' }}>Comprimir ahora</button>
          <button type="button" onClick={() => onListo(archivo)} style={{ ...btn, border: '0.5px solid var(--border)', background: 'transparent', color: 'var(--text-primary)' }}>Subir igual</button>
          <button type="button" onClick={onCancelar} style={{ ...btn, border: 'none', background: 'transparent', color: 'var(--text-muted)' }}>Cancelar</button>
        </div>
      )}
      {error && <div style={{ marginTop: '6px', color: '#B42318', fontWeight: 600 }}>{error}</div>}
    </div>
  )
}
