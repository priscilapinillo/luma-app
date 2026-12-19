// Los 3 medios de pago de Ajustes → Cobros: nombre, descripción y color fijo de cada tarjeta (como las secciones del paso 5).
// Colores distintos entre sí y de la paleta de Luma, para que de un vistazo se sepa cuál es cuál (además del nombre: nunca solo color).
export const MEDIOS_COBRO = {
  mp: { nombre: 'Mercado Pago', desc: 'Cobrás con tarjeta, débito o dinero en cuenta. Te llega directo a tu Mercado Pago.', color: '#4C7FB5' },
  transferencia: { nombre: 'Transferencia', desc: 'Te pagan a tu alias o CBU y te mandan el comprobante.', color: '#7F9A78' },
  dolares: { nombre: 'Dólares', desc: 'Para consultantes y alumnas de otros países (opcional).', color: '#D0A55E' },
} as const

// Video de YouTube: cómo conseguir el Access Token de Mercado Pago (sin el ?si=…, que solo rastrea quién compartió el link)
export const TUTORIAL_TOKEN_MP = 'https://youtu.be/5Epdn0oG914'
