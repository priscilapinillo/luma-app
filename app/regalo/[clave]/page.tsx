// Página pública de un regalo: /regalo/<clave>. La arma el servidor (los datos no se exponen al navegador
// más allá de lo que se muestra) y la dibuja RegaloVista con la plantilla de la terapeuta.
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { leerRegalo } from '@/lib/regalosServidor'
import RegaloVista from '@/components/regalo/RegaloVista'

export const dynamic = 'force-dynamic' // el estado (usado, vencido) cambia: nunca se guarda una copia vieja

type Props = { params: Promise<{ clave: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { clave } = await params
  const r = await leerRegalo(clave)
  if (!r) return { title: 'Regalo', robots: { index: false, follow: false } }
  const titulo = r.para ? `Un regalo para ${r.para}` : r.titulo
  const descripcion = `${r.de ? `De ${r.de}` : 'Un regalo'}${r.terapeuta.nombre ? ` · ${r.terapeuta.nombre}` : ''}. Abrilo para ver tu cartita.`
  return {
    title: titulo,
    description: descripcion,
    robots: { index: false, follow: false }, // es personal: nunca en buscadores
    openGraph: { siteName: 'Luma', title: titulo, description: descripcion, images: r.terapeuta.foto ? [{ url: r.terapeuta.foto }] : [] },
    twitter: { card: 'summary', title: titulo, description: descripcion },
  }
}

export default async function PaginaRegalo({ params }: Props) {
  const { clave } = await params
  const r = await leerRegalo(clave)
  if (!r) notFound()
  return <RegaloVista r={r} />
}
