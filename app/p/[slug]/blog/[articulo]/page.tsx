// Un artículo del blog, armado en el servidor para que se lea al instante y Google lo entienda.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: borrador, papelera, plan vencido o link viejo → 404 con explicación · oculto → noindex ·
// se cae la base → error del servidor y no 404 (Google no lo saca) · título con comillas o "</script>" → los datos para Google
// van escapados · sin portada → se comparte con la foto de ella · compartir desde otra dirección → siempre se comparte la oficial.
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ArticuloVista from '@/components/publica/ArticuloVista'
import CompartirLink from '@/components/CompartirLink'
import CompartirHistoria from '@/components/publica/CompartirHistoria'
import { resumenAuto, textoDe } from '@/lib/articulo'
import MarcoBlog from '@/components/publica/MarcoBlog'
import { articuloPublico } from '@/lib/articulosServidor'
import { temaPagina } from '@/lib/plantillas'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ slug: string; articulo: string }> }
const urlDe = (slug: string, articulo: string) => `https://lumaapp.lat/p/${encodeURIComponent(slug)}/blog/${articulo}`

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await params
  const a = await articuloPublico(p.slug, p.articulo).catch(() => null)
  if (!a) return { title: 'Artículo no disponible', robots: { index: false } }
  const url = urlDe(a.autora.slug, a.slug), nombre = (a.autora.nombre_profesional || '').trim()
  const imagen = a.portada || a.autora.avatar_url
  return {
    title: nombre ? `${a.titulo} · ${nombre}` : a.titulo, description: a.resumen, authors: nombre ? [{ name: nombre }] : undefined,
    alternates: { canonical: url }, robots: a.oculto ? { index: false, follow: false } : undefined,
    openGraph: { type: 'article', siteName: 'Luma', title: a.titulo, description: a.resumen, url, images: imagen ? [{ url: imagen, alt: a.titulo }] : [], publishedTime: a.fecha || undefined, modifiedTime: a.actualizado || undefined },
    twitter: { card: a.portada ? 'summary_large_image' : 'summary', title: a.titulo, description: a.resumen, images: imagen ? [imagen] : [] },
  }
}

export default async function PaginaArticulo({ params }: Props) {
  const p = await params
  const a = await articuloPublico(p.slug, p.articulo)
  if (!a) notFound()
  const { autora } = a
  const url = urlDe(autora.slug, a.slug), casa = `/p/${encodeURIComponent(autora.slug)}`
  const tema = temaPagina(autora.template, autora.template_modo)
  // la imagen para historias lleva la misma tarjeta que la página de reservas
  const historia = { titulo: a.titulo, inicio: resumenAuto(textoDe(a.html)), portada: a.portada, minutos: a.minutos, autora: autora.nombre_profesional || '', direccion: url.replace('https://', ''), tema }
  const ficha = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.titulo, description: a.resumen, image: a.portada || undefined, datePublished: a.fecha, dateModified: a.actualizado || a.fecha, author: { '@type': 'Person', name: autora.nombre_profesional, url: `https://lumaapp.lat${casa}` }, mainEntityOfPage: url }
  return (
    <MarcoBlog autora={autora}>
      {!a.oculto && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ficha).replace(/</g, '\\u003c') }}/>}
      <ArticuloVista titulo={a.titulo} portada={a.portada} html={a.html} autora={autora.nombre_profesional || ''} foto={autora.avatar_url} fecha={a.fecha} minutos={a.minutos} tema={tema}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 24 }}>
          <Link href={casa} className="mb-btn" style={{ flex: '1 1 190px' }}>Reservar sesión</Link>
          <CompartirLink url={url} titulo={a.titulo} className="mb-btn sec"/>
          <CompartirHistoria datos={historia} url={url} className="mb-btn sec"/>
        </div>
        <p style={{ margin: '18px 0 0', textAlign: 'center' }}><Link href={`${casa}/blog`} style={{ color: 'var(--cream)', fontWeight: 600, fontSize: 15, display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>Ver todos los artículos</Link></p>
      </ArticuloVista>
    </MarcoBlog>
  )
}
