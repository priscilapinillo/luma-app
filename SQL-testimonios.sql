-- Testimonios de terapeutas para la landing (16/12). Lo corre Priscila en Supabase. Se puede correr más de una vez.
--
-- QUÉ CREA
-- 1. Tabla luma_testimonios: los que mandan las terapeutas desde /testimonio (tipo 'texto') y las capturas de chats
--    que sube Priscila desde Admin › Novedades › Testimonios (tipo 'imagen').
--    Nadie la lee ni la escribe desde el navegador (RLS sin políticas): solo el servidor con la service role.
-- 2. Función luma_enviar_testimonio(texto, nombre, huella): la usa el servidor. Valida largos, frena el spam
--    (3 por persona en 24 h, 30 por hora en total) y si llega el mismo texto de la misma persona dentro de la hora,
--    devuelve el que ya estaba (no duplica, ni con dos pestañas a la vez: se ordena con un candado por persona).
-- 3. Función luma_testimonios_publicos(): los aprobados, en orden, hasta 24. La puede llamar cualquiera.
-- 4. Balde público 'testimonios-capturas' (imágenes de hasta 2 MB) para las capturas de chats.
--
-- La "huella" es un SHA-256 de la IP + una sal secreta (TESTIMONIOS_SAL): nunca se guarda la IP.

create table if not exists public.luma_testimonios (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'texto',
  texto text,
  nombre text,
  imagen_url text,
  estado text not null default 'pendiente',
  orden integer not null default 0,
  huella text,
  created_at timestamptz not null default now(),
  revisado_at timestamptz
);

do $$ begin
  alter table public.luma_testimonios add constraint luma_testimonios_tipo check (tipo in ('texto', 'imagen'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.luma_testimonios add constraint luma_testimonios_estado check (estado in ('pendiente', 'aprobado', 'oculto'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.luma_testimonios add constraint luma_testimonios_nombre check (nombre is null or char_length(nombre) between 1 and 60);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.luma_testimonios add constraint luma_testimonios_contenido check (
    (tipo = 'texto' and char_length(texto) between 10 and 1200 and char_length(huella) between 16 and 128)
    or (tipo = 'imagen' and imagen_url ~ '^https://' and (texto is null or char_length(texto) <= 1200))
  );
exception when duplicate_object then null; end $$;

create index if not exists luma_testimonios_publicos_idx on public.luma_testimonios (estado, orden, created_at desc);
create index if not exists luma_testimonios_huella_idx on public.luma_testimonios (huella, created_at desc);

alter table public.luma_testimonios enable row level security;
revoke all on public.luma_testimonios from anon, authenticated;

-- enviar (solo el servidor)
create or replace function public.luma_enviar_testimonio(p_texto text, p_nombre text, p_huella text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  t text := btrim(coalesce(p_texto, ''));
  n text := nullif(btrim(coalesce(p_nombre, '')), '');
  ya uuid;
begin
  if char_length(t) < 10 then raise exception 'testimonio_corto'; end if;
  if char_length(t) > 1200 then raise exception 'testimonio_largo'; end if;
  if n is not null and char_length(n) > 60 then raise exception 'nombre_largo'; end if;
  if p_huella is null or char_length(p_huella) < 16 or char_length(p_huella) > 128 then raise exception 'sin_huella'; end if;

  -- dos envíos de la misma persona a la vez se atienden de a uno (así el "no duplicar" no falla)
  perform pg_advisory_xact_lock(hashtext('luma_testimonio:' || p_huella));

  select id into ya from luma_testimonios
   where huella = p_huella and texto = t and created_at > now() - interval '1 hour'
   order by created_at desc limit 1;
  if ya is not null then return ya; end if;

  if (select count(*) from luma_testimonios where huella = p_huella and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'demasiados_testimonios';
  end if;
  if (select count(*) from luma_testimonios where tipo = 'texto' and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'demasiados_en_general';
  end if;

  insert into luma_testimonios (tipo, texto, nombre, huella) values ('texto', t, n, p_huella) returning id into ya;
  return ya;
end $$;

revoke all on function public.luma_enviar_testimonio(text, text, text) from public, anon, authenticated;
grant execute on function public.luma_enviar_testimonio(text, text, text) to service_role;

-- leer los aprobados (cualquiera, sin sesión). Nunca devuelve la huella.
-- Si la función ya existía con otras columnas, se borra antes (cambiar lo que devuelve no se puede con "replace").
drop function if exists public.luma_testimonios_publicos();
create function public.luma_testimonios_publicos()
returns table (id uuid, tipo text, texto text, nombre text, imagen_url text, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select id, tipo, texto, nombre, imagen_url, created_at
    from luma_testimonios
   where estado = 'aprobado'
   order by orden asc, created_at desc
   limit 24
$$;

revoke all on function public.luma_testimonios_publicos() from public;
grant execute on function public.luma_testimonios_publicos() to anon, authenticated, service_role;

-- balde para las capturas de chats (público para leer; solo el servidor sube y borra)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('testimonios-capturas', 'testimonios-capturas', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Para revisar: tiene que dar 1 tabla, 2 funciones y 1 balde
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'luma_testimonios') as tabla,
  (select count(*) from pg_proc where proname in ('luma_enviar_testimonio', 'luma_testimonios_publicos')) as funciones,
  (select count(*) from storage.buckets where id = 'testimonios-capturas') as balde;
