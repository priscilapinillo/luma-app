// Junta todo lo que muestra la página de una membresía. La usan el servidor (página pública, con la clave de servicio) y
// el panel (vista previa, con la sesión de la terapeuta): así la vista previa es idéntica a lo publicado.
// QUÉ HACE: 1) cursos incluidos que siguen publicados (los borradores, archivados o descargables no se muestran);
// 2) cuántas clases tiene cada uno; 3) el próximo encuentro en vivo de esos cursos; 4) cuántos artículos son solo para
// miembras (si los incluyó); 5) arma DatosMembresiaPublica.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: sin cursos → lista vacía, la página igual se arma · un curso se despublicó → sale
// solo · curso sin clases → "0" no se muestra como chip · falla una consulta secundaria (clases, encuentro, artículos) → esa
// parte queda en cero/vacía y la página sale igual · falla la principal (cursos) → error, así no se publica algo a medias ·
// muchos cursos → una sola consulta por tabla, nada en bucle · el link de WhatsApp o el mail nunca salen de acá: solo "hay".
import type { SupabaseClient } from '@supabase/supabase-js'
import type { DatosMembresiaPublica } from '@/components/publica/MembresiaVista'
import type { Membresia } from '@/lib/membresia'

export type PerfilMembresia = { slug: string; nombre_profesional: string | null; especialidad: string | null; avatar_url: string | null; whatsapp?: string | null; moneda?: string | null }

export async function juntarDatosMembresia(s: SupabaseClient, m: Membresia, perfil: PerfilMembresia): Promise<DatosMembresiaPublica> {
  const { data: incl, error } = await s.from('membresia_cursos').select('course_id, agregado_en, courses(id, titulo, descripcion_corta, imagen_url, estado, tipo)').eq('membresia_id', m.id).order('agregado_en')
  if (error) throw new Error('membresía: no se pudieron leer los cursos: ' + error.message)
  type C = { id: string; titulo: string | null; descripcion_corta: string | null; imagen_url: string | null; estado: string | null; tipo: string | null }
  const cursos = (incl || []).map(x => (Array.isArray(x.courses) ? x.courses[0] : x.courses) as C | null)
    .filter((c): c is C => !!c && c.estado === 'publicado' && c.tipo !== 'descargable')
  const ids = cursos.map(c => c.id)

  const clases: Record<string, number> = {}
  let encuentro: DatosMembresiaPublica['encuentro'] = null
  let articulos = 0
  await Promise.all([
    (async () => {
      if (!ids.length) return
      const { data: mods } = await s.from('modules').select('id, course_id').in('course_id', ids)
      const deMod = Object.fromEntries((mods || []).map(x => [x.id as string, x.course_id as string]))
      const modIds = Object.keys(deMod)
      if (!modIds.length) return
      const { data: lecs } = await s.from('lessons').select('module_id').in('module_id', modIds)
      for (const l of lecs || []) { const c = deMod[l.module_id as string]; if (c) clases[c] = (clases[c] || 0) + 1 }
    })().catch(() => {}),
    (async () => {
      if (!ids.length) return
      const { data } = await s.from('course_live_sessions').select('titulo, fecha_hora').in('course_id', ids).gt('fecha_hora', new Date().toISOString()).order('fecha_hora').limit(1)
      if (data?.[0]?.fecha_hora) encuentro = { titulo: String(data[0].titulo || 'Encuentro en vivo'), fecha: String(data[0].fecha_hora) }
    })().catch(() => {}),
    (async () => {
      if (!m.incluye_escritos) return
      const { count } = await s.from('articulos').select('id', { count: 'exact', head: true }).eq('user_id', m.user_id).eq('estado', 'publicado').eq('acceso', 'membresia').is('borrada_en', null)
      articulos = count || 0
    })().catch(() => {}),
  ])

  return {
    nombre: m.nombre, descripcion: m.descripcion, precio_mensual: m.precio_mensual, precio_anual: m.precio_anual, venta: m.venta,
    cursos: cursos.map(c => ({ titulo: c.titulo || 'Curso', descripcion: c.descripcion_corta, imagen: c.imagen_url, clases: clases[c.id] || 0 })),
    articulos, encuentro, whatsapp: !!m.whatsapp_grupo, mail: !!m.mail_contacto, moneda: perfil.moneda || 'ARS',
    autora: { nombre: (perfil.nombre_profesional || '').trim() || 'Tu guía', foto: perfil.avatar_url, especialidad: perfil.especialidad, slug: perfil.slug, whatsapp: perfil.whatsapp },
  }
}
