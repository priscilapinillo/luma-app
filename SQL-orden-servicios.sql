-- Orden de los servicios (lo elige cada terapeuta en Servicios con Subir / Bajar).
-- Se puede correr más de una vez sin problema.
--
-- 1) La columna. Sin valor = "sin orden": la app los muestra al final, por fecha de creación (como hasta ahora).
alter table public.services add column if not exists orden integer;

-- 2) A los servicios que ya existen les pone el orden de siempre (por fecha de creación), así nada cambia de lugar
--    el día que se activa. Solo toca los que todavía no tienen orden.
with numerados as (
  select id, row_number() over (partition by user_id order by created_at, nombre) as n
  from public.services
  where orden is null
),
base as (
  select user_id, coalesce(max(orden), 0) as desde from public.services group by user_id
)
update public.services s
set orden = b.desde + n.n
from numerados n, base b
where s.id = n.id and b.user_id = s.user_id and s.orden is null;

-- 3) Índice para leer rápido los servicios de una terapeuta ya ordenados (página pública).
create index if not exists services_user_orden_idx on public.services (user_id, orden);
