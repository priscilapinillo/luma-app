// Colores del Wrapped Brujil: UN solo diseño, el Blue Hour de Luma (los mismos tokens de .panel-luma en
// app/globals.css). No depende de la plantilla de cada profesional: la plantilla solo define su "energía".
//
// Fondo claro de hora azul (lavanda → crema → azul atardecer) con grano, brillos blancos y destellos dorados.
// Contraste: el texto principal es la tinta #27344A sobre fondos claros (más de 8:1); el secundario #4C5580 (más de 5:1).
export type PaletaWrapped = {
  fondo: string; fondo2: string; fondo3: string; superficie: string
  acento: string; label: string; texto: string; suave: string; chip: string
  brillo: string; brilloSuave: string; estrella: string; dorado: string; sobreAcento: string
}

export const PALETA_WRAPPED: PaletaWrapped = {
  fondo: '#DCD3E6',      // lavanda (saludo-bg del panel)
  fondo2: '#C9BEDA',     // lavanda más profunda
  fondo3: '#8E95BE',     // azul atardecer (mezcla de #626B91 y #A99BB8)
  superficie: '#F5EEE4', // crema
  acento: '#4C5580',     // azul Blue Hour
  label: '#A65A6E',      // rosa viejo profundo (--pink del panel)
  texto: '#27344A',      // tinta
  suave: '#4C5580',
  chip: 'rgba(255,252,247,0.72)',
  brillo: 'rgba(255,252,247,0.85)',
  brilloSuave: 'rgba(214,166,165,0.45)', // rosa viejo #D6A6A5
  estrella: '#FFFCF7',
  dorado: '#B8862F',     // la línea dorada del marco
  sobreAcento: '#FFFCF7',
}

/** Se mantiene la firma por compatibilidad: siempre devuelve la paleta Blue Hour. */
export const paletaWrapped = (): PaletaWrapped => PALETA_WRAPPED

export const CARTA_ARQUETIPO: Record<string, string> = {
  emperatriz: '/wrapped/cartas/emperatriz.webp',
  mago: '/wrapped/cartas/mago.webp',
  carro: '/wrapped/cartas/carro.webp',
  loco: '/wrapped/cartas/loco.webp',
}

/** Las mismas cartas en PNG: solo para la imagen de compartir (todos los celulares pueden dibujar PNG en canvas). */
export const CARTA_PNG: Record<string, string> = {
  emperatriz: '/wrapped/cartas/png/emperatriz.png',
  mago: '/wrapped/cartas/png/mago.png',
  carro: '/wrapped/cartas/png/carro.png',
  loco: '/wrapped/cartas/png/loco.png',
}
