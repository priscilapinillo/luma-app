// Pagos de cursos con Mercado Pago (solo servidor). La MISMA verificación la usan los tres caminos:
//  1) /api/mp/confirmar-pago-curso  → la alumna vuelve a la página después de pagar
//  2) /api/mp/webhook-curso         → Mercado Pago avisa por detrás (aunque haya cerrado la pestaña o se le cortó internet)
//  3) revisarCursosPendientes()     → la revisión de cada hora (por si el aviso nunca llegó, o pagó en efectivo y se acreditó después)
// Nunca se confía en lo que manda el navegador ni el aviso: siempre se le pregunta a Mercado Pago por ESE pago con el token de la terapeuta.
//
// Formas de romperse y cómo se evita:
// · llegan la vuelta y el aviso a la vez → el pago se anota primero; la base frena el duplicado (23505) y no se da acceso dos veces
// · el mismo pago se usa para otra inscripción o un mes nuevo → se rechaza (pago_ya_usado), salvo reintento propio de menos de 2 h
// · pago de otro monto o de otra inscripción → se rechaza (external_reference y monto contra la base)
// · acceso quitado por la terapeuta → un pago no la reactiva sola
// · pago pendiente (efectivo) → no da acceso; la revisión de cada hora lo vuelve a mirar hasta 3 días
// · Mercado Pago caído o token vencido → no cambia nada; se reintenta en la próxima vuelta
// · la revisión de cada hora tiene tope de tiempo (Netlify corta a los 10 s) y de cantidad: lo que no entra va en la siguiente
import { supabaseServicio, tokenMPDeTerapeuta } from '@/lib/mpReservas'
import { mandarMailAcceso } from '@/lib/mailAccesoCurso'

export type ResultadoPagoCurso = { ok: boolean; motivo?: string; status: number }

export async function confirmarPagoCurso(enrollmentId: string, paymentId: string): Promise<ResultadoPagoCurso> {
  if (!enrollmentId || !paymentId) return { ok: false, motivo: 'faltan_datos', status: 400 }
  const supabase = supabaseServicio()

  const { data: insc } = await supabase
    .from('enrollments').select('id, estado, course_id, terapeuta_id, fecha_vencimiento, precio_acordado')
    .eq('id', enrollmentId).maybeSingle()
  if (!insc) return { ok: false, motivo: 'inscripcion_no_existe', status: 404 }
  if (insc.estado === 'activa') return { ok: true, status: 200 }
  // acceso quitado por la terapeuta: un pago no la reactiva sola
  if (insc.estado === 'baja') return { ok: false, motivo: 'acceso_quitado', status: 403 }

  // Un pago de Mercado Pago habilita UNA sola vez: si ese pago ya se usó, no vuelve a dar acceso
  const { data: yaUsado } = await supabase
    .from('course_payments').select('id, enrollment_id, created_at')
    .eq('mp_payment_id', String(paymentId)).limit(1).maybeSingle()
  // solo se acepta repetir un pago si es de esta misma inscripción y se anotó hace menos de 2 horas
  // (un reintento porque falló dar el acceso); un pago viejo nunca vuelve a habilitar un mes nuevo
  const reintentoReciente = !!yaUsado && yaUsado.enrollment_id === insc.id &&
    Date.now() - new Date(yaUsado.created_at).getTime() < 2 * 3600000
  if (yaUsado && !reintentoReciente) {
    console.warn('Pago de curso ya usado antes:', { enrollmentId, paymentId })
    return { ok: false, motivo: 'pago_ya_usado', status: 400 }
  }

  const { data: curso } = await supabase
    .from('courses').select('precio, modalidad, user_id')
    .eq('id', insc.course_id).maybeSingle()
  if (!curso || curso.user_id !== insc.terapeuta_id) {
    return { ok: false, motivo: 'curso_invalido', status: 400 }
  }

  const token = await tokenMPDeTerapeuta(curso.user_id)
  if (!token) {
    return { ok: false, motivo: 'mp_no_configurado', status: 400 }
  }

  const res = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(paymentId))}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  if (!res.ok) return { ok: false, motivo: 'pago_no_encontrado', status: 400 }
  const pago = await res.json()

  const aprobado = pago.status === 'approved'
  const esDeEstaInscripcion = String(pago.external_reference) === String(insc.id)
  // con cupón: alcanza con el precio acordado (nunca menos)
  const esperado = Number((insc as any).precio_acordado) > 0 ? Number((insc as any).precio_acordado) : Number(curso.precio)
  const montoOk = Number(pago.transaction_amount) >= esperado

  if (!aprobado || !esDeEstaInscripcion || !montoOk) {
    console.warn('Pago de curso rechazado:', { enrollmentId, paymentId, aprobado, esDeEstaInscripcion, montoOk })
    return { ok: false, motivo: 'pago_no_valido', status: 400 }
  }

  const datos: any = { estado: 'activa' }
  if (curso.modalidad === 'suscripcion') {
    // si todavía le quedaban días, el mes nuevo se suma desde el vencimiento (no se pierden días)
    const actual = insc.fecha_vencimiento ? new Date(insc.fecha_vencimiento) : null
    const base = actual && actual > new Date() ? actual : new Date()
    const vence = new Date(base)
    vence.setDate(vence.getDate() + 30)
    datos.fecha_vencimiento = vence.toISOString()
  }

  // primero se anota el pago: si otro pedido igual llega al mismo tiempo, la base frena el duplicado
  // (si ya estaba anotado para esta misma inscripción, es un reintento: solo falta dar el acceso)
  const { error: errPago } = yaUsado ? { error: null } : await supabase.from('course_payments').insert({
    terapeuta_id: curso.user_id,
    enrollment_id: insc.id,
    course_id: insc.course_id,
    monto: Number(pago.transaction_amount),
    metodo: 'mercadopago',
    tipo: insc.fecha_vencimiento ? 'renovacion' : 'compra',
    mp_payment_id: String(pago.id),
    fecha: pago.date_approved || new Date().toISOString(),
  })
  if (errPago) {
    if (errPago.code === '23505') {
      // ese pago ya se registró en otro pedido simultáneo: no se vuelve a dar acceso
      const { data: otra } = await supabase.from('enrollments').select('estado').eq('id', insc.id).maybeSingle()
      return otra?.estado === 'activa'
        ? { ok: true, status: 200 }
        : { ok: false, motivo: 'pago_ya_usado', status: 400 }
    }
    // si falla anotarlo por otro motivo, el acceso igual se da (la alumna pagó): solo se registra el error
    console.error('Error registrando pago de curso:', errPago)
  }

  const { error } = await supabase.from('enrollments').update(datos).eq('id', insc.id)
  if (error) {
    console.error('Error activando inscripción:', error)
    return { ok: false, motivo: 'error_guardando', status: 500 }
  }

  // mail "Tu curso está listo" (una sola vez por alumna y curso). Si falla, el acceso ya quedó: no cambia la respuesta.
  await mandarMailAcceso(insc.id).catch(err => console.error('mail de acceso', insc.id, err))
  return { ok: true, status: 200 }
}

// Revisión de cada hora: inscripciones que eligieron Mercado Pago, siguen sin pagar y se movieron en los últimos 3 días.
// Busca en Mercado Pago los pagos aprobados de esa inscripción y los confirma con la misma función de arriba.
export async function revisarCursosPendientes(hastaMs: number): Promise<number> {
  const s = supabaseServicio()
  const desde = new Date(Date.now() - 3 * 86400000).toISOString()
  const { data } = await s.from('enrollments').select('id, terapeuta_id')
    .eq('estado', 'pendiente_pago').or('metodo_pago.is.null,metodo_pago.eq.mercadopago')
    .gt('updated_at', desde).order('updated_at', { ascending: false }).limit(8)
  let habilitadas = 0
  for (const insc of data || []) {
    if (Date.now() > hastaMs) break
    try {
      const token = await tokenMPDeTerapeuta(String(insc.terapeuta_id))
      if (!token) continue
      const r = await fetch(`https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(insc.id)}&sort=date_created&criteria=desc&limit=5`, {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(3000),
      })
      if (!r.ok) continue
      const j = await r.json().catch(() => null)
      for (const p of j?.results || []) {
        if (p?.id && p.status === 'approved') {
          const x = await confirmarPagoCurso(insc.id, String(p.id))
          if (x.ok) { habilitadas++; break }
        }
      }
    } catch (e) { console.error('revisarCursosPendientes', insc.id, e) }
  }
  return habilitadas
}
