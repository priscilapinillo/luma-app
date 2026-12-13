// Membresías · cobro automático con Mercado Pago (solo servidor). Mismo sistema probado de los cursos mensuales:
// cada miembra tiene su propio "plan" de Mercado Pago, cobrado con el token de la terapeuta. Luma no confía en avisos:
// le pregunta a Mercado Pago (al volver del pago, al abrir Mi cuenta, en la revisión de cada hora).
//
// QUÉ HACE:
//  crearOReutilizarMembresia: arma (o devuelve) el link de pago de la miembra para el plan que eligió.
//  revisarMembresia: busca su suscripción, anota cada cobro UNA vez, mueve "pagado hasta" y le da o saca los cursos
//    (eso lo hace la base con luma_membresia_dar_acceso: una sola regla para todo).
//  cancelarMembresia: cancela en Mercado Pago; conserva el acceso hasta lo que pagó.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 doble toque o 100 toques → la base deja "reclamar" la creación a un solo pedido (estado 'creando'); los demás reciben "en proceso".
//  2 el mismo pedido llega dos veces a Mercado Pago → clave de idempotencia por intento.
//  3 se suscribe dos veces (link viejo, dos pestañas) → se deja la primera y se cancelan las otras ANTES de que cobren.
//  4 el mismo cobro se revisa dos veces a la vez → el número de pago es único en la base: nunca se suma dos veces.
//  5 acceso antes de pagar → no: solo con un cobro aprobado que Luma le pregunta a Mercado Pago.
//  6 vuelve a unirse con días pagos → esos días van gratis en el plan nuevo (no paga dos veces el mismo período).
//  7 cambia de plan o el precio cambió con un link sin terminar → se cancela el viejo y se arma uno nuevo.
//  8 primer cobro rechazado → se cancela el viejo antes de crear otro (nunca dos cobrando).
//  9 cuota rechazada → 5 días de gracia una sola vez por cuota; la gracia no se suma como días pagos.
// 10 devolución o contracargo → se resta ese período y se avisa a la terapeuta.
// 11 token de Mercado Pago inválido → aviso a la terapeuta y mensaje claro a la miembra.
// 12 la terapeuta perdió Premium → no entran miembras nuevas; las que están siguen.
// 13 una cuenta de terapeuta o la dueña quiere unirse → no (se le explica).
// 14 Mercado Pago ocupado (429) → reintenta con espera; si sigue, se revisa en la próxima vuelta.
// 15 la base todavía no tiene el SQL → error claro en el registro, nunca acceso a medias.
// 16 moneda que Mercado Pago no cobra en automático → no se ofrece.
// 17 la miembra cierra la pestaña a mitad → todo queda en la base; al volver ve el estado real.
import 'server-only'
import { db, mp, registrarEvento, MONEDAS_MP } from '@/lib/suscripciones'
import { tokenMPDeTerapeuta } from '@/lib/mpReservas'
import { enviarAviso } from '@/lib/push'
import { ventasAbiertas } from '@/lib/planServidor'
import { datosMembresia, formatoPrecio, type Membresia } from '@/lib/membresia'
import {
  precioDelPlan, mesesDelCobro, extender, descontar, pagadoHasta, estadoSegunMP, diasYaPagados, tieneAccesoMembresia,
  DIAS_GRACIA_MEMBRESIA, type Plan, esMetodoManual, precioUsdDelPlan, hastaConPagoManual, type MetodoManual, sinCobroAutomatico, refPagoUnico, esPlan,
} from '@/lib/membresiaCobro'

const HORAS_PENDIENTE = 24
type Sus = { id: string | number; status?: string; date_created?: string }
type CobroMP = { payment?: { id?: string | number }; payment_id?: string | number; date_created?: string; debit_date?: string }
const ev = (id: string, evento: string, detalle?: unknown) => registrarEvento('membresia:' + id, evento, detalle)

export type Fila = {
  id: string; membresia_id: string; user_id: string; person_id: string; plan: Plan; estado: string | null
  monto: number | null; moneda: string | null; mp_plan_id: string | null; mp_planes: string[] | null; mp_preapproval_id: string | null
  link: string | null; creada_at: string | null; intento: number; acceso_hasta: string | null; proximo_cobro: string | null
  gracia_usada_para: string | null; revisada_at: string | null; cancelada_por: string | null
  // pago a mano (SQL-membresia-4): cómo paga, cuándo avisó que pagó y cuánto en dólares
  metodo?: string | null; aviso_pago_at?: string | null; monto_usd?: number | null
  aviso?: string | null // aviso de cambio de precio (SQL-membresia-4)
}
export type Ctx = { f: Fila; m: Membresia; perfil: { slug: string; nombre_profesional: string | null; moneda: string | null; mp_activo: boolean | null } | null; token: string | null }

async function cargar(susId: string): Promise<Ctx | null> {
  const s = db()
  const { data: f, error } = await s.from('membresia_suscripciones').select('*').eq('id', susId).maybeSingle()
  if (error) throw new Error('membresía: no se pudo leer la suscripción: ' + error.message)
  if (!f) return null
  const [{ data: m }, { data: perfil }, token] = await Promise.all([
    s.from('membresias').select('*').eq('id', f.membresia_id).maybeSingle(),
    s.from('therapist_profiles').select('slug, nombre_profesional, moneda, mp_activo').eq('user_id', f.user_id).maybeSingle(),
    tokenMPDeTerapeuta(f.user_id),
  ])
  if (!m) return null
  return { f: f as Fila, m: datosMembresia(m), perfil: perfil as Ctx['perfil'], token }
}

const planesDe = (f: Fila) => {
  const l = (Array.isArray(f.mp_planes) ? f.mp_planes : []).filter(Boolean).map(String)
  if (f.mp_plan_id && !l.includes(String(f.mp_plan_id))) l.push(String(f.mp_plan_id))
  return l
}

async function cancelarPreapproval(token: string, id: string): Promise<boolean> {
  const c = await mp(token, `/preapproval/${encodeURIComponent(id)}`, { method: 'PUT', body: { status: 'cancelled' } })
  if (c.ok) return true
  const g = await mp(token, `/preapproval/${encodeURIComponent(id)}`)
  return g.ok && g.data?.status === 'cancelled'
}
const cancelarPlan = async (token: string, id: string) => (await mp(token, `/preapproval_plan/${encodeURIComponent(id)}`, { method: 'PUT', body: { status: 'cancelled' } })).ok

// busca en sus planes la suscripción que hizo (con cualquier cuenta de Mercado Pago); si hay más de una, cancela las de más
async function vincular(ctx: Ctx): Promise<Fila> {
  const { token } = ctx
  let f = ctx.f
  const planes = planesDe(f)
  if (!token || planes.length === 0) return f
  const vivas: Sus[] = []
  for (const plan of planes) {
    const r = await mp(token, `/preapproval/search?preapproval_plan_id=${encodeURIComponent(plan)}`)
    if (!r.ok) { await ev(f.id, 'buscar_en_plan_error', { plan, status: r.status }); continue }
    for (const x of (r.data?.results || [])) if (x?.id && x.status !== 'cancelled') vivas.push(x)
  }
  if (vivas.length === 0) return f
  vivas.sort((a, b) => new Date(a.date_created || 0).getTime() - new Date(b.date_created || 0).getTime())
  let principal: Sus | null = f.mp_preapproval_id ? vivas.find(v => String(v.id) === String(f.mp_preapproval_id)) || null : null
  if (!principal && f.mp_preapproval_id) {
    const g = await mp(token, `/preapproval/${encodeURIComponent(String(f.mp_preapproval_id))}`)
    if (g.ok && g.data?.status && g.data.status !== 'cancelled') principal = { id: f.mp_preapproval_id! }
  }
  if (!principal) principal = vivas[0]
  for (const v of vivas) {
    if (String(v.id) === String(principal.id)) continue
    const ok = await cancelarPreapproval(token, String(v.id))
    await ev(f.id, ok ? 'duplicada_cancelada' : 'duplicada_no_se_pudo_cancelar', { preapproval: v.id })
    if (!ok) await enviarAviso(f.user_id, 'Revisá una suscripción duplicada',
      `Una miembra de ${ctx.m.nombre} quedó con dos suscripciones en Mercado Pago y no pudimos cancelar una. Cancelala desde tu Mercado Pago para que no se le cobre dos veces.`).catch(() => {})
  }
  if (String(principal.id) !== String(f.mp_preapproval_id || '')) {
    const { error } = await db().from('membresia_suscripciones').update({ mp_preapproval_id: String(principal.id) }).eq('id', f.id)
    if (!error) { f = { ...f, mp_preapproval_id: String(principal.id) }; await ev(f.id, 'vinculada', { preapproval: principal.id }) }
    else await ev(f.id, 'vincular_error', { error: error.message })
  }
  return f
}

async function darAcceso(id: string) {
  const { error } = await db().rpc('luma_membresia_dar_acceso', { p_sus: id })
  if (error) { console.error('membresía: dar acceso', id, error.message); await ev(id, 'dar_acceso_error', { error: error.message }) }
}

// Le pregunta a Mercado Pago cómo está y actualiza todo. Se puede llamar las veces que haga falta.
export async function revisarMembresia(susId: string): Promise<Ctx | null> {
  const ctx0 = await cargar(susId)
  if (!ctx0) return null
  // paga a mano (transferencia, dólares, WhatsApp): el acceso depende solo de lo que confirmó la terapeuta.
  // Paga a pago con Mercado Pago: se buscan sus pagos (por si cerró la pestaña antes de volver).
  if (sinCobroAutomatico(ctx0.f.metodo)) {
    if (ctx0.f.metodo === 'mp_unico' && ctx0.token) { await buscarPagosUnicos(ctx0); return await cargar(susId) }
    await db().from('membresia_suscripciones').update({ revisada_at: new Date().toISOString() }).eq('id', ctx0.f.id)
    await darAcceso(susId)
    return ctx0
  }
  if (!ctx0.token) { await darAcceso(susId); return ctx0 }
  const s = db()
  const ahora = Date.now()
  const f0 = await vincular(ctx0)
  const ctx: Ctx = { ...ctx0, f: f0 }
  const token = ctx.token!

  if (!f0.mp_preapproval_id) {
    // todavía no se suscribió: un link sin usar por más de 24 horas se da de baja (solo si Mercado Pago lo confirma)
    if (f0.estado === 'pendiente' && f0.creada_at && ahora - new Date(f0.creada_at).getTime() > HORAS_PENDIENTE * 3600000) {
      let ok = true
      for (const pl of planesDe(f0)) ok = (await cancelarPlan(token, pl)) && ok
      if (ok) {
        await s.from('membresia_suscripciones').update({ estado: 'cancelada', cancelada_por: 'sistema', revisada_at: new Date().toISOString() }).eq('id', f0.id)
        await ev(f0.id, 'pendiente_vencida_cancelada')
        return { ...ctx, f: { ...f0, estado: 'cancelada' } }
      }
    }
    await s.from('membresia_suscripciones').update({ revisada_at: new Date().toISOString() }).eq('id', f0.id)
    await darAcceso(f0.id)
    return ctx
  }
  const f = f0
  const pre = await mp(token, `/preapproval/${encodeURIComponent(f.mp_preapproval_id!)}`)
  if (!pre.ok) {
    await ev(f.id, 'revisar_error', { status: pre.status })
    if (pre.status === 401 || pre.status === 403) await enviarAviso(f.user_id, 'Mercado Pago no está funcionando',
      'No pudimos revisar los cobros de tu membresía: Mercado Pago rechazó tu token. Revisalo en Ajustes → Página de reservas → Cobros.').catch(() => {})
    await darAcceso(f.id)
    return ctx
  }
  const p = pre.data || {}
  const meses = mesesDelCobro(p.auto_recurring, f.plan)

  const busqueda = await mp(token, `/authorized_payments/search?preapproval_id=${encodeURIComponent(f.mp_preapproval_id!)}&limit=24`)
  if (!busqueda.ok) await ev(f.id, 'cobros_error', { status: busqueda.status })
  const lista: CobroMP[] = busqueda.ok ? (busqueda.data?.results || busqueda.data?.elements || []) : []
  lista.sort((a, b) => new Date(a?.date_created || a?.debit_date || 0).getTime() - new Date(b?.date_created || b?.debit_date || 0).getTime())

  const { data: previos } = await s.from('membresia_pagos').select('mp_payment_id, meses').eq('suscripcion_id', f.id)
  const registrados = new Map<string, number>()
  for (const x of previos || []) if (x.mp_payment_id) registrados.set(String(x.mp_payment_id), Number(x.meses) || 1)

  let hasta: Date | null = f.acceso_hasta ? new Date(f.acceso_hasta) : null
  const hastaOriginal = hasta ? hasta.getTime() : null
  let nuevos = 0
  let ultimo: string | null = null

  for (const ap of lista.slice(-24)) {
    const pagoId = ap?.payment?.id || ap?.payment_id
    if (!pagoId) continue
    const pago = await mp(token, `/v1/payments/${encodeURIComponent(String(pagoId))}`)
    if (!pago.ok) continue
    const st = String(pago.data?.status || '')
    ultimo = st
    if (st === 'approved' && !registrados.has(String(pagoId))) {
      const { error } = await s.from('membresia_pagos').insert({
        suscripcion_id: f.id, membresia_id: f.membresia_id, user_id: f.user_id, person_id: f.person_id,
        monto: Number(pago.data?.transaction_amount) || 0, moneda: pago.data?.currency_id || f.moneda, meses,
        tipo: registrados.size === 0 && nuevos === 0 ? 'alta' : 'renovacion',
        mp_payment_id: String(pagoId), fecha: pago.data?.date_approved || new Date().toISOString(),
      })
      if (!error) {
        registrados.set(String(pagoId), meses)
        nuevos++
        // desde lo pagado (sin la gracia) o desde hoy si ya había vencido
        hasta = extender(nuevos === 1 ? pagadoHasta(hasta, f.gracia_usada_para) : hasta, meses, ahora)
        await ev(f.id, 'cobro_acreditado', { pago: String(pagoId), monto: pago.data?.transaction_amount, hasta: hasta.toISOString() })
      } else if (error.code === '23505') {
        registrados.set(String(pagoId), meses) // otra revisión lo anotó al mismo tiempo
      } else {
        await ev(f.id, 'cobro_no_anotado', { pago: String(pagoId), error: error.message })
      }
    } else if ((st === 'refunded' || st === 'charged_back') && registrados.has(String(pagoId))) {
      const m = registrados.get(String(pagoId)) || meses
      const { error } = await s.from('membresia_pagos').delete().eq('mp_payment_id', String(pagoId)).eq('suscripcion_id', f.id)
      if (!error) {
        registrados.delete(String(pagoId))
        hasta = descontar(hasta, m)
        await ev(f.id, st === 'refunded' ? 'cobro_devuelto' : 'contracargo', { pago: String(pagoId) })
        if (st === 'charged_back') await enviarAviso(f.user_id, 'Contracargo en tu membresía',
          `Una miembra de ${ctx.m.nombre} desconoció un cobro en su banco. Se descontó de tus ingresos y se le quitó ese período.`).catch(() => {})
      }
    }
  }

  let estado = estadoSegunMP(f.estado, p.status, ultimo, registrados.size > 0)
  const cambios: Record<string, unknown> = { estado, proximo_cobro: p.next_payment_date || null, revisada_at: new Date().toISOString(), plan: meses === 12 ? 'anual' : 'mensual' }
  if (nuevos > 0 && f.aviso) cambios.aviso = null // el aviso de cambio de precio ya se cumplió
  if (estado === 'cancelada' && f.estado !== 'cancelada' && !f.cancelada_por) cambios.cancelada_por = 'mercadopago'

  if (estado === 'pendiente' && f.creada_at && ahora - new Date(f.creada_at).getTime() > HORAS_PENDIENTE * 3600000) {
    if (await cancelarPreapproval(token, f.mp_preapproval_id!)) { estado = 'cancelada'; cambios.estado = 'cancelada'; cambios.cancelada_por = 'sistema'; await ev(f.id, 'pendiente_vencida_cancelada') }
  }
  // cuota rechazada: sigue entrando 5 días, una sola vez por cuota
  if (estado === 'con_problemas' && hasta && hasta.getTime() < ahora) {
    const ya = f.gracia_usada_para && new Date(f.gracia_usada_para).getTime() >= hasta.getTime()
    if (!ya) {
      hasta = new Date(hasta.getTime() + DIAS_GRACIA_MEMBRESIA * 86400000)
      cambios.gracia_usada_para = hasta.toISOString()
      await ev(f.id, 'dias_de_gracia', { hasta: hasta.toISOString() })
    }
  }
  if ((hasta ? hasta.getTime() : null) !== hastaOriginal) cambios.acceso_hasta = hasta ? hasta.toISOString() : null
  if (estado !== f.estado) await ev(f.id, 'estado', { antes: f.estado, ahora: estado, mp: p.status })

  const { error: eu } = await s.from('membresia_suscripciones').update(cambios).eq('id', f.id)
  if (eu) await ev(f.id, 'guardar_error', { error: eu.message })
  await darAcceso(f.id)
  if (nuevos > 0 && registrados.size === nuevos) {
    await enviarAviso(f.user_id, 'Nueva miembra', `Alguien se unió a ${ctx.m.nombre}.`).catch(() => {})
  }
  return { ...ctx, f: { ...f, ...(cambios as Partial<Fila>) } }
}

export type ResultadoUnirme = { estado: string; link?: string; mensaje?: string }

// La miembra toca "Pagar": crea su suscripción o devuelve la que ya tiene.
export async function crearOReutilizarMembresia(membresiaId: string, userId: string, plan: Plan, origen: string): Promise<ResultadoUnirme> {
  const s = db()
  const { data: fm, error: em } = await s.from('membresias').select('*').eq('id', membresiaId).maybeSingle()
  if (em) throw em
  if (!fm || fm.estado !== 'publicada') return { estado: 'no_disponible', mensaje: 'Esta membresía no está disponible.' }
  const m = datosMembresia(fm)
  if (m.user_id === userId) return { estado: 'no_disponible', mensaje: 'Es tu propia membresía: así la ven tus miembras.' }

  const [{ data: persona }, { data: esTerapeuta }, { data: perfil }, token] = await Promise.all([
    s.from('persons').select('id').eq('auth_user_id', userId).maybeSingle(),
    s.from('subscriptions').select('user_id').eq('user_id', userId).maybeSingle(),
    s.from('therapist_profiles').select('slug, nombre_profesional, moneda, mp_activo').eq('user_id', m.user_id).maybeSingle(),
    tokenMPDeTerapeuta(m.user_id),
  ])
  if (esTerapeuta) return { estado: 'no_disponible', mensaje: 'Este email tiene una cuenta de terapeuta en Luma. Para unirte, usá otro email.' }
  if (!persona) return { estado: 'sin_persona', mensaje: 'No encontramos tus datos. Recargá la página.' }
  if (!token || !perfil?.mp_activo) return { estado: 'no_disponible', mensaje: 'El pago no está disponible en este momento. Escribile a la terapeuta.' }
  const moneda = MONEDAS_MP.includes(String(perfil.moneda || 'ARS')) ? String(perfil.moneda || 'ARS') : null
  if (!moneda) return { estado: 'no_disponible', mensaje: 'El cobro automático no está disponible para esta moneda.' }
  const monto = precioDelPlan(m, m.venta.oferta, plan)
  if (!(monto > 0)) return { estado: 'error', mensaje: plan === 'anual' ? 'Esta membresía no tiene plan anual. Elegí el mensual.' : 'Esta membresía no tiene precio. Escribile a la terapeuta.' }

  // su fila (una por persona y membresía)
  let { data: fila } = await s.from('membresia_suscripciones').select('id').eq('membresia_id', m.id).eq('person_id', persona.id).maybeSingle()
  if (!fila) {
    if (!(await ventasAbiertas(m.user_id))) return { estado: 'no_disponible', mensaje: 'No disponible por ahora.' }
    const { data: nueva, error } = await s.from('membresia_suscripciones')
      .insert({ membresia_id: m.id, user_id: m.user_id, person_id: persona.id, plan, moneda }).select('id').maybeSingle()
    if (error && error.code !== '23505') throw error
    fila = nueva || (await s.from('membresia_suscripciones').select('id').eq('membresia_id', m.id).eq('person_id', persona.id).maybeSingle()).data
    if (!fila) return { estado: 'error', mensaje: 'No pudimos registrarte. Probá de nuevo.' }
  }
  const ctx = await revisarMembresia(fila.id)
  if (!ctx) return { estado: 'error', mensaje: 'No pudimos registrarte. Probá de nuevo.' }
  const f = ctx.f
  if (!f.acceso_hasta && !(await ventasAbiertas(m.user_id))) return { estado: 'no_disponible', mensaje: 'No disponible por ahora.' }

  // ya hay una en marcha: se reutiliza (cambiar de plan se hace cancelando primero, así nunca se cobran dos)
  if (f.estado === 'activa' || f.estado === 'esperando_cobro') return { estado: f.estado }
  if (f.estado === 'con_problemas') return { estado: 'con_problemas' }
  if (f.estado === 'pendiente' && f.link) {
    if (Number(f.monto) === monto && f.plan === plan) return { estado: 'pendiente', link: f.link }
    // cambió el plan o el precio con el link sin terminar: se da de baja lo viejo
    if (f.mp_preapproval_id && !(await cancelarPreapproval(token, f.mp_preapproval_id))) return { estado: 'error', mensaje: 'No pudimos actualizar tu pago. Probá de nuevo en unos minutos.' }
    await s.from('membresia_suscripciones').update({ estado: 'cancelada', cancelada_por: 'sistema' }).eq('id', f.id).eq('estado', 'pendiente')
    await ev(f.id, 'pendiente_reemplazada', { antes: { plan: f.plan, monto: f.monto }, ahora: { plan, monto } })
    f.estado = 'cancelada'
  }
  if (f.estado === 'creando' && f.creada_at && Date.now() - new Date(f.creada_at).getTime() < 120000) return { estado: 'en_proceso' }
  if (f.estado === 'rechazada' && f.mp_preapproval_id) {
    if (!(await cancelarPreapproval(token, f.mp_preapproval_id))) {
      await ev(f.id, 'no_se_pudo_cancelar_rechazada')
      return { estado: 'error', mensaje: 'No pudimos preparar el nuevo intento. Probá de nuevo en unos minutos.' }
    }
    await s.from('membresia_suscripciones').update({ estado: 'cancelada', cancelada_por: 'sistema' }).eq('id', f.id)
    f.estado = 'cancelada'
  }
  // una cancelada con la suscripción todavía viva en Mercado Pago (no debería) → se cancela antes de crear otra
  if (f.estado === 'cancelada' && f.mp_preapproval_id) {
    const g = await mp(token, `/preapproval/${encodeURIComponent(f.mp_preapproval_id)}`)
    if (g.ok && g.data?.status && g.data.status !== 'cancelled' && !(await cancelarPreapproval(token, f.mp_preapproval_id))) {
      return { estado: 'error', mensaje: 'No pudimos preparar tu pago. Probá de nuevo en unos minutos.' }
    }
  }

  // la base deja reclamar la creación a un solo pedido a la vez
  const hace2min = new Date(Date.now() - 120000).toISOString()
  const { data: reclamo } = await s.from('membresia_suscripciones')
    .update({ estado: 'creando', creada_at: new Date().toISOString(), intento: (Number(f.intento) || 0) + 1, cancelada_por: null, metodo: 'mercadopago' })
    .eq('id', f.id)
    .or(`estado.is.null,estado.eq.cancelada,estado.eq.rechazada,estado.eq.manual,estado.eq.por_confirmar,and(estado.eq.creando,creada_at.lt."${hace2min}")`)
    .select('intento')
  if (!reclamo || reclamo.length === 0) return { estado: 'en_proceso' }
  const intento = reclamo[0].intento

  if (f.mp_plan_id && !f.mp_preapproval_id) await cancelarPlan(token, String(f.mp_plan_id))
  const gratis = diasYaPagados(f.acceso_hasta)
  const base = origen.startsWith('https://') ? origen : 'https://lumaapp.lat'
  const cuerpo = {
    reason: `${m.nombre}${perfil.nombre_profesional ? ` · ${perfil.nombre_profesional}` : ''}`.slice(0, 120),
    external_reference: 'membresia:' + f.id,
    back_url: `${base}/p/${encodeURIComponent(perfil.slug)}/membresia/${m.slug}/checkout?suscripcion=volver`,
    auto_recurring: {
      frequency: plan === 'anual' ? 12 : 1, frequency_type: 'months', transaction_amount: monto, currency_id: moneda,
      ...(gratis >= 1 ? { free_trial: { frequency: gratis, frequency_type: 'days' } } : {}),
    },
  }
  const r = await mp(token, '/preapproval_plan', { method: 'POST', body: cuerpo, idem: `luma-memb-${f.id}-${intento}` })
  const link = r.data?.init_point || (r.data?.id ? `https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_plan_id=${r.data.id}` : '')
  if (!r.ok || !r.data?.id || !link) {
    await s.from('membresia_suscripciones').update({ estado: null }).eq('id', f.id).eq('estado', 'creando')
    await ev(f.id, 'crear_error', { status: r.status, respuesta: r.data })
    if (r.status === 401 || r.status === 403) {
      await enviarAviso(m.user_id, 'Mercado Pago no está funcionando',
        `Alguien quiso unirse a ${m.nombre} y Mercado Pago rechazó tu token. Revisalo en Ajustes → Página de reservas → Cobros.`).catch(() => {})
      return { estado: 'error', mensaje: 'El pago no está disponible en este momento. Escribile a la terapeuta.' }
    }
    if (/lower than|monto m[ií]nimo|minimum/i.test(String(r.data?.message || ''))) return { estado: 'error', mensaje: 'El precio es menor al mínimo que acepta Mercado Pago para cobros automáticos. Escribile a la terapeuta.' }
    return { estado: 'error', mensaje: 'Mercado Pago no pudo preparar el pago. Probá de nuevo en unos minutos.' }
  }
  const planes = planesDe(f)
  if (!planes.includes(String(r.data.id))) planes.push(String(r.data.id))
  await s.from('membresia_suscripciones').update({
    mp_plan_id: String(r.data.id), mp_planes: planes, mp_preapproval_id: null, estado: 'pendiente', link: String(link), monto, moneda, plan,
  }).eq('id', f.id)
  await ev(f.id, 'plan_creado', { plan, monto, dias_gratis: gratis })
  return { estado: 'pendiente', link: String(link) }
}

// Cancela en Mercado Pago. Conserva el acceso hasta la fecha que ya pagó.
export async function cancelarMembresia(susId: string, quien: 'miembra' | 'terapeuta'): Promise<{ ok: boolean; mensaje?: string }> {
  const ctx = await cargar(susId)
  if (!ctx) return { ok: false, mensaje: 'No encontramos esa membresía.' }
  const { f, token } = ctx
  const s = db()
  // paga a mano o pago a pago: no hay suscripción en Mercado Pago, solo deja de figurar como activa (sigue entrando hasta lo que pagó)
  if (sinCobroAutomatico(f.metodo)) {
    await s.from('membresia_suscripciones').update({ estado: 'cancelada', cancelada_por: quien }).eq('id', f.id)
    await ev(f.id, 'cancelada', { quien, metodo: f.metodo })
    if (quien === 'miembra') await enviarAviso(f.user_id, 'Una miembra canceló', `Alguien canceló ${ctx.m.nombre}. Sigue entrando hasta lo que pagó.`).catch(() => {})
    return { ok: true }
  }
  if (!token) return { ok: false, mensaje: 'No pudimos conectar con Mercado Pago. Probá de nuevo en unos minutos.' }
  for (const pl of planesDe(f)) await cancelarPlan(token, pl)
  const vincul = await vincular(ctx) // por si se suscribió recién y todavía no estaba anotada
  if (vincul.mp_preapproval_id) { // aunque figure cancelada: si en Mercado Pago sigue viva, se cancela (cancelarPreapproval revisa)
    if (!(await cancelarPreapproval(token, vincul.mp_preapproval_id))) {
      await ev(f.id, 'cancelar_error', { quien })
      return { ok: false, mensaje: 'Mercado Pago no respondió. Probá de nuevo en unos minutos.' }
    }
  }
  await s.from('membresia_suscripciones').update({ estado: 'cancelada', cancelada_por: quien }).eq('id', f.id)
  await ev(f.id, 'cancelada', { quien })
  if (quien === 'miembra') await enviarAviso(f.user_id, 'Una miembra canceló', `Alguien canceló ${ctx.m.nombre}. Sigue entrando hasta lo que pagó.`).catch(() => {})
  return { ok: true }
}

// ── Pago a mano (transferencia, dólares o WhatsApp) ─────────────────────────────────────────────
// Igual que en los cursos: la miembra paga por fuera y avisa ("Ya hice la transferencia" / "Ya pagué"); queda "por confirmar"
// hasta que la terapeuta lo confirma en Miembras. Luma nunca da acceso por un aviso: solo cuando la terapeuta confirma.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 elige un método que la terapeuta no tiene (o la página cambió mientras miraba) → se revisa acá con los datos de hoy.
//  2 dólares sin precio en dólares para ese plan → no se acepta.  3 tiene el cobro automático andando → no (se le cobraría dos veces).
//  4 dejó un link de Mercado Pago sin terminar → se da de baja antes (si Mercado Pago no responde, no se cambia nada).
//  5 doble toque / dos pestañas → la fila es única por persona y membresía; el segundo aviso solo actualiza la hora.
//  6 la terapeuta confirma dos veces a la vez → la fecha se cambia solo si sigue siendo la que vio (si no, "ya se actualizó").
//  7 confirma con días pagos → se suma desde lo pagado (sin la gracia), nunca se pierden días; vencida → desde hoy.
//  8 monto vacío o raro → no se cambia nada.  9 dólares → se anotan aparte (nunca se suman a los pesos).
// 10 otra terapeuta quiere confirmar → solo la dueña de la membresía.  11 la base no tiene el SQL nuevo → error claro.
export type ResultadoAviso = { estado: string; mensaje?: string }
const VIVAS_MP = ['activa', 'esperando_cobro', 'con_problemas']

// da de baja lo que haya quedado a medias en Mercado Pago (link sin pagar, primer cobro rechazado). false = no se pudo.
async function soltarMercadoPago(ctx: Ctx): Promise<boolean> {
  const f = ctx.f
  if (!planesDe(f).length && !f.mp_preapproval_id) return true
  if (!ctx.token) return false
  for (const pl of planesDe(f)) await cancelarPlan(ctx.token, pl)
  const v = await vincular(ctx)
  if (v.mp_preapproval_id && !(await cancelarPreapproval(ctx.token, v.mp_preapproval_id))) return false
  return true
}

export async function avisarPagoManual(membresiaId: string, userId: string, plan: Plan, metodo: MetodoManual): Promise<ResultadoAviso> {
  const s = db()
  const { data: fm, error: em } = await s.from('membresias').select('*').eq('id', membresiaId).maybeSingle()
  if (em) throw em
  if (!fm || fm.estado !== 'publicada') return { estado: 'no_disponible', mensaje: 'Esta membresía no está disponible.' }
  const m = datosMembresia(fm)
  if (m.user_id === userId) return { estado: 'no_disponible', mensaje: 'Es tu propia membresía: así la ven tus miembras.' }
  const [{ data: persona }, { data: esTerapeuta }, { data: perfil }, token] = await Promise.all([
    s.from('persons').select('id').eq('auth_user_id', userId).maybeSingle(),
    s.from('subscriptions').select('user_id').eq('user_id', userId).maybeSingle(),
    s.from('therapist_profiles').select('moneda, mp_activo, acepta_transferencia, alias_pago, usd_link, usd_cuenta, usd_usdt').eq('user_id', m.user_id).maybeSingle(),
    tokenMPDeTerapeuta(m.user_id),
  ])
  if (esTerapeuta) return { estado: 'no_disponible', mensaje: 'Este email tiene una cuenta de terapeuta en Luma. Para unirte, usá otro email.' }
  if (!persona) return { estado: 'sin_persona', mensaje: 'No encontramos tus datos. Recargá la página.' }
  const monto = precioDelPlan(m, m.venta.oferta, plan)
  if (!(monto > 0)) return { estado: 'error', mensaje: plan === 'anual' ? 'Esta membresía no tiene plan anual. Elegí el mensual.' : 'Esta membresía no tiene precio. Escribile a la terapeuta.' }
  const montoUsd = precioUsdDelPlan(m, plan)
  // el método tiene que existir hoy (mismas reglas que muestra el checkout)
  const hayMP = !!(perfil?.mp_activo && token && MONEDAS_MP.includes(String(perfil?.moneda || 'ARS')))
  const hayTransf = !!(perfil?.acepta_transferencia && perfil?.alias_pago)
  const hayUsd = montoUsd > 0 && !!(perfil?.usd_link || perfil?.usd_cuenta || perfil?.usd_usdt)
  const valido = metodo === 'transferencia' ? hayTransf : metodo === 'usd' ? hayUsd : !hayMP && !hayTransf && !hayUsd
  if (!valido) return { estado: 'error', mensaje: 'Esa forma de pago ya no está disponible. Recargá la página.' }

  let { data: fila } = await s.from('membresia_suscripciones').select('id').eq('membresia_id', m.id).eq('person_id', persona.id).maybeSingle()
  if (!fila) {
    if (!(await ventasAbiertas(m.user_id))) return { estado: 'no_disponible', mensaje: 'No disponible por ahora.' }
    const { data: nueva, error } = await s.from('membresia_suscripciones')
      .insert({ membresia_id: m.id, user_id: m.user_id, person_id: persona.id, plan, moneda: String(perfil?.moneda || 'ARS'), metodo }).select('id').maybeSingle()
    if (error && error.code !== '23505') throw error
    fila = nueva || (await s.from('membresia_suscripciones').select('id').eq('membresia_id', m.id).eq('person_id', persona.id).maybeSingle()).data
    if (!fila) return { estado: 'error', mensaje: 'No pudimos registrarte. Probá de nuevo.' }
  }
  const ctx = await cargar(fila.id)
  if (!ctx) return { estado: 'error', mensaje: 'No pudimos registrarte. Probá de nuevo.' }
  const f = ctx.f
  if (!f.acceso_hasta && !(await ventasAbiertas(m.user_id))) return { estado: 'no_disponible', mensaje: 'No disponible por ahora.' }
  if (!sinCobroAutomatico(f.metodo) && VIVAS_MP.includes(String(f.estado))) {
    return { estado: 'tiene_mp', mensaje: 'Ya tenés el cobro automático de Mercado Pago activo: no hace falta que pagues aparte.' }
  }
  if (f.estado === 'creando' && f.creada_at && Date.now() - new Date(f.creada_at).getTime() < 120000) return { estado: 'en_proceso', mensaje: 'Estamos preparando tu pago. Esperá un momento y volvé a tocar el botón.' }
  if (!sinCobroAutomatico(f.metodo) && !(await soltarMercadoPago(ctx))) {
    await ev(f.id, 'aviso_manual_no_se_pudo_soltar_mp')
    return { estado: 'error', mensaje: 'No pudimos cerrar tu pago anterior de Mercado Pago. Probá de nuevo en unos minutos.' }
  }
  const { error: eu } = await s.from('membresia_suscripciones').update({
    estado: 'por_confirmar', metodo, plan, monto, monto_usd: metodo === 'usd' ? montoUsd : null, aviso_pago_at: new Date().toISOString(),
    link: null, cancelada_por: null,
  }).eq('id', f.id)
  if (eu) throw eu
  await ev(f.id, 'aviso_pago_manual', { metodo, plan, monto, monto_usd: metodo === 'usd' ? montoUsd : null })
  await enviarAviso(m.user_id, metodo === 'whatsapp' ? 'Alguien quiere unirse' : 'Pago para confirmar',
    metodo === 'whatsapp' ? `Alguien quiere unirse a ${m.nombre} y te va a escribir para coordinar el pago.`
      : `Alguien avisó que pagó ${m.nombre}${metodo === 'usd' ? ' en dólares' : ' por transferencia'}. Confirmalo en Miembras cuando te llegue.`).catch(() => {})
  return { estado: 'por_confirmar' }
}

// La terapeuta confirma un pago a mano (el primero o "un mes más"). monto en pesos, o en dólares si eligió dólares.
export async function confirmarPagoManual(susId: string, duenaId: string, monto: number): Promise<{ ok: boolean; mensaje?: string; acceso_hasta?: string }> {
  const ctx = await cargar(susId)
  if (!ctx || ctx.f.user_id !== duenaId) return { ok: false, mensaje: 'No encontramos esa miembra.' }
  const f = ctx.f
  const s = db()
  if (!sinCobroAutomatico(f.metodo) && VIVAS_MP.includes(String(f.estado))) {
    return { ok: false, mensaje: 'Tiene el cobro automático de Mercado Pago activo: sus cuotas se anotan solas. Si va a pagarte de otra forma, cancelá primero su cobro automático.' }
  }
  if (!sinCobroAutomatico(f.metodo) && !(await soltarMercadoPago(ctx))) {
    return { ok: false, mensaje: 'Tenía un pago de Mercado Pago sin terminar y no pudimos cancelarlo. Probá de nuevo en unos minutos (así no se le cobra dos veces).' }
  }
  const enUSD = f.metodo === 'usd'
  const meses = f.plan === 'anual' ? 12 : 1
  const hasta = hastaConPagoManual(f.acceso_hasta, f.gracia_usada_para, meses).toISOString()
  // solo si nadie la cambió mientras tanto (doble toque, dos pestañas)
  let q = s.from('membresia_suscripciones').update({
    acceso_hasta: hasta, estado: 'manual', metodo: sinCobroAutomatico(f.metodo) ? f.metodo : 'transferencia',
    gracia_usada_para: null, cancelada_por: null, link: null, revisada_at: new Date().toISOString(), aviso: null,
  }).eq('id', f.id)
  q = f.acceso_hasta ? q.eq('acceso_hasta', f.acceso_hasta) : q.is('acceso_hasta', null)
  const { data: cambiada, error } = await q.select('id')
  if (error) throw error
  if (!cambiada || cambiada.length === 0) return { ok: false, mensaje: 'Ya se actualizó desde otra pestaña. Recargá para ver cómo quedó.' }
  await ev(f.id, 'pago_manual_confirmado', { monto, enUSD, meses, hasta })
  await darAcceso(f.id)
  if (monto > 0) {
    const { count } = await s.from('membresia_pagos').select('id', { count: 'exact', head: true }).eq('suscripcion_id', f.id)
    const { error: ep } = await s.from('membresia_pagos').insert({
      suscripcion_id: f.id, membresia_id: f.membresia_id, user_id: f.user_id, person_id: f.person_id,
      monto: enUSD ? 0 : monto, monto_usd: enUSD ? monto : null, moneda: enUSD ? 'USD' : f.moneda, meses,
      tipo: (count || 0) === 0 ? 'alta' : 'renovacion', mp_payment_id: null,
      metodo: esMetodoManual(f.metodo) ? f.metodo : 'transferencia', fecha: new Date().toISOString(),
    })
    if (ep) {
      await ev(f.id, 'pago_manual_no_anotado', { error: ep.message })
      return { ok: true, acceso_hasta: hasta, mensaje: 'El acceso quedó habilitado, pero no se pudo anotar el pago en tus ingresos.' }
    }
  }
  return { ok: true, acceso_hasta: hasta }
}

// ── Pago a pago con Mercado Pago (acepta dinero en cuenta) ─────────────────────────────────────────
// La suscripción automática de Mercado Pago solo cobra con tarjeta. Para quien quiere pagar con dinero en cuenta (o débito,
// o tarjeta sin que se renueve sola): un pago único por el período (mes o año), como el pago único de los cursos.
// QUÉ HACE: crearPagoUnico arma el link de pago (el precio sale de la base); anotarPagoUnico verifica el pago CON Mercado Pago
// (nunca con lo que dice el navegador), lo anota UNA vez y suma el período desde lo pagado; buscarPagosUnicos encuentra los
// pagos aunque haya cerrado la pestaña (la revisión de cada hora y Mi cuenta lo llaman).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 doble toque → el botón se bloquea; si igual paga dos links, son dos pagos y se suman dos períodos (pagó dos).
//  2 vuelve dos veces con el mismo pago (recarga, atrás, dos pestañas) → el número de pago es único: se suma una sola vez.
//  3 manda un número de pago de otra persona → se verifica que la referencia sea de SU fila; si no, no se toca nada.
//  4 pago rechazado o pendiente (efectivo) → no da acceso; cuando se acredite, la revisión de cada hora lo encuentra.
//  5 devolución o contracargo → se borra el pago y se resta el período.  6 tenía cobro automático andando → no (cobraría dos veces).
//  7 la terapeuta no conectó su Mercado Pago → no se ofrece ni se arma el link.  8 cierra la pestaña → se busca después.
//  9 paga mientras todavía tiene días → se suma desde lo pagado (no pierde días).  10 Mercado Pago no responde → mensaje claro.
export async function crearPagoUnico(membresiaId: string, userId: string, plan: Plan, origen: string): Promise<ResultadoUnirme> {
  const s = db()
  const { data: fm, error: em } = await s.from('membresias').select('*').eq('id', membresiaId).maybeSingle()
  if (em) throw em
  if (!fm || fm.estado !== 'publicada') return { estado: 'no_disponible', mensaje: 'Esta membresía no está disponible.' }
  const m = datosMembresia(fm)
  if (m.user_id === userId) return { estado: 'no_disponible', mensaje: 'Es tu propia membresía: así la ven tus miembras.' }
  const [{ data: persona }, { data: esTerapeuta }, { data: perfil }, token] = await Promise.all([
    s.from('persons').select('id').eq('auth_user_id', userId).maybeSingle(),
    s.from('subscriptions').select('user_id').eq('user_id', userId).maybeSingle(),
    s.from('therapist_profiles').select('slug, nombre_profesional, moneda, mp_activo').eq('user_id', m.user_id).maybeSingle(),
    tokenMPDeTerapeuta(m.user_id),
  ])
  if (esTerapeuta) return { estado: 'no_disponible', mensaje: 'Este email tiene una cuenta de terapeuta en Luma. Para unirte, usá otro email.' }
  if (!persona) return { estado: 'sin_persona', mensaje: 'No encontramos tus datos. Recargá la página.' }
  if (!token || !perfil?.mp_activo) return { estado: 'no_disponible', mensaje: 'El pago con Mercado Pago no está disponible. Elegí otra forma de pago.' }
  const monto = precioDelPlan(m, m.venta.oferta, plan)
  if (!(monto > 0)) return { estado: 'error', mensaje: plan === 'anual' ? 'Esta membresía no tiene plan anual. Elegí el mensual.' : 'Esta membresía no tiene precio. Escribile a la terapeuta.' }
  const moneda = String(perfil.moneda || 'ARS')
  if (!MONEDAS_MP.includes(moneda)) return { estado: 'no_disponible', mensaje: 'Mercado Pago no cobra en esta moneda. Elegí otra forma de pago.' }

  let { data: fila } = await s.from('membresia_suscripciones').select('id').eq('membresia_id', m.id).eq('person_id', persona.id).maybeSingle()
  if (!fila) {
    if (!(await ventasAbiertas(m.user_id))) return { estado: 'no_disponible', mensaje: 'No disponible por ahora.' }
    const { data: nueva, error } = await s.from('membresia_suscripciones')
      .insert({ membresia_id: m.id, user_id: m.user_id, person_id: persona.id, plan, moneda, metodo: 'mp_unico' }).select('id').maybeSingle()
    if (error && error.code !== '23505') throw error
    fila = nueva || (await s.from('membresia_suscripciones').select('id').eq('membresia_id', m.id).eq('person_id', persona.id).maybeSingle()).data
    if (!fila) return { estado: 'error', mensaje: 'No pudimos registrarte. Probá de nuevo.' }
  }
  const ctx = await cargar(fila.id)
  if (!ctx) return { estado: 'error', mensaje: 'No pudimos registrarte. Probá de nuevo.' }
  const f = ctx.f
  if (!f.acceso_hasta && !(await ventasAbiertas(m.user_id))) return { estado: 'no_disponible', mensaje: 'No disponible por ahora.' }
  if (!sinCobroAutomatico(f.metodo) && VIVAS_MP.includes(String(f.estado))) return { estado: 'tiene_mp', mensaje: 'Ya tenés el cobro automático de Mercado Pago activo: no hace falta que pagues aparte.' }
  if (f.estado === 'creando' && f.creada_at && Date.now() - new Date(f.creada_at).getTime() < 120000) return { estado: 'en_proceso' }
  if (!sinCobroAutomatico(f.metodo) && !(await soltarMercadoPago(ctx))) return { estado: 'error', mensaje: 'No pudimos cerrar tu pago anterior de Mercado Pago. Probá de nuevo en unos minutos.' }
  const { error: eu } = await s.from('membresia_suscripciones').update({
    metodo: 'mp_unico', plan, monto, moneda, aviso_pago_at: new Date().toISOString(), link: null, cancelada_por: null,
    // al día con pagos anteriores sigue "manual"; si no, todavía no es miembra (aparece cuando entra el pago)
    estado: f.estado === 'manual' ? 'manual' : null,
  }).eq('id', f.id)
  if (eu) throw eu
  const base = origen.startsWith('https://') ? origen : 'https://lumaapp.lat'
  const vuelta = `${base}/p/${encodeURIComponent(perfil.slug)}/membresia/${m.slug}/checkout?pago=membresia&sus=${f.id}`
  const r = await mp(token, '/checkout/preferences', { method: 'POST', idem: `luma-memb-unico-${f.id}-${Date.now()}`, body: {
    items: [{ title: `${m.nombre} · ${plan === 'anual' ? '1 año' : '1 mes'}`.slice(0, 120), quantity: 1, currency_id: moneda, unit_price: monto }],
    external_reference: refPagoUnico(f.id, plan),
    back_urls: { success: vuelta, failure: vuelta, pending: vuelta },
    payment_methods: { excluded_payment_types: [] }, // todos: dinero en cuenta, débito, crédito
    auto_return: 'approved', binary_mode: true,
  } })
  const link = r.data?.init_point
  if (!r.ok || !link) {
    await ev(f.id, 'pago_unico_error', { status: r.status, respuesta: r.data })
    if (r.status === 401 || r.status === 403) await enviarAviso(m.user_id, 'Mercado Pago no está funcionando',
      `Alguien quiso pagar ${m.nombre} y Mercado Pago rechazó tu token. Revisalo en Ajustes → Página de reservas → Cobros.`).catch(() => {})
    return { estado: 'error', mensaje: 'Mercado Pago no pudo preparar el pago. Probá de nuevo en unos minutos.' }
  }
  await ev(f.id, 'pago_unico_link', { plan, monto })
  return { estado: 'pendiente', link: String(link) }
}

type PagoMP = { id?: string | number; status?: string; external_reference?: string; transaction_amount?: number; currency_id?: string; date_approved?: string }

// anota (o descuenta) UN pago único ya verificado con Mercado Pago. true = cambió algo
async function anotarPagoUnico(ctx: Ctx, pago: PagoMP): Promise<boolean> {
  const f = ctx.f
  const ref = String(pago.external_reference || '')
  const plan = ref.split(':')[2]
  if (!pago.id || !ref.startsWith(`membresia-pago:${f.id}:`) || !esPlan(plan)) return false
  const s = db()
  const meses = plan === 'anual' ? 12 : 1
  const st = String(pago.status || '')
  if (st === 'approved') {
    const { count } = await s.from('membresia_pagos').select('id', { count: 'exact', head: true }).eq('suscripcion_id', f.id)
    const { error } = await s.from('membresia_pagos').insert({
      suscripcion_id: f.id, membresia_id: f.membresia_id, user_id: f.user_id, person_id: f.person_id,
      monto: Number(pago.transaction_amount) || 0, moneda: pago.currency_id || f.moneda, meses, tipo: (count || 0) === 0 ? 'alta' : 'renovacion',
      mp_payment_id: String(pago.id), metodo: 'mercadopago', fecha: pago.date_approved || new Date().toISOString(),
    })
    if (error) { if (error.code !== '23505') await ev(f.id, 'pago_unico_no_anotado', { pago: pago.id, error: error.message }); return false } // 23505 = ya estaba
    await moverHasta(f.id, h => hastaConPagoManual(h.acceso_hasta, h.gracia_usada_para, meses).toISOString(), { estado: 'manual', metodo: 'mp_unico', plan, aviso: null, cancelada_por: null })
    await ev(f.id, 'pago_unico_acreditado', { pago: pago.id, monto: pago.transaction_amount, meses })
    await enviarAviso(f.user_id, (count || 0) === 0 ? 'Nueva miembra' : 'Pago de membresía', (count || 0) === 0 ? `Alguien se unió a ${ctx.m.nombre}.` : `Una miembra pagó otro período de ${ctx.m.nombre}.`).catch(() => {})
    return true
  }
  if (st === 'refunded' || st === 'charged_back') {
    const { data: borrado } = await s.from('membresia_pagos').delete().eq('mp_payment_id', String(pago.id)).eq('suscripcion_id', f.id).select('id')
    if (!borrado || borrado.length === 0) return false
    await moverHasta(f.id, h => { const d = descontar(h.acceso_hasta ? new Date(h.acceso_hasta) : null, meses); return d ? d.toISOString() : null }, {})
    await ev(f.id, st === 'refunded' ? 'pago_unico_devuelto' : 'pago_unico_contracargo', { pago: pago.id })
    return true
  }
  return false
}

// cambia "pagado hasta" partiendo SIEMPRE de lo que hay en la base (si otro pedido lo cambió recién, se recalcula)
async function moverHasta(id: string, calcular: (h: { acceso_hasta: string | null; gracia_usada_para: string | null }) => string | null, extra: Record<string, unknown>) {
  const s = db()
  for (let i = 0; i < 4; i++) {
    const { data: h } = await s.from('membresia_suscripciones').select('acceso_hasta, gracia_usada_para').eq('id', id).maybeSingle()
    if (!h) return
    let q = s.from('membresia_suscripciones').update({ ...extra, acceso_hasta: calcular(h), gracia_usada_para: null, revisada_at: new Date().toISOString() }).eq('id', id)
    q = h.acceso_hasta ? q.eq('acceso_hasta', h.acceso_hasta) : q.is('acceso_hasta', null)
    const { data } = await q.select('id')
    if (data && data.length) { await darAcceso(id); return }
  }
  await ev(id, 'mover_hasta_sin_lograr')
}

// volvió de Mercado Pago con un número de pago: se le pregunta a Mercado Pago por ESE pago
export async function confirmarPagoUnico(susId: string, paymentId: string): Promise<{ ok: boolean; acceso: boolean; motivo?: string }> {
  const ctx = await cargar(susId)
  if (!ctx || !ctx.token) return { ok: false, acceso: false, motivo: 'no_disponible' }
  const r = await mp(ctx.token, `/v1/payments/${encodeURIComponent(paymentId)}`)
  if (!r.ok) return { ok: false, acceso: false, motivo: 'pago_no_encontrado' }
  const pago = r.data as PagoMP
  if (!String(pago.external_reference || '').startsWith(`membresia-pago:${susId}:`)) return { ok: false, acceso: false, motivo: 'pago_no_valido' }
  await anotarPagoUnico(ctx, pago)
  const { data: h } = await db().from('membresia_suscripciones').select('acceso_hasta').eq('id', susId).maybeSingle()
  return { ok: pago.status === 'approved', acceso: tieneAccesoMembresia(h?.acceso_hasta), motivo: pago.status === 'approved' ? undefined : String(pago.status || '') }
}

// busca sus pagos únicos en Mercado Pago (por si cerró la pestaña, pagó en efectivo o le devolvieron)
async function buscarPagosUnicos(ctx: Ctx) {
  for (const plan of ['mensual', 'anual'] as const) {
    const r = await mp(ctx.token!, `/v1/payments/search?external_reference=${encodeURIComponent(refPagoUnico(ctx.f.id, plan))}&sort=date_created&criteria=desc&limit=30`)
    if (!r.ok) { await ev(ctx.f.id, 'pago_unico_buscar_error', { status: r.status }); continue }
    for (const p of (r.data?.results || []) as PagoMP[]) await anotarPagoUnico(ctx, p)
  }
  await db().from('membresia_suscripciones').update({ revisada_at: new Date().toISOString() }).eq('id', ctx.f.id)
  await darAcceso(ctx.f.id)
}

// ── Cambio de precio (igual que en los cursos mensuales) ──────────────────────────────────────────
// La terapeuta cambió el precio de un plan y ya hay miembras en ese plan: Luma le pregunta si mantienen su precio
// (no se toca nada) o pasan a pagar el nuevo. Si pasan: en Mercado Pago se cambia el monto de cada suscripción (rige desde
// su próxima cuota, nunca la de este período) y a quien paga a mano se le cambia el monto que se le pide al renovar.
// A cada una le queda un aviso en Mi cuenta. CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 doble toque → el botón se bloquea y una miembra que ya tiene el precio nuevo se saltea (no se cambia dos veces).
//  2 Mercado Pago rechaza una → sigue con su precio anterior y se cuenta como "no se pudo" (se le dice cuántas).
//  3 el precio sale de la base (lo guardado), nunca del navegador.  4 otra terapeuta → 403.
//  5 muchas miembras → se recorren de a una; si se corta, las que faltan quedan con su precio (volver a tocar sigue desde ahí).
const VIVAS_PRECIO = ['activa', 'esperando_cobro', 'con_problemas', 'manual', 'por_confirmar']

export async function contarMiembrasDelPlan(membresiaId: string, plan: Plan): Promise<number> {
  const { count, error } = await db().from('membresia_suscripciones').select('id', { count: 'exact', head: true })
    .eq('membresia_id', membresiaId).eq('plan', plan).in('estado', VIVAS_PRECIO)
  if (error) throw error
  return count || 0
}

export async function aplicarPrecioNuevo(membresiaId: string, duenaId: string, plan: Plan): Promise<{ ok: boolean; cambiadas: number; fallidas: number; mensaje?: string }> {
  const s = db()
  const { data: fm } = await s.from('membresias').select('*').eq('id', membresiaId).maybeSingle()
  if (!fm || fm.user_id !== duenaId) return { ok: false, cambiadas: 0, fallidas: 0, mensaje: 'Esta membresía ya no está.' }
  const m = datosMembresia(fm)
  const nuevo = plan === 'anual' ? Number(m.precio_anual) || 0 : Number(m.precio_mensual) || 0
  if (!(nuevo > 0)) return { ok: false, cambiadas: 0, fallidas: 0, mensaje: 'El precio tiene que ser mayor a 0.' }
  const nuevoUsd = precioUsdDelPlan(m, plan)
  const { data: filas, error } = await s.from('membresia_suscripciones').select('id').eq('membresia_id', membresiaId).eq('plan', plan).in('estado', VIVAS_PRECIO)
  if (error) throw error
  const [{ data: perfil }, token] = await Promise.all([
    s.from('therapist_profiles').select('moneda').eq('user_id', duenaId).maybeSingle(),
    tokenMPDeTerapeuta(duenaId),
  ])
  const moneda = String(perfil?.moneda || 'ARS')
  const cada = plan === 'anual' ? 'por año' : 'por mes'
  let cambiadas = 0, fallidas = 0
  for (const { id } of filas || []) {
    const ctx = await cargar(id)
    if (!ctx) { fallidas++; continue }
    const f = ctx.f
    const manual = sinCobroAutomatico(f.metodo)
    const usdCambia = manual && f.metodo === 'usd' && nuevoUsd > 0 && Number(f.monto_usd) !== nuevoUsd
    if (Number(f.monto) === nuevo && !usdCambia) continue // ya tiene el precio nuevo
    const precioTexto = f.metodo === 'usd' && nuevoUsd > 0 ? `USD ${nuevoUsd}` : formatoPrecio(nuevo, moneda)
    if (!manual) {
      if (!token || !f.mp_preapproval_id) { fallidas++; continue }
      let r = await mp(token, `/preapproval/${encodeURIComponent(f.mp_preapproval_id)}`, { method: 'PUT', body: { auto_recurring: { transaction_amount: nuevo } } })
      if (!r.ok && f.mp_plan_id) r = await mp(token, `/preapproval_plan/${encodeURIComponent(f.mp_plan_id)}`, { method: 'PUT', body: { auto_recurring: { transaction_amount: nuevo } } })
      if (!r.ok) { fallidas++; await ev(f.id, 'cambiar_monto_error', { status: r.status, respuesta: r.data }); continue }
    }
    const fecha = !manual && f.proximo_cobro ? ` (${new Date(f.proximo_cobro).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })})` : ''
    const aviso = manual
      ? `El precio de tu membresía cambia a ${precioTexto} ${cada} desde tu próxima renovación.`
      : `El precio de tu membresía cambia a ${precioTexto} ${cada} desde tu próximo cobro${fecha}. Si no querés seguir, podés cancelar antes de esa fecha.`
    const { error: eu } = await s.from('membresia_suscripciones').update({ monto: nuevo, ...(usdCambia ? { monto_usd: nuevoUsd } : {}), aviso }).eq('id', f.id)
    if (eu) { fallidas++; await ev(f.id, 'cambiar_monto_no_guardado', { error: eu.message }); continue }
    await ev(f.id, 'monto_cambiado', { antes: f.monto, ahora: nuevo, metodo: f.metodo })
    cambiadas++
  }
  return { ok: true, cambiadas, fallidas }
}

export { tieneAccesoMembresia }
