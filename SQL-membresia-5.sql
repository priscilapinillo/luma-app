-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- LUMA · Membresías (idea 10) · parte 4: novedades para las miembras · 13/12/2026
-- Lo corre Priscila en Supabase (SQL Editor), DESPUÉS de SQL-membresia-4.sql. Se puede correr más de una vez.
--
-- Qué hace:
--  1) Tabla de novedades: la terapeuta escribe, las miembras al día las leen en Mi cuenta (y les llega un aviso al celular
--     si lo activaron). Sin comentarios ni respuestas: es un tablero de solo lectura.
--  2) Nadie la lee ni la escribe desde el navegador: todo pasa por el servidor, que revisa que sea la dueña o una miembra
--     al día. Así una novedad nunca le llega a quien no pagó.
-- ───────────────────────────────────────────────────────────────────────────────────────────────

create table if not exists public.membresia_novedades (
  id uuid primary key default gen_random_uuid(),
  membresia_id uuid not null references public.membresias(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  texto text not null check (char_length(texto) between 1 and 2000),
  link text check (link is null or char_length(link) <= 500),
  avisadas integer not null default 0 check (avisadas >= 0),
  creada_at timestamptz not null default now()
);
create index if not exists membresia_novedades_lista on public.membresia_novedades (membresia_id, creada_at desc);

alter table public.membresia_novedades enable row level security;
revoke all on public.membresia_novedades from anon, authenticated;

notify pgrst, 'reload schema';

-- control: tiene que dar todo "true"
select
  to_regclass('public.membresia_novedades') is not null as tabla_novedades,
  (select relrowsecurity from pg_class where oid = 'public.membresia_novedades'::regclass) as protegida,
  not has_table_privilege('anon', 'public.membresia_novedades', 'select') as publico_no_lee,
  not has_table_privilege('authenticated', 'public.membresia_novedades', 'insert') as solo_servidor_escribe;
