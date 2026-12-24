-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- REGALOS · si se cancela el turno, el regalo vuelve · diciembre 2026
-- Se puede correr más de una vez sin problema. Supabase → SQL Editor → pegar todo → Run.
--
-- EL PROBLEMA
-- Un regalo que cubre la sesión entera (100%) queda "usado" apenas se reserva el turno (se marca pagado al toque).
-- Si después ese turno se cancela, el regalo seguía gastado: quien lo recibió no podía volver a reservar.
--
-- QUÉ CAMBIA
-- 1. Turno cancelado (o reserva vencida) que se había pagado ENTERO con un regalo → el regalo vuelve a estar disponible.
--    Solo regalos y solo si el turno no costó nada: un cupón común o un regalo parcial pagado con plata no se toca
--    (ahí hubo un cobro real; si se devuelve la plata, la terapeuta decide).
-- 2. Si ese turno se "des-cancela" y sigue pagado, el regalo se vuelve a marcar usado (nunca queda usable dos veces;
--    si mientras tanto ya se había usado en otro turno, queda anotado como "fuera de cupo" para que se vea).
-- 3. Todo lo demás queda igual que antes.
-- ════════════════════════════════════════════════════════════════════════════════════════════════

create or replace function public.luma_cupon_sigue_turno()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if new.cupon_uso_id is null then return new; end if;
  if new.estado_sesion in ('cancelada', 'reserva_vencida') and old.estado_sesion is distinct from new.estado_sesion then
    perform luma_liberar_cupon(new.cupon_uso_id);
    -- regalo que cubría todo (turno sin cobro): vuelve a estar disponible
    update cupon_usos u set estado = 'liberado', liberado_at = now()
      from cupones c
     where u.id = new.cupon_uso_id and c.id = u.cupon_id and c.regalo
       and u.estado = 'confirmado' and coalesce(u.precio_final, 0) = 0;
  elsif old.estado_sesion in ('cancelada', 'reserva_vencida') and new.estado_sesion not in ('cancelada', 'reserva_vencida')
        and new.estado_pago = 'pagado' then
    -- se des-canceló un turno que ya estaba pagado: el cupón/regalo vuelve a contar como usado
    perform luma_confirmar_cupon(new.cupon_uso_id);
  elsif new.estado_pago = 'pagado' and old.estado_pago is distinct from 'pagado' then
    perform luma_confirmar_cupon(new.cupon_uso_id);
  end if;
  return new;
end $function$;

-- ── CONTROL (tiene que dar true) ──
select position('c.regalo' in pg_get_functiondef('public.luma_cupon_sigue_turno'::regproc)) > 0 as regalo_vuelve_si_se_cancela;
