-- LUMA · Estilo de fondo de la página de reservas y cursos · lo corre Priscila en Supabase (SQL Editor)
-- Se puede correr más de una vez. No cambia nada de lo guardado: todas quedan en Constelaciones, como hoy.
alter table public.therapist_profiles add column if not exists fondo_estilo text not null default 'constelaciones';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'therapist_profiles_fondo_estilo_valido') then
    alter table public.therapist_profiles add constraint therapist_profiles_fondo_estilo_valido
      check (fondo_estilo in ('constelaciones', 'herbal', 'aura'));
  end if;
end $$;

notify pgrst, 'reload schema';

-- control: tiene que devolver true, true
select
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'therapist_profiles' and column_name = 'fondo_estilo') as columna_creada,
  exists (select 1 from pg_constraint where conname = 'therapist_profiles_fondo_estilo_valido') as valores_controlados;
