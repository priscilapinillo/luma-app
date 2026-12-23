-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- REGALOS (tarjetas de regalo que arma la terapeuta) · diciembre 2026
-- Se puede correr más de una vez sin problema. Supabase → SQL Editor → pegar todo → Run.
--
-- QUÉ HACE
-- 1. Los cupones pasan a tener "regalo" (sí/no). Un cupón de regalo puede llegar al 100% (servicio de regalo);
--    los cupones comunes siguen con el tope de siempre (5% a 90%).
-- 2. Los cupones de regalo NO cuentan para el límite de Básico ("1 cupón activo"): son de una persona, no promociones.
-- 3. Tabla "regalos": lo que se ve en la página del regalo (nombres, cartita, 3 cartas) + el cupón de un solo uso.
-- 4. luma_crear_regalo: crea cupón + regalo juntos (o nada), solo con Premium, con código y link imposibles de adivinar.
-- 5. Archivar un regalo apaga su cupón (y al revés no hace falta: el regalo se ve "no disponible").
-- 6. La página pública NO lee la tabla directo: la lee el servidor (por eso no hay permiso para el público).
-- ════════════════════════════════════════════════════════════════════════════════════════════════

-- 1) cupones: columna regalo + tope de porcentaje
alter table public.cupones add column if not exists regalo boolean not null default false;
alter table public.cupones drop constraint if exists cupones_porcentaje_check;
alter table public.cupones add constraint cupones_porcentaje_check
  check ((porcentaje between 5 and 90) or (regalo and porcentaje between 5 and 100));

-- 2) el candado de cupones (mismo de antes) pero sin contar los de regalo para Básico
create or replace function public.luma_candado_cupones()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_nivel text;
  v_otros int;
  v_usados int;
begin
  new.codigo := upper(regexp_replace(coalesce(new.codigo, ''), '[^A-Za-z0-9]', '', 'g'));
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    if new.terapeuta_id is distinct from old.terapeuta_id then raise exception 'no_es_tuyo' using errcode = '42501'; end if;
    if new.regalo is distinct from old.regalo then raise exception 'no_es_tuyo' using errcode = '42501'; end if;
    if (new.codigo is distinct from old.codigo or new.porcentaje is distinct from old.porcentaje)
       and exists (select 1 from cupon_usos u where u.cupon_id = old.id and u.estado <> 'liberado') then
      raise exception 'cupon_ya_usado' using errcode = '42501';
    end if;
    if new.usos_max is not null then
      select count(*) into v_usados from cupon_usos u where u.cupon_id = old.id and u.estado = 'confirmado';
      if new.usos_max < v_usados then raise exception 'usos_menor_a_usados' using errcode = '22023'; end if;
    end if;
  end if;
  -- un cupón de regalo solo lo crea luma_crear_regalo (que corre sin usuario: auth.uid() es el de la terapeuta igual)
  if tg_op = 'INSERT' and new.regalo and coalesce(current_setting('luma.creando_regalo', true), '') <> 'si' then
    raise exception 'regalo_solo_desde_regalos' using errcode = '42501';
  end if;
  if new.archivado then new.activo := false; end if;
  if auth.uid() is not null and new.terapeuta_id is distinct from auth.uid() then raise exception 'no_es_tuyo' using errcode = '42501'; end if;
  if new.activo and not new.archivado and not new.regalo and (tg_op = 'INSERT' or not old.activo or old.archivado or new.cursos is distinct from old.cursos) then
    perform pg_advisory_xact_lock(hashtext('cupones:' || new.terapeuta_id::text));
    v_nivel := luma_nivel(new.terapeuta_id);
    if v_nivel = 'sin_acceso' then raise exception 'plan_vencido' using errcode = '42501'; end if;
    if v_nivel = 'basico' then
      if coalesce(array_length(new.cursos, 1), 0) > 0 or new.solo_cursos then raise exception 'basico_solo_sesiones' using errcode = '42501'; end if;
      select count(*) into v_otros from cupones c
        where c.terapeuta_id = new.terapeuta_id and c.activo and not c.archivado and not c.regalo and c.id <> new.id;
      if v_otros > 0 then raise exception 'basico_un_cupon' using errcode = '42501'; end if;
    end if;
  end if;
  return new;
end $function$;

-- 3) tabla de regalos
create table if not exists public.regalos (
  id uuid primary key default gen_random_uuid(),
  terapeuta_id uuid not null default auth.uid(),
  clave text not null unique,                 -- lo que va en el link: /regalo/<clave>
  cupon_id uuid not null references public.cupones(id),
  tipo text not null check (tipo in ('servicio', 'porcentaje')),
  servicio_id uuid references public.services(id) on delete set null,
  porcentaje integer not null check (porcentaje between 5 and 100),
  de_nombre text not null default '' check (char_length(de_nombre) <= 60),
  para_nombre text not null default '' check (char_length(para_nombre) <= 60),
  titulo text not null default '' check (char_length(titulo) <= 80),
  mensaje text not null default '' check (char_length(mensaje) <= 600),
  cartas jsonb not null default '[]'::jsonb,
  vence_el date,
  archivado boolean not null default false,
  visto_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists regalos_terapeuta_idx on public.regalos (terapeuta_id, created_at desc);

alter table public.regalos enable row level security;
drop policy if exists "La terapeuta ve sus regalos" on public.regalos;
create policy "La terapeuta ve sus regalos" on public.regalos for select using (terapeuta_id = auth.uid());
drop policy if exists "La terapeuta edita sus regalos" on public.regalos;
create policy "La terapeuta edita sus regalos" on public.regalos for update using (terapeuta_id = auth.uid()) with check (terapeuta_id = auth.uid());
-- sin permiso de crear ni borrar directo: se crean con luma_crear_regalo y se archivan
revoke insert, delete on public.regalos from anon, authenticated;
revoke update on public.regalos from anon, authenticated;
grant update (de_nombre, para_nombre, titulo, mensaje, cartas, archivado) on public.regalos to authenticated;

-- al editar: límites de texto, cartas válidas y, si se archiva, se apaga su cupón
create or replace function public.luma_regalo_al_editar()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  new.updated_at := now();
  if jsonb_typeof(new.cartas) <> 'array' or jsonb_array_length(new.cartas) > 3 then
    raise exception 'cartas_invalidas' using errcode = '22023';
  end if;
  if new.archivado and not old.archivado then
    update cupones set archivado = true where id = new.cupon_id;
  end if;
  if old.archivado and not new.archivado then
    raise exception 'regalo_archivado' using errcode = '42501'; -- un regalo archivado no vuelve (su código ya se liberó)
  end if;
  return new;
end $function$;
drop trigger if exists luma_regalo_al_editar on public.regalos;
create trigger luma_regalo_al_editar before update on public.regalos for each row execute function public.luma_regalo_al_editar();

-- 4) crear un regalo (cupón + regalo, todo o nada)
create or replace function public.luma_crear_regalo(
  p_tipo text, p_servicio uuid, p_porcentaje integer,
  p_de text, p_para text, p_titulo text, p_mensaje text, p_cartas jsonb, p_vence date
) returns json
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_pct int;
  v_cod text;
  v_clave text;
  v_cupon uuid;
  v_regalo uuid;
  v_letras text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- sin 0/O ni 1/I/L: se dictan sin confusión
  i int;
  intento int := 0;
begin
  if v_uid is null then return json_build_object('ok', false, 'motivo', 'sin_sesion'); end if;
  if luma_nivel(v_uid) <> 'premium' then return json_build_object('ok', false, 'motivo', 'plan'); end if;
  if p_tipo not in ('servicio', 'porcentaje') then return json_build_object('ok', false, 'motivo', 'datos'); end if;
  if p_tipo = 'servicio' then
    if p_servicio is null or not exists (select 1 from services s where s.id = p_servicio and s.user_id = v_uid and s.activo) then
      return json_build_object('ok', false, 'motivo', 'servicio');
    end if;
    v_pct := 100;
  else
    v_pct := coalesce(p_porcentaje, 0);
    if v_pct < 5 or v_pct > 90 then return json_build_object('ok', false, 'motivo', 'porcentaje'); end if;
  end if;
  if p_vence is not null and p_vence < (now() at time zone 'America/Argentina/Buenos_Aires')::date then
    return json_build_object('ok', false, 'motivo', 'fecha');
  end if;
  if p_cartas is null or jsonb_typeof(p_cartas) <> 'array' or jsonb_array_length(p_cartas) > 3 then
    return json_build_object('ok', false, 'motivo', 'datos');
  end if;

  -- código de cupón: REGALO + 6 letras (887 millones de combinaciones, y se usa una sola vez)
  loop
    intento := intento + 1;
    v_cod := 'REGALO';
    for i in 1..6 loop v_cod := v_cod || substr(v_letras, 1 + floor(random() * length(v_letras))::int, 1); end loop;
    exit when not exists (select 1 from cupones c where c.terapeuta_id = v_uid and c.codigo = v_cod and not c.archivado);
    if intento > 20 then return json_build_object('ok', false, 'motivo', 'error'); end if;
  end loop;
  -- link: 16 caracteres al azar
  loop
    v_clave := substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
    exit when not exists (select 1 from regalos r where r.clave = v_clave);
  end loop;

  perform set_config('luma.creando_regalo', 'si', true);
  insert into cupones (terapeuta_id, codigo, porcentaje, cursos, servicios, solo_servicios, solo_cursos, vence_el, usos_max, una_por_persona, meses, activo, archivado, regalo)
  values (v_uid, v_cod, v_pct, '{}', case when p_tipo = 'servicio' then array[p_servicio] else '{}' end, true, false, p_vence, 1, true, 'primero', true, false, true)
  returning id into v_cupon;
  perform set_config('luma.creando_regalo', '', true);

  insert into regalos (terapeuta_id, clave, cupon_id, tipo, servicio_id, porcentaje, de_nombre, para_nombre, titulo, mensaje, cartas, vence_el)
  values (v_uid, v_clave, v_cupon, p_tipo, case when p_tipo = 'servicio' then p_servicio else null end, v_pct,
    left(btrim(coalesce(p_de, '')), 60), left(btrim(coalesce(p_para, '')), 60), left(btrim(coalesce(p_titulo, '')), 80),
    left(btrim(coalesce(p_mensaje, '')), 600), p_cartas, p_vence)
  returning id into v_regalo;

  return json_build_object('ok', true, 'id', v_regalo, 'clave', v_clave, 'codigo', v_cod);
end $function$;
revoke all on function public.luma_crear_regalo(text, uuid, integer, text, text, text, text, jsonb, date) from public, anon;
grant execute on function public.luma_crear_regalo(text, uuid, integer, text, text, text, text, jsonb, date) to authenticated;

-- ── CONTROLES (todo tiene que dar true) ──
select
  exists (select 1 from information_schema.columns where table_name = 'cupones' and column_name = 'regalo') as cupones_tiene_regalo,
  exists (select 1 from information_schema.tables where table_name = 'regalos') as tabla_regalos,
  exists (select 1 from pg_proc where proname = 'luma_crear_regalo') as funcion_crear,
  exists (select 1 from pg_trigger where tgname = 'luma_regalo_al_editar') as trigger_editar,
  (select relrowsecurity from pg_class where oid = 'public.regalos'::regclass) as regalos_protegida;
