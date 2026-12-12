-- LUMA · Orden de las secciones de la página de reservas · lo corre Priscila en Supabase (SQL Editor)
-- Se puede correr más de una vez. No cambia nada de lo guardado: vacío = el orden de siempre.
alter table public.therapist_profiles add column if not exists orden_secciones jsonb not null default '[]'::jsonb;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'therapist_profiles_orden_secciones_valido') then
    alter table public.therapist_profiles add constraint therapist_profiles_orden_secciones_valido
      check (case when jsonb_typeof(orden_secciones) = 'array' then jsonb_array_length(orden_secciones) <= 20 else false end);
  end if;
end $$;

notify pgrst, 'reload schema';

-- control: tiene que devolver true
select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'therapist_profiles'
  and column_name = 'orden_secciones') as columna_creada;
