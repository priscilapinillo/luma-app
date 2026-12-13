-- Contador de visitas a la página principal de lumaapp.lat (idea 4). Se puede correr más de una vez.
-- Guarda SOLO totales por día y origen: nada de quién visita (sin IP, sin cookies, sin datos personales).
create table if not exists public.luma_visitas_dia (
  dia date not null,
  origen text not null check (origen in ('directo','google','instagram','tiktok','facebook','whatsapp','otro')),
  visitas integer not null default 0 check (visitas >= 0),
  primary key (dia, origen)
);
alter table public.luma_visitas_dia enable row level security;
revoke all on public.luma_visitas_dia from anon, authenticated;

-- suma 1 de forma atómica (dos visitas al mismo tiempo no se pisan); solo la llama el servidor
create or replace function public.sumar_visita_luma(p_dia date, p_origen text)
returns void language sql security definer set search_path = public as $$
  insert into public.luma_visitas_dia (dia, origen, visitas) values (p_dia, p_origen, 1)
  on conflict (dia, origen) do update set visitas = public.luma_visitas_dia.visitas + 1;
$$;
revoke all on function public.sumar_visita_luma(date, text) from public, anon, authenticated;
grant execute on function public.sumar_visita_luma(date, text) to service_role;

notify pgrst, 'reload schema';

-- control: tiene que dar todo "true"
select
  to_regclass('public.luma_visitas_dia') is not null as tabla_visitas,
  (select relrowsecurity from pg_class where oid = 'public.luma_visitas_dia'::regclass) as protegida,
  not has_table_privilege('anon', 'public.luma_visitas_dia', 'select') as publico_no_lee,
  not has_function_privilege('anon', 'public.sumar_visita_luma(date, text)', 'execute') as publico_no_suma,
  has_function_privilege('service_role', 'public.sumar_visita_luma(date, text)', 'execute') as servidor_suma;
