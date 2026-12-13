// Suma una visita a la página principal de lumaapp.lat (idea 4). Lo llama ContarVisita desde la landing, una vez por
// sesión del navegador. No guarda nada de quién visita: solo +1 al total del día y del origen.
// QUÉ HACE, PASO A PASO: 1) descarta bots, pedidos de otros sitios y spam; 2) calcula el día en hora argentina;
// 3) suma 1 con una función de la base que es atómica; 4) responde 204 siempre (la landing nunca espera ni muestra nada).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 bots y vistas previas de links → esBot() no los cuenta.  2 otro sitio mandando pedidos → solo se acepta si el pedido
//  viene de lumaapp.lat (cabecera Origin).  3 alguien que spamea la ruta → tope de 20 por IP por hora en memoria (la IP no
//  se guarda en ningún lado).  4 origen inventado → normalizarOrigen lo cuenta como 'otro'.  5 cuerpo roto o vacío → 'otro'.
//  6 la tabla todavía no existe (falta el SQL) o la base falla → se ignora en silencio, la landing no se entera.
//  7 dos visitas al mismo tiempo → la suma la hace la base en un solo paso (no se pisan).  8 medianoche → día argentino.
//  9 la compu de desarrollo (usa la base real) → no cuenta: solo lumaapp.lat.
import { NextRequest, NextResponse } from 'next/server'
import { servicio } from '@/lib/adminServidor'
import { diaArgentina, esBot, normalizarOrigen } from '@/lib/visitas'

const PERMITIDOS = new Set(['https://lumaapp.lat', 'https://www.lumaapp.lat'])
const porIp = new Map<string, { n: number; desde: number }>()
const nada = () => new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: NextRequest) {
  try {
    if (!PERMITIDOS.has(req.headers.get('origin') || '')) return nada()
    if (esBot(req.headers.get('user-agent') || '')) return nada()
    const ip = (req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || 'sin-ip').split(',')[0].trim()
    const ahora = Date.now()
    const v = porIp.get(ip)
    if (v && ahora - v.desde < 3600000) { if (++v.n > 20) return nada() } else porIp.set(ip, { n: 1, desde: ahora })
    if (porIp.size > 5000) porIp.clear() // que la memoria no crezca sin fin
    let origen: unknown = 'otro'
    try { origen = (JSON.parse(await req.text()) as { origen?: unknown }).origen } catch {}
    await servicio().rpc('sumar_visita_luma', { p_dia: diaArgentina(), p_origen: normalizarOrigen(origen) })
  } catch {}
  return nada()
}
