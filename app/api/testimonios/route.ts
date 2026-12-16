import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'node:crypto'
import { servicio } from '@/lib/adminServidor'
import { validar, codigoDe, mensajeError, CUERPO_MAXIMO, ESPERA_MINIMA_MS } from '@/lib/testimonios'

// Testimonios de terapeutas (16/12).
// GET  → los aprobados, para la landing (sin sesión).
// POST → una terapeuta manda su testimonio desde /testimonio. Queda "pendiente" hasta que Priscila lo aprueba.
//
// QUÉ HACE EL POST, PASO A PASO
// 1. Corta cuerpos de más de 10 KB sin leerlos enteros (header) y después de leerlos (por si el header miente).
// 2. Si el campo trampa ("sitio", invisible para personas) viene lleno → responde "ok" sin guardar (el bot no se entera).
// 3. Si pasaron menos de 3 s desde que se abrió la página → "Esperá un segundito".
// 4. Valida texto (10 a 1200) y nombre (hasta 60) con las mismas reglas que la pantalla.
// 5. Huella = SHA-256(sal secreta + IP). La IP nunca se guarda. Sin TESTIMONIOS_SAL no guarda nada (error claro en el log).
// 6. La base frena el spam (3 por persona por día, 30 por hora en total) y no duplica el mismo texto (doble toque, dos pestañas).
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// 1. Doble toque / 100 toques → la pantalla bloquea, y la base devuelve el mismo id si es el mismo texto (no duplica).
// 2. Dos pestañas a la vez → candado por persona en la base + mismo texto = mismo testimonio.
// 3. Cuerpo gigante → 413 antes de procesar.
// 4. JSON roto o campos que no son texto → se tratan como vacíos y dan error de validación.
// 5. Bot que llena todo → campo trampa + 3 s mínimos + tope por hora.
// 6. Sin sal configurada → 500 "no pude guardarlo" y aviso en el log (nunca se guarda con huella débil).
// 7. Sin IP (local) → se usa "sin-ip": sigue funcionando, con el mismo tope para todos los "sin-ip".
// 8. La tabla todavía no existe (SQL sin correr) → 500 con mensaje general; la landing simplemente no muestra la sección.
// 9. HTML en el texto → se guarda como texto; React lo muestra escapado.
// 10. GET con error de base → { ok:false, testimonios:[] } y la landing esconde la sección.
// 11. GET muy pedido → cache de 5 minutos en el CDN.

export const maxDuration = 10

export async function GET() {
  const { data, error } = await servicio().rpc('luma_testimonios_publicos')
  if (error) {
    console.error('testimonios publicos:', error.message)
    return NextResponse.json({ ok: false, testimonios: [] }, { status: 200, headers: { 'Cache-Control': 'no-store' } })
  }
  return NextResponse.json({ ok: true, testimonios: data || [] }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } })
}

export async function POST(req: NextRequest) {
  const malo = (motivo: string, status: number) => NextResponse.json({ ok: false, motivo, mensaje: mensajeError(motivo) }, { status })

  if (Number(req.headers.get('content-length') || 0) > CUERPO_MAXIMO) return malo('cuerpo_grande', 413)
  const crudo = await req.text().catch(() => '')
  if (crudo.length > CUERPO_MAXIMO) return malo('cuerpo_grande', 413)
  let body: Record<string, unknown> = {}
  try { body = JSON.parse(crudo) || {} } catch { body = {} }

  // trampa para bots: las personas no ven este campo
  if (typeof body.sitio === 'string' && body.sitio.trim()) return NextResponse.json({ ok: true })

  const abierto = Number(body.abierto)
  if (!Number.isFinite(abierto) || abierto < ESPERA_MINIMA_MS) return malo('muy_rapido', 400)

  const { texto, nombre, errores } = validar(body.texto, body.nombre)
  if (errores.texto || errores.nombre) return NextResponse.json({ ok: false, motivo: 'invalido', errores }, { status: 400 })

  const sal = process.env.TESTIMONIOS_SAL
  if (!sal || sal.length < 16) {
    console.error('testimonios: falta TESTIMONIOS_SAL (mínimo 16 caracteres) en las variables de entorno')
    return malo('sin_configurar', 500)
  }
  const ip = (req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || 'sin-ip').split(',')[0].trim()
  const huella = createHash('sha256').update(sal + '|' + ip).digest('hex')

  const { data, error } = await servicio().rpc('luma_enviar_testimonio', { p_texto: texto, p_nombre: nombre, p_huella: huella })
  if (error) {
    const codigo = codigoDe(error.message)
    if (!codigo) console.error('testimonios enviar:', error.message)
    const status = codigo.startsWith('demasiados') ? 429 : codigo ? 400 : 500
    return malo(codigo || 'error', status)
  }
  return NextResponse.json({ ok: true, id: data })
}
