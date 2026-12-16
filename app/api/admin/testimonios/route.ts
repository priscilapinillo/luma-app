import { NextRequest, NextResponse } from 'next/server'
import { esAdmin, servicio } from '@/lib/adminServidor'
import { largo, TOPES_TESTIMONIO } from '@/lib/testimonios'

// Panel de testimonios (Admin › Novedades › Testimonios). Solo Priscila: cada pedido verifica la sesión en el servidor.
// GET    → todos (pendientes, aprobados y ocultos).
// PATCH  → { id, estado } para aprobar u ocultar, o { orden: [ids] } para el orden en la landing.
// POST   → sube una captura de chat (multipart: archivo + texto/nombre opcionales). Queda aprobada al final de la lista.
// DELETE → { id } borra el testimonio (y su imagen si tenía).
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// 1. Sesión vencida o no admin → 403 y el panel avisa "Volvé a entrar".
// 2. Id que no es UUID / estado inventado → 400.
// 3. Aprobar dos veces → es la misma actualización (idempotente).
// 4. Borrar dos veces → la segunda no encuentra nada y responde ok igual.
// 5. Imagen que no es imagen, o de más de 2 MB → 400 con el motivo (el panel ya la comprime antes).
// 6. Falla subir la imagen → no se crea el testimonio. Falla crear el testimonio → se borra la imagen subida (sin huérfanas).
// 7. Orden con ids repetidos o de más → se limpian y se limitan a 200.
// 8. Tabla sin crear (SQL sin correr) → 500 "Falta correr el SQL de testimonios".

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const BALDE = 'testimonios-capturas'
const TIPOS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const noAutorizado = () => NextResponse.json({ ok: false, error: 'Tu sesión venció. Volvé a entrar.' }, { status: 403 })
const fallo = (e: { message?: string } | null, texto = 'No se pudo guardar.') => {
  console.error('admin testimonios:', e?.message)
  const sinTabla = /luma_testimonios|does not exist|schema cache/i.test(e?.message || '')
  return NextResponse.json({ ok: false, error: sinTabla ? 'Falta correr el SQL de testimonios.' : texto }, { status: 500 })
}

export async function GET(req: NextRequest) {
  if (!(await esAdmin(req))) return noAutorizado()
  const { data, error } = await servicio().from('luma_testimonios')
    .select('id, tipo, texto, nombre, imagen_url, estado, orden, created_at')
    .order('orden', { ascending: true }).order('created_at', { ascending: false }).limit(500)
  if (error) return fallo(error, 'No se pudieron cargar.')
  return NextResponse.json({ ok: true, testimonios: data || [] })
}

export async function PATCH(req: NextRequest) {
  if (!(await esAdmin(req))) return noAutorizado()
  const body = await req.json().catch(() => ({}))
  const sb = servicio()
  if (Array.isArray(body.orden)) {
    const ids = [...new Set(body.orden.filter((x: unknown) => typeof x === 'string' && UUID.test(x)))].slice(0, 200) as string[]
    const res = await Promise.all(ids.map((id, i) => sb.from('luma_testimonios').update({ orden: i + 1 }).eq('id', id)))
    const err = res.find(r => r.error)?.error
    return err ? fallo(err, 'No se pudo guardar el orden.') : NextResponse.json({ ok: true })
  }
  if (!UUID.test(String(body.id)) || !['pendiente', 'aprobado', 'oculto'].includes(body.estado)) {
    return NextResponse.json({ ok: false, error: 'Pedido inválido.' }, { status: 400 })
  }
  const { error } = await sb.from('luma_testimonios').update({ estado: body.estado, revisado_at: new Date().toISOString() }).eq('id', body.id)
  return error ? fallo(error) : NextResponse.json({ ok: true })
}

export async function DELETE(req: NextRequest) {
  if (!(await esAdmin(req))) return noAutorizado()
  const { id } = await req.json().catch(() => ({}))
  if (!UUID.test(String(id))) return NextResponse.json({ ok: false, error: 'Pedido inválido.' }, { status: 400 })
  const sb = servicio()
  const { data, error } = await sb.from('luma_testimonios').delete().eq('id', id).select('imagen_url')
  if (error) return fallo(error, 'No se pudo borrar.')
  const url = data?.[0]?.imagen_url as string | undefined
  const marca = `/${BALDE}/`
  if (url && url.includes(marca)) await sb.storage.from(BALDE).remove([url.split(marca)[1]]).catch(() => null)
  return NextResponse.json({ ok: true })
}

export async function POST(req: NextRequest) {
  if (!(await esAdmin(req))) return noAutorizado()
  const form = await req.formData().catch(() => null)
  const archivo = form?.get('archivo')
  if (!(archivo instanceof File)) return NextResponse.json({ ok: false, error: 'Elegí una imagen.' }, { status: 400 })
  const ext = TIPOS[archivo.type]
  if (!ext) return NextResponse.json({ ok: false, error: 'Tiene que ser JPG, PNG o WEBP.' }, { status: 400 })
  if (archivo.size > 2 * 1024 * 1024) return NextResponse.json({ ok: false, error: 'La imagen pesa más de 2 MB.' }, { status: 400 })

  const texto = String(form?.get('texto') || '').trim()
  const nombre = String(form?.get('nombre') || '').trim()
  if (largo(texto) > TOPES_TESTIMONIO.max) return NextResponse.json({ ok: false, error: `El texto puede tener hasta ${TOPES_TESTIMONIO.max} caracteres.` }, { status: 400 })
  if (largo(nombre) > TOPES_TESTIMONIO.nombre) return NextResponse.json({ ok: false, error: `El nombre puede tener hasta ${TOPES_TESTIMONIO.nombre} caracteres.` }, { status: 400 })

  const sb = servicio()
  const ruta = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`
  const sub = await sb.storage.from(BALDE).upload(ruta, Buffer.from(await archivo.arrayBuffer()), { contentType: archivo.type })
  if (sub.error) return fallo(sub.error, /bucket/i.test(sub.error.message) ? 'Falta correr el SQL de testimonios.' : 'No se pudo subir la imagen.')
  const url = sb.storage.from(BALDE).getPublicUrl(ruta).data.publicUrl

  const { data: ultimo } = await sb.from('luma_testimonios').select('orden').order('orden', { ascending: false }).limit(1)
  const { data, error } = await sb.from('luma_testimonios').insert({
    tipo: 'imagen', imagen_url: url, texto: texto || null, nombre: nombre || null,
    estado: 'aprobado', orden: (ultimo?.[0]?.orden || 0) + 1, revisado_at: new Date().toISOString(),
  }).select('id, tipo, texto, nombre, imagen_url, estado, orden, created_at').single()
  if (error) { await sb.storage.from(BALDE).remove([ruta]).catch(() => null); return fallo(error) }
  return NextResponse.json({ ok: true, testimonio: data })
}
