// Mapa del sitio para Google: los artículos publicados que no están ocultos, de cuentas con Premium y página prendida.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: falta la tabla o se cae la base → queda la portada de Luma, nunca un error · más de
// 1000 artículos → se leen de a tandas, con tope de 20.000 · plan vencido, página apagada, borrador u oculto → no entra ·
// muchas visitas de robots → se arma como mucho una vez por hora · dirección con acentos → va codificada.
import type { MetadataRoute } from 'next'
import { db } from '@/lib/planLuma'
import { calcularAcceso } from '@/lib/acceso'

export const revalidate = 3600
const CASA = 'https://lumaapp.lat'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const r: MetadataRoute.Sitemap = [{ url: CASA }]
  try {
    const s = db()
    const filas: { user_id: string; slug: string; pub_actualizado_en: string | null }[] = []
    for (let i = 0; i < 20; i++) {
      const { data, error } = await s.from('articulos').select('user_id, slug, pub_actualizado_en').eq('estado', 'publicado').eq('acceso', 'libre').eq('oculto_google', false).is('borrada_en', null).not('slug', 'is', null).order('id').range(i * 1000, i * 1000 + 999)
      if (error) throw error
      filas.push(...(data || []) as typeof filas)
      if ((data || []).length < 1000) break
    }
    const ids = [...new Set(filas.map(f => f.user_id))]
    const direccion = new Map<string, string>()
    for (let i = 0; i < ids.length; i += 200) {
      const tanda = ids.slice(i, i + 200)
      const [{ data: perfiles }, { data: subs }] = await Promise.all([
        s.from('therapist_profiles').select('user_id, slug').in('user_id', tanda).eq('pagina_activa', true).not('slug', 'is', null),
        s.from('subscriptions').select('user_id, status, trial_ends_at, current_period_ends_at, plan, mp_subscription_id').in('user_id', tanda),
      ])
      const premium = new Set((subs || []).filter(x => calcularAcceso(x) === 'premium').map(x => x.user_id))
      for (const p of perfiles || []) if (p.slug && premium.has(p.user_id)) direccion.set(p.user_id, encodeURIComponent(p.slug))
    }
    for (const f of filas) {
      const d = direccion.get(f.user_id)
      if (d) r.push({ url: `${CASA}/p/${d}/blog/${f.slug}`, lastModified: f.pub_actualizado_en || undefined })
    }
  } catch (e) { console.error('sitemap:', e) }
  return r
}
