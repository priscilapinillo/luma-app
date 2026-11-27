// Prepara un archivo adjunto (ficha de post sesión, archivos del consultante) antes de subirlo.
// · Las fotos se achican en el celular (máx. 1600 px, WebP/JPEG de ~200–300 KB): suben rápido y se ven en todos los navegadores.
// · Se reconoce una foto por el tipo O por la extensión (fotos HEIC del iPhone suelen llegar sin tipo).
// · Si algo no se puede, se lanza un ErrorAdjunto con un mensaje listo para mostrarle a la persona.
import { achicarCaptura } from '@/lib/imagenCaptura'

export class ErrorAdjunto extends Error {}

const EXT_IMAGEN = /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i
const MAX_OTROS_MB = 25

export type TipoAdjunto = 'imagen' | 'pdf' | 'audio' | 'archivo'
export type AdjuntoListo = { archivo: Blob; tipo: TipoAdjunto; nombre: string; ext: string; contentType: string }

export function esImagen(f: { type: string; name: string }): boolean {
  return f.type.startsWith('image/') || EXT_IMAGEN.test(f.name)
}

export async function prepararAdjunto(f: File): Promise<AdjuntoListo> {
  if (esImagen(f)) {
    let blob: Blob
    try { blob = await achicarCaptura(f) } catch (e) {
      throw new ErrorAdjunto(e instanceof Error && e.message ? e.message : 'No se pudo preparar la foto. Probá con otra.')
    }
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg'
    const base = f.name.replace(/\.[^.]+$/, '') || 'foto'
    return { archivo: blob, tipo: 'imagen', nombre: `${base}.${ext}`, ext, contentType: blob.type || 'image/jpeg' }
  }
  if (f.size > MAX_OTROS_MB * 1024 * 1024) throw new ErrorAdjunto(`El archivo pesa más de ${MAX_OTROS_MB} MB. Elegí uno más liviano.`)
  const ext = (f.name.split('.').pop() || 'bin').toLowerCase()
  const tipo: TipoAdjunto = f.type.includes('pdf') || ext === 'pdf' ? 'pdf' : f.type.startsWith('audio/') ? 'audio' : 'archivo'
  return { archivo: f, tipo, nombre: f.name, ext, contentType: f.type || 'application/octet-stream' }
}

// Mensaje para mostrar: el nuestro si lo hay; si no, uno genérico (nunca el texto técnico del error).
export function mensajeAdjunto(err: unknown, porDefecto = 'No se pudo guardar. Probá de nuevo.'): string {
  return err instanceof ErrorAdjunto && err.message ? err.message : porDefecto
}
