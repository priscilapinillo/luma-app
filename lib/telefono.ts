// Revisa un número de WhatsApp antes de guardarlo. Lo usan el servidor (que decide) y las páginas (que avisan antes).
// Lógica pura, sin React ni base: npm run test:telefono
//
// QUÉ HACE, PASO A PASO:
//  1) saca espacios, guiones, puntos, paréntesis y barras; un + o un 00 del principio se toman como "internacional";
//  2) si queda algo que no sea número → avisa que lleva solo números;
//  3) mira cuántos dígitos tiene y devuelve el problema con un mensaje claro y un ejemplo, o el número limpio;
//  4) Argentina: si escribieron 54 + 10 dígitos (sin el 9 de celulares), se agrega el 9, que WhatsApp necesita.
//
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  · vacío, null, undefined o un número (no texto) → se trata como texto vacío o se convierte, nunca tira error
//  · con espacios, guiones, paréntesis o "+54 9 223…" → se limpian antes de contar
//  · con letras o emojis ("223-abc") → mensaje "solo números", no se intenta adivinar
//  · empieza con 0 ("0223…") → se explica que va sin el 0 y con código de país
//  · sin código de país (8 a 10 dígitos, lo más común: "2236789012") → se explica que falta, con el ejemplo de Argentina
//  · número argentino con el 15 y sin código de país ("11 15 2345 6789") → mismo aviso, que explica que va sin el 15
//  · le faltan muchos dígitos (menos de 8) → "le faltan dígitos"
//  · dígitos de más (más de 15, el máximo mundial) → "tiene dígitos de más"
//  · 00 internacional ("0054…") → se toma como el +
//  · Argentina sin el 9 ("542236789012") → se agrega el 9 (WhatsApp no abre el chat sin él)
//  · textos enormes pegados → se corta a 40 caracteres antes de mirar, así no se procesa basura gigante
//  · el servidor y la página usan esta misma función → lo que la página deja pasar, el servidor lo acepta, y al revés
export type ProblemaCelular = 'vacio' | 'letras' | 'cero' | 'sin_pais' | 'corto' | 'largo'
export type RevisionCelular = { ok: true; numero: string } | { ok: false; problema: ProblemaCelular; mensaje: string }

const EJ = 'Ej: 5492236789012'
export const MENSAJES_CELULAR: Record<ProblemaCelular, string> = {
  vacio: 'Escribí tu WhatsApp.',
  letras: `El WhatsApp lleva solo números. ${EJ}.`,
  cero: `Escribilo sin el 0 del principio y con el código de país. ${EJ} (Argentina).`,
  sin_pais: `Falta el código de país. En Argentina va 549 y tu número sin 0 ni 15. ${EJ}.`,
  corto: `A este número le faltan dígitos. Revisalo. ${EJ}.`,
  largo: `Este número tiene dígitos de más. Revisalo. ${EJ}.`,
}

export function revisarCelular(texto: unknown): RevisionCelular {
  const crudo = String(texto ?? '').slice(0, 40).trim()
  const mal = (problema: ProblemaCelular): RevisionCelular => ({ ok: false, problema, mensaje: MENSAJES_CELULAR[problema] })
  let s = crudo.replace(/[\s\-().\/]/g, '')
  if (!s) return mal('vacio')
  let internacional = false
  if (s.startsWith('+')) { internacional = true; s = s.slice(1) }
  else if (s.startsWith('00')) { internacional = true; s = s.slice(2) }
  if (!/^\d+$/.test(s)) return mal('letras')
  if (!internacional && s.startsWith('0')) return mal('cero')
  if (s.length < 8) return mal('corto')
  if (s.length <= 10) return mal('sin_pais')
  if (s.length > 15) return mal('largo')
  // número argentino escrito "a la antigua", con el 15 y sin código de país: 11 15 2345 6789 / 223 15 678 9012
  if (!internacional && s.length === 12 && /^(?:11|[23]\d{1,3})15\d{6,8}$/.test(s)) return mal('sin_pais')
  if (s.startsWith('54') && !s.startsWith('549') && s.length === 12) s = '549' + s.slice(2)
  return { ok: true, numero: s }
}
