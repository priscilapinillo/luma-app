-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- LUMA · Membresías (idea 10) · parte 3b: pagar por transferencia o en dólares · 13/12/2026
-- Lo corre Priscila en Supabase (SQL Editor), DESPUÉS de SQL-membresia-3.sql. Se puede correr más de una vez.
--
-- Qué hace:
--  1) Precio en dólares de la membresía (opcional, mensual y anual), igual que el precio en dólares de los cursos.
--  2) Cada miembra guarda cómo paga: Mercado Pago automático, Mercado Pago pago a pago ("mp_unico": acepta dinero en
--     cuenta, sin renovación automática), transferencia, dólares o WhatsApp.
--  3) Estados nuevos: "por_confirmar" (avisó que pagó y la terapeuta todavía no lo confirmó) y "manual"
--     (al día con un pago que confirmó la terapeuta). El acceso sigue dependiendo SOLO de la fecha pagada.
--  3b) Cambio de precio: la terapeuta elige si las miembras mantienen su precio o pasan al nuevo (aviso en su cuenta).
--  4) Los cobros a mano se anotan en membresia_pagos sin número de Mercado Pago, con el método y los dólares aparte
--     (los dólares nunca se suman a los pesos, como en los cursos).
-- ───────────────────────────────────────────────────────────────────────────────────────────────

-- 1) precio en dólares
alter table public.membresias add column if not exists precio_usd_mensual numeric(14,2);
alter table public.membresias add column if not exists precio_usd_anual numeric(14,2);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'membresias_precio_usd_ok') then
    alter table public.membresias add constraint membresias_precio_usd_ok check (
      (precio_usd_mensual is null or (precio_usd_mensual > 0 and precio_usd_mensual <= 1000000))
      and (precio_usd_anual is null or (precio_usd_anual > 0 and precio_usd_anual <= 1000000)));
  end if;
end $$;
grant insert (precio_usd_mensual, precio_usd_anual) on public.membresias to authenticated;
grant update (precio_usd_mensual, precio_usd_anual) on public.membresias to authenticated;

-- 2) y 3) cómo paga cada miembra y estados nuevos
alter table public.membresia_suscripciones add column if not exists metodo text not null default 'mercadopago';
alter table public.membresia_suscripciones add column if not exists aviso_pago_at timestamptz;
alter table public.membresia_suscripciones add column if not exists monto_usd numeric(14,2);
-- aviso en Mi cuenta cuando la terapeuta cambia el precio y elige que ellas también paguen el nuevo
alter table public.membresia_suscripciones add column if not exists aviso text;
alter table public.membresia_suscripciones drop constraint if exists membresia_suscripciones_metodo_ok;
alter table public.membresia_suscripciones add constraint membresia_suscripciones_metodo_ok
  check (metodo in ('mercadopago', 'mp_unico', 'transferencia', 'usd', 'whatsapp'));
alter table public.membresia_suscripciones drop constraint if exists membresia_suscripciones_estado_check;
alter table public.membresia_suscripciones add constraint membresia_suscripciones_estado_check
  check (estado is null or estado in ('creando', 'pendiente', 'esperando_cobro', 'activa', 'con_problemas', 'rechazada', 'cancelada', 'por_confirmar', 'manual'));
create index if not exists membresia_suscripciones_por_confirmar on public.membresia_suscripciones (user_id, aviso_pago_at) where estado = 'por_confirmar';

-- 4) cobros a mano
alter table public.membresia_pagos alter column mp_payment_id drop not null;
alter table public.membresia_pagos add column if not exists metodo text not null default 'mercadopago';
alter table public.membresia_pagos add column if not exists monto_usd numeric(14,2);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'membresia_pagos_metodo_ok') then
    alter table public.membresia_pagos add constraint membresia_pagos_metodo_ok
      check (metodo in ('mercadopago', 'transferencia', 'usd', 'whatsapp'));
  end if;
  -- un cobro de Mercado Pago siempre tiene su número; uno a mano, nunca
  if not exists (select 1 from pg_constraint where conname = 'membresia_pagos_numero_ok') then
    alter table public.membresia_pagos add constraint membresia_pagos_numero_ok
      check ((metodo = 'mercadopago') = (mp_payment_id is not null));
  end if;
end $$;

notify pgrst, 'reload schema';

-- control: tiene que dar todo "true"
select
  exists (select 1 from information_schema.columns where table_name = 'membresias' and column_name = 'precio_usd_mensual') as precio_en_dolares,
  has_column_privilege('authenticated', 'public.membresias', 'precio_usd_mensual', 'update') as se_puede_cargar,
  exists (select 1 from pg_constraint where conname = 'membresia_suscripciones_metodo_ok' and pg_get_constraintdef(oid) like '%mp_unico%') as metodo_de_pago,
  exists (select 1 from information_schema.columns where table_name = 'membresia_suscripciones' and column_name = 'aviso') as aviso_de_precio,
  exists (select 1 from pg_constraint where conname = 'membresia_suscripciones_estado_check' and pg_get_constraintdef(oid) like '%por_confirmar%') as estados_nuevos,
  (select is_nullable = 'YES' from information_schema.columns where table_name = 'membresia_pagos' and column_name = 'mp_payment_id') as cobros_a_mano,
  not has_table_privilege('authenticated', 'public.membresia_pagos', 'insert') as solo_servidor_anota;
