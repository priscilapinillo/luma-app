// Pago de la membresía: /p/<slug>/membresia/<membresia>/checkout?plan=mensual|anual (y ?volver=1 al volver de Mercado Pago).
// El servidor arma los datos (precio de hoy, oferta, plantilla); el cobro y el acceso los decide /api/membresias/*.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: membresía despublicada, plan vencido o link viejo → 404 · plan raro en la dirección →
// mensual · no se indexa en Google (es un paso de pago) · se cae la base → error del servidor, no "no existe".
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import CheckoutMembresia from '@/components/publica/CheckoutMembresia'
import { membresiaPublica } from '@/lib/membresiasServidor'
import { temaPagina } from '@/lib/plantillas'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Unirme a la membresía', robots: { index: false, follow: false } }
type Props = { params: Promise<{ slug: string; membresia: string }>; searchParams: Promise<{ plan?: string; volver?: string }> }

export default async function CheckoutMembresiaPagina({ params, searchParams }: Props) {
  const [p, q] = await Promise.all([params, searchParams])
  const r = await membresiaPublica(p.slug, p.membresia)
  if (!r) notFound()
  const tema = temaPagina(r.perfil.template, r.perfil.template_modo, r.perfil.fondo_estilo)
  return (
    <CheckoutMembresia
      membresiaId={r.m.id}
      nombre={r.m.venta.titulo || r.m.nombre}
      precios={{ precio_mensual: r.m.precio_mensual, precio_anual: r.m.precio_anual }}
      oferta={r.m.venta.oferta}
      reembolsos={r.m.venta.reembolsos}
      moneda={(r.perfil.moneda as string) || 'ARS'}
      autora={(r.perfil.nombre_profesional as string) || ''}
      volverA={`/p/${encodeURIComponent(r.perfil.slug)}/membresia/${r.m.slug}`}
      planInicial={q.plan === 'anual' && r.m.precio_anual ? 'anual' : 'mensual'}
      volvioDeMP={q.volver === '1'}
      ahoraServidor={r.ahora}
      tema={tema}
    />
  )
}
