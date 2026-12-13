// "Ver más": la lista completa de artículos de una terapeuta, del más nuevo al más viejo.
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import MarcoBlog from '@/components/publica/MarcoBlog'
import TarjetasBlog from '@/components/publica/TarjetasBlog'
import { temaPagina } from '@/lib/plantillas'
import { articulosPublicados, autoraDe } from '@/lib/articulosServidor'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const autora = await autoraDe((await params).slug).catch(() => null)
  if (!autora) return { title: 'Blog', robots: { index: false } }
  const nombre = (autora.nombre_profesional || '').trim() || 'Blog'
  const url = `https://lumaapp.lat/p/${encodeURIComponent(autora.slug)}/blog`
  const datos = { title: `Blog de ${nombre}`, description: `Artículos de ${nombre}${autora.especialidad ? ` sobre ${autora.especialidad}` : ''}.`.slice(0, 160) }
  return { ...datos, alternates: { canonical: url }, openGraph: { ...datos, siteName: 'Luma', type: 'website', url, images: autora.avatar_url ? [autora.avatar_url] : [] } }
}

export default async function PaginaBlog({ params }: Props) {
  const autora = await autoraDe((await params).slug)
  if (!autora) notFound()
  const { articulos } = await articulosPublicados(autora.user_id)
  const casa = `/p/${encodeURIComponent(autora.slug)}`
  return (
    <MarcoBlog autora={autora}>
      <div style={{ maxWidth: 1080, margin: '0 auto', padding: '34px 18px 60px', textAlign: 'center' }}>
        <h1 style={{ font: '700 clamp(34px,8vw,50px)/1.1 var(--font-title)', color: 'var(--cream)', margin: '0 0 24px' }}>Blog</h1>
        {articulos.length ? <TarjetasBlog articulos={articulos} base={`${casa}/blog`} tema={temaPagina(autora.template, autora.template_modo)} nivel="h2"/> : (
          <><p style={{ fontSize: 16, lineHeight: 1.6, margin: '0 0 20px' }}>Todavía no hay artículos publicados.</p><Link href={casa} className="mb-btn">Ver su página</Link></>
        )}
      </div>
    </MarcoBlog>
  )
}
