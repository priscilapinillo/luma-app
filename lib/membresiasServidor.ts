// Membresías: lo que ve quien entra desde afuera. Solo servidor (la tabla no se lee desde afuera).
// QUÉ HACE: busca a la terapeuta por su dirección, revisa que su página esté prendida y tenga Premium, y devuelve SOLO
// membresías publicadas, con los datos ya juntos (juntarDatosMembresia).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: dirección rara o mal codificada → no encontrado · página apagada, plan vencido o
// Básico → no encontrado (la membresía queda guardada) · borrador → no encontrado · se cae la base → error del servidor, no
// "no existe" · nunca devuelve el link del grupo ni el mail (solo "hay") · dos membresías marcadas para la página de
// reservas (no debería: hay índice único) → se usa la más nueva.
import 'server-only'
import { cache } from 'react'
import { db } from '@/lib/planLuma'
import { calcularAcceso, pareceDesactualizado } from '@/lib/acceso'
import { datosMembresia } from '@/lib/membresia'
import { juntarDatosMembresia } from '@/lib/membresiaDatos'

export const perfilMembresias = cache(async (slugCrudo: string) => {
  let slug = ''
  try { slug = decodeURIComponent(slugCrudo).trim().slice(0, 100) } catch { return null }
  if (!slug) return null
  const s = db()
  const { data: p, error } = await s.from('therapist_profiles')
    .select('user_id, slug, nombre_profesional, especialidad, avatar_url, template, template_modo, fondo_estilo, whatsapp, moneda, pagina_activa')
    .eq('slug', slug).maybeSingle()
  if (error) throw new Error('membresía: no se pudo leer el perfil: ' + error.message)
  if (!p?.user_id || !p.pagina_activa) return null
  const { data: sub, error: e2 } = await s.from('subscriptions').select('status, trial_ends_at, current_period_ends_at, plan, mp_subscription_id').eq('user_id', p.user_id).maybeSingle()
  if (e2) throw new Error('membresía: no se pudo leer el plan: ' + e2.message)
  if (calcularAcceso(sub) !== 'premium' && !(sub?.plan === 'premium' && pareceDesactualizado(sub))) return null
  return p
})

// la página completa: /p/<slug>/membresia/<membresia>
export const membresiaPublica = cache(async (slug: string, slugMembresia: string) => {
  if (!/^[a-z0-9-]{1,80}$/.test(slugMembresia)) return null
  const perfil = await perfilMembresias(slug)
  if (!perfil) return null
  const s = db()
  const { data, error } = await s.from('membresias').select('*').eq('user_id', perfil.user_id).eq('slug', slugMembresia).eq('estado', 'publicada').maybeSingle()
  if (error) throw new Error('membresía: no se pudo leer: ' + error.message)
  if (!data) return null
  const m = datosMembresia(data)
  return { perfil, m, d: await juntarDatosMembresia(s, m, perfil), ahora: Date.now() } // la hora del servidor, para el primer dibujo de la oferta
})

// la mini sección de la página de reservas: la que marcó "Mostrar en mi página de reservas", si está publicada
export async function miniMembresia(slug: string) {
  const perfil = await perfilMembresias(slug)
  if (!perfil) return null
  const { data, error } = await db().from('membresias').select('nombre, precio_mensual, precio_anual, venta, slug')
    .eq('user_id', perfil.user_id).eq('estado', 'publicada').eq('destacada', true).order('updated_at', { ascending: false }).limit(1).maybeSingle()
  if (error) throw new Error('membresía: no se pudo leer la mini sección: ' + error.message)
  if (!data?.slug) return null
  const m = datosMembresia(data)
  return { nombre: m.nombre, precio_mensual: m.precio_mensual, precio_anual: m.precio_anual, venta: m.venta, moneda: (perfil.moneda as string) || 'ARS', href: `/p/${encodeURIComponent(perfil.slug)}/membresia/${data.slug}` }
}
