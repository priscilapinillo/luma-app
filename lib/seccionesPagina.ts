// Registro de las secciones de la página de reservas: un solo lugar para nombre, descripción y color fijo (idea 3).
// El orden y el mini mapa (idea 11) también salen de acá. Membresía ya tiene su color reservado.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: dos vecinas del mismo color → cada sección tiene un color que no usa ninguna otra,
// así nunca se repiten, estén en el orden que estén (lo cuida un test) · modo oscuro → el color se mezcla con el fondo de la
// tarjeta, no se pinta pleno, y los textos siguen siendo los del panel · sección desconocida → no existe en el tipo.
export type IdSeccion = 'como_funciona' | 'destacado' | 'reservas' | 'sobre_mi' | 'anuncio' | 'testimonios' | 'faq' | 'disponibilidad' | 'blog' | 'membresia'

export const SECCIONES: Record<IdSeccion, { nombre: string; desc: string; color: string }> = {
  como_funciona: { nombre: 'Cómo funciona', desc: '3 pasos cortos debajo de tu portada', color: '#5B6F95' },
  sobre_mi: { nombre: 'Sobre mí', desc: 'Tu bio, tus valores y un video o fotos', color: '#CF8F8D' },
  disponibilidad: { nombre: 'Disponibilidad', desc: 'Calendario con tus horarios libres (los del bloque 3)', color: '#4F8E96' },
  testimonios: { nombre: 'Testimonios', desc: 'Opiniones de tus consultantes', color: '#9A86B8' },
  faq: { nombre: 'Preguntas frecuentes', desc: 'Respondé dudas antes de que pregunten', color: '#D0A55E' },
  destacado: { nombre: 'Servicio destacado', desc: 'Arriba de todo en tu página: tu puerta de entrada', color: '#7C4F73' },
  anuncio: { nombre: 'Anuncio con cuenta regresiva', desc: 'Para algo que se viene. Se oculta solo cuando llega la fecha', color: '#C7764F' },
  reservas: { nombre: 'Reservas', desc: 'Tus servicios, cursos y links', color: '#27344A' },
  blog: { nombre: 'Blog', desc: 'Tus 2 últimos artículos y un «Ver más»', color: '#7F9A78' },
  membresia: { nombre: 'Membresía', desc: 'Una invitación a tu membresía. Se elige y se escribe en Cursos > Membresías', color: '#B0557A' },
}

// ─── Orden de las secciones (idea 11) ───
// QUÉ HACE: ordenValido toma lo guardado y devuelve SIEMPRE la lista completa, sin repetidas. Vacío = el orden de siempre.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: null, texto, objeto o números → orden de siempre · secciones que ya no existen o
// repetidas → se ignoran · falta una (porque Luma sumó una sección nueva después) → entra en su lugar de siempre, justo
// después de su vecina de arriba · Reservas no está en la lista → se agrega: nunca puede quedar afuera · quedó igual al
// original → se guarda vacío, así los cambios futuros de Luma también le llegan · portada y cierre → no están en la lista,
// no se mueven · mover fuera de los bordes → no cambia nada.
export const ORDEN_ORIGINAL = ['como_funciona', 'destacado', 'reservas', 'membresia', 'sobre_mi', 'blog', 'anuncio', 'testimonios', 'faq'] as const
export type IdOrdenable = (typeof ORDEN_ORIGINAL)[number]

export function ordenValido(guardado: unknown): IdOrdenable[] {
  const original: readonly string[] = ORDEN_ORIGINAL
  const r = Array.isArray(guardado) ? [...new Set(guardado)].filter((x): x is IdOrdenable => original.includes(x)) : []
  ORDEN_ORIGINAL.forEach((id, i) => {
    if (r.includes(id)) return
    const vecina = i ? r.indexOf(ORDEN_ORIGINAL[i - 1]) : -1
    r.splice(vecina + 1, 0, id)
  })
  return r
}
export const esOrdenOriginal = (orden: unknown) => ordenValido(orden).join() === ORDEN_ORIGINAL.join()
export const ordenParaGuardar = (orden: unknown): IdOrdenable[] => esOrdenOriginal(orden) ? [] : ordenValido(orden)

export function llevarA<T>(lista: T[], desde: number, hasta: number): T[] {
  const h = Math.max(0, Math.min(lista.length - 1, hasta))
  if (desde < 0 || desde >= lista.length || !Number.isInteger(h) || h === desde) return lista
  const r = [...lista]
  r.splice(h, 0, ...r.splice(desde, 1))
  return r
}
