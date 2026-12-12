// Registro de las secciones de la página de reservas: un solo lugar para nombre, descripción y color fijo (idea 3).
// El orden y el mini mapa (idea 11) también van a salir de acá. Blog y Membresía ya tienen su color reservado.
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
  blog: { nombre: 'Blog', desc: 'Tus artículos', color: '#7F9A78' },
  membresia: { nombre: 'Membresía', desc: 'Tu comunidad', color: '#B0557A' },
}
