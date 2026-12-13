-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- LUMA · Membresías · parte 2: página de ventas y mini sección · 13/12/2026
-- Lo corre Priscila en Supabase (SQL Editor) DESPUÉS de SQL-membresia.sql. Se puede correr más de una vez.
--
-- Qué hace:
--  · "venta": lo que se carga en la pestaña Página de ventas (fotos, título corto, gancho, beneficios, para quién es,
--    preguntas, oferta, texto del botón, reembolsos). La dueña lo cambia; el servidor lo limpia al mostrarlo.
--  · "destacada": la membresía que muestra la mini sección de la página de reservas. Una sola por cuenta.
-- ───────────────────────────────────────────────────────────────────────────────────────────────

alter table public.membresias add column if not exists venta jsonb not null default '{}'::jsonb;
alter table public.membresias add column if not exists destacada boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'membresias_venta_valida') then
    alter table public.membresias add constraint membresias_venta_valida
      check (jsonb_typeof(venta) = 'object' and octet_length(venta::text) <= 30000);
  end if;
end $$;
create unique index if not exists membresias_una_destacada on public.membresias (user_id) where destacada;

grant insert (venta, destacada) on public.membresias to authenticated;
grant update (venta, destacada) on public.membresias to authenticated;

notify pgrst, 'reload schema';

-- control: tiene que dar todo "true"
select
  exists (select 1 from information_schema.columns where table_name = 'membresias' and column_name = 'venta') as venta_creada,
  exists (select 1 from information_schema.columns where table_name = 'membresias' and column_name = 'destacada') as destacada_creada,
  to_regclass('public.membresias_una_destacada') is not null as una_sola_destacada,
  has_column_privilege('authenticated', 'public.membresias', 'venta', 'update') as se_puede_editar,
  not has_column_privilege('authenticated', 'public.membresias', 'estado', 'update') as publicar_sigue_en_servidor;
