// La carta del arquetipo (ilustraciones de Luma, public/wrapped/cartas) adentro del marco en arco con estrellas.
//
// QUÉ DEBE HACER
// Mostrar el marco dorado (MarcoArco) con fondo crema y, adentro, la carta entera: se ve el número, el dibujo y el
// nombre de abajo. La punta de arriba de la carta queda recortada por la curva del arco (como en el diseño).
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - La imagen tarda: el marco ya está dibujado con fondo crema, así que nunca hay un hueco vacío; aparece con fundido.
// - La imagen no carga: queda el símbolo del arquetipo dibujado en código, en el mismo lugar.
// - Tamaños: la caja tiene proporción fija y la carta va con object-fit: contain → nunca se deforma ni se corta el nombre.
// - Lector de pantalla: alt con el nombre de la carta.
'use client'
import { useState } from 'react'
import MarcoArco from '@/components/MarcoArco'
import { ARQUETIPOS, type ArquetipoId } from '@/lib/wrapped/config'
import Simbolo from './Simbolo'
import { CARTA_ARQUETIPO, type PaletaWrapped } from './paleta'

export default function CartaEnArco({ arquetipo, p, ancho, alto, className }: {
  arquetipo: ArquetipoId; p: PaletaWrapped; ancho?: string; alto?: string; className?: string
}) {
  const [estado, setEstado] = useState<'cargando' | 'ok' | 'error'>('cargando')
  return (
    <MarcoArco color={p.dorado} brillo="rgba(255,252,247,.9)" variante="simbolo" ancho={ancho ?? 'auto'}
      style={alto ? { height: alto } : undefined} className={className} fondo="#FBF6EE">
      {estado === 'error'
        ? <Simbolo id={arquetipo} color={p.texto} tam="55%" />
        : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={CARTA_ARQUETIPO[arquetipo]} alt={`Carta de ${ARQUETIPOS[arquetipo].nombre}`} decoding="async"
            onLoad={() => setEstado('ok')} onError={() => setEstado('error')}
            style={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: '50% 100%', padding: '3% 3% 2%',
              opacity: estado === 'ok' ? 1 : 0, transition: 'opacity .4s ease' }} />
        )}
    </MarcoArco>
  )
}
