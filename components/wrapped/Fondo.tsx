// Fondo de cada tarjeta: gradiente parejo Blue Hour + grano + brillos suaves + destellos de 4 puntas.
//
// QUÉ DEBE HACER
// Pintar detrás del contenido la "hora azul" de Luma con textura, variando un poco en cada tarjeta (semilla),
// sin tapar ni ensuciar el texto.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - Pesado en celulares: el grano es UN SVG chiquito (feTurbulence) repetido; los destellos son un solo <svg>.
// - prefers-reduced-motion: el titileo se apaga desde el CSS de la página.
// - Texto ilegible: los brillos son blancos/rosados muy suaves y el texto es tinta oscura (contraste alto).
// - Mismo dibujo siempre: semilla fija por tarjeta (igual al recargar y entre servidor y navegador).
import { DESTELLO, estrellas } from '@/lib/wrapped/simbolos'
import type { PaletaWrapped } from './paleta'

/** Grano gris (saturación 0): con mix-blend overlay oscurece y aclara apenas → textura analógica en fondos claros. */
export const GRANO = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23g)'/%3E%3C/svg%3E\")"

/** Gradiente Blue Hour (lo usan la pantalla y la tarjeta final). */
export function gradienteBlueHour(p: PaletaWrapped, semilla: number) {
  const bx = 18 + (semilla * 37) % 64, by = 6 + (semilla * 17) % 26
  const angulo = 165 + (semilla * 23) % 30
  return `radial-gradient(ellipse 75% 45% at ${bx}% ${by}%, ${p.brillo}, transparent 70%),
    radial-gradient(ellipse 70% 45% at ${100 - bx}% ${88 - by / 2}%, ${p.brilloSuave}, transparent 70%),
    linear-gradient(${angulo}deg, ${p.fondo2} 0%, ${p.fondo} 32%, ${p.superficie} 58%, ${p.fondo3} 100%)`
}

export default function Fondo({ p, semilla }: { p: PaletaWrapped; semilla: number }) {
  const lista = estrellas(semilla * 97 + 13, 34)
  const grandes = lista.filter(e => e.destello).slice(0, 4)
  return (
    <div aria-hidden="true" className="wb-fondo" style={{ background: gradienteBlueHour(p, semilla) }}>
      <div className="wb-grano" style={{ backgroundImage: GRANO }} />
      <svg className="wb-estrellas" width="100%" height="100%">
        {lista.filter(e => !e.destello).map((e, i) => (
          <circle key={i} cx={`${(e.x * 100).toFixed(2)}%`} cy={`${(e.y * 100).toFixed(2)}%`} r={e.t * 0.9} fill={p.estrella}
            opacity={0.5 + e.a / 2} className={i % 3 === 0 ? 'wb-titila' : undefined} style={{ animationDelay: `${(i % 7) * 0.6}s` }} />
        ))}
      </svg>
      {grandes.map((e, i) => (
        <svg key={i} viewBox="0 0 100 100" className="wb-destello wb-titila" style={{
          left: `${(4 + e.x * 86).toFixed(1)}%`, top: `${(4 + e.y * 88).toFixed(1)}%`, width: 18 + e.t * 14, height: 18 + e.t * 14, animationDelay: `${i * 0.9}s`,
        }}>
          <path d={DESTELLO} fill={i % 2 ? p.dorado : p.estrella} />
        </svg>
      ))}
    </div>
  )
}
