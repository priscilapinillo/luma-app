-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- LUMA · Membresías (idea 10) · parte 1: la membresía y sus cursos · 13/12/2026
-- Lo corre Priscila en Supabase (SQL Editor). Se puede correr más de una vez: no rompe ni duplica nada.
-- Todavía NO cobra nada: eso es la parte 3 (otro SQL).
--
-- Qué hace:
--  · "membresias": nombre, descripción, precios mensual y anual, si incluye los artículos, grupo de WhatsApp y mail.
--  · "membresia_cursos": qué cursos incluye cada una (solo cursos de la misma terapeuta).
--  · En las inscripciones, "origen_membresia": de qué membresía vino (vacío = compra suelta). Así, al cancelar,
--    solo vencen las que vinieron de la membresía y nunca un curso que se pagó aparte.
--  · Solo la dueña ve y cambia lo suyo, y solo con Premium o prueba. Publicar lo hace SOLO el servidor de Luma.
--  · Nadie de afuera lee estas tablas: la página pública recibe los datos a través del servidor.
-- ───────────────────────────────────────────────────────────────────────────────────────────────

-- 1) membresías
create table if not exists public.membresias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null default '' check (char_length(nombre) <= 60),
  descripcion text not null default '' check (char_length(descripcion) <= 1500),
  precio_mensual numeric(14,2) not null default 0 check (precio_mensual >= 0 and precio_mensual <= 100000000),
  precio_anual numeric(14,2) check (precio_anual is null or (precio_anual > 0 and precio_anual <= 100000000)),
  incluye_escritos boolean not null default false,
  whatsapp_grupo text not null default '' check (char_length(whatsapp_grupo) <= 200),
  mail_contacto text not null default '' check (char_length(mail_contacto) <= 120),
  estado text not null default 'borrador' check (estado in ('borrador', 'publicada')),
  slug text check (slug ~ '^[a-z0-9-]{1,80}$'),
  publicada_en timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint membresias_slug_por_cuenta unique (user_id, slug)
);
create index if not exists membresias_de on public.membresias (user_id, created_at desc);
alter table public.membresias enable row level security;

-- 2) cursos incluidos
create table if not exists public.membresia_cursos (
  membresia_id uuid not null references public.membresias(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  agregado_en timestamptz not null default now(),
  primary key (membresia_id, course_id)
);
create index if not exists membresia_cursos_curso on public.membresia_cursos (course_id);
alter table public.membresia_cursos enable row level security;

-- 3) origen de cada inscripción (vacío = compra suelta)
alter table public.enrollments add column if not exists origen_membresia uuid references public.membresias(id) on delete set null;
create index if not exists enrollments_origen_membresia on public.enrollments (origen_membresia) where origen_membresia is not null;

-- 4) permisos: la dueña cambia los datos; estado, dirección y fecha de publicación solo el servidor
revoke all on public.membresias from anon, authenticated;
grant select, delete on public.membresias to authenticated;
grant insert (nombre, descripcion, precio_mensual, precio_anual, incluye_escritos, whatsapp_grupo, mail_contacto) on public.membresias to authenticated;
grant update (nombre, descripcion, precio_mensual, precio_anual, incluye_escritos, whatsapp_grupo, mail_contacto) on public.membresias to authenticated;
grant all on public.membresias to service_role;

revoke all on public.membresia_cursos from anon, authenticated;
grant select, delete on public.membresia_cursos to authenticated;
grant insert (membresia_id, course_id) on public.membresia_cursos to authenticated;
grant all on public.membresia_cursos to service_role;

drop policy if exists "membresias: ver las propias" on public.membresias;
create policy "membresias: ver las propias" on public.membresias
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "membresias: crear" on public.membresias;
create policy "membresias: crear" on public.membresias
  for insert to authenticated with check (auth.uid() = user_id and public.luma_cuaderno_premium());
drop policy if exists "membresias: cambiar" on public.membresias;
create policy "membresias: cambiar" on public.membresias
  for update to authenticated using (auth.uid() = user_id and public.luma_cuaderno_premium())
  with check (auth.uid() = user_id and public.luma_cuaderno_premium());
-- borrar: solo si está en borrador (una publicada se despublica primero, desde el servidor)
drop policy if exists "membresias: borrar borradores" on public.membresias;
create policy "membresias: borrar borradores" on public.membresias
  for delete to authenticated using (auth.uid() = user_id and estado = 'borrador');

drop policy if exists "membresia_cursos: ver" on public.membresia_cursos;
create policy "membresia_cursos: ver" on public.membresia_cursos
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "membresia_cursos: agregar" on public.membresia_cursos;
create policy "membresia_cursos: agregar" on public.membresia_cursos
  for insert to authenticated with check (
    auth.uid() = user_id and public.luma_cuaderno_premium()
    and exists (select 1 from public.membresias m where m.id = membresia_id and m.user_id = auth.uid())
    and exists (select 1 from public.courses c where c.id = course_id and c.user_id = auth.uid())
  );
drop policy if exists "membresia_cursos: quitar" on public.membresia_cursos;
create policy "membresia_cursos: quitar" on public.membresia_cursos
  for delete to authenticated using (auth.uid() = user_id and public.luma_cuaderno_premium());

-- 5) fecha de cambio y "la que guardó último gana sin pisar a otra" (el panel compara updated_at)
create or replace function public.luma_membresias_reglas()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id then raise exception 'membresia_no_se_cambia_duena'; end if;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.luma_membresias_reglas() from public, anon, authenticated;
drop trigger if exists luma_membresias_reglas on public.membresias;
create trigger luma_membresias_reglas before insert or update on public.membresias
  for each row execute function public.luma_membresias_reglas();

notify pgrst, 'reload schema';

-- 6) control: tiene que dar todo "true"
select
  to_regclass('public.membresias') is not null as membresias_creada,
  to_regclass('public.membresia_cursos') is not null as cursos_creada,
  (select relrowsecurity from pg_class where oid = 'public.membresias'::regclass) as seguridad_activa,
  not has_table_privilege('anon', 'public.membresias', 'select') as cerrada_para_afuera,
  not has_column_privilege('authenticated', 'public.membresias', 'estado', 'update') as publicar_solo_servidor,
  exists (select 1 from information_schema.columns where table_name = 'enrollments' and column_name = 'origen_membresia') as origen_en_inscripciones;
