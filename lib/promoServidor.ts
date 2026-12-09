// Promos de planes de Luma · SOLO SERVIDOR. Acá se decide quién paga menos y cuándo vuelve al precio normal.
// Regla de oro: ante cualquier duda (base caída, SQL sin aplicar, dato raro) NO hay promo y se cobra el precio normal.
//
// QUÉ DEBE HACER, PASO A PASO
// 1. prepararPromo (lo llama crearPlanLuma): ¿hay promo vigente para este plan y esta cuenta nunca pagó un plan?
//    → anota un uso "pendiente" ANTES de armar el pago y devuelve el monto con descuento. Si no se pudo anotar: sin promo.
// 2. promoTrasCobro (lo llama anotarCobros con cada cobro aprobado NUEVO):
//    - cobro con descuento y uso pendiente → "aplicada" → vuelve el cobro automático al precio normal → "restaurada".
//    - cobro con descuento SIN uso que lo justifique (link viejo, segunda suscripción) → vuelve al precio normal y aviso a Priscila.
//    - cobro a precio completo con un uso pendiente → "descartada" (la promo no se usó).
// 3. revisarPromosHora (tareas de cada hora): reintenta los que no pudieron volver al precio normal, sube el precio de los
//    links viejos cuando vence la promo, y avisa (mail + celu) unos días antes del segundo cobro.
// 4. hallazgosPromo (control diario): lista lo que cobra menos de lo que debería.
//
// LAS FORMAS DE ROMPERSE Y CÓMO SE EVITAN
//  1-2. Elegir el plan 2 o 100 veces: el uso es ÚNICO por (promo, cuenta) en la base; se reutiliza el pendiente.
//  4-5. Mercado Pago o la base no responden: sin promo al armar; al restaurar, estado "error" + reintento cada hora + aviso.
//  8.   Montos raros: montoConDescuento nunca da 0 ni negativo; descuento inválido = precio normal.
//  12.  Otra cuenta: todo se busca por el userId que validó el servidor; la tabla de usos no se escribe desde el navegador.
//  14.  Dos dispositivos pagando a la vez: unique (promo_id, user_id) + "update ... where estado = 'pendiente'" (una sola vez).
//  17.  Corte del 31/12 23:59: vale la fecha en que ARMÓ el pago (creado_en del uso), no la de aprobación. Un pago armado
//       el 31/12 a las 23:58 y aprobado el 1/1 se respeta. Un link armado después del corte nunca tiene precio promo.
//  +    Pasa de Básico a Premium antes de pagar: el uso pendiente se actualiza al plan nuevo (sigue siendo un solo uso).
//  +    Pasa de Básico a Premium después de usarla: ya no es elegible (nunca más paga con promo).
//  +    Webhook repetido: el cambio de estado es condicional ("solo si sigue pendiente") → nunca se aplica dos veces.
//  +    Se queda a mitad de precio para siempre: imposible en silencio: reintento por hora, aviso y control diario.
import { db, mpLuma, PRECIOS, marcarAviso, avisarAdmin, evento } from '@/lib/planLuma'
import { cobroPorDebajo, montoConDescuento, promoAplicaAPlan, promoVigente, type Promo } from '@/lib/promo'

/**
 * La hora que usa la promo. En producción es SIEMPRE la del servidor.
 * Solo en desarrollo (npm run dev) se puede simular con PROMO_FECHA_SIMULADA=2027-01-01T00:00:05-03:00 en .env.local
 * para probar que la promo desaparece al vencer. En producción esa variable se ignora aunque exista.
 */
const ARRANQUE = Date.now()
export function ahoraPromo(): number {
  const sim = process.env.NODE_ENV !== 'production' ? Date.parse(process.env.PROMO_FECHA_SIMULADA || '') : NaN
  // la hora simulada avanza desde que arrancó el servidor (como un reloj de verdad)
  return Number.isFinite(sim) ? sim + (Date.now() - ARRANQUE) : Date.now()
}

const faltaTabla = (e: { code?: string; message?: string } | null | undefined) =>
  !!e && (['42P01', 'PGRST205', 'PGRST202'].includes(String(e.code)) || /does not exist|schema cache/i.test(String(e.message)))

/** La promo automática (sin código) vigente ahora, o null. Sin SQL aplicado → null. */
export async function promoAutomatica(ahora = ahoraPromo()): Promise<Promo | null> {
  const iso = new Date(ahora).toISOString()
  const { data, error } = await db().from('luma_promos').select('*')
    .eq('activa', true).is('codigo', null).lte('desde', iso).gte('hasta', iso)
    .order('descuento', { ascending: false }).limit(1)
  if (error) { if (!faltaTabla(error)) console.error('promo: leer', error.message); return null }
  const p = (data?.[0] || null) as Promo | null
  return p && promoVigente(p, ahora) ? p : null
}

/** ¿Esta cuenta tuvo alguna vez un cobro aprobado de un plan de Luma? Si la base no responde, se asume que SÍ (sin promo). */
export async function yaPagoAlgunaVez(userId: string): Promise<boolean> {
  const s = db()
  const [pagos, intentos] = await Promise.all([
    s.from('luma_pagos').select('user_id', { count: 'exact', head: true }).eq('user_id', userId).in('estado', ['aprobado', 'devuelto', 'contracargo']),
    s.from('luma_intentos').select('user_id', { count: 'exact', head: true }).eq('user_id', userId).eq('estado', 'aprobado'),
  ])
  if (pagos.error || intentos.error) { console.error('promo: no se pudo saber si pagó', pagos.error || intentos.error); return true }
  return (pagos.count || 0) > 0 || (intentos.count || 0) > 0
}

export type Elegibilidad = { promo: Promo | null; elegible: boolean; motivo?: 'sin_promo' | 'ya_pago' | 'ya_usada' | 'error' }

export async function elegibilidad(userId: string, ahora = ahoraPromo()): Promise<Elegibilidad> {
  const promo = await promoAutomatica(ahora)
  if (!promo) return { promo: null, elegible: false, motivo: 'sin_promo' }
  // Solo cuentas en prueba gratis o sin plan (Luma Links). Cualquier cuenta con plan (activo, en gracia, cancelado o
  // vencido) queda afuera aunque no figure un cobro en luma_pagos (planes de antes, transferencias, cuentas cargadas a mano).
  // Decisión de Priscila (8/12): quien ya paga no tiene que enterarse de la promo.
  if (promo.solo_nunca_pago) {
    const { data: sub, error: errSub } = await db().from('subscriptions').select('status').eq('user_id', userId).maybeSingle()
    if (errSub) { console.error('promo: leer plan', errSub.message); return { promo, elegible: false, motivo: 'error' } }
    if (sub && sub.status !== 'trial') return { promo, elegible: false, motivo: 'ya_pago' }
    if (await yaPagoAlgunaVez(userId)) return { promo, elegible: false, motivo: 'ya_pago' }
  }
  const { data: uso, error } = await db().from('luma_promos_usos').select('estado').eq('promo_id', promo.id).eq('user_id', userId).maybeSingle()
  if (error) { console.error('promo: leer uso', error.message); return { promo, elegible: false, motivo: 'error' } }
  if (uso && uso.estado !== 'pendiente') return { promo, elegible: false, motivo: 'ya_usada' }
  return { promo, elegible: true }
}

/**
 * Lo llama crearPlanLuma ANTES de armar el pago. Devuelve el monto promo y el id del uso, o null (precio normal).
 * El uso queda "pendiente": recién se da por usado cuando Mercado Pago aprueba el primer cobro.
 */
export async function prepararPromo(userId: string, plan: string, ahora = ahoraPromo()): Promise<{ monto: number; usoId: string; promo: Promo } | null> {
  try {
    const normal = PRECIOS[plan]
    if (!normal) return null
    const e = await elegibilidad(userId, ahora)
    if (!e.elegible || !e.promo || !promoAplicaAPlan(e.promo, plan)) return null
    const monto = montoConDescuento(normal, e.promo.descuento)
    if (!(monto > 0 && monto < normal)) return null
    const s = db()
    const fila = { promo_id: e.promo.id, user_id: userId, plan, monto_promo: monto, monto_normal: normal, estado: 'pendiente',
      creado_en: new Date(ahora).toISOString(), actualizado_en: new Date(ahora).toISOString() }
    const ins = await s.from('luma_promos_usos').insert(fila).select('id').single()
    if (!ins.error && ins.data) return { monto, usoId: String(ins.data.id), promo: e.promo }
    if (ins.error?.code !== '23505') { console.error('promo: anotar uso', ins.error); return null }
    // ya había un uso pendiente (volvió a tocar, o cambió de plan antes de pagar): se actualiza SOLO si sigue pendiente
    const up = await s.from('luma_promos_usos').update({ plan, monto_promo: monto, monto_normal: normal, mp_plan_id: null,
      creado_en: fila.creado_en, actualizado_en: fila.actualizado_en })
      .eq('promo_id', e.promo.id).eq('user_id', userId).eq('estado', 'pendiente').select('id')
    if (up.error || !up.data?.length) return null
    return { monto, usoId: String(up.data[0].id), promo: e.promo }
  } catch (err) {
    console.error('promo: preparar', err)
    return null
  }
}

export async function anotarPlanEnUso(usoId: string, mpPlanId: string) {
  const { error } = await db().from('luma_promos_usos').update({ mp_plan_id: mpPlanId, actualizado_en: new Date().toISOString() })
    .eq('id', usoId).eq('estado', 'pendiente')
  if (error) console.error('promo: anotar plan de MP', error)
}

type Uso = { id: string; user_id: string; plan: string; monto_promo: number; monto_normal: number; estado: string; mp_plan_id: string | null; mp_preapproval_id: string | null; intentos: number }

/**
 * Vuelve el cobro automático al precio normal (y el link de Mercado Pago, para que no sirva para otra suscripción barata).
 * Si Mercado Pago no deja, queda en "error": se reintenta cada hora y Priscila recibe UN aviso.
 */
async function restaurarPrecio(uso: Uso) {
  const s = db()
  const ahora = new Date().toISOString()
  if (!uso.mp_preapproval_id) return false
  const r = await mpLuma(`/preapproval/${encodeURIComponent(uso.mp_preapproval_id)}`, {
    method: 'PUT', body: { auto_recurring: { transaction_amount: uso.monto_normal } },
  })
  let planAjustado = false
  if (uso.mp_plan_id) {
    const rp = await mpLuma(`/preapproval_plan/${encodeURIComponent(uso.mp_plan_id)}`, {
      method: 'PUT', body: { auto_recurring: { transaction_amount: uso.monto_normal } },
    })
    planAjustado = rp.ok
  }
  if (r.ok) {
    await s.from('luma_promos_usos').update({ estado: 'restaurada', restaurada_en: ahora, error: null, actualizado_en: ahora,
      ...(planAjustado ? { plan_mp_ajustado: true } : {}) }).eq('id', uso.id)
    await evento(uso.user_id, 'promo_precio_restaurado', { plan: uso.plan, monto: uso.monto_normal })
    return true
  }
  const detalle = `${r.status} ${String((r.data as { message?: string })?.message || '').slice(0, 200)}`
  await s.from('luma_promos_usos').update({ estado: 'error', intentos: (uso.intentos || 0) + 1, error: detalle, actualizado_en: ahora,
    ...(planAjustado ? { plan_mp_ajustado: true } : {}) }).eq('id', uso.id)
  if (await marcarAviso(uso.user_id, `promo_error:${uso.id}`)) {
    await avisarAdmin('⚠️ Promo: no volvió al precio normal',
      `Una suscripción con la promo sigue a ${uso.monto_promo}. Se reintenta cada hora. Mirá Admin › Promo.`)
  }
  return false
}

/**
 * Lo llama anotarCobros con cada cobro aprobado NUEVO de una suscripción de Luma.
 * Nunca tira errores para arriba: lo peor que puede pasar es que quede para el reintento de la hora siguiente.
 */
export async function promoTrasCobro(userId: string, preId: string, plan: string, montoCobrado: number, pagoId: string) {
  try {
    const s = db()
    const normal = PRECIOS[plan] || 0
    const { data: usos, error } = await s.from('luma_promos_usos')
      .select('id, user_id, plan, monto_promo, monto_normal, estado, mp_plan_id, mp_preapproval_id, intentos')
      .eq('user_id', userId).in('estado', ['pendiente', 'aplicada', 'error']).order('creado_en', { ascending: false }).limit(1)
    if (error && faltaTabla(error)) return // SQL sin aplicar: no hay promos
    const uso = (usos?.[0] || null) as Uso | null

    if (!cobroPorDebajo(montoCobrado, normal)) {
      // cobró el precio completo: si tenía un uso pendiente, la promo no se usó
      if (uso?.estado === 'pendiente') {
        await s.from('luma_promos_usos').update({ estado: 'descartada', actualizado_en: new Date().toISOString() }).eq('id', uso.id).eq('estado', 'pendiente')
      }
      return
    }

    // cobro con descuento
    if (uso?.estado === 'pendiente') {
      const ahora = new Date().toISOString()
      const { data: cambiado } = await s.from('luma_promos_usos')
        .update({ estado: 'aplicada', mp_preapproval_id: preId, mp_payment_id: pagoId, aplicada_en: ahora, actualizado_en: ahora })
        .eq('id', uso.id).eq('estado', 'pendiente').select('id')
      if (cambiado?.length) await evento(userId, 'promo_aplicada', { plan: uso.plan, monto: montoCobrado, despues: uso.monto_normal })
      await restaurarPrecio({ ...uso, estado: 'aplicada', mp_preapproval_id: preId })
      return
    }
    if (uso && (uso.estado === 'aplicada' || uso.estado === 'error') && (!uso.mp_preapproval_id || uso.mp_preapproval_id === preId)) {
      await restaurarPrecio({ ...uso, mp_preapproval_id: preId })
      return
    }
    // Cobro barato sin un uso de promo que lo explique.
    // - Si la cuenta YA usó la promo (link viejo con descuento, segunda suscripción): se corrige al precio normal y se avisa.
    // - Si la cuenta nunca tuvo promo (por ejemplo, una clienta vieja con un precio anterior): NO se toca su precio
    //   (sería un cambio silencioso). Solo se le avisa a Priscila para que lo revise.
    const { count: usosPrevios } = await s.from('luma_promos_usos').select('id', { count: 'exact', head: true }).eq('user_id', userId)
    const corregir = (usosPrevios || 0) > 0
    const r = corregir
      ? await mpLuma(`/preapproval/${encodeURIComponent(preId)}`, { method: 'PUT', body: { auto_recurring: { transaction_amount: normal } } })
      : null
    if (await marcarAviso(userId, `cobro_bajo:${pagoId}`)) {
      await avisarAdmin('⚠️ Cobro de plan por debajo del precio',
        `Cobro ${pagoId}: $${montoCobrado} en vez de $${normal}. ` +
        (!corregir ? 'Esta cuenta no usó ninguna promo: no se cambió nada, revisalo.' : r?.ok ? 'Ya había usado la promo: el próximo cobro quedó a precio normal.' : 'Ya había usado la promo y no se pudo corregir: revisalo en Mercado Pago.'))
    }
  } catch (e) {
    console.error('promo: tras cobro', e)
  }
}

/** Tareas de cada hora. Devuelve un resumen chico para el log. Corta solo si se le acaba el tiempo. */
export async function revisarPromosHora(hastaMs: number) {
  const s = db()
  const res = { reintentos: 0, linksAjustados: 0, avisos: 0 }
  const queda = () => Date.now() < hastaMs
  try {
    // a) reintentos de volver al precio normal (los "error", y los "aplicada" que quedaron a medio camino)
    const hace10 = new Date(Date.now() - 10 * 60000).toISOString()
    const { data: trabados, error } = await s.from('luma_promos_usos')
      .select('id, user_id, plan, monto_promo, monto_normal, estado, mp_plan_id, mp_preapproval_id, intentos')
      .in('estado', ['aplicada', 'error']).not('mp_preapproval_id', 'is', null).lt('actualizado_en', hace10)
      .order('actualizado_en', { ascending: true }).limit(3)
    if (error) { if (!faltaTabla(error)) console.error('promo hora: trabados', error.message); return res }
    for (const u of trabados || []) { if (!queda()) break; await restaurarPrecio(u as Uso); res.reintentos++ }

    // b) promo vencida: los links que quedaron armados con precio promo pasan a precio completo
    //    (los pagos que ya se armaron antes del corte conservan su precio en Mercado Pago: eso se respeta)
    if (queda()) {
      const { data: vencidas } = await s.from('luma_promos').select('id').lt('hasta', new Date().toISOString())
      const ids = (vencidas || []).map((p: { id: string }) => p.id)
      if (ids.length) {
        const { data: links } = await s.from('luma_promos_usos').select('id, mp_plan_id, monto_normal')
          .in('promo_id', ids).eq('estado', 'pendiente').eq('plan_mp_ajustado', false).not('mp_plan_id', 'is', null).limit(4)
        for (const l of links || []) {
          if (!queda()) break
          const r = await mpLuma(`/preapproval_plan/${encodeURIComponent(l.mp_plan_id)}`, { method: 'PUT', body: { auto_recurring: { transaction_amount: l.monto_normal } } })
          if (r.ok) { await s.from('luma_promos_usos').update({ plan_mp_ajustado: true, actualizado_en: new Date().toISOString() }).eq('id', l.id); res.linksAjustados++ }
        }
      }
    }

    // c) aviso unos días antes del SEGUNDO cobro: "desde ahora pagás $X" (mail por Loops + aviso al celu). Una sola vez.
    const horaAR = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Argentina/Buenos_Aires', hour: 'numeric', hour12: false }).format(new Date()))
    if (queda() && horaAR >= 9 && horaAR < 21) {
      const { data: restauradas } = await s.from('luma_promos_usos').select('id, user_id, plan, monto_normal')
        .eq('estado', 'restaurada').is('aviso_segundo_cobro_en', null).limit(10)
      for (const u of restauradas || []) {
        if (!queda()) break
        const { data: sub } = await s.from('subscriptions').select('current_period_ends_at, status, mp_subscription_id').eq('user_id', u.user_id).maybeSingle()
        const proximo = sub?.current_period_ends_at ? Date.parse(sub.current_period_ends_at) : NaN
        if (!sub?.mp_subscription_id || sub.status === 'cancelled') {
          // canceló: no hay segundo cobro, no se avisa nada
          await s.from('luma_promos_usos').update({ aviso_segundo_cobro_en: new Date().toISOString() }).eq('id', u.id)
          continue
        }
        if (!Number.isFinite(proximo) || proximo - Date.now() > 4 * 86400000 || proximo < Date.now()) continue
        if (!(await marcarAviso(u.user_id, `promo_2do_cobro:${u.id}`))) continue
        const fecha = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'long' }).format(new Date(proximo))
        const monto = '$' + Number(u.monto_normal).toLocaleString('es-AR')
        try {
          const { enviarAviso } = await import('@/lib/push')
          await enviarAviso(u.user_id, 'Tu próximo cobro de Luma', `El ${fecha} se cobra ${monto}, el precio normal de tu plan. Si querés cancelar, lo hacés desde Ajustes.`)
        } catch {}
        await evento(u.user_id, 'promo_segundo_cobro', { plan: u.plan === 'premium' ? 'Premium' : 'Básico', monto: Number(u.monto_normal), fecha })
        await s.from('luma_promos_usos').update({ aviso_segundo_cobro_en: new Date().toISOString() }).eq('id', u.id)
        res.avisos++
      }
    }
  } catch (e) { console.error('promo hora', e) }
  return res
}

/** Para el control diario: lo que cobra (o puede cobrar) menos de lo que debería. */
export async function hallazgosPromo(): Promise<{ que: string; detalle?: unknown }[]> {
  const s = db()
  const out: { que: string; detalle?: unknown }[] = []
  try {
    const { data: malos, error } = await s.from('luma_promos_usos').select('id, user_id, plan, estado, intentos, error, aplicada_en')
      .or(`estado.eq.error,and(estado.eq.aplicada,aplicada_en.lt.${new Date(Date.now() - 6 * 3600000).toISOString()})`).limit(50)
    if (!error && malos?.length) out.push({ que: `${malos.length} suscripción(es) con la promo que todavía no volvieron al precio normal (se reintenta cada hora)`, detalle: malos })
  } catch {}
  try {
    // suscripciones activas cuyo último cobro aprobado (desde que existen las promos) fue por debajo del precio,
    // sin una promo restaurada que lo explique. Los cobros de antes de las promos no se miran (precios viejos).
    const { data: primera } = await s.from('luma_promos').select('desde').order('desde', { ascending: true }).limit(1).maybeSingle()
    if (!primera?.desde) return out
    const { data: subs } = await s.from('subscriptions').select('user_id, plan').eq('status', 'active').not('mp_subscription_id', 'is', null).limit(500)
    const { data: justificadas } = await s.from('luma_promos_usos').select('user_id').eq('estado', 'restaurada')
    const ok = new Set((justificadas || []).map((x: { user_id: string }) => x.user_id))
    const raras: unknown[] = []
    const inicio = Date.now()
    for (const sub of subs || []) {
      if (Date.now() - inicio > 8000) break // el control diario tiene 26 s en total: lo que falte, mañana
      if (ok.has(sub.user_id)) continue
      const { data: ult } = await s.from('luma_pagos').select('monto, fecha, concepto').eq('user_id', sub.user_id).eq('estado', 'aprobado')
        .or('concepto.is.null,concepto.not.in.(mes,anual,diferencia)').gte('fecha', primera.desde)
        .order('fecha', { ascending: false }).limit(1).maybeSingle()
      const normal = PRECIOS[sub.plan === 'premium' ? 'premium' : 'basico']
      if (ult && cobroPorDebajo(Number(ult.monto), normal)) raras.push({ user_id: sub.user_id, plan: sub.plan, ultimoCobro: ult.monto, fecha: ult.fecha })
      if (raras.length >= 30) break
    }
    if (raras.length) out.push({ que: `${raras.length} suscripción(es) activas con el último cobro por debajo del precio y sin promo que lo explique`, detalle: raras })
  } catch {}
  return out
}
