// Pago de la membresía: /p/<slug>/membresia/<membresia>/checkout?plan=mensual|anual
// Es EL MISMO checkout de los cursos (mismo diseño, mismos métodos: Mercado Pago automático, transferencia, dólares y WhatsApp,
// mismos textos). Ese checkout reconoce la dirección de membresía y carga la membresía en vez de un curso.
// El cobro y el acceso los decide el servidor (/api/membresias/*). No se indexa en Google (es un paso de pago).
import type { Metadata } from 'next'
import CheckoutCursoPage from '@/app/p/[slug]/cursos/[slugCurso]/checkout/page'

export const metadata: Metadata = { title: 'Unirme a la membresía', robots: { index: false, follow: false } }

export default function CheckoutMembresiaPagina() {
  return <CheckoutCursoPage/>
}
