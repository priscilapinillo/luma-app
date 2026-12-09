'use client'
// Bloque de la promo (landing, /suscripcion, /pasar-a-luma): título, reloj y enlace a los términos.
// Cuando el reloj llega a cero, el bloque se retira con una transición (300 ms) y recién ahí avisa a la página
// (onTermino) para que muestre los precios normales, sin recargar.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - Aparece "de golpe" cuando llega la respuesta: entra con fundido y deslizamiento corto.
// - Texto largo en celu chico: el título se ajusta (clamp) y el enlace baja de renglón.
// - Reducir movimiento: sin animaciones, cambio instantáneo.
// - Fondo claro u oscuro: tema por prop ("noche" sobre fondos oscuros, "dia" sobre fondos claros).
import { useState } from 'react'
import RelojPromo from './RelojPromo'
import type { DatosPromo } from './usePromo'
import { pesos } from '@/lib/promo'

export default function BannerPromo({ promo, desfase, onTermino, tema = 'noche', titulo }: {
  promo: DatosPromo; desfase: number; onTermino: () => void; tema?: 'noche' | 'dia'; titulo?: string
}) {
  const [saliendo, setSaliendo] = useState(false)
  const fin = () => { setSaliendo(true); setTimeout(onTermino, 320) }
  const b = promo.planes.basico, p = promo.planes.premium
  const desde = [b, p].filter(Boolean).sort((x, y) => x.promo - y.promo)[0]
  return (
    <section className={`bp bp-${tema}${saliendo ? ' bp-sale' : ''}`} aria-label="Promo de diciembre">
      <p className="bp-eyebrow">{promo.nombre}</p>
      <h2 className="bp-tit">{titulo || `Mitad de precio en tu primer mes`}</h2>
      {desde && <p className="bp-sub">Desde {pesos(desde.promo)} el primer mes. Termina en:</p>}
      <RelojPromo hasta={promo.hasta} desfase={desfase} onFin={fin} />
      <a className="bp-tyc" href="/promo-diciembre">Términos y condiciones</a>
      <style>{`
        .bp{--promo-num:var(--bp-texto);display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;border-radius:24px;padding:20px 16px 16px;margin:0 auto 26px;max-width:620px;
          animation:bpEntra .3s ease both;transition:opacity .3s ease,transform .3s ease,max-height .3s ease,margin .3s ease,padding .3s ease;max-height:420px;overflow:hidden}
        .bp-noche{--bp-texto:#F0E6D8;--bp-sub:#C9BFD8;background:linear-gradient(160deg,rgba(39,52,74,.92),rgba(31,42,61,.92));border:1px solid rgba(214,166,165,.4);box-shadow:0 20px 50px rgba(15,20,35,.35)}
        .bp-dia{--bp-texto:#27344A;--bp-sub:#4C5580;--promo-caja:#FFFCF7;--promo-borde:#E6DCCE;--promo-label:#626B91;--promo-sombra:rgba(39,52,74,.10);--promo-acento:#A65A6E;--promo-urgente:#F6E4E2;
          background:#F5EEE4;border:1px solid #E6DCCE;box-shadow:0 18px 44px rgba(39,52,74,.12)}
        .bp-eyebrow{margin:0;font:800 11px 'Inter',sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#D6A6A5}
        .bp-dia .bp-eyebrow{color:#A65A6E}
        .bp-tit{margin:0;font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;font-size:clamp(28px,7vw,40px);line-height:.95;color:var(--bp-texto)}
        .bp-sub{margin:0;font:500 14px/1.4 'Inter',sans-serif;color:var(--bp-sub)}
        .bp-tyc{font:600 12.5px 'Inter',sans-serif;color:var(--bp-sub);text-decoration:underline;text-underline-offset:3px;min-height:32px;display:inline-flex;align-items:center}
        .bp-sale{opacity:0;transform:translateY(-8px);max-height:0;margin-bottom:0;padding-top:0;padding-bottom:0}
        @keyframes bpEntra{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
        @media (prefers-reduced-motion:reduce){.bp{animation:none;transition:none}}
      `}</style>
    </section>
  )
}

/** Precio de una tarjeta de plan con promo: normal tachado, promo grande y "después $X por mes". */
export function PrecioConPromo({ normal, promo, descuento, claseNum, clasePer, tema = 'dia' }: {
  normal: number; promo: number; descuento: number; claseNum?: string; clasePer?: string; tema?: 'noche' | 'dia'
}) {
  return (
    <div className={`pcp pcp-${tema}`}>
      <span className="pcp-antes"><s aria-label={`Antes ${pesos(normal)}`}>{pesos(normal)}</s> <b className="pcp-chip">−{descuento}% primer mes</b></span>
      <span className={claseNum}>{pesos(promo)}</span>
      <span className={clasePer}>el primer mes, después {pesos(normal)} por mes</span>
      <style>{`
        .pcp{display:flex;flex-direction:column;gap:4px;animation:bpEntra .3s ease both}
        .pcp-antes{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font:600 14px 'Inter',sans-serif;opacity:.75}
        .pcp-chip{font:800 10.5px 'Inter',sans-serif;letter-spacing:.04em;padding:3px 8px;border-radius:99px;background:#D6A6A5;color:#27344A;opacity:1}
        @media (prefers-reduced-motion:reduce){.pcp{animation:none}}
      `}</style>
    </div>
  )
}
