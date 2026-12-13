// Página pública de una membresía: /p/<slug>/membresia/<membresia>. Se arma en el servidor (rápida y para Google).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: borrador, despublicada, plan vencido o link viejo → 404 con explicación · se cae la
// base → error del servidor, no 404 · sin fotos → se comparte con la foto de ella · la hora de la oferta → el servidor manda
// su hora para el primer dibujo y después sigue el reloj del celular.
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import MembresiaVista from '@/components/publica/MembresiaVista'
import { membresiaPublica } from '@/lib/membresiasServidor'
import { temaPagina } from '@/lib/plantillas'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ slug: string; membresia: string }> }
const urlDe = (slug: string, m: string) => `https://lumaapp.lat/p/${encodeURIComponent(slug)}/membresia/${m}`

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await params
  const r = await membresiaPublica(p.slug, p.membresia).catch(() => null)
  if (!r) return { title: 'Membresía no disponible', robots: { index: false } }
  const titulo = r.m.venta.titulo || r.m.nombre, nombre = (r.perfil.nombre_profesional || '').trim()
  const imagen = r.m.venta.fotos[0] || r.perfil.avatar_url
  const url = urlDe(r.perfil.slug, r.m.slug || p.membresia)
  return {
    title: nombre ? `${titulo} · ${nombre}` : titulo, description: r.m.venta.gancho || undefined, alternates: { canonical: url },
    openGraph: { type: 'website', url, title: titulo, description: r.m.venta.gancho || undefined, images: imagen ? [imagen] : [] },
    twitter: { card: imagen ? 'summary_large_image' : 'summary', title: titulo, description: r.m.venta.gancho || undefined, images: imagen ? [imagen] : [] },
  }
}

export default async function PaginaMembresia({ params }: Props) {
  const p = await params
  const r = await membresiaPublica(p.slug, p.membresia)
  if (!r) notFound()
  const tema = temaPagina(r.perfil.template, r.perfil.template_modo, r.perfil.fondo_estilo)
  const base = `/p/${encodeURIComponent(r.perfil.slug)}/membresia/${r.m.slug}`
  return <MembresiaVista d={r.d} tema={tema} hrefUnirme={`${base}/checkout`} ahoraServidor={r.ahora}/>
}
