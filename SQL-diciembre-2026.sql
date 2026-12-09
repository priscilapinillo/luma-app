-- ═══════════════════════════════════════════════════════════════════════════════════════════════
-- SQL de diciembre 2026: (1) promo de diciembre · (2) cuaderno para crear un curso · (3) cápsula del tiempo
-- Pegalo entero en el SQL Editor de Supabase y tocá Run. Se puede correr más de una vez sin romper nada.
-- Al final hay una consulta que devuelve true / false para cada parte: todo tiene que dar true.
-- Mientras no esté aplicado, Luma funciona igual que hoy (sin promo, sin cuaderno, sin cápsula).
-- ═══════════════════════════════════════════════════════════════════════════════════════════════


-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- SECCIÓN 1 · PROMO DE DICIEMBRE (mitad de precio en el primer cobro automático)
-- ───────────────────────────────────────────────────────────────────────────────────────────────

-- 1.1) Las promos. Solo las lee el servidor (no hay políticas: con la clave pública no se ve nada,
--      así un código de promo futuro nunca queda a la vista).
create table if not exists public.luma_promos (
  id uuid primary key default gen_random_uuid(),
  clave text not null unique,                       -- nombre interno fijo, p. ej. 'diciembre-2026'
  nombre text not null,
  descuento integer not null check (descuento > 0 and descuento < 100),  -- porcentaje
  planes text[] not null default array['basico','premium'],
  desde timestamptz not null,
  hasta timestamptz not null,                       -- inclusive
  activa boolean not null default true,             -- el admin la puede pausar
  solo_nunca_pago boolean not null default true,
  solo_primer_cobro boolean not null default true,
  codigo text unique,                               -- null = automática (sin código). Para promos futuras.
  creado_en timestamptz not null default now(),
  check (hasta > desde)
);
alter table public.luma_promos enable row level security;

insert into public.luma_promos (clave, nombre, descuento, planes, desde, hasta, activa, solo_nunca_pago, solo_primer_cobro, codigo)
values ('diciembre-2026', 'Diciembre 2026', 50, array['basico','premium'],
        '2026-12-01T00:00:00-03:00', '2026-12-31T23:59:59-03:00', true, true, true, null)
on conflict (clave) do nothing;

-- 1.2) Cada uso de una promo: uno solo por cuenta y por promo.
--      pendiente  = armó el pago con precio promo, todavía no hubo cobro aprobado
--      aplicada   = se aprobó el primer cobro con descuento (falta volver al precio normal)
--      restaurada = el cobro automático ya volvió al precio normal (todo en orden)
--      error      = Mercado Pago no dejó volver al precio normal: se reintenta cada hora y hay aviso
--      descartada = terminó pagando el precio completo (la promo no se usó)
create table if not exists public.luma_promos_usos (
  id uuid primary key default gen_random_uuid(),
  promo_id uuid not null references public.luma_promos(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('basico','premium')),
  monto_promo integer not null check (monto_promo > 0),
  monto_normal integer not null check (monto_normal > 0),
  estado text not null default 'pendiente' check (estado in ('pendiente','aplicada','restaurada','error','descartada')),
  mp_plan_id text,
  mp_preapproval_id text,
  mp_payment_id text,
  plan_mp_ajustado boolean not null default false,  -- el link viejo de Mercado Pago ya cobra precio completo
  intentos integer not null default 0,
  error text,
  creado_en timestamptz not null default now(),     -- cuándo ARMÓ el pago: esto decide si la promo vale
  aplicada_en timestamptz,
  restaurada_en timestamptz,
  aviso_segundo_cobro_en timestamptz,
  actualizado_en timestamptz not null default now(),
  unique (promo_id, user_id)
);
create index if not exists luma_promos_usos_estado on public.luma_promos_usos (estado);
create index if not exists luma_promos_usos_user on public.luma_promos_usos (user_id);
alter table public.luma_promos_usos enable row level security;
drop policy if exists "promo usos: ver los propios" on public.luma_promos_usos;
create policy "promo usos: ver los propios" on public.luma_promos_usos
  for select to authenticated using (auth.uid() = user_id);
-- Sin políticas de escritura: los estados los cambia SOLO el servidor (clave de servidor).
revoke insert, update, delete on public.luma_promos_usos from anon, authenticated;
revoke all on public.luma_promos from anon, authenticated;


-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- SECCIÓN 2 · CUADERNO PARA CREAR UN CURSO (Altar, solo Premium)
-- Mismo patrón que el Documento del Altar: solo la dueña, solo Premium (la prueba cuenta como Premium),
-- y si la base no puede saber el plan, queda cerrado. Al bajar a Básico no se borra nada: vuelve con Premium.
-- ───────────────────────────────────────────────────────────────────────────────────────────────

-- 2.1) ¿La persona que pide es Premium? Misma regla que la app (lib/acceso.ts): la prueba vigente cuenta como Premium;
--      plan pago con 3 días de gracia; cancelado, hasta el último día pagado. Si no se puede saber, queda cerrado.
--      (No depende del SQL de la etapa 4.)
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

-- 2.2) La tabla
create table if not exists public.luma_cursos_cuaderno (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null default 'Mi curso' check (char_length(nombre) between 1 and 120),
  etapa integer not null default 1 check (etapa between 1 and 7),
  datos jsonb not null default '{}'::jsonb,
  estado text not null default 'borrador' check (estado in ('borrador','madurando')),
  version integer not null default 1,
  borrada_en timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists luma_cursos_cuaderno_user on public.luma_cursos_cuaderno (user_id, updated_at desc);
alter table public.luma_cursos_cuaderno enable row level security;

drop policy if exists "cuaderno: ver el propio" on public.luma_cursos_cuaderno;
create policy "cuaderno: ver el propio" on public.luma_cursos_cuaderno
  for select to authenticated using (auth.uid() = user_id and public.luma_cuaderno_premium());
drop policy if exists "cuaderno: crear el propio" on public.luma_cursos_cuaderno;
create policy "cuaderno: crear el propio" on public.luma_cursos_cuaderno
  for insert to authenticated with check (auth.uid() = user_id and public.luma_cuaderno_premium());
drop policy if exists "cuaderno: cambiar el propio" on public.luma_cursos_cuaderno;
create policy "cuaderno: cambiar el propio" on public.luma_cursos_cuaderno
  for update to authenticated using (auth.uid() = user_id and public.luma_cuaderno_premium())
  with check (auth.uid() = user_id and public.luma_cuaderno_premium());
-- borrar para siempre: solo lo que ya está en la papelera
drop policy if exists "cuaderno: borrar de la papelera" on public.luma_cursos_cuaderno;
create policy "cuaderno: borrar de la papelera" on public.luma_cursos_cuaderno
  for delete to authenticated using (auth.uid() = user_id and borrada_en is not null and public.luma_cuaderno_premium());
revoke all on public.luma_cursos_cuaderno from anon;

-- 2.3) Reglas en cada guardado (las revisa la base aunque alguien se saltee la pantalla)
create or replace function public.luma_cuaderno_reglas()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  ref record;
  viejos text[] := '{}';
  activos integer;
  clases integer;
begin
  if tg_op = 'INSERT' then
    select count(*) into activos from luma_cursos_cuaderno where user_id = new.user_id and borrada_en is null;
    if activos >= 20 then raise exception 'cuaderno_limite_cuadernos'; end if;
    new.version := 1;
  else
    if new.user_id is distinct from old.user_id then raise exception 'cuaderno_no_se_cambia_duena'; end if;
    new.version := old.version + 1;
    select coalesce(array_agg(x), '{}') into viejos from (
      select m->'ref'->>'id' as x from jsonb_array_elements(case when jsonb_typeof(old.datos->'modulos') = 'array' then old.datos->'modulos' else '[]' end) m
      union select c->'ref'->>'id' from jsonb_array_elements(case when jsonb_typeof(old.datos->'modulos') = 'array' then old.datos->'modulos' else '[]' end) m
        cross join lateral jsonb_array_elements(case when jsonb_typeof(m->'clases') = 'array' then m->'clases' else '[]' end) c
      union select old.datos->>'pizarraId'
    ) t where x is not null;
  end if;
  if pg_column_size(new.datos) > 400000 then raise exception 'cuaderno_muy_grande'; end if;
  if jsonb_typeof(new.datos->'modulos') = 'array' and jsonb_array_length(new.datos->'modulos') > 20 then raise exception 'cuaderno_limite_modulos'; end if;
  select count(*) into clases from jsonb_array_elements(case when jsonb_typeof(new.datos->'modulos') = 'array' then new.datos->'modulos' else '[]' end) m
    cross join lateral jsonb_array_elements(case when jsonb_typeof(m->'clases') = 'array' then m->'clases' else '[]' end) c;
  if clases > 600 then raise exception 'cuaderno_limite_modulos'; end if;
  new.etapa := least(7, greatest(1, coalesce((new.datos->>'etapa')::int, 1)));
  new.updated_at := now();
  for ref in
    select m->'ref'->>'tipo' as tipo, m->'ref'->>'id' as id
    from jsonb_array_elements(case when jsonb_typeof(new.datos->'modulos') = 'array' then new.datos->'modulos' else '[]' end) m
    where m->'ref'->>'id' is not null
    union all
    select c->'ref'->>'tipo', c->'ref'->>'id'
    from jsonb_array_elements(case when jsonb_typeof(new.datos->'modulos') = 'array' then new.datos->'modulos' else '[]' end) m
    cross join lateral jsonb_array_elements(case when jsonb_typeof(m->'clases') = 'array' then m->'clases' else '[]' end) c
    where c->'ref'->>'id' is not null
    union all
    select 'pizarra', new.datos->>'pizarraId' where new.datos->>'pizarraId' is not null
  loop
    continue when ref.id = any(viejos);
    if ref.id !~ '^[0-9a-f-]{36}$' then raise exception 'cuaderno_enlace_invalido'; end if;
    if ref.tipo = 'documento' then
      if not exists (select 1 from documentos where id = ref.id::uuid and user_id = new.user_id) then raise exception 'cuaderno_enlace_ajeno'; end if;
    elsif ref.tipo = 'pizarra' then
      if not exists (select 1 from pizarras where id = ref.id::uuid and user_id = new.user_id) then raise exception 'cuaderno_enlace_ajeno'; end if;
    else
      raise exception 'cuaderno_enlace_invalido';
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists luma_cuaderno_reglas on public.luma_cursos_cuaderno;
create trigger luma_cuaderno_reglas before insert or update on public.luma_cursos_cuaderno
  for each row execute function public.luma_cuaderno_reglas();


-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- SECCIÓN 3 · CÁPSULA DEL TIEMPO (se arma del 1 al 15/01/2027, se abre el 1/12/2027)
-- Seguridad: la tabla NO tiene políticas. Nadie (ni la dueña, ni con una consulta directa a la base) puede leerla:
-- todo pasa por el servidor de Luma (/api/capsula), que revisa la fecha. Así el contenido de una cápsula cerrada
-- no se puede leer antes del 1 de diciembre. Y una cápsula cerrada no se puede modificar (ni desde el servidor).
-- ───────────────────────────────────────────────────────────────────────────────────────────────

create table if not exists public.luma_capsulas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  anio integer not null check (anio between 2027 and 2100),
  respuestas jsonb not null default '{}'::jsonb,
  fotos jsonb not null default '[null, null]'::jsonb,   -- rutas en el bucket privado "capsulas" (consignas 1 y 2)
  estado text not null default 'borrador' check (estado in ('borrador','sellada')),
  sellada_en timestamptz,
  sellada_auto boolean not null default false,
  abre_en timestamptz not null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, anio)
);
alter table public.luma_capsulas enable row level security;
revoke all on public.luma_capsulas from anon, authenticated;

-- fotos de cápsulas borradas (cuenta borrada): las borra la tarea de cada hora del almacenamiento
create table if not exists public.luma_capsulas_fotos_borrar (
  path text primary key,
  creado_en timestamptz not null default now()
);
alter table public.luma_capsulas_fotos_borrar enable row level security;
revoke all on public.luma_capsulas_fotos_borrar from anon, authenticated;

create or replace function public.luma_capsula_reglas()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into luma_capsulas_fotos_borrar (path)
      select value #>> '{}' from jsonb_array_elements(case when jsonb_typeof(old.fotos) = 'array' then old.fotos else '[]' end)
      where jsonb_typeof(value) = 'string'
    on conflict do nothing;
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if old.estado = 'sellada' then raise exception 'capsula_sellada'; end if;
    if new.user_id is distinct from old.user_id or new.anio is distinct from old.anio then raise exception 'capsula_no_se_cambia'; end if;
    new.version := old.version + 1;
  else
    new.version := 1;
  end if;
  if pg_column_size(new.respuestas) > 120000 then raise exception 'capsula_muy_grande'; end if;
  if jsonb_typeof(new.fotos) <> 'array' or jsonb_array_length(new.fotos) > 2 then raise exception 'capsula_fotos'; end if;
  if new.estado = 'sellada' and new.sellada_en is null then new.sellada_en := now(); end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists luma_capsula_reglas on public.luma_capsulas;
create trigger luma_capsula_reglas before insert or update on public.luma_capsulas
  for each row execute function public.luma_capsula_reglas();
drop trigger if exists luma_capsula_borrada on public.luma_capsulas;
create trigger luma_capsula_borrada after delete on public.luma_capsulas
  for each row execute function public.luma_capsula_reglas();

-- bucket PRIVADO para las fotos (sin políticas: solo el servidor sube y arma enlaces firmados de corta duración)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('capsulas', 'capsulas', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'];


-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- VERIFICACIÓN FINAL: todo tiene que dar true
-- ───────────────────────────────────────────────────────────────────────────────────────────────
notify pgrst, 'reload schema';
select
  (to_regclass('public.luma_promos') is not null
    and exists (select 1 from public.luma_promos where clave = 'diciembre-2026' and descuento = 50)) as promo_cargada,
  (to_regclass('public.luma_promos_usos') is not null
    and (select relrowsecurity from pg_class where oid = 'public.luma_promos_usos'::regclass)
    and (select relrowsecurity from pg_class where oid = 'public.luma_promos'::regclass)) as promo_protegida,
  (to_regclass('public.luma_cursos_cuaderno') is not null
    and (select relrowsecurity from pg_class where oid = 'public.luma_cursos_cuaderno'::regclass)
    and exists (select 1 from pg_trigger where tgname = 'luma_cuaderno_reglas')) as cuaderno_listo,
  exists (select 1 from pg_proc where proname = 'luma_cuaderno_premium') as candado_premium_existe,
  (to_regclass('public.luma_capsulas') is not null
    and (select relrowsecurity from pg_class where oid = 'public.luma_capsulas'::regclass)
    and not exists (select 1 from pg_policies where tablename = 'luma_capsulas')
    and exists (select 1 from pg_trigger where tgname = 'luma_capsula_reglas')
    and exists (select 1 from storage.buckets where id = 'capsulas' and public = false)) as capsula_lista;
