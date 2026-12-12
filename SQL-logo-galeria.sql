-- LUMA · Logo y fotos de "Sobre mí" · lo corre Priscila en Supabase (SQL Editor)
-- Se puede correr más de una vez. No cambia nada de lo guardado: sin logo y con el video, como hoy.
alter table public.therapist_profiles add column if not exists logo_url text not null default '';
alter table public.therapist_profiles add column if not exists sobre_mi_medio text not null default 'video';
alter table public.therapist_profiles add column if not exists sobre_mi_fotos jsonb not null default '[]'::jsonb;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'therapist_profiles_sobre_mi_medio_valido') then
    alter table public.therapist_profiles add constraint therapist_profiles_sobre_mi_medio_valido
      check (sobre_mi_medio in ('video', 'fotos'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'therapist_profiles_sobre_mi_fotos_valido') then
    alter table public.therapist_profiles add constraint therapist_profiles_sobre_mi_fotos_valido
      check (case when jsonb_typeof(sobre_mi_fotos) = 'array' then jsonb_array_length(sobre_mi_fotos) <= 3 else false end);
  end if;
end $$;

-- permiso para que cada terapeuta pueda borrar SUS imágenes viejas (solo las de su propia carpeta)
drop policy if exists "luma borra sus imagenes de perfil" on storage.objects;
create policy "luma borra sus imagenes de perfil" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

notify pgrst, 'reload schema';

-- control: tiene que devolver 3 y true
select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'therapist_profiles'
    and column_name in ('logo_url', 'sobre_mi_medio', 'sobre_mi_fotos')) as columnas_creadas,
  exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'luma borra sus imagenes de perfil') as permiso_listo;
