-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- LUMA · URGENTE · Cerrar la vista pública de clases (lessons_publicas) · 13/12/2026
-- Lo corre Priscila en Supabase (SQL Editor). Se puede correr más de una vez. No borra ni cambia datos.
--
-- El problema: la vista "lessons_publicas" (la que usa la página de venta de cada curso para mostrar el programa)
-- tenía permiso de ESCRIBIR para cualquiera, incluso sin cuenta. Como la vista corre con permisos de administrador,
-- saltaba las reglas de seguridad: alguien con la llave pública de la página podía cambiar o borrar clases de
-- TODOS los cursos, o marcarlas como "vista gratis" y así ver los links de cursos pagos.
--
-- El arreglo: se le quita el permiso de escribir a todo el mundo (la app solo la lee) y se deja leer igual que antes.
-- ───────────────────────────────────────────────────────────────────────────────────────────────

revoke insert, update, delete, truncate, references, trigger on public.lessons_publicas from anon, authenticated;
grant select on public.lessons_publicas to anon, authenticated;

-- control: tiene que dar todo "true"
select
  not has_table_privilege('anon', 'public.lessons_publicas', 'UPDATE') as sin_cambiar_desde_afuera,
  not has_table_privilege('anon', 'public.lessons_publicas', 'DELETE') as sin_borrar_desde_afuera,
  not has_table_privilege('authenticated', 'public.lessons_publicas', 'UPDATE') as sin_cambiar_con_cuenta,
  not has_table_privilege('authenticated', 'public.lessons_publicas', 'DELETE') as sin_borrar_con_cuenta,
  has_table_privilege('anon', 'public.lessons_publicas', 'SELECT') as se_sigue_leyendo;

-- para revisar si alguien lo usó: clases marcadas como "vista gratis", por curso. Si ves cursos con muchas clases
-- gratis que vos no marcaste, avisame.
select c.titulo as curso, count(*) filter (where l.es_preview) as clases_gratis, count(*) as clases
from public.lessons l join public.modules m on m.id = l.module_id join public.courses c on c.id = m.course_id
group by c.titulo order by clases_gratis desc;
