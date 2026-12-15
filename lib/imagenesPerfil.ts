// Subir y borrar imágenes del perfil (logo, fotos de "Sobre mí" y portadas del blog) en el depósito público "avatars", carpeta de la cuenta.
// QUÉ HACE: prepara la imagen en el celular (más liviana), la sube con nombre nuevo y devuelve el link público.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: no es una imagen, HEIC que el navegador no abre o archivo roto → mensaje claro ·
// pesa demasiado → avisa el tope · sin internet o sesión vencida → mensaje con salida y no cambia nada · se corta a la mitad →
// el link solo se devuelve si la subida terminó · mismo nombre en dos celulares → cada archivo lleva hora y azar, nunca se
// pisan ni queda la foto vieja en memoria · logo sin fondo (transparente, ej. un isologo) → se guarda en PNG y
// queda transparente, sin fondo agregado · logo no cuadrado → entra ENTERO y centrado en un cuadrado (nunca se corta): el espacio
// que sobra queda transparente, o del color de su propio fondo si la imagen ya traía uno · borrar antes de guardar → quien llama borra recién cuando el cambio quedó guardado, así tu página
// nunca muestra una foto rota · el borrado falla → se ignora: solo queda un archivo suelto.
import { createClient } from '@/lib/supabase'
import { comprimirImagen } from '@/lib/comprimirImagen'
import { rutaPropia } from '@/lib/galeria'

async function abrir(file: File): Promise<ImageBitmap> {
  if (file.size > 15 * 1024 * 1024) throw new Error('La imagen es demasiado pesada (más de 15 MB). Elegí una más liviana.')
  try { return await createImageBitmap(file) } catch { throw new Error('No pudimos abrir esa imagen. Probá con una JPG o PNG (o una captura de pantalla de la foto).') }
}

// Relleno del espacio que sobra cuando el logo no es cuadrado. Si la imagen tiene transparencia (isologo sin fondo) → null:
// no se pinta nada y sigue transparente. Si trae fondo propio → el color de sus esquinas, así no se nota el agregado.
export function fondoDeLogo(px: Uint8ClampedArray, ancho: number, alto: number): string | null {
  const esquinas = [0, ancho - 1, (alto - 1) * ancho, alto * ancho - 1].map(i => i * 4)
  if (esquinas.some(i => px[i + 3] < 250)) return null
  // ¿hay transparencia en algún lado? (se mira 1 de cada 7 píxeles: alcanza y es rápido)
  for (let i = 3; i < px.length; i += 28) if (px[i] < 250) return null
  const [r, g, b] = esquinas.reduce((a, i) => [a[0] + px[i], a[1] + px[i + 1], a[2] + px[i + 2]], [0, 0, 0]).map(x => Math.round(x / 4))
  return `rgb(${r},${g},${b})`
}

async function prepararLogo(file: File): Promise<Blob> {
  const img = await abrir(file)
  if (!img.width || !img.height) throw new Error('No pudimos abrir esa imagen. Probá con una JPG o PNG.')
  const salida = Math.min(320, Math.max(img.width, img.height))
  // copia chiquita para mirar transparencia y bordes sin recorrer millones de píxeles
  const m = document.createElement('canvas'); m.width = Math.min(120, img.width); m.height = Math.max(1, Math.round(img.height * m.width / img.width))
  const mctx = m.getContext('2d', { willReadFrequently: true })
  if (!mctx) throw new Error('No se pudo preparar la imagen. Probá de nuevo.')
  mctx.drawImage(img, 0, 0, m.width, m.height)
  const fondo = fondoDeLogo(mctx.getImageData(0, 0, m.width, m.height).data, m.width, m.height)
  const c = document.createElement('canvas'); c.width = c.height = salida
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('No se pudo preparar la imagen. Probá de nuevo.')
  ctx.imageSmoothingQuality = 'high'
  if (fondo) { ctx.fillStyle = fondo; ctx.fillRect(0, 0, salida, salida) }
  // entra entero y centrado; si no es cuadrado, con un margen chiquito para que no toque el borde del círculo
  const cuadrado = Math.abs(img.width - img.height) / Math.max(img.width, img.height) < 0.04
  const caja = cuadrado ? salida : salida * 0.84
  const k = Math.min(caja / img.width, caja / img.height), w = img.width * k, h = img.height * k
  ctx.drawImage(img, (salida - w) / 2, (salida - h) / 2, w, h)
  const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png'))
  if (!blob) throw new Error('No se pudo preparar la imagen. Probá de nuevo.')
  return blob
}

export async function subirImagenPerfil(file: File, tipo: 'logo' | 'galeria' | 'articulo'): Promise<string> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('Estás sin conexión. Probá de nuevo cuando vuelva internet.')
  let blob: Blob
  if (tipo === 'logo') blob = await prepararLogo(file)
  else { (await abrir(file)).close(); blob = await comprimirImagen(file, 1500) }
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Tu sesión venció. Volvé a entrar y subila de nuevo.')
  const ruta = `${user.id}/${tipo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${tipo === 'logo' ? 'png' : 'jpg'}`
  const { error } = await supabase.storage.from('avatars').upload(ruta, blob, { contentType: tipo === 'logo' ? 'image/png' : 'image/jpeg', cacheControl: '31536000' })
  if (error) { console.error('Error subiendo imagen:', error); throw new Error('No se pudo subir la imagen. Revisá tu conexión y probá de nuevo.') }
  return supabase.storage.from('avatars').getPublicUrl(ruta).data.publicUrl
}

export async function borrarImagenesPerfil(urls: string[], userId: string): Promise<void> {
  const rutas = urls.map(u => rutaPropia(u, userId)).filter((r): r is string => !!r)
  if (!rutas.length) return
  try { await createClient().storage.from('avatars').remove(rutas) } catch (e) { console.warn('Quedó una imagen sin borrar', e) }
}
