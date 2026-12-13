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
import { datosMembresia, type Membresia } from '@/lib/membresia'
import {
  precioDelPlan, mesesDelCobro, extender, descontar, pagadoHasta, estadoSegunMP, diasYaPagados, tieneAccesoMembresia,
  DIAS_GRACIA_MEMBRESIA, type Plan,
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
  for (const x of previos || []) registrados.set(String(x.mp_payment_id), Number(x.meses) || 1)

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
    .update({ estado: 'creando', creada_at: new Date().toISOString(), intento: (Number(f.intento) || 0) + 1, cancelada_por: null })
    .eq('id', f.id)
    .or(`estado.is.null,estado.eq.cancelada,estado.eq.rechazada,and(estado.eq.creando,creada_at.lt."${hace2min}")`)
    .select('intento')
  if (!reclamo || reclamo.length === 0) return { estado: 'en_proceso' }
  const intento = reclamo[0].intento

  if (f.mp_plan_id && !f.mp_preapproval_id) await cancelarPlan(token, String(f.mp_plan_id))
  const gratis = diasYaPagados(f.acceso_hasta)
  const base = origen.startsWith('https://') ? origen : 'https://lumaapp.lat'
  const cuerpo = {
    reason: `${m.nombre}${perfil.nombre_profesional ? ` · ${perfil.nombre_profesional}` : ''}`.slice(0, 120),
    external_reference: 'membresia:' + f.id,
    back_url: `${base}/p/${encodeURIComponent(perfil.slug)}/membresia/${m.slug}/checkout?volver=1`,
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

export { tieneAccesoMembresia }
