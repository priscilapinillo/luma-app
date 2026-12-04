// Dibuja un símbolo de lib/wrapped/simbolos.ts como SVG (decorativo: aria-hidden).
import { SIMBOLOS, type IdSimbolo } from '@/lib/wrapped/simbolos'

export default function Simbolo({ id, color, tam = 96, className, style }: { id: IdSimbolo; color: string; tam?: number | string; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 100 100" width={tam} height={tam} aria-hidden="true" focusable="false" className={className} style={{ overflow: 'visible', ...style }}>
      {SIMBOLOS[id].map((t, i) => (
        <path key={i} d={t.d} opacity={t.opacidad ?? 1}
          fill={t.modo === 'relleno' ? color : 'none'} stroke={t.modo === 'linea' ? color : 'none'}
          strokeWidth={t.ancho ?? 2} strokeLinecap="round" strokeLinejoin="round" fillRule="nonzero" />
      ))}
    </svg>
  )
}
