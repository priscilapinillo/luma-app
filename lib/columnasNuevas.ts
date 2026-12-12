// Guardar aunque a la base le falte una columna nueva (el SQL lo corre Priscila y puede ir después del código).
// QUÉ HACE: mira el error de Supabase y devuelve QUÉ columna de las enviadas no existe; quien guarda la saca y reintenta.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: otro error (sin internet, permisos, dato repetido) → devuelve null y no reintenta ·
// faltan varias → se llama de nuevo y saca de a una · bucle infinito → cada vuelta borra una columna, así que termina ·
// el nombre aparece dentro de otro (bio / biografia) → compara la palabra entera · nunca saca las columnas que no son nuevas.
export const COLUMNAS_NUEVAS_PERFIL = ['template_modo', 'como_funciona', 'video_presentacion', 'fondo_estilo', 'logo_url', 'sobre_mi_medio', 'sobre_mi_fotos', 'orden_secciones']

export function columnaFaltante(error: { code?: string; message?: string; details?: string | null } | null | undefined, datos: Record<string, unknown>): string | null {
  if (!error) return null
  const texto = `${error.message || ''} ${error.details || ''}`
  // PGRST204: no está en el esquema · 42703: la columna no existe
  if (error.code !== 'PGRST204' && error.code !== '42703' && !/column/i.test(texto)) return null
  return COLUMNAS_NUEVAS_PERFIL.find(c => c in datos && new RegExp(`\\b${c}\\b`).test(texto)) || null
}
