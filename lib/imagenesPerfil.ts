// Subir y borrar imágenes del perfil (logo, fotos de "Sobre mí" y portadas del blog) en el depósito público "avatars", carpeta de la cuenta.
// QUÉ HACE: prepara la imagen en el celular (más liviana), la sube con nombre nuevo y devuelve el link público.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: no es una imagen, HEIC que el navegador no abre o archivo roto → mensaje claro ·
// pesa demasiado → avisa el tope · sin internet o sesión vencida → mensaje con salida y no cambia nada · se corta a la mitad →
// el link solo se devuelve si la subida terminó · mismo nombre en dos celulares → cada archivo lleva hora y azar, nunca se
// pisan ni queda la foto vieja en memoria · logo transparente → se guarda en PNG, sin fondo negro · logo no cuadrado → se
// recorta al centro · borrar antes de guardar → quien llama borra recién cuando el cambio quedó guardado, así tu página
// nunca muestra una foto rota · el borrado falla → se ignora: solo queda un archivo suelto.
import { createClient } from '@/lib/supabase'
import { comprimirImagen } from '@/lib/comprimirImagen'
import { rutaPropia } from '@/lib/galeria'

async function abrir(file: File): Promise<ImageBitmap> {
  if (file.size > 15 * 1024 * 1024) throw new Error('La imagen es demasiado pesada (más de 15 MB). Elegí una más liviana.')
  try { return await createImageBitmap(file) } catch { throw new Error('No pudimos abrir esa imagen. Probá con una JPG o PNG (o una captura de pantalla de la foto).') }
}

async function prepararLogo(file: File): Promise<Blob> {
  const img = await abrir(file)
  const lado = Math.min(img.width, img.height), salida = Math.min(320, lado)
  const c = document.createElement('canvas'); c.width = c.height = salida
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('No se pudo preparar la imagen. Probá de nuevo.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, salida, salida)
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
