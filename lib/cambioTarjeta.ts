// Cambiar la tarjeta del cobro automático del plan de Luma. Cálculos puros (sin red), con tests en cambioTarjeta.test.mjs.
//
// QUÉ HACE, PASO A PASO
// 1. En Ajustes → Tu plan, quien tiene cobro automático andando (prueba, al día o en días de gracia) ve «Cambiar tarjeta».
// 2. El servidor arma una suscripción NUEVA del mismo plan y precio en Mercado Pago, que se autoriza con la tarjeta nueva.
// 3. Si todavía le quedan días pagos: NO se cobra ahora. El primer cobro con la tarjeta nueva sale el día que vence
//    lo que ya pagó (la misma fecha de siempre). Así nunca paga dos veces el mismo mes ni pierde días.
//    Si ya venció (días de gracia): se cobra en el momento y ese cobro suma el mes desde que venció.
// 4. Recién cuando Mercado Pago confirma la nueva, se cancela la vieja (si la cancelación falla, se reintenta
//    cada hora y no se suelta la vieja hasta confirmarla cancelada).
// 5. Si se arrepiente en Mercado Pago o cierra la pestaña, la suscripción vieja sigue igual: no se rompe nada.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA CADA UNA
// 1. Doble toque / spam de clics → el botón se bloquea mientras prepara el link (useAccionUnica / estado `yendo`).
// 2. Dos pestañas → cada una arma su link; si autoriza las dos, buscarEnPlanes se queda con la más nueva y cancela la otra.
// 3. Cobro doble el día del vencimiento → el primer cobro nuevo sale ANTES (días redondeados para abajo), nunca después;
//    la vieja se cancela al autorizar la nueva, y si igual entran dos cobros cerca, se le avisa a Priscila.
// 4. Pierde días → cada cobro aprobado suma un mes desde su vencimiento (anotarCobros), no desde el día del cobro.
// 5. La vieja cobró justo antes de cancelarla → se anotan sus cobros antes de soltarla (no se pierde ese mes).
// 6. Mercado Pago no responde al cancelar → no se suelta la vieja: se reintenta en la próxima revisión.
// 7. Vuelve de Mercado Pago sin terminar → la pantalla de vuelta busca la nueva; si no está, dice que nada cambió.
// 8. Mercado Pago agrega parámetros a la dirección de vuelta → el id del plan se lee solo con sus caracteres válidos.
// 9. Sesión vencida → 401 con mensaje «Iniciá sesión de nuevo».
// 10. Sin internet → mensaje con salida (volver a probar), el botón se libera.
// 11. Plan anual o pago único (sin tarjeta) → no ve el botón.
// 12. Canceló el cobro automático → no ve el botón (ve «Volver a activar»).
// 13. Ya venció del todo → no ve el botón (ve «Renovar»).
// 14. Fechas null/NaN → 0 días (se cobra en el momento solo si de verdad ya venció; ver diasHastaPrimerCobro).
// 15. Más de 30 días pagos (Mercado Pago no acepta más) → tope 30: cobra un poco antes, pero suma desde el vencimiento.
// 16. Recarga o "atrás" a mitad → no hay estado a medias en Luma: todo lo decide lo que dice Mercado Pago.
// 17. Cambio de zona horaria / medianoche → todo se calcula en milisegundos UTC, no en días de calendario locales.

const DIA = 86400000
export const MAX_DIAS_MP = 30

type Estado = { tipo: string; automatico: boolean }

/** ¿Puede cambiar la tarjeta? Solo con cobro automático andando (prueba, al día o en días de gracia). */
export function puedeCambiarTarjeta(e: Estado | null | undefined): boolean {
  if (!e || !e.automatico) return false
  return e.tipo === 'pago' || e.tipo === 'prueba' || e.tipo === 'gracia'
}

/**
 * Días hasta el primer cobro de la suscripción nueva (prueba gratis de Mercado Pago).
 * Se redondea PARA ABAJO: el cobro nuevo sale el mismo día o unas horas antes del vencimiento, nunca después
 * (si saliera después, quedaría unas horas "vencida" y Mercado Pago de la vieja podría cobrar también).
 * Cobrar unas horas antes no le hace perder nada: el mes se suma desde su vencimiento.
 * 0 = se cobra en el momento.
 */
export function diasHastaPrimerCobro(hasta: string | number | Date | null | undefined, ahora: number = Date.now()): number {
  if (hasta === null || hasta === undefined || hasta === '') return 0
  const t = hasta instanceof Date ? hasta.getTime() : typeof hasta === 'number' ? hasta : new Date(hasta).getTime()
  if (!Number.isFinite(t) || !Number.isFinite(ahora)) return 0
  const dias = Math.floor((t - ahora) / DIA)
  return Math.max(0, Math.min(MAX_DIAS_MP, dias))
}

/** El id del plan de Mercado Pago que viene en la vuelta (?tarjeta=…). Solo letras y números; si no, null. */
export function idPlanDeVuelta(valor: string | null | undefined): string | null {
  const m = String(valor || '').match(/^[0-9a-zA-Z]{10,64}/)
  return m ? m[0] : null
}

/** Texto que explica qué va a pasar, antes de mandarla a Mercado Pago. `fecha` ya formateada (p. ej. "29 de diciembre"). */
export function textoCambioTarjeta(tipo: string, fecha: string | null): string {
  if (tipo === 'gracia') return 'Tu plan ya venció y Mercado Pago no pudo cobrarlo. Con la tarjeta nueva se cobra en el momento y el mes nuevo cuenta desde que venció: no pagás de más.'
  if (tipo === 'prueba') return `No se te cobra nada ahora. El primer cobro sale${fecha ? ` el ${fecha}` : ' cuando termina tu prueba'} con la tarjeta nueva.`
  return `No se te cobra nada ahora. Tu próximo cobro sale${fecha ? ` el ${fecha}` : ' el día que vence tu plan'}, como siempre, pero con la tarjeta nueva. Nunca se cobra dos veces el mismo mes.`
}
