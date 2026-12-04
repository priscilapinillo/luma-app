// Marco en arco con estrellas: el mismo de la foto de perfil de la página de reservas (/p/[slug]) y de Luma Links,
// con las mismas medidas y la misma línea dorada (public/landing/tarotista.png usada como máscara y pintada del color que se pida).
// Hasta ahora estaba copiado como CSS en cada página; este componente es esa misma pieza, reutilizable.
//
// QUÉ DEBE HACER
// - Dibujar el arco con estrellas del color `color`, con brillo suave alrededor, y adentro mostrar `children`
//   (una foto en la variante "foto", o un símbolo / texto en la variante "simbolo" que usa el Wrapped Brujil).
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - La imagen del marco no carga (red lenta, bloqueada): queda igual el borde del arco interior (CSS), así el diseño
//   nunca se ve vacío ni roto.
// - Pantallas chicas / grandes: todo en porcentajes sobre una caja con aspect-ratio fijo (1080 × 1608) → escala sola.
// - Cualquier plantilla: el color llega por prop; el brillo es una versión transparente del mismo color.
// - Accesibilidad: el marco es decorativo (aria-hidden); el contenido de adentro lleva su propio texto alternativo.
import type { CSSProperties, ReactNode } from 'react'

type Props = {
  color: string
  /** color del brillo (con transparencia). Si no viene, no hay brillo. */
  brillo?: string
  /** relleno de adentro del arco (variante "simbolo") */
  fondo?: string
  variante?: 'foto' | 'simbolo'
  ancho?: CSSProperties['width']
  children?: ReactNode
  className?: string
  style?: CSSProperties
}

export default function MarcoArco({ color, brillo, fondo, variante = 'foto', ancho = '100%', children, className, style }: Props) {
  return (
    <div className={className} style={{ position: 'relative', width: ancho, aspectRatio: '1080 / 1608', flexShrink: 0, ...style }}>
      <div style={{
        position: 'absolute', left: '6.1%', width: '87.8%', top: '10.6%', height: '78.1%',
        borderRadius: '50% 50% 0 0 / 37.7% 37.7% 0 0', overflow: 'hidden',
        border: `2px solid ${color}`,
        boxShadow: brillo ? `0 0 34px 4px ${brillo}, 0 0 70px 10px ${brillo}` : undefined,
        background: variante === 'simbolo' ? (fondo || 'transparent') : undefined,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {children}
      </div>
      <div aria-hidden="true" style={{
        position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none', background: color,
        WebkitMask: "url('/landing/tarotista.png') center / 100% 119.4% no-repeat",
        mask: "url('/landing/tarotista.png') center / 100% 119.4% no-repeat",
        filter: brillo ? `drop-shadow(0 0 6px ${brillo})` : undefined,
      }} />
    </div>
  )
}
