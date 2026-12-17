-- Certificados con la plantilla de la terapeuta (16/12/2026).
-- Suma a verificar_certificado el modo (claro/oscuro) y la estampa de la página de la terapeuta,
-- así el certificado se ve con los mismos colores (y el fondo aura si lo usa).
-- Se puede correr más de una vez. Mientras no se corra, el certificado se ve en oscuro, como antes.
-- Postgres no deja cambiar las columnas que devuelve una función con CREATE OR REPLACE: por eso primero se borra.

begin;

drop function if exists public.verificar_certificado(text);

create function public.verificar_certificado(p_codigo text)
returns table(
  codigo_unico text, fecha_emision timestamptz, curso_titulo text, alumna_nombre text,
  terapeuta_nombre text, template text, template_modo text, fondo_estilo text
)
language sql
stable security definer
set search_path to 'public'
as $$
  select
    c.codigo_unico::text,
    c.fecha_emision::timestamptz,
    co.titulo::text,
    trim(coalesce(p.nombre, '') || ' ' || coalesce(p.apellido, ''))::text,
    tp.nombre_profesional::text,
    tp.template::text,
    tp.template_modo::text,
    tp.fondo_estilo::text
  from certificates c
  left join courses co on co.id = c.course_id
  left join persons p on p.id = c.person_id
  left join therapist_profiles tp on tp.user_id = c.terapeuta_id
  where c.codigo_unico = upper(trim(p_codigo))
  limit 1;
$$;

-- mismos permisos que tenía (la verificación es pública: cualquiera con el código puede verlo)
grant execute on function public.verificar_certificado(text) to anon, authenticated, service_role;

commit;
