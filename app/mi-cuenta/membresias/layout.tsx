import type { Metadata } from 'next'
// Contenido pago de las miembras: nunca en buscadores.
export const metadata: Metadata = { title: 'Mi membresía · Luma', robots: { index: false, follow: false } }
export default function Layout({ children }: { children: React.ReactNode }) { return children }
