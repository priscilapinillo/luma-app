'use client'
// Mini sección de la página de reservas que avisa que hay una membresía e invita a ver la página completa (idea 10).
// Usa los MISMOS datos que la página de ventas: no se carga nada aparte. Se mueve de lugar desde Ajustes.
// QUÉ HACE: marco con el Aura y grano de la plantilla (hermana de las tarjetas del blog), la primera foto, y una hoja
// blanca con "Membresía", título corto, frase gancho, hasta 3 beneficios, el precio por mes, la etiqueta de ahorro anual,
// la oferta con cuenta regresiva si hay, y el botón "Conocer la membresía". Toda la tarjeta es un solo link.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: sin foto o rota → el Aura con la inicial · oferta vencida o mal cargada → no
// aparece (preciosHoy) · la oferta vence mirando → el reloj la saca · título largo → 3 renglones · gancho → 3 renglones ·
// sin anual → sin etiqueta · plantilla oscura → hoja blanca con el oscuro de la plantilla · 320 px → todo en una columna ·
// compu → foto al costado · teclado → un solo foco visible · reducir movimiento → sin animación · hora del servidor distinta
// → primer dibujo con la hora del servidor.
import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import type { TemaPagina } from '@/lib/plantillas'
import { ahorroAnual, formatoPrecio, preciosHoy, type Venta } from '@/lib/membresia'
import { faltaPara, useAhora, varsMembresia } from './MembresiaVista'

export type MiniDatos = { nombre: string; precio_mensual: number; precio_anual: number | null; venta: Venta; moneda: string }

export default function MiniMembresia({ d, tema, href, ahoraServidor }: { d: MiniDatos; tema: Pick<TemaPagina, 'claro' | 'portada' | 'bg' | 'banda' | 'cream' | 'acento' | 'sobreAcento' | 'fontTitle' | 'fontBody'>; href: string; ahoraServidor: number }) {
  const v = d.venta
  const ahora = useAhora(ahoraServidor, !!v.oferta)
  const p = preciosHoy(d, v.oferta, ahora)
  const [rota, setRota] = useState(false)
  const foto = !rota ? v.fotos[0] : null
  const titulo = v.titulo || d.nombre
  const ahorro = ahorroAnual(p.mensual, p.anual)
  const r = p.hasta ? faltaPara(p.hasta, ahora) : null
  return (
    <Link href={href} className="mi" style={varsMembresia(tema)} aria-label={`${titulo}: conocer la membresía`}>
      <style>{CSS}</style>
      {foto ? <img className="mi-f" src={foto} alt="" loading="lazy" onError={() => setRota(true)}/> : <div className="mi-f mi-sin" aria-hidden><span>{titulo.charAt(0).toUpperCase()}</span></div>}
      <div className="mi-c">
        <span className="mi-tag">Membresía</span>
        <h3>{titulo}</h3>
        {v.gancho && <p className="mi-g">{v.gancho}</p>}
        {v.beneficios.length > 0 && <ul>{v.beneficios.map(b => <li key={b}><Check size={14} strokeWidth={3}/>{b}</li>)}</ul>}
        {r && (p.mensualAntes || p.anualAntes) && <div className="mi-of">Oferta · termina en {r.d > 0 ? `${r.d}d ` : ''}{String(r.h).padStart(2, '0')}h {String(r.m).padStart(2, '0')}m {String(r.s).padStart(2, '0')}s</div>}
        <div className="mi-p">
          <div>
            {p.mensualAntes && <s>{formatoPrecio(p.mensualAntes, d.moneda)}</s>}
            <b>{formatoPrecio(p.mensual, d.moneda)}</b><small> al mes</small>
            {ahorro > 0 && <em>Anual −{ahorro}%</em>}
          </div>
        </div>
        <span className="mi-btn">Conocer la membresía<ArrowRight size={17}/></span>
      </div>
    </Link>
  )
}

const CSS = `
  .mi{position:relative;display:flex;flex-direction:column;max-width:560px;margin:0 auto;padding:9px;border-radius:30px;overflow:hidden;isolation:isolate;text-decoration:none;text-align:left;color:var(--m-fuerte);background:var(--m-bg) var(--m-aura) center/cover;font-family:var(--m-cuerpo),'Nunito',system-ui,sans-serif;transition:transform .25s,box-shadow .25s}
  .mi::before{content:'';position:absolute;inset:0;z-index:-1;background:url(/fondos/grano.png) 0 0/100px;opacity:.4}
  .mi *{box-sizing:border-box}
  .mi:focus-visible{outline:3px solid var(--m-acento);outline-offset:3px}
  .mi-f{display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:22px;flex-shrink:0}
  .mi-sin span{font:600 88px/1 var(--m-tit),Georgia,serif;color:#fff;text-shadow:0 2px 18px rgba(0,0,0,.2)}
  .mi-c{position:relative;display:flex;flex-direction:column;margin-top:-24px;padding:18px 18px 16px;background:#FFFEFC;border-radius:22px}
  .mi-tag{align-self:flex-start;font-size:10.5px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;padding:4px 10px;border-radius:99px;background:color-mix(in srgb,var(--m-acento) 14%,#fff)}
  .mi h3{font-family:var(--m-tit),Georgia,serif;font-size:26px;font-weight:700;line-height:1.1;margin:10px 0 0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;text-wrap:balance}
  .mi-g{font-size:14.5px;line-height:1.5;margin:7px 0 0;opacity:.82;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
  .mi ul{list-style:none;padding:0;margin:12px 0 0;display:flex;flex-direction:column;gap:7px}
  .mi li{display:flex;align-items:flex-start;gap:8px;font-size:14px;font-weight:700;line-height:1.35;overflow-wrap:anywhere}
  .mi li svg{flex-shrink:0;width:20px;height:20px;padding:3px;border-radius:50%;background:var(--m-acento);color:var(--m-sobre)}
  .mi-of{margin-top:14px;align-self:flex-start;font-size:12.5px;font-weight:800;padding:6px 11px;border-radius:10px;background:color-mix(in srgb,var(--m-acento) 14%,#fff);font-variant-numeric:tabular-nums}
  .mi-p{margin-top:14px}
  .mi-p s{font-size:14px;opacity:.5;margin-right:6px}
  .mi-p b{font-family:var(--m-tit),Georgia,serif;font-size:28px;line-height:1}
  .mi-p small{font-size:13.5px;font-weight:700;opacity:.7}
  .mi-p em{display:inline-block;margin-left:8px;font-style:normal;font-size:11.5px;font-weight:800;padding:3px 9px;border-radius:99px;background:var(--m-acento);color:var(--m-sobre);vertical-align:3px}
  .mi-btn{display:flex;align-items:center;justify-content:center;gap:8px;min-height:50px;margin-top:16px;border-radius:99px;background:var(--m-acento);color:var(--m-sobre);font-weight:800;font-size:15px}
  .mi-btn svg{transition:transform .25s}
  @media(hover:hover){.mi:hover{transform:translateY(-4px);box-shadow:0 20px 44px rgba(20,14,26,.22)}.mi:hover .mi-btn svg{transform:translateX(3px)}}
  @media(prefers-reduced-motion:reduce){.mi,.mi:hover,.mi-btn svg{transition:none;transform:none}}
`
