// Lee un regalo para su página pública (/regalo/[clave]). SOLO SERVIDOR: usa la llave de servicio, porque la tabla
// "regalos" no tiene permiso de lectura para el público. Devuelve únicamente lo que se puede mostrar.
//
// QUÉ HACE: 1) valida la clave del link; 2) lee regalo, terapeuta, servicio, cupón y usos; 3) calcula el estado
// (hora de Argentina); 4) el código del cupón solo sale si el regalo se puede usar.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: clave inventada o con caracteres raros → null (404) sin tocar la base ·
// tabla todavía sin crear (SQL sin correr) → null · servicio borrado o apagado → el regalo se ve igual pero sin abrir
// ese servicio (va a la página general) · página de la terapeuta apagada → no se ofrece reservar, sí WhatsApp ·
// terapeuta sin WhatsApp → sin ese botón · datos null → textos por defecto (lib/regalos).
import { db } from '@/lib/planLuma'
import { estadoRegalo, limpiarTextos, queRegala, waNumero, type EstadoRegalo, type TipoRegalo } from '@/lib/regalos'

export type VistaRegalo = {
  clave: string
  titulo: string; de: string; para: string; mensaje: string; cartas: string[]
  tipo: TipoRegalo; porcentaje: number; que: string
  servicio: { id: string | null; nombre: string; duracion: number | null } | null
  codigo: string | null          // null si ya no se puede usar
  vence: string | null
  estado: EstadoRegalo
  reservable: boolean            // la página de reservas está prendida
  terapeuta: { nombre: string; especialidad: string; foto: string; slug: string; whatsapp: string; template: string | null; modo: string | null; estilo: string | null }
}

export const CLAVE_VALIDA = /^[a-f0-9]{16}$/

export async function leerRegalo(clave: string): Promise<VistaRegalo | null> {
  if (!CLAVE_VALIDA.test(clave)) return null
  try {
    const s = db()
    const { data: r, error } = await s.from('regalos').select('*').eq('clave', clave).maybeSingle()
    if (error || !r) return null
    const [{ data: p }, sv, { data: c }, { data: usos }] = await Promise.all([
      s.from('therapist_profiles').select('nombre_profesional, especialidad, avatar_url, template, template_modo, fondo_estilo, slug, whatsapp, pagina_activa').eq('user_id', r.terapeuta_id).maybeSingle(),
      r.servicio_id ? s.from('services').select('id, nombre, duracion_estimada, activo').eq('id', r.servicio_id).maybeSingle() : Promise.resolve({ data: null }),
      s.from('cupones').select('codigo, activo, archivado').eq('id', r.cupon_id).maybeSingle(),
      s.from('cupon_usos').select('estado, expira_at').eq('cupon_id', r.cupon_id).neq('estado', 'liberado'),
    ])
    if (!p) return null
    const servicio = (sv as any)?.data as { id: string; nombre: string; duracion_estimada: number; activo: boolean } | null
    const textos = limpiarTextos({ de: r.de_nombre, para: r.para_nombre, titulo: r.titulo, mensaje: r.mensaje, cartas: r.cartas })
    const estado = estadoRegalo({ archivado: r.archivado || !!c?.archivado, vence_el: r.vence_el, cupon_activo: c ? !!c.activo : false }, usos || [])
    const tipo: TipoRegalo = r.tipo === 'servicio' ? 'servicio' : 'porcentaje'
    return {
      clave,
      ...textos,
      tipo,
      porcentaje: Number(r.porcentaje) || 0,
      que: queRegala(tipo, r.porcentaje, servicio?.nombre),
      servicio: tipo === 'servicio' ? { id: servicio?.activo ? servicio.id : null, nombre: servicio?.nombre || '', duracion: servicio?.duracion_estimada || null } : null,
      codigo: (estado === 'disponible' || estado === 'reservado') && c?.codigo ? String(c.codigo) : null,
      vence: r.vence_el ? String(r.vence_el).slice(0, 10) : null,
      estado,
      reservable: !!p.pagina_activa && !!p.slug,
      terapeuta: {
        nombre: String(p.nombre_profesional || '').trim(),
        especialidad: String(p.especialidad || '').trim(),
        foto: String(p.avatar_url || ''),
        slug: String(p.slug || ''),
        whatsapp: waNumero(p.whatsapp),
        template: p.template || null, modo: p.template_modo || null, estilo: p.fondo_estilo || null,
      },
    }
  } catch (e) {
    console.error('leerRegalo:', e)
    return null
  }
}
