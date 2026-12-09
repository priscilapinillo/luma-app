import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { faseAhora } from '@/lib/capsulaServidor'
import Capsula from '@/components/capsula/Capsula'

// /capsula · cápsula del tiempo. La decide el SERVIDOR en cada visita (nunca queda armada de antemano):
// antes del 1/01/2027 responde 404, como si no existiera, y el código de la pantalla ni se manda al navegador.
// Va fuera del panel con menú a propósito: se puede escribir y abrir aunque el plan esté vencido o de baja.
export const dynamic = 'force-dynamic'

export default async function PaginaCapsula() {
  await connection()
  if (faseAhora() === 'antes') notFound()
  return <Capsula />
}
