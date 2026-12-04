// Wrapped Brujil · símbolos dibujados en código (nada de emojis ni imágenes).
// Cada símbolo es una lista de trazos SVG en una caja de 100 × 100. La misma definición se usa:
// - en pantalla, como <svg> (components/wrapped/Simbolo.tsx), y
// - en la imagen para compartir, con Path2D sobre canvas (lib/wrapped/imagen.ts).
// Así lo que se ve y lo que se descarga son idénticos.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - Navegador sin Path2D (muy viejo): imagen.ts lo detecta y omite el símbolo; el resto de la imagen sale igual.
// - Colores de cualquier plantilla: los trazos no tienen color propio, lo pone quien dibuja (siempre con contraste).
// - Estrellas "al azar" distintas en cada carga (y en servidor vs navegador): se usan con semilla fija → siempre iguales.
import type { ArquetipoId } from './config.ts'

export type Trazo = { d: string; modo: 'linea' | 'relleno'; ancho?: number; opacidad?: number }
export type IdSimbolo =
  | ArquetipoId | 'destello' | 'luna' | 'reloj' | 'circulo' | 'cartas' | 'hora' | 'llama' | 'constelacion' | 'pluma' | 'fases' | 'paleta' | 'moneda' | 'libro' | 'candado'

const circ = (cx: number, cy: number, r: number) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0Z`
export const DESTELLO = 'M50 0 C53 30 70 47 100 50 C70 53 53 70 50 100 C47 70 30 53 0 50 C30 47 47 30 50 0Z'
const destelloEn = (cx: number, cy: number, s: number) =>
  `M${cx} ${cy - s} C${cx + s * 0.06} ${cy - s * 0.4} ${cx + s * 0.4} ${cy - s * 0.06} ${cx + s} ${cy} C${cx + s * 0.4} ${cy + s * 0.06} ${cx + s * 0.06} ${cy + s * 0.4} ${cx} ${cy + s} C${cx - s * 0.06} ${cy + s * 0.4} ${cx - s * 0.4} ${cy + s * 0.06} ${cx - s} ${cy} C${cx - s * 0.4} ${cy - s * 0.06} ${cx - s * 0.06} ${cy - s * 0.4} ${cx} ${cy - s}Z`

export const SIMBOLOS: Record<IdSimbolo, Trazo[]> = {
  // ── arquetipos ──
  emperatriz: [ // corona con tres puntas y destello arriba
    { d: 'M18 72 L13 36 L34 52 L50 26 L66 52 L87 36 L82 72 Z', modo: 'linea', ancho: 3 },
    { d: 'M18 82 H82', modo: 'linea', ancho: 3 },
    { d: circ(13, 34, 3.5) + circ(50, 24, 3.5) + circ(87, 34, 3.5), modo: 'relleno' },
    { d: destelloEn(50, 56, 7), modo: 'relleno' },
  ],
  mago: [ // infinito sobre la varita
    { d: 'M50 26 C44 14 26 14 26 26 C26 38 44 38 50 26 C56 14 74 14 74 26 C74 38 56 38 50 26Z', modo: 'linea', ancho: 3 },
    { d: 'M50 44 L50 92', modo: 'linea', ancho: 3.5 },
    { d: destelloEn(50, 44, 8), modo: 'relleno' },
    { d: destelloEn(24, 62, 4) + destelloEn(78, 70, 5), modo: 'relleno', opacidad: 0.8 },
  ],
  carro: [ // rueda de ocho rayos
    { d: circ(50, 50, 34), modo: 'linea', ancho: 3 },
    { d: circ(50, 50, 7), modo: 'relleno' },
    { d: 'M50 16 V84 M16 50 H84 M26 26 L74 74 M74 26 L26 74', modo: 'linea', ancho: 2 },
    { d: circ(50, 50, 22), modo: 'linea', ancho: 1.5, opacidad: 0.7 },
  ],
  loco: [ // espiral: intuición que fluye
    { d: 'M50 50 a4 4 0 0 1 8 0 a8 8 0 0 1 -16 0 a12 12 0 0 1 24 0 a16 16 0 0 1 -32 0 a20 20 0 0 1 40 0 a24 24 0 0 1 -48 0', modo: 'linea', ancho: 3 },
    { d: destelloEn(84, 18, 6) + destelloEn(16, 84, 4), modo: 'relleno' },
  ],
  // ── decoración de tarjetas ──
  destello: [{ d: DESTELLO, modo: 'relleno' }],
  luna: [{ d: 'M64 8 A42 42 0 1 0 64 92 A34 34 0 1 1 64 8Z', modo: 'relleno' }],
  reloj: [ // reloj de arena
    { d: 'M28 10 H72 M28 90 H72', modo: 'linea', ancho: 3 },
    { d: 'M33 10 C33 38 50 42 50 50 C50 58 33 62 33 90 M67 10 C67 38 50 42 50 50 C50 58 67 62 67 90', modo: 'linea', ancho: 2.5 },
    { d: 'M38 84 Q50 66 62 84 Z M44 26 H56 L50 36 Z', modo: 'relleno', opacidad: 0.85 },
  ],
  circulo: [ // personas: un círculo de puntos alrededor de un destello
    { d: [0, 1, 2, 3, 4, 5, 6, 7].map(i => circ(50 + 36 * Math.cos(i * Math.PI / 4), 50 + 36 * Math.sin(i * Math.PI / 4), 4.5)).join(''), modo: 'relleno' },
    { d: circ(50, 50, 36), modo: 'linea', ancho: 1.2, opacidad: 0.5 },
    { d: destelloEn(50, 50, 14), modo: 'relleno' },
  ],
  cartas: [ // tres cartas abiertas en abanico
    { d: 'M14 34 L36 26 L48 74 L26 82 Z', modo: 'linea', ancho: 2.5 },
    { d: 'M64 26 L86 34 L74 82 L52 74 Z', modo: 'linea', ancho: 2.5 },
    { d: 'M38 18 H62 V82 H38 Z', modo: 'linea', ancho: 3 },
    { d: destelloEn(50, 50, 8), modo: 'relleno' },
  ],
  hora: [ // luna creciente y estrella: la hora bruja
    { d: 'M58 14 A36 36 0 1 0 58 86 A29 29 0 1 1 58 14Z', modo: 'relleno' },
    { d: destelloEn(74, 34, 9), modo: 'relleno' },
    { d: destelloEn(82, 64, 4.5), modo: 'relleno', opacidad: 0.8 },
  ],
  llama: [ // vela del altar
    { d: 'M50 10 C62 26 68 38 64 52 C61 62 55 66 50 66 C45 66 39 62 36 52 C32 38 38 26 50 10Z', modo: 'linea', ancho: 2.5 },
    { d: 'M50 34 C55 42 56 48 54 54 C52 58 48 58 46 54 C44 48 45 42 50 34Z', modo: 'relleno' },
    { d: 'M40 70 H60 V92 H40 Z', modo: 'linea', ancho: 2.5 },
  ],
  constelacion: [ // pizarras: ideas conectadas
    { d: 'M12 72 L30 40 L52 54 L70 22 L88 46 M52 54 L60 84', modo: 'linea', ancho: 1.8, opacidad: 0.8 },
    { d: circ(12, 72, 4) + circ(52, 54, 4) + circ(88, 46, 4) + circ(60, 84, 3.5), modo: 'relleno' },
    { d: destelloEn(30, 40, 7) + destelloEn(70, 22, 8), modo: 'relleno' },
  ],
  pluma: [ // guiones
    { d: 'M80 12 C52 18 30 44 24 82 C40 66 60 52 80 12Z', modo: 'linea', ancho: 2.5 },
    { d: 'M24 82 L14 92 M62 32 L36 66', modo: 'linea', ancho: 2.5 },
    { d: 'M50 90 H88', modo: 'linea', ancho: 2, opacidad: 0.7 },
  ],
  fases: [ // calendario: fases de la luna
    { d: circ(12, 50, 8) + circ(31, 50, 8) + circ(50, 50, 8) + circ(69, 50, 8) + circ(88, 50, 8), modo: 'linea', ancho: 1.8 },
    { d: 'M31 42 A8 8 0 0 1 31 58 A4 8 0 0 0 31 42Z M50 42 A8 8 0 0 1 50 58 Z M69 42 A8 8 0 0 1 69 58 A4 8 0 0 1 69 42Z' + circ(88, 50, 8), modo: 'relleno' },
  ],
  moneda: [ // finanzas: moneda con luna y destello
    { d: circ(50, 50, 36), modo: 'linea', ancho: 3 },
    { d: circ(50, 50, 28), modo: 'linea', ancho: 1.5, opacidad: 0.6 },
    { d: 'M56 32 A18 18 0 1 0 56 68 A14 14 0 1 1 56 32Z', modo: 'relleno' },
    { d: destelloEn(84, 16, 7) + destelloEn(18, 84, 5), modo: 'relleno', opacidad: 0.85 },
  ],
  libro: [ // cursos: libro abierto con destello
    { d: 'M50 30 C40 22 24 22 12 26 V80 C24 76 40 76 50 84 C60 76 76 76 88 80 V26 C76 22 60 22 50 30Z', modo: 'linea', ancho: 2.5 },
    { d: 'M50 30 V84', modo: 'linea', ancho: 2 },
    { d: destelloEn(50, 12, 8), modo: 'relleno' },
  ],
  candado: [
    { d: 'M30 46 V34 A20 20 0 0 1 70 34 V46', modo: 'linea', ancho: 7 },
    { d: 'M22 46 H78 V88 H22 Z', modo: 'relleno' },
  ],
  paleta: [ // color: tres gotas superpuestas
    { d: circ(36, 40, 20) + circ(64, 40, 20) + circ(50, 64, 20), modo: 'linea', ancho: 2.5 },
    { d: destelloEn(50, 48, 6), modo: 'relleno' },
  ],
}

/** Generador con semilla (mismo número → mismas estrellas). */
export function azarConSemilla(semilla: number) {
  let s = (semilla >>> 0) || 1
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}

/** Estrellas de fondo en coordenadas 0..1 (x, y), tamaño y brillo. */
export function estrellas(semilla: number, cantidad: number) {
  const r = azarConSemilla(semilla)
  return Array.from({ length: cantidad }, () => ({ x: r(), y: r(), t: 0.4 + r() * 1.6, a: 0.25 + r() * 0.6, destello: r() > 0.86 }))
}
