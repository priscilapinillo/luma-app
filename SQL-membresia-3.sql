-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- LUMA · Membresías (idea 10) · parte 3: el cobro y el acceso a los cursos · 13/12/2026
-- Lo corre Priscila en Supabase (SQL Editor). Se puede correr más de una vez: no rompe ni duplica nada.
--
-- Qué hace:
--  1) "membresia_suscripciones": una fila por miembra y membresía (plan mensual o anual, estado en Mercado Pago,
--     hasta cuándo tiene pagado). Solo el servidor de Luma la escribe. La terapeuta ve las de sus membresías;
--     la miembra ve la suya. Nadie de afuera ve nada.
--  2) "membresia_pagos": cada cobro aprobado, una sola vez (el número de pago de Mercado Pago no se repite).
--  3) "luma_membresia_dar_acceso": la ÚNICA regla que da o saca cursos por la membresía. Reglas:
--       · cada curso de la membresía queda con vencimiento = hasta cuándo pagó (nunca "para siempre");
--       · un curso que compró aparte y todavía tiene, NO se toca nunca;
--       · un curso que compró aparte y ya se le venció, pasa a la membresía mientras pague;
--       · si la terapeuta le quitó el acceso a un curso ("baja"), la membresía no se lo devuelve;
--       · si dos membresías incluyen el mismo curso, manda la que paga hasta más tarde.
--  4) Sumar un curso a la membresía se lo da al instante a las miembras al día; sacarlo se lo corta
--     (salvo a quien lo compró aparte o lo tiene por otra membresía).
--     · una compra suelta empezada en los últimos 4 días no se pisa (su pago tiene que poder entrar).
--  5) Si una inscripción de la membresía pasa a ser compra suelta (pago del curso, pago confirmado a mano,
--     curso de por vida), deja de depender de la membresía: así la membresía nunca le acorta algo que pagó aparte.
--  6) Una membresía con miembras no se puede borrar (se despublica).
-- ───────────────────────────────────────────────────────────────────────────────────────────────

-- 1) suscripciones
create table if not exists public.membresia_suscripciones (
  id uuid primary key default gen_random_uuid(),
  membresia_id uuid not null references public.membresias(id),          -- sin cascada: con miembras no se borra
  user_id uuid not null references auth.users(id) on delete cascade,   -- la terapeuta
  person_id uuid not null references public.persons(id),               -- sin cascada: nunca se pierde un cobro vivo
  plan text not null default 'mensual' check (plan in ('mensual', 'anual')),
  estado text check (estado is null or estado in ('creando', 'pendiente', 'esperando_cobro', 'activa', 'con_problemas', 'rechazada', 'cancelada')),
  monto numeric(14,2) check (monto is null or monto > 0),
  moneda text,
  mp_plan_id text,
  mp_planes text[] not null default '{}',
  mp_preapproval_id text,
  link text,
  creada_at timestamptz,
  intento integer not null default 0,
  acceso_hasta timestamptz,
  proximo_cobro timestamptz,
  gracia_usada_para timestamptz,
  revisada_at timestamptz,
  cancelada_por text check (cancelada_por is null or cancelada_por in ('miembra', 'terapeuta', 'sistema', 'mercadopago')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint membresia_suscripciones_una_por_persona unique (membresia_id, person_id)
);
create unique index if not exists membresia_suscripciones_preapproval on public.membresia_suscripciones (mp_preapproval_id) where mp_preapproval_id is not null;
create index if not exists membresia_suscripciones_revisar on public.membresia_suscripciones (revisada_at nulls first) where estado in ('pendiente', 'esperando_cobro', 'activa', 'con_problemas', 'rechazada');
create index if not exists membresia_suscripciones_de on public.membresia_suscripciones (user_id, membresia_id);
create index if not exists membresia_suscripciones_persona on public.membresia_suscripciones (person_id);
alter table public.membresia_suscripciones enable row level security;

-- 2) cobros
create table if not exists public.membresia_pagos (
  id uuid primary key default gen_random_uuid(),
  suscripcion_id uuid not null references public.membresia_suscripciones(id),
  membresia_id uuid not null references public.membresias(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  person_id uuid not null references public.persons(id),
  monto numeric(14,2) not null check (monto >= 0),
  moneda text,
  meses integer not null check (meses in (1, 12)),
  tipo text not null check (tipo in ('alta', 'renovacion')),
  mp_payment_id text not null unique,
  fecha timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists membresia_pagos_de on public.membresia_pagos (user_id, fecha desc);
create index if not exists membresia_pagos_suscripcion on public.membresia_pagos (suscripcion_id);
alter table public.membresia_pagos enable row level security;

-- permisos: leer sí (cada una lo suyo), escribir solo el servidor
revoke all on public.membresia_suscripciones from anon, authenticated;
revoke all on public.membresia_pagos from anon, authenticated;
grant select on public.membresia_suscripciones to authenticated;
grant select on public.membresia_pagos to authenticated;
grant all on public.membresia_suscripciones to service_role;
grant all on public.membresia_pagos to service_role;

drop policy if exists "membresia_suscripciones: la terapeuta ve las suyas" on public.membresia_suscripciones;
create policy "membresia_suscripciones: la terapeuta ve las suyas" on public.membresia_suscripciones
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "membresia_suscripciones: la miembra ve la suya" on public.membresia_suscripciones;
create policy "membresia_suscripciones: la miembra ve la suya" on public.membresia_suscripciones
  for select to authenticated using (person_id = public.mi_person_id());
drop policy if exists "membresia_pagos: la terapeuta ve los suyos" on public.membresia_pagos;
create policy "membresia_pagos: la terapeuta ve los suyos" on public.membresia_pagos
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "membresia_pagos: la miembra ve los suyos" on public.membresia_pagos;
create policy "membresia_pagos: la miembra ve los suyos" on public.membresia_pagos
  for select to authenticated using (person_id = public.mi_person_id());

create or replace function public.luma_membresia_suscripciones_fecha()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists luma_membresia_suscripciones_fecha on public.membresia_suscripciones;
create trigger luma_membresia_suscripciones_fecha before update on public.membresia_suscripciones
  for each row execute function public.luma_membresia_suscripciones_fecha();

-- 3) la regla que da y saca cursos
create or replace function public.luma_membresia_dar_acceso(p_sus uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  s record; c record; e record;
  v_hasta timestamptz;
  v_vivo boolean;
begin
  select * into s from membresia_suscripciones where id = p_sus;
  if not found then return; end if;
  v_hasta := s.acceso_hasta;
  v_vivo := v_hasta is not null and v_hasta > now();

  for c in
    select mc.course_id, co.estado, co.tipo
    from membresia_cursos mc join courses co on co.id = mc.course_id
    where mc.membresia_id = s.membresia_id and co.user_id = s.user_id
  loop
    select * into e from enrollments where course_id = c.course_id and person_id = s.person_id for update;
    if not found then
      -- curso nuevo para ella: solo si está al día y el curso está publicado y tiene aula
      if v_vivo and c.estado = 'publicado' and c.tipo is distinct from 'descargable' then
        insert into enrollments (course_id, person_id, terapeuta_id, modalidad, estado, fecha_vencimiento, origen_membresia)
        values (c.course_id, s.person_id, s.user_id, 'suscripcion', 'activa', v_hasta, s.membresia_id)
        on conflict (course_id, person_id) do nothing;
      end if;
    elsif e.estado = 'baja' then
      null; -- la terapeuta le quitó el acceso: la membresía no se lo devuelve
    elsif e.origen_membresia = s.membresia_id then
      -- ya viene de esta membresía: el vencimiento sigue a lo pagado (sube con cada cobro, baja con una devolución)
      if e.fecha_vencimiento is distinct from v_hasta or e.estado <> 'activa' then
        update enrollments set modalidad = 'suscripcion', estado = 'activa', fecha_vencimiento = coalesce(v_hasta, now())
        where id = e.id;
      end if;
    elsif v_vivo and e.origen_membresia is not null then
      -- viene de otra membresía: manda la que paga hasta más tarde
      if coalesce(e.fecha_vencimiento, now()) < v_hasta then
        update enrollments set origen_membresia = s.membresia_id, modalidad = 'suscripcion', estado = 'activa', fecha_vencimiento = v_hasta
        where id = e.id;
      end if;
    elsif v_vivo
      -- compra suelta: solo si ya no la tiene y no tiene un cobro automático propio en marcha
      and not (e.estado = 'activa' and (e.modalidad is distinct from 'suscripcion' or e.fecha_vencimiento is null or e.fecha_vencimiento > now()))
      and coalesce(e.suscripcion_estado, '') not in ('creando', 'pendiente', 'esperando_cobro', 'activa', 'con_problemas')
      -- una compra suelta en curso (pago con Mercado Pago o transferencia de los últimos 4 días) no se toca: si se activara
      -- por la membresía, al llegar su pago el sistema lo daría por cobrado y perdería el curso al terminar la membresía
      and not (e.estado = 'pendiente_pago' and e.updated_at > now() - interval '4 days')
    then
      -- el cupón reservado de una compra que no terminó no se consume por esto
      update enrollments set origen_membresia = s.membresia_id, modalidad = 'suscripcion', estado = 'activa', fecha_vencimiento = v_hasta,
        cupon_uso_id = null, cupon_codigo = null, cupon_porcentaje = null, cupon_meses = null, cupon_restaurar = false,
        precio_acordado = null, precio_acordado_usd = null
      where id = e.id;
    end if;
  end loop;

  -- cursos que ya no están en la membresía: se cortan hoy
  update enrollments en set fecha_vencimiento = now()
  where en.person_id = s.person_id and en.origen_membresia = s.membresia_id
    and (en.fecha_vencimiento is null or en.fecha_vencimiento > now())
    and not exists (select 1 from membresia_cursos mc where mc.membresia_id = s.membresia_id and mc.course_id = en.course_id);
end $$;
revoke all on function public.luma_membresia_dar_acceso(uuid) from public, anon, authenticated;
grant execute on function public.luma_membresia_dar_acceso(uuid) to service_role;

-- 4) sumar o sacar un curso de la membresía
create or replace function public.luma_membresia_cursos_cambio()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if tg_op = 'INSERT' then
    for r in select id from membresia_suscripciones where membresia_id = new.membresia_id and acceso_hasta > now() loop
      perform luma_membresia_dar_acceso(r.id);
    end loop;
    return new;
  end if;
  -- DELETE: se corta a quien lo tenía por esta membresía…
  update enrollments set fecha_vencimiento = now()
  where course_id = old.course_id and origen_membresia = old.membresia_id
    and (fecha_vencimiento is null or fecha_vencimiento > now());
  -- …y si alguna lo tiene por otra membresía al día, esa se lo vuelve a dar
  for r in
    select ms.id from membresia_suscripciones ms
    join membresia_cursos mc on mc.membresia_id = ms.membresia_id and mc.course_id = old.course_id
    where ms.membresia_id <> old.membresia_id and ms.acceso_hasta > now()
      and ms.person_id in (select person_id from enrollments where course_id = old.course_id)
  loop
    perform luma_membresia_dar_acceso(r.id);
  end loop;
  return old;
end $$;
revoke all on function public.luma_membresia_cursos_cambio() from public, anon, authenticated;
drop trigger if exists luma_membresia_cursos_cambio on public.membresia_cursos;
create trigger luma_membresia_cursos_cambio after insert or delete on public.membresia_cursos
  for each row execute function public.luma_membresia_cursos_cambio();

-- 5) una inscripción que pasa a ser compra suelta deja de depender de la membresía
create or replace function public.luma_membresia_soltar_inscripcion()
returns trigger language plpgsql set search_path = public as $$
begin
  -- marca cuándo empezó a comprar (para que la membresía no le pise una compra en curso)
  -- (cada vez que se escribe como pendiente: volver a tocar «comprar» también cuenta)
  if new.estado = 'pendiente_pago' then
    new.updated_at := now();
  end if;
  if new.origen_membresia is not null and (
       new.modalidad is distinct from 'suscripcion'   -- curso de por vida
    or new.fecha_vencimiento is null                  -- sin vencimiento
    or new.estado = 'pendiente_pago'                  -- empezó a comprarlo aparte
  ) then
    new.origen_membresia := null;
  end if;
  return new;
end $$;
drop trigger if exists luma_membresia_soltar_inscripcion on public.enrollments;
create trigger luma_membresia_soltar_inscripcion before insert or update on public.enrollments
  for each row execute function public.luma_membresia_soltar_inscripcion();

create or replace function public.luma_membresia_soltar_por_pago()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.enrollment_id is not null then
    update enrollments set origen_membresia = null where id = new.enrollment_id and origen_membresia is not null;
  end if;
  return new;
end $$;
revoke all on function public.luma_membresia_soltar_por_pago() from public, anon, authenticated;
drop trigger if exists luma_membresia_soltar_por_pago on public.course_payments;
create trigger luma_membresia_soltar_por_pago after insert on public.course_payments
  for each row execute function public.luma_membresia_soltar_por_pago();

-- red de seguridad: una inscripción de membresía nunca puede quedar "para siempre"
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'enrollments_membresia_con_vencimiento') then
    alter table public.enrollments add constraint enrollments_membresia_con_vencimiento
      check (origen_membresia is null or (modalidad = 'suscripcion' and fecha_vencimiento is not null));
  end if;
end $$;

notify pgrst, 'reload schema';

-- 7) control: tiene que dar todo "true"
select
  to_regclass('public.membresia_suscripciones') is not null as suscripciones_creada,
  to_regclass('public.membresia_pagos') is not null as pagos_creada,
  (select relrowsecurity from pg_class where oid = 'public.membresia_suscripciones'::regclass) as seguridad_suscripciones,
  (select relrowsecurity from pg_class where oid = 'public.membresia_pagos'::regclass) as seguridad_pagos,
  not has_table_privilege('authenticated', 'public.membresia_suscripciones', 'insert') as solo_servidor_escribe,
  not has_table_privilege('anon', 'public.membresia_pagos', 'select') as cerrada_para_afuera,
  not has_function_privilege('authenticated', 'public.luma_membresia_dar_acceso(uuid)', 'execute') as acceso_solo_servidor,
  exists (select 1 from pg_trigger where tgname = 'luma_membresia_cursos_cambio') as cursos_sincronizados,
  exists (select 1 from pg_constraint where conname = 'enrollments_membresia_con_vencimiento') as nunca_para_siempre;
