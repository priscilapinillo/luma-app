import type { Metadata } from 'next'
import FormTestimonio from './FormTestimonio'

// Página pública para que las terapeutas dejen su testimonio sobre Luma. Priscila comparte el link (no aparece en Google).
export const metadata: Metadata = {
  title: 'Contame tu experiencia con Luma',
  description: 'Dejá tu testimonio sobre Luma. Lo leo antes de publicarlo.',
  robots: { index: false, follow: false },
}

export default function TestimonioPage() {
  return <FormTestimonio />
}
