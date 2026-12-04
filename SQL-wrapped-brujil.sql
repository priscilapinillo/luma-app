-- ═══════════════════════════════════════════════════════════════════════════════════════════════
-- Wrapped Brujil (diciembre 2026)
-- Correr a mano en el SQL Editor de Supabase SOLO cuando se apruebe el deploy. Se puede correr dos veces.
-- Mientras no esté aplicado, la app funciona igual: guarda el estado en el dispositivo y mide
-- "mucho / poco" con umbrales fijos.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════

-- 1) Estado de cada usuaria: pendiente → visto → completado (nunca retrocede). Una fila por usuaria y edición (año).
create table if not exists public.wrapped_brujil_estado (
  user_id uuid not null references auth.users(id) on delete cascade,
  edicion text not null check (edicion ~ '^[0-9]{4}$'),
  estado text not null check (estado in ('pendiente', 'visto', 'completado')),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  primary key (user_id, edicion)
);
alter table public.wrapped_brujil_estado enable row level security;
drop policy if exists "wrapped: ver el propio" on public.wrapped_brujil_estado;
create policy "wrapped: ver el propio" on public.wrapped_brujil_estado
  for select to authenticated using (auth.uid() = user_id);
-- Sin políticas de escritura: escribe solo la API (con la clave de servidor) usando la función de abajo.

-- 2) Avanzar el estado en UNA sola operación: si dos pestañas escriben a la vez, gana el más avanzado.
create or replace function public.wrapped_brujil_avanzar(p_user uuid, p_edicion text, p_estado text)
returns text language plpgsql security definer set search_path = public as $$
declare
  nuevo int := case p_estado when 'pendiente' then 1 when 'visto' then 2 when 'completado' then 3 end;
  resultado text;
begin
  if nuevo is null then raise exception 'estado_invalido'; end if;
  insert into wrapped_brujil_estado (user_id, edicion, estado) values (p_user, p_edicion, p_estado)
  on conflict (user_id, edicion) do update set
    estado = case
      when (case wrapped_brujil_estado.estado when 'pendiente' then 1 when 'visto' then 2 else 3 end) >= nuevo
        then wrapped_brujil_estado.estado
      else excluded.estado end,
    actualizado_en = now()
  returning estado into resultado;
  return resultado;
end $$;
revoke all on function public.wrapped_brujil_avanzar(uuid, text, text) from public, anon, authenticated;
grant execute on function public.wrapped_brujil_avanzar(uuid, text, text) to service_role;

-- 3) Fecha segura: '2026-02-30' o basura → null (para que un dato mal guardado no rompa el cálculo de todas).
create or replace function public.wrapped_fecha_segura(t text)
returns date language plpgsql immutable as $$
begin
  if t is null or t !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  return t::date;
exception when others then return null;
end $$;

-- 4) Referencias: deciles (p10…p90) de cada métrica entre TODAS las profesionales.
--    Devuelve solo números agregados: nunca filas, ids, nombres ni datos de una persona.
--    Las definiciones son las mismas que lib/wrapped/motor.ts (calcularMetricas): si cambia una, cambiar la otra.
create or replace function public.wrapped_brujil_referencias(p_desde date, p_hasta date)
returns jsonb language sql stable security definer set search_path = public as $$
  with profesionales as (
    select distinct user_id as id from subscriptions where user_id is not null
  ),
  ses as (
    select s.user_id,
      sum(least(600, case when coalesce(s.duracion, 0) > 0 then s.duracion else 60 end))::float8 as minutos,
      count(distinct s.patient_id)::float8 as personas
    from sessions s
    where s.fecha >= p_desde::timestamp and s.fecha < (p_hasta + 1)::timestamp
      and s.estado_sesion is distinct from 'cancelada'
    group by s.user_id
  ),
  libres as (
    select p.user_id, count(*)::float8 as pizarras,
      sum(coalesce(jsonb_array_length(case when jsonb_typeof(p.datos->'piezas') = 'array' then p.datos->'piezas' end), 0)
        + coalesce(jsonb_array_length(case when jsonb_typeof(p.datos->'flechas') = 'array' then p.datos->'flechas' end), 0))::float8 as conexiones
    from pizarras p where p.borrada_en is null and p.plantilla = 'libre'
    group by p.user_id
  ),
  items as (
    select p.user_id, p.plantilla, i.value as it,
      wrapped_fecha_segura(i.value->>'fecha') as f
    from pizarras p
    cross join lateral jsonb_array_elements(case when jsonb_typeof(p.datos->'items') = 'array' then p.datos->'items' else '[]'::jsonb end) i
    where p.borrada_en is null and p.plantilla in ('planner', 'banco')
  ),
  contenido as (
    select user_id,
      count(*)::float8 as ideas,
      count(*) filter (where plantilla = 'planner' and ((f between p_desde and p_hasta) or (it->>'estado' = 'publicado' and f is null)))::float8 as planificados,
      count(*) filter (where plantilla = 'planner' and it->>'estado' = 'publicado' and (f is null or f between p_desde and p_hasta))::float8 as publicados,
      count(distinct date_trunc('week', f)) filter (where plantilla = 'planner' and f between p_desde and p_hasta)::float8 as semanas
    from items group by user_id
  ),
  docs as (
    select d.user_id, count(*)::float8 as guiones from documentos d where d.borrada_en is null group by d.user_id
  ),
  todo as (
    select
      coalesce(ses.minutos, 0) minutos, coalesce(ses.personas, 0) personas,
      coalesce(contenido.ideas, 0) ideas, coalesce(libres.pizarras, 0) pizarras, coalesce(libres.conexiones, 0) conexiones,
      coalesce(docs.guiones, 0) guiones, coalesce(contenido.planificados, 0) planificados,
      coalesce(contenido.publicados, 0) publicados, coalesce(contenido.semanas, 0) semanas
    from profesionales pr
    left join ses on ses.user_id = pr.id
    left join libres on libres.user_id = pr.id
    left join contenido on contenido.user_id = pr.id
    left join docs on docs.user_id = pr.id
  )
  select jsonb_build_object(
    'n', (select count(*) from todo),
    'deciles', jsonb_build_object(
      'minutos',        (select to_jsonb(percentile_cont(array[.1,.2,.3,.4,.5,.6,.7,.8,.9]) within group (order by minutos)) from todo),
      'personas',       (select to_jsonb(percentile_cont(array[.1,.2,.3,.4,.5,.6,.7,.8,.9]) within group (order by personas)) from todo),
      'ideas',          (select to_jsonb(percentile_cont(array[.1,.2,.3,.4,.5,.6,.7,.8,.9]) within group (order by ideas)) from todo),
      'pizarras',       (select to_jsonb(percentile_cont(array[.1,.2,.3,.4,.5,.6,.7,.8,.9]) within group (order by pizarras)) from todo),
      'conexiones',     (select to_jsonb(percentile_cont(array[.1,.2,.3,.4,.5,.6,.7,.8,.9]) within group (order by conexiones)) from todo),
      'guiones',        (select to_jsonb(percentile_cont(array[.1,.2,.3,.4,.5,.6,.7,.8,.9]) within group (order by guiones)) from todo),
      'planificados',   (select to_jsonb(percentile_cont(array[.1,.2,.3,.4,.5,.6,.7,.8,.9]) within group (order by planificados)) from todo),
      'publicados',     (select to_jsonb(percentile_cont(array[.1,.2,.3,.4,.5,.6,.7,.8,.9]) within group (order by publicados)) from todo),
      'semanasActivas', (select to_jsonb(percentile_cont(array[.1,.2,.3,.4,.5,.6,.7,.8,.9]) within group (order by semanas)) from todo)
    )
  );
$$;
revoke all on function public.wrapped_brujil_referencias(date, date) from public, anon, authenticated;
grant execute on function public.wrapped_brujil_referencias(date, date) to service_role;

notify pgrst, 'reload schema';
