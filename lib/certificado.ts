// Colores del certificado de un curso, tomados de la plantilla de la página de reservas de la terapeuta (pedido 16/12).
// Lo usan la página /certificado/[codigo] y el PDF (lib/dibujos.ts), así lo que se descarga es igual a lo que se ve.
//
// QUÉ HACE, PASO A PASO
// 1. Recibe la plantilla, el modo (claro/oscuro) y la estampa de la terapeuta, tal como los devuelve verificar_certificado.
// 2. Arma los colores con temaPagina() (los mismos de su página).
// 3. Revisa el contraste de cada texto contra el fondo y, si algún color no se lee bien, lo cambia por el color de texto
//    de la plantilla (que siempre contrasta). Así ninguna combinación queda ilegible.
// 4. Si la estampa es Aura, devuelve la imagen aura apaisada de esa plantilla (con un velo del color de fondo encima).
//
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
// 1. Plantilla vacía, null, vieja o inventada → temaPagina cae a Luna.
// 2. Base sin la SQL nueva (no manda modo ni estampa) → modo oscuro y sin aura: el certificado queda como antes.
// 3. Modo raro ('', 'CLARO', número) → se toma como oscuro.
// 4. Acento claro sobre fondo claro (rosa, aura) → el nombre de la alumna pasa al color de texto.
// 5. Texto secundario muy suave → se usa el color de texto.
// 6. Imagen aura que no carga → queda el degradé de colores debajo (la página y el PDF la tratan como opcional).
// 7. Texto sobre la imagen aura → velo del color de fondo al 42 %: las auras son de los mismos tonos que el fondo, así el contraste medido sigue valiendo.
// 8. Emprende (plantilla interna) → se usa como cualquier otra, siempre en claro.
// 9. Colores que no son hex (rgba) → solo se miden los hex; los rgba son líneas decorativas.
import { temaPagina, luminosidad } from './plantillas.ts'

export type EstiloCertificado = {
  bg: string; bg2: string; primary: string; primaryLight: string; primaryDim: string
  accent: string; accentLight: string; accentDim: string; cream: string; textDim: string; border: string
  claro: boolean
  hoja: string        // color alrededor del certificado (página y PDF)
  velo: string        // color del velo sobre la imagen aura
  aura: string | null // imagen de fondo si la estampa es Aura
  verificado: string  // color del «Certificado verificado»
  nombrePlantilla: string
}

const esHex = (c: string) => /^#[0-9a-f]{6}$/i.test(c)
function lumRel(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  const f = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]
}
export function contraste(a: string, b: string): number {
  if (!esHex(a) || !esHex(b)) return 21
  const x = lumRel(a) + 0.05, y = lumRel(b) + 0.05
  return x > y ? x / y : y / x
}
// devuelve el color si se lee contra el fondo; si no, el de respaldo
const legible = (color: string, fondo: string, minimo: number, respaldo: string) => contraste(color, fondo) >= minimo ? color : respaldo

export function estiloCertificado(template?: string | null, modo?: string | null, estampa?: string | null): EstiloCertificado {
  const m = modo === 'claro' || modo === 'oscuro' ? modo : 'oscuro'
  const t = temaPagina(template, m, estampa)
  const claro = esHex(t.bg) ? luminosidad(t.bg) > 0.5 : m === 'claro'
  const cream = t.cream
  return {
    bg: t.bg, bg2: t.bg2,
    // títulos chicos y el nombre del curso (texto en negrita): mínimo 3:1 · nombre de la alumna (grande): mínimo 3:1
    primary: legible(t.primary, t.bg, 3, cream),
    primaryLight: legible(t.primaryLight, t.bg, 3, legible(t.primary, t.bg, 3, cream)),
    primaryDim: t.primaryDim,
    accent: t.accent, accentLight: t.accentLight, accentDim: t.accentDim,
    cream,
    // texto chico secundario: mínimo 4.5:1
    textDim: legible(t.textDim, t.bg, 4.5, cream),
    border: t.border,
    claro,
    hoja: claro ? '#ECE6DE' : '#0a0812',
    velo: t.bg,
    aura: t.estilo === 'aura' && t.portada ? `/fondos/aura-${t.portada.clave}-ancho.webp` : null,
    verificado: claro ? '#2F6646' : '#6EE7B7',
    nombrePlantilla: t.nombre,
  }
}
