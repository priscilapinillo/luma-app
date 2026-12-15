// Lógica compartida para confirmar pagos de reservas con Mercado Pago.
// La usan /api/mp/confirmar-pago-reserva (cuando la clienta vuelve a la página)
// y /api/mp/webhook-reserva (cuando Mercado Pago avisa por detrás, aunque la clienta haya cerrado la pestaña).
import { createClient } from '@supabase/supabase-js'
import { enviarAviso } from '@/lib/push'

export function supabaseServicio() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

// El token vive en la tabla privada mp_credenciales (nadie de afuera puede leerla).
// Mientras dure la mudanza, si no está ahí se usa el de therapist_profiles.
export async function tokenMPDeTerapeuta(userId: string): Promise<string | null> {
  if (!userId) return null
  const supabase = supabaseServicio()
  const { data: cred } = await supabase
    .from('mp_credenciales').select('access_token')
    .eq('user_id', userId).maybeSingle()
  const nuevo = (cred?.access_token || '').trim()
  if (nuevo) return nuevo
  const { data } = await supabase
    .from('therapist_profiles').select('mp_access_token')
    .eq('user_id', userId).maybeSingle()
  const viejo = (data?.mp_access_token || '').trim()
  return viejo || null
}

export type ResultadoConfirmacion = { ok: boolean; motivo?: string; status: number }

// Pregunta a Mercado Pago por un pago. Separa "ese pago no existe" (400: no tiene sentido reintentar) de
// "Mercado Pago no respondió" (503: el aviso se tiene que reintentar). Antes las dos cosas eran 400 y, si
// Mercado Pago tardaba justo en ese momento, el aviso se perdía y el turno pagado quedaba como sin pagar.
export async function pagoDeMP(token: string, paymentId: string): Promise<{ ok: true; pago: any } | { ok: false; motivo: string; status: number }> {
  try {
    const res = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(paymentId))}`, {
      headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(8000),
    })
    if (res.status === 404 || res.status === 400) return { ok: false, motivo: 'pago_no_encontrado', status: 400 }
    if (res.status === 401 || res.status === 403) return { ok: false, motivo: 'token_invalido', status: 400 }
    if (!res.ok) return { ok: false, motivo: 'mp_no_responde', status: 503 }
    const pago = await res.json().catch(() => null)
    return pago ? { ok: true, pago } : { ok: false, motivo: 'mp_no_responde', status: 503 }
  } catch {
    return { ok: false, motivo: 'mp_no_responde', status: 503 }
  }
}

// Solo marca "pagado" si Mercado Pago confirma que el pago existe, está aprobado,
// es de este turno y el monto alcanza. Si ya estaba pagado, no hace nada (no duplica).
export async function confirmarPagoReserva(sessionId: string, paymentId: string): Promise<ResultadoConfirmacion> {
  if (!sessionId || !paymentId) return { ok: false, motivo: 'faltan_datos', status: 400 }
  const supabase = supabaseServicio()

  const { data: sesion, error: errLeer } = await supabase
    .from('sessions').select('id, user_id, precio, estado_pago, estado_sesion, fecha, hora')
    .eq('id', sessionId).maybeSingle()
  // la base no respondió: no es lo mismo que "no existe" (se tiene que reintentar)
  if (errLeer) return { ok: false, motivo: 'error_base', status: 503 }
  if (!sesion) return { ok: false, motivo: 'sesion_no_existe', status: 404 }
  if (sesion.estado_pago === 'pagado') return { ok: true, status: 200 }

  const token = await tokenMPDeTerapeuta(sesion.user_id)
  if (!token) return { ok: false, motivo: 'mp_no_configurado', status: 400 }

  const mp = await pagoDeMP(token, paymentId)
  if (!mp.ok) return mp
  const pago = mp.pago

  const aprobado = pago.status === 'approved'
  const esDeEstaSesion = String(pago.external_reference) === String(sesion.id)
  const montoOk = Number(pago.transaction_amount) >= Number(sesion.precio || 0)
  if (!aprobado || !esDeEstaSesion || !montoOk) {
    console.warn('Pago de reserva no válido:', { sessionId, paymentId, status: pago.status, esDeEstaSesion, montoOk })
    return { ok: false, motivo: 'pago_no_valido', status: 400 }
  }

  if (sesion.estado_sesion === 'cancelada') {
    // El pago entró igual: se marca pagado para que la terapeuta lo vea y lo resuelva con la clienta.
    console.warn('Pago aprobado para un turno cancelado:', { sessionId, paymentId })
  }
  const cancelado = sesion.estado_sesion === 'cancelada'

  const { error } = await supabase.from('sessions').update({ estado_pago: 'pagado' }).eq('id', sesion.id)
  if (error) {
    console.error('Error marcando turno como pagado:', error)
    return { ok: false, motivo: 'error_guardando', status: 500 }
  }
  await supabase.from('public_bookings').update({ estado: 'confirmada' }).eq('session_id', sesion.id)
  // Pagó un turno que ya estaba cancelado (se le venció el tiempo, eligió otro horario o lo canceló la terapeuta):
  // la plata entró, así que la terapeuta tiene que enterarse para reprogramar o devolver. Si falla el aviso, el pago igual quedó.
  if (cancelado) {
    const cuando = [String(sesion.fecha || '').slice(0, 10), sesion.hora ? String(sesion.hora).slice(0, 5) : ''].filter(Boolean).join(' ')
    await enviarAviso(sesion.user_id, 'Entró un pago de un turno cancelado',
      `Te pagaron por Mercado Pago el turno del ${cuando || 'día cancelado'}, que estaba cancelado. Escribile a la clienta para reprogramarlo o devolverle el pago.`,
      '/calendar').catch(() => {})
  }
  return { ok: true, status: 200 }
}

// Revisión de cada hora (la misma idea que los cursos): turnos con Mercado Pago que siguen "sin pagar" de los últimos 2 días.
// Cubre el caso de que pagó, cerró la pestaña y el aviso de Mercado Pago nunca llegó. Busca los pagos aprobados de ese turno
// y los confirma con la misma función de arriba (que nunca duplica y siempre verifica monto y turno).
// Tiene tope de tiempo (Netlify corta a los 10 s) y de cantidad: lo que no entra se mira en la vuelta siguiente.
export async function revisarReservasPendientes(hastaMs: number): Promise<number> {
  const s = supabaseServicio()
  const desde = new Date(Date.now() - 2 * 86400000).toISOString()
  const hace5min = new Date(Date.now() - 5 * 60000).toISOString() // las recién creadas todavía se están pagando
  const { data, error } = await s.from('sessions').select('id, user_id')
    .eq('metodo_pago', 'mercadopago').eq('estado_pago', 'pendiente')
    .gt('created_at', desde).lt('created_at', hace5min).order('created_at', { ascending: false }).limit(8)
  if (error) { console.error('revisarReservasPendientes', error); return 0 }
  let confirmadas = 0
  for (const t of data || []) {
    if (Date.now() > hastaMs) break
    try {
      const token = await tokenMPDeTerapeuta(String(t.user_id))
      if (!token) continue
      const r = await fetch(`https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(t.id)}&sort=date_created&criteria=desc&limit=5`, {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(3000),
      })
      if (!r.ok) continue
      const j = await r.json().catch(() => null)
      for (const p of j?.results || []) {
        if (p?.id && p.status === 'approved') {
          const x = await confirmarPagoReserva(t.id, String(p.id))
          if (x.ok) { confirmadas++; break }
        }
      }
    } catch (e) { console.error('revisarReservasPendientes', t.id, e) }
  }
  return confirmadas
}