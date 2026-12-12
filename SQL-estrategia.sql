-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- LUMA · Cuaderno de estrategia de contenido (Altar, solo Premium) · 12/12/2026
-- Lo corre Priscila en Supabase (SQL Editor). Se puede correr más de una vez: no rompe ni duplica nada.
-- Necesita la función public.luma_cuaderno_premium() del SQL de diciembre (si no está, el paso 0 la crea igual).
--
-- Qué hace:
--  · Una tabla con UNA estrategia por cuenta (no se pueden crear dos).
--  · Solo la dueña la ve y la cambia, y solo con Premium o prueba activa. Si baja de plan, queda guardada.
--  · "anterior" guarda la versión de antes de editar (la pantalla la llena al confirmar "Editar mi estrategia").
--  · Cada guardado sube la versión (así dos dispositivos no se pisan) y tiene un tope de tamaño.
-- Los pilares, las ideas del mapa y los ganchos NO van acá: viven en Contenido (tabla pizarras), como hoy.
-- ───────────────────────────────────────────────────────────────────────────────────────────────

-- 0) candado Premium (igual al del SQL de diciembre; se recrea por si todavía no se corrió)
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
create table if not exists public.luma_estrategia (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null default 'Mi estrategia' check (char_length(nombre) between 1 and 120),
  datos jsonb not null default '{}'::jsonb,
  anterior jsonb,
  anterior_en timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint luma_estrategia_una_por_cuenta unique (user_id)
);
alter table public.luma_estrategia enable row level security;

drop policy if exists "estrategia: ver la propia" on public.luma_estrategia;
create policy "estrategia: ver la propia" on public.luma_estrategia
  for select to authenticated using (auth.uid() = user_id and public.luma_cuaderno_premium());
drop policy if exists "estrategia: crear la propia" on public.luma_estrategia;
create policy "estrategia: crear la propia" on public.luma_estrategia
  for insert to authenticated with check (auth.uid() = user_id and public.luma_cuaderno_premium());
drop policy if exists "estrategia: cambiar la propia" on public.luma_estrategia;
create policy "estrategia: cambiar la propia" on public.luma_estrategia
  for update to authenticated using (auth.uid() = user_id and public.luma_cuaderno_premium())
  with check (auth.uid() = user_id and public.luma_cuaderno_premium());
-- sin política de borrado: la estrategia no se borra desde la app
revoke all on public.luma_estrategia from anon;

-- 2) reglas en cada guardado (las revisa la base aunque alguien se saltee la pantalla)
create or replace function public.luma_estrategia_reglas()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
  else
    if new.user_id is distinct from old.user_id then raise exception 'estrategia_no_se_cambia_duena'; end if;
    new.version := old.version + 1;
  end if;
  if jsonb_typeof(new.datos) is distinct from 'object' then raise exception 'estrategia_datos_invalidos'; end if;
  if pg_column_size(new.datos) > 120000 then raise exception 'estrategia_muy_grande'; end if;
  if new.anterior is not null and pg_column_size(new.anterior) > 120000 then raise exception 'estrategia_muy_grande'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists luma_estrategia_reglas on public.luma_estrategia;
create trigger luma_estrategia_reglas before insert or update on public.luma_estrategia
  for each row execute function public.luma_estrategia_reglas();

-- 3) control: tiene que dar todo "true"
select
  to_regclass('public.luma_estrategia') is not null as tabla_creada,
  (select relrowsecurity from pg_class where oid = 'public.luma_estrategia'::regclass) as seguridad_activa,
  (select count(*) = 3 from pg_policies where tablename = 'luma_estrategia') as tres_politicas,
  exists (select 1 from pg_trigger where tgname = 'luma_estrategia_reglas') as reglas_activas;
