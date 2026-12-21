// Precios escritos por la terapeuta: se MUESTRAN con punto de miles ("25.000") pero se GUARDAN como número entero (25000),
// que es lo que lee Mercado Pago. El punto es solo visual. Lógica pura: npm run test:plata
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITAN
// · Escribe con puntos "25.000" o sin "25000" → 25000 en los dos casos.
// · Pega "$ 25.000,00" o "25000.50" → los centavos (coma o punto con 1-2 dígitos al final) se descartan: 25000.
//   (Sin esto, "25.000,00" quedaba en 2.500.000.)
// · Letras, espacios, signo $ → se ignoran.          · Vacío → null (la pantalla decide si es 0 o "sin precio").
// · Números gigantes → tope (por defecto 99.999.999) para que no se escape un cero de más sin querer.
// · Negativos → no existen (el signo menos se ignora).
// · Cursor: al reformatear, el cursor queda después del mismo dígito en que estaba (posicionCursor).

export const TOPE_PLATA = 99_999_999

export function leerPlata(texto: unknown, tope = TOPE_PLATA): number | null {
  let s = String(texto ?? '').trim()
  // centavos al final: con coma siempre (",5" ",50"). Con punto SOLO si antes hay 4 o más dígitos seguidos ("25000.50"):
  // así "2.50" (borrar un cero de "2.500" mientras escribe) se lee 250 y no 2 pesos.
  s = s.replace(/,\d{0,2}\s*$/, '')
  if (/\d{4,}\.\d{1,2}\s*$/.test(s) && !/\.\d{3}/.test(s)) s = s.replace(/\.\d{1,2}\s*$/, '')
  const dig = s.replace(/\D/g, '')
  if (!dig) return null
  return Math.min(tope, Number(dig.replace(/^0+(?=\d)/, '')))
}

export function mostrarPlata(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return ''
  return Math.round(Math.abs(Number(n))).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** Dónde dejar el cursor después de reformatear: tras la misma cantidad de dígitos que tenía a su izquierda. */
export function posicionCursor(formateado: string, digitosAntes: number): number {
  if (digitosAntes <= 0) return 0
  let vistos = 0
  for (let i = 0; i < formateado.length; i++) {
    if (/\d/.test(formateado[i])) vistos++
    if (vistos === digitosAntes) return i + 1
  }
  return formateado.length
}
