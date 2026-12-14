// Mail "Tu curso está listo" a la alumna, con el link directo al aula. Solo servidor.
//
// QUÉ HACE, PASO A PASO
// 1. Lee la inscripción: tiene que estar activa y sin el mail mandado (mail_acceso_enviado_at vacío).
// 2. "Reserva" el envío marcando la fecha SOLO si seguía vacía: si dos caminos llegan a la vez (la vuelta de la alumna
//    y el aviso de Mercado Pago), uno solo gana y el mail sale una vez.
// 3. Busca el mail y el nombre de la alumna y el título del curso, y lo manda por Loops (plantilla LOOPS_CURSO_ACCESO_ID).
// 4. Si el envío falla, borra la marca para que el próximo intento (otra confirmación) lo pueda mandar.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// · doble confirmación o aviso repetido → la marca condicional + la clave de Loops (acceso:<inscripción>) frenan el duplicado
// · renovación de un curso mensual → ya tiene la marca: no se vuelve a mandar en cada mes
// · Loops sin llave, caído o lento (corte a 8 s) → no se manda y no rompe el pago: quien llama nunca espera este resultado
// · alumna sin mail o mail raro → no se manda
// · nombre vacío o larguísimo → primer nombre recortado a 40; si no hay, "hola"
// · título larguísimo → recortado a 120
// · acceso quitado o todavía sin pagar → no se manda (solo con estado activa)
// · la marca no se puede guardar (columna faltante) → no se manda, así nunca hay mails repetidos sin control
import { supabaseServicio } from '@/lib/mpReservas'
import { transaccionalLoops, loopsActivo } from '@/lib/loops'

const SITIO = 'https://lumaapp.lat'
// la plantilla que ya existe en Loops (variables: nombre, nombreCurso, linkAula); se puede cambiar por variable de entorno
const PLANTILLA = () => process.env.LOOPS_CURSO_ACCESO_ID || 'cmwh6v3c11ljo0jxtn59smb94'

export async function mandarMailAcceso(enrollmentId: string): Promise<{ ok: boolean; motivo?: string }> {
  if (!loopsActivo()) return { ok: false, motivo: 'loops_apagado' }
  const s = supabaseServicio()
  const { data: e } = await s.from('enrollments').select('id, estado, course_id, person_id, mail_acceso_enviado_at').eq('id', enrollmentId).maybeSingle()
  if (!e || e.estado !== 'activa') return { ok: false, motivo: 'sin_acceso' }
  if (e.mail_acceso_enviado_at) return { ok: true, motivo: 'ya_enviado' }

  const ahora = new Date().toISOString()
  const { data: reservado, error } = await s.from('enrollments').update({ mail_acceso_enviado_at: ahora })
    .eq('id', e.id).is('mail_acceso_enviado_at', null).select('id')
  if (error || !reservado?.length) return { ok: !error, motivo: error ? 'no_se_pudo_marcar' : 'ya_enviado' }

  const [{ data: p }, { data: c }] = await Promise.all([
    s.from('persons').select('email, nombre').eq('id', e.person_id).maybeSingle(),
    s.from('courses').select('titulo').eq('id', e.course_id).maybeSingle(),
  ])
  const email = String(p?.email || '').trim()
  const enviado = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && await transaccionalLoops(email, PLANTILLA(), {
    nombre: String(p?.nombre || '').trim().split(/\s+/)[0]?.slice(0, 40) || 'hola',
    nombreCurso: String(c?.titulo || 'tu curso').slice(0, 120),
    linkAula: `${SITIO}/mi-cuenta/cursos/${e.course_id}`,
  }, 'acceso:' + e.id)
  if (!enviado) {
    await s.from('enrollments').update({ mail_acceso_enviado_at: null }).eq('id', e.id).eq('mail_acceso_enviado_at', ahora)
    return { ok: false, motivo: 'no_enviado' }
  }
  return { ok: true }
}
