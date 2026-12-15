-- Cursos solo para la membresía (pedido del 2026-12-15).
-- Agrega a cada curso DÓNDE se ofrece:
--   'publico'   → se vende suelto en tu página (lo de siempre; puede estar además en una membresía = "ambas")
--   'membresia' → NO se vende suelto: no aparece en tu página ni se puede comprar; lo ven solo tus miembras
-- Se puede correr más de una vez sin romper nada. Los cursos que ya existen quedan en 'publico' (como hasta hoy).

alter table public.courses add column if not exists visibilidad text not null default 'publico';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'courses_visibilidad_valida') then
    alter table public.courses add constraint courses_visibilidad_valida check (visibilidad in ('publico', 'membresia'));
  end if;
end $$;

-- CONTROL (tiene que dar las dos en true)
select
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'courses' and column_name = 'visibilidad') as columna_creada,
  not exists (select 1 from public.courses where visibilidad is null or visibilidad not in ('publico', 'membresia')) as todos_los_cursos_validos;
