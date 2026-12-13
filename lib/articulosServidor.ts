// Blog: lo que ven los lectores. Solo servidor (usa la clave de servicio: la tabla no se lee desde afuera).
// QUÉ HACE: busca a la terapeuta por su dirección, revisa que su página esté prendida y tenga Premium, y devuelve
// SOLO lo publicado (columnas pub_): el borrador nunca sale de acá.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: dirección rara o mal codificada → no encontrado · página apagada, plan vencido o
// Básico → no encontrado, y los artículos siguen guardados · cobro que quizás no se registró → se muestra igual (misma regla
// que la página) · en la papelera o borrador → no encontrado · artículo de la membresía (futuro) → todavía no se muestra ·
// falta la tabla o se cae la base → la sección no aparece; el artículo da error y no "no existe", así Google no lo borra ·
// muchos artículos → la lista no trae el texto y corta en 200.
import 'server-only'
import { cache } from 'react'
import { db } from '@/lib/planLuma'
import { calcularAcceso, pareceDesactualizado } from '@/lib/acceso'

export type TarjetaArticulo = { slug: string; titulo: string; resumen: string; inicio: string; portada: string | null; fecha: string | null; minutos: number }
const TARJETA = 'slug, pub_titulo, pub_resumen, pub_inicio, pub_portada, pub_minutos, publicado_en'
type FilaPublica = { slug: string | null; pub_titulo: string | null; pub_resumen: string | null; pub_inicio: string | null; pub_portada: string | null; pub_minutos: number | null; publicado_en: string | null }
const tarjeta = (f: FilaPublica): TarjetaArticulo => ({ slug: f.slug || '', titulo: f.pub_titulo || '', resumen: f.pub_resumen || '', inicio: f.pub_inicio || '', portada: f.pub_portada, fecha: f.publicado_en, minutos: f.pub_minutos || 1 })

export const autoraDe = cache(async (slugCrudo: string) => {
  let slug = ''
  try { slug = decodeURIComponent(slugCrudo).trim().slice(0, 100) } catch { return null }
  if (!slug) return null
  const s = db()
  const { data: p, error } = await s.from('therapist_profiles').select('user_id, slug, nombre_profesional, especialidad, avatar_url, template, template_modo, pagina_activa, secciones').eq('slug', slug).maybeSingle()
  if (error) throw new Error('blog: no se pudo leer el perfil: ' + error.message)
  if (!p?.user_id || !p.pagina_activa) return null
  const { data: sub, error: e2 } = await s.from('subscriptions').select('status, trial_ends_at, current_period_ends_at, plan, mp_subscription_id').eq('user_id', p.user_id).maybeSingle()
  if (e2) throw new Error('blog: no se pudo leer el plan: ' + e2.message)
  if (calcularAcceso(sub) !== 'premium' && !(sub?.plan === 'premium' && pareceDesactualizado(sub))) return null
  return p
})

export async function articulosPublicados(userId: string, limite = 200): Promise<{ articulos: TarjetaArticulo[]; total: number }> {
  const { data, error, count } = await db().from('articulos').select(TARJETA, { count: 'exact' })
    .eq('user_id', userId).eq('estado', 'publicado').eq('acceso', 'libre').is('borrada_en', null)
    .order('publicado_en', { ascending: false }).limit(limite)
  if (error) throw new Error('blog: no se pudo leer la lista: ' + error.message)
  return { articulos: (data || []).map(tarjeta), total: count || 0 }
}

export const articuloPublico = cache(async (slug: string, articulo: string) => {
  if (!/^[a-z0-9-]{1,80}$/.test(articulo)) return null
  const autora = await autoraDe(slug)
  if (!autora) return null
  const { data, error } = await db().from('articulos').select(`${TARJETA}, pub_html, pub_actualizado_en, oculto_google`)
    .eq('user_id', autora.user_id).eq('slug', articulo).eq('estado', 'publicado').eq('acceso', 'libre').is('borrada_en', null).maybeSingle()
  if (error) throw new Error('blog: no se pudo leer el artículo: ' + error.message)
  if (!data) return null
  return { autora, ...tarjeta(data), html: String(data.pub_html || ''), actualizado: data.pub_actualizado_en as string | null, oculto: !!data.oculto_google }
})
