// Cuándo vence una entrega (lectura escrita, audio, etc.).
//
// QUÉ HACE
// 1. Si la terapeuta agendó la entrega para un día POSTERIOR al día en que la cargó,
//    vence al final de ese día elegido (23:59 hora local). Ej: hoy 20, agendada para el 24 → vence el 24.
// 2. Si la agendó para el mismo día en que la cargó (o una fecha pasada, o no hay fecha),
//    vence cuando se cumple el plazo del servicio contado desde que se pidió (created_at + plazo_horas).
//    Así siguen funcionando las reservas de la página pública, que llegan con la fecha del día.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITAN
// - fecha null / vacía / mal escrita → se usa created_at + plazo.
// - created_at null / inválido → se toma "ahora" como momento del pedido (no NaN).
// - created_at sin zona horaria (Supabase a veces lo devuelve así) → se asume UTC.
// - plazo 0, negativo, NaN o null → 48 h por defecto.
// - fecha con hora pegada ("2026-12-24T00:00:00") → se usan solo los primeros 10 caracteres.
// - Cruce de medianoche / zona horaria: el día se compara en hora local, igual que el resto del panel.
// - Fecha elegida anterior a la creación → no se adelanta el vencimiento: manda el plazo.

const HORA = 3600000

function fechaLocal(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function momentoPedido(createdAt: string | null | undefined, ahora = Date.now()): Date {
  const c = createdAt || ''
  if (!c) return new Date(ahora)
  const d = new Date(/[+Z]/.test(c.slice(10)) ? c : c + '+00:00')
  return isNaN(d.getTime()) ? new Date(ahora) : d
}

/** Momento (ms) en que vence la entrega. */
export function venceEntrega(fecha: string | null | undefined, createdAt: string | null | undefined, plazoHoras: unknown, ahora = Date.now()): number {
  const pedido = momentoPedido(createdAt, ahora)
  const plazo = Number(plazoHoras) > 0 ? Number(plazoHoras) : 48
  const porPlazo = pedido.getTime() + plazo * HORA
  const f = String(fecha || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return porPlazo
  // agendada para un día posterior al pedido: vence al terminar ese día
  if (f > fechaLocal(pedido)) {
    const finDia = new Date(f + 'T23:59:59').getTime()
    if (!isNaN(finDia)) return finDia
  }
  return porPlazo
}
