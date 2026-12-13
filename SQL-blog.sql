-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- LUMA · Blog (idea 9, solo Premium) · 12/12/2026
-- Lo corre Priscila en Supabase (SQL Editor). Se puede correr más de una vez: no rompe ni duplica nada.
--
-- Qué hace:
--  · Una tabla con los artículos. "datos" es el borrador; las columnas "pub_" son la copia publicada.
--  · Solo la dueña ve y escribe su borrador, y solo con Premium o prueba. Si baja de plan, nada se borra.
--  · La copia publicada, el link y el estado SOLO los escribe el servidor de Luma, que antes limpia el texto.
--  · Nadie de afuera lee la tabla: los lectores reciben lo publicado a través del servidor.
--  · Mandar a la papelera despublica. "acceso" queda listo para la membresía (hoy siempre "libre").
-- ───────────────────────────────────────────────────────────────────────────────────────────────

-- 0) candado Premium (el mismo de siempre; se recrea por las dudas)
create or replace function public.luma_cuaderno_premium()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when s.status = 'trial' and s.trial_ends_at > now() then true
      when s.status = 'trial' and s.mp_subscription_id is not null
           and s.trial_ends_at + interval '3 days' > now() then s.plan = 'premium'
      when s.status = 'cancelled' and s.current_period_ends_at > now() then s.plan = 'premium'
      when s.status in ('active', 'past_due')
           and s.current_period_ends_at + interval '3 days' > now() then s.plan = 'premium'
      else false
    end
    from subscriptions s where s.user_id = auth.uid()
  ), false);
$$;
revoke all on function public.luma_cuaderno_premium() from public, anon;
grant execute on function public.luma_cuaderno_premium() to authenticated;

-- 1) la tabla
create table if not exists public.articulos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  datos jsonb not null default '{}'::jsonb,
  nombre text generated always as (coalesce(nullif(btrim(left(datos->>'titulo', 120)), ''), 'Sin título')) stored,
  version integer not null default 1,
  estado text not null default 'borrador' check (estado in ('borrador', 'publicado')),
  slug text check (slug ~ '^[a-z0-9-]{1,80}$'),
  acceso text not null default 'libre' check (acceso in ('libre', 'membresia')),
  oculto_google boolean not null default false,
  pub_titulo text, pub_resumen text, pub_inicio text, pub_portada text, pub_html text, pub_minutos integer, pub_version integer,
  publicado_en timestamptz, pub_actualizado_en timestamptz,
  borrada_en timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint articulos_slug_por_cuenta unique (user_id, slug)
);
alter table public.articulos add column if not exists pub_inicio text;
create index if not exists articulos_publicados on public.articulos (user_id, publicado_en desc) where estado = 'publicado';
alter table public.articulos enable row level security;

-- 2) permisos: la dueña toca solo el borrador, "ocultar de Google" y la papelera
revoke all on public.articulos from anon, authenticated;
grant select, delete on public.articulos to authenticated;
grant insert (datos) on public.articulos to authenticated;
grant update (datos, oculto_google, borrada_en) on public.articulos to authenticated;
grant all on public.articulos to service_role;

drop policy if exists "articulos: ver los propios" on public.articulos;
create policy "articulos: ver los propios" on public.articulos
  for select to authenticated using (auth.uid() = user_id and public.luma_cuaderno_premium());
drop policy if exists "articulos: crear los propios" on public.articulos;
create policy "articulos: crear los propios" on public.articulos
  for insert to authenticated with check (auth.uid() = user_id and public.luma_cuaderno_premium());
drop policy if exists "articulos: cambiar los propios" on public.articulos;
create policy "articulos: cambiar los propios" on public.articulos
  for update to authenticated using (auth.uid() = user_id and public.luma_cuaderno_premium())
  with check (auth.uid() = user_id and public.luma_cuaderno_premium());
drop policy if exists "articulos: borrar los de la papelera" on public.articulos;
create policy "articulos: borrar los de la papelera" on public.articulos
  for delete to authenticated using (auth.uid() = user_id and borrada_en is not null and public.luma_cuaderno_premium());

-- 3) reglas en cada guardado (las revisa la base aunque alguien se saltee la pantalla)
create or replace function public.luma_articulos_reglas()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then raise exception 'articulo_no_se_cambia_duena'; end if;
    -- solo cambiar el borrador o la papelera sube la versión: publicar no la mueve
    if new.datos is distinct from old.datos or new.borrada_en is distinct from old.borrada_en then
      new.version := old.version + 1; new.updated_at := now();
    else new.version := old.version; end if;
  else new.version := 1; end if;
  if jsonb_typeof(new.datos) is distinct from 'object' then raise exception 'articulo_datos_invalidos'; end if;
  if octet_length(new.datos::text) > 600000 then raise exception 'articulo_muy_grande'; end if;
  if new.borrada_en is not null then new.estado := 'borrador'; end if;
  return new;
end $$;
revoke all on function public.luma_articulos_reglas() from public, anon, authenticated;
drop trigger if exists luma_articulos_reglas on public.articulos;
create trigger luma_articulos_reglas before insert or update on public.articulos
  for each row execute function public.luma_articulos_reglas();

notify pgrst, 'reload schema';

-- 4) control: tiene que dar todo "true"
select
  to_regclass('public.articulos') is not null as tabla_creada,
  (select relrowsecurity from pg_class where oid = 'public.articulos'::regclass) as seguridad_activa,
  (select count(*) = 4 from pg_policies where tablename = 'articulos') as cuatro_politicas,
  not has_table_privilege('anon', 'public.articulos', 'select') as cerrada_para_afuera,
  not has_column_privilege('authenticated', 'public.articulos', 'pub_html', 'update') as publicado_protegido;
