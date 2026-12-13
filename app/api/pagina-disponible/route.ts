import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { calcularAcceso, pareceDesactualizado } from '@/lib/acceso'

// ¿La página de reservas de esta terapeuta puede tomar reservas?
// No, si se le venció la prueba o el plan (no puede ver las reservas que le lleguen).
// Ante cualquier duda (sin datos, error, pago que quizás no se registró) responde que SÍ:
// nunca cortamos reservas por un error nuestro.
// También dice si puede VENDER cursos y descargables (`ventas`): solo con Premium. Ante la duda, también sí:
// el servidor lo vuelve a revisar al inscribir (la pantalla es solo para avisar antes).
// Y dice si Mercado Pago está LISTO (`mp`): prendido Y con el token conectado. Con el interruptor prendido pero sin token,
// las clientas veían Mercado Pago y el pago fallaba. Si no se puede saber (error), `mp` no viene y la página usa el interruptor.
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const si = NextResponse.json({ disponible: true, ventas: true }, { headers: { 'Cache-Control': 'no-store' } })
  try {
    const slug = (req.nextUrl.searchParams.get('slug') || '').trim()
    if (!slug) return si
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    const { data: perfil } = await supabase
      .from('therapist_profiles').select('user_id, mp_activo').eq('slug', slug).maybeSingle()
    if (!perfil?.user_id) return si
    const { data: cred, error: ec } = await supabase.from('mp_credenciales').select('user_id').eq('user_id', perfil.user_id).maybeSingle()
    const mp = ec ? {} : { mp: !!perfil.mp_activo && !!cred }
    const r = (b: { disponible: boolean; ventas: boolean }) => NextResponse.json({ ...b, ...mp }, { headers: { 'Cache-Control': 'no-store' } })
    const { data: sub } = await supabase
      .from('subscriptions').select('status, trial_ends_at, current_period_ends_at, plan, mp_subscription_id')
      .eq('user_id', perfil.user_id).maybeSingle()
    if (!sub) return r({ disponible: true, ventas: false })
    const nivel = calcularAcceso(sub)
    if (nivel === 'premium' || pareceDesactualizado(sub)) return r({ disponible: true, ventas: true })
    if (nivel === 'basico') return r({ disponible: true, ventas: false })
    return r({ disponible: false, ventas: false })
  } catch (e) {
    console.error('pagina-disponible:', e)
    return si
  }
}