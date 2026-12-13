// Tarjetas de artículos: en la página de reservas (las 2 últimas) y en la lista completa.
// Diseño: hermana de la tarjeta de descargables de Luma Links (degradé, imagen, parte blanca con el texto), pero enmarcada
// con el Aura con grano de la plantilla elegida. Arriba la foto, abajo una hoja blanca que se le monta encima.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: sin portada o rota → el Aura llena la parte de arriba, con la inicial del título ·
// Aura que no carga o plantilla sin Aura (Emprende) → degradé con los colores de la plantilla · título largo → 3 renglones;
// comienzo del artículo → 2, con puntos suspensivos · plantilla oscura → la hoja sigue blanca y la letra usa el oscuro de la
// plantilla, así siempre hay contraste · 1 sola tarjeta → centrada · 320 px → una columna · toda la tarjeta es un solo link
// con foco visible · celular lento → el Aura pesa menos de 12 KB · reducir movimiento → sin animación.
import Link from 'next/link'
import type { TemaPagina } from '@/lib/plantillas'
import type { TarjetaArticulo } from '@/lib/articulosServidor'
import PortadaArticulo from './PortadaArticulo'

const CSS = `
  .tb{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),360px));justify-content:center;gap:20px;text-align:left}
  .tb-t{position:relative;display:flex;flex-direction:column;padding:9px;border-radius:30px;overflow:hidden;isolation:isolate;text-decoration:none;background-color:var(--tb-a);background-image:var(--tb-aura),linear-gradient(150deg,var(--tb-b),var(--tb-a));background-size:cover;background-position:center;box-shadow:0 14px 34px rgba(20,14,26,.16);transition:transform .25s cubic-bezier(.3,1.3,.5,1),box-shadow .25s}
  .tb-t::before{content:'';position:absolute;inset:0;z-index:-1;background:url(/fondos/grano.png) 0 0/100px;opacity:.4}
  .tb-t:active{transform:scale(.985)}
  .tb-t:focus-visible{outline:3px solid var(--primary);outline-offset:3px}
  .tb-f{display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:22px;flex-shrink:0}
  .tb-i{font:600 92px/1 'Cormorant Garamond',Georgia,serif;color:var(--tb-l);text-shadow:0 2px 18px rgba(0,0,0,.18)}
  .tb-c{position:relative;display:flex;flex-direction:column;flex:1;margin-top:-24px;padding:17px 18px 16px;background:#FFFEFC;border-radius:22px;color:var(--tb-t)}
  .tb-n{font-family:var(--font-title);font-size:24px;font-weight:700;line-height:1.12;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;margin:0 0 7px;color:inherit;text-wrap:balance}
  .tb-r{font-size:14px;line-height:1.5;opacity:.84;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;margin-bottom:12px}
  .tb-p{margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px;font-weight:600}
  .tb-p i{display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:50%;flex-shrink:0;background:var(--acento);color:var(--sobre-acento);transition:transform .25s cubic-bezier(.3,1.3,.5,1)}
  @media(hover:hover){.tb-t:hover{transform:translateY(-4px);box-shadow:0 20px 44px rgba(20,14,26,.22)}.tb-t:hover i{transform:translateX(3px)}}
  @media(prefers-reduced-motion:reduce){.tb-t,.tb-t:hover,.tb-p i,.tb-t:hover i{transition:none;transform:none}}
`
export default function TarjetasBlog({ articulos, base, tema, nivel = 'h3' }: { articulos: TarjetaArticulo[]; base: string; tema: TemaPagina; nivel?: 'h2' | 'h3' }) {
  const Titulo = nivel
  const colores = {
    '--tb-aura': tema.portada ? `url(/fondos/aura-${tema.portada.clave}.webp)` : 'none', '--tb-a': tema.acento, '--tb-b': tema.banda,
    '--tb-t': tema.claro ? tema.cream : tema.bg, '--tb-l': tema.claro ? tema.cream : '#FFFEFC',
  } as React.CSSProperties
  return (
    <div className="tb" style={colores}>
      <style>{CSS}</style>
      {articulos.map(a => {
        const inicial = <span className="tb-f tb-i" aria-hidden="true">{(a.titulo.match(/[\p{L}\p{N}]/u)?.[0] || '✦').toUpperCase()}</span>
        return (
          <Link key={a.slug} href={`${base}/${a.slug}`} className="tb-t" prefetch={false}>
            {a.portada ? <PortadaArticulo url={a.portada} clase="tb-f" perezosa respaldo={inicial}/> : inicial}
            <span className="tb-c">
              <Titulo className="tb-n">{a.titulo}</Titulo>
              {a.inicio && <span className="tb-r">{a.inicio}</span>}
              <span className="tb-p">{a.minutos} min de lectura<i aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></i></span>
            </span>
          </Link>
        )
      })}
    </div>
  )
}
