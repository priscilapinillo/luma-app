// El artículo tal como lo ve quien lee (idea 9). Lo usan la página pública y la vista previa del editor: son idénticos.
// QUÉ HACE: sobre el fondo de la plantilla (su Aura con grano, o su color) va una tarjeta BLANCA con portada, título,
// autora, fecha, minutos de lectura y el texto. Los botones (reservar, compartir) quedan afuera, sobre el fondo.
// En la hoja blanca la letra usa el tono oscuro de la plantilla: se lee igual en plantillas claras y oscuras.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: el texto llega SIEMPRE limpio (limpiarArticulo en quien lo usa) · sin portada o
// rota → no queda hueco · título o palabra larguísima sin espacios → corta y baja de renglón · adentro de un marco de celular
// o en compu → los tamaños salen del ancho de la caja (cqw), no de la pantalla · sin nombre, foto o fecha → se saltean ·
// tipografía que no carga → serif y sans de respaldo · plantilla clara u oscura → colores del tema, contraste medido en tests.
import type { TemaPagina } from '@/lib/plantillas'
import { conLinksSeguros, fechaLarga } from '@/lib/articulo'
import PortadaArticulo from './PortadaArticulo'

type Tema = Pick<TemaPagina, 'claro' | 'portada' | 'bg' | 'superficie' | 'banda' | 'text' | 'textDim' | 'cream' | 'primary' | 'acento' | 'sobreAcento' | 'border' | 'fontTitle' | 'fontBody'>
export const varsArticulo = (t: Tema) => ({
  // adentro de la hoja blanca: el oscuro de la plantilla (en las oscuras, su color de fondo), como en las tarjetas del blog
  '--a-bg': t.bg, '--a-sup': t.superficie, '--a-banda': t.banda, '--a-fuerte': t.claro ? t.cream : t.bg, '--a-link': t.acento,
  '--a-aura': t.portada ? `url(/fondos/aura-${t.portada.clave}.webp)` : 'none',
  '--a-acento': t.acento, '--a-sobre': t.sobreAcento, '--a-borde': t.border, '--a-tit': t.fontTitle, '--a-cuerpo': t.fontBody,
}) as React.CSSProperties

export const CSS_ARTICULO = `
  .ar{position:relative;isolation:isolate;container-type:inline-size;background:var(--a-bg) var(--a-aura) center/cover;font-family:var(--a-cuerpo);-webkit-font-smoothing:antialiased}
  .ar::before{content:'';position:absolute;inset:0;z-index:-1;background:url(/fondos/grano.png) 0 0/100px;opacity:.35;pointer-events:none}
  .ar-hoja{background:#FFFEFC;color:var(--a-fuerte);border-radius:28px;padding:10px 10px 22px;box-shadow:0 18px 44px rgba(20,14,26,.16)}
  .ar-dentro{padding:10px 12px 0}
  .ar *{box-sizing:border-box}
  .ar-caja{max-width:720px;margin:0 auto;padding:14px 12px 36px}
  .ar-portada{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:20px;margin:0 0 6px;background:var(--a-banda)}
  .ar h1{font-family:var(--a-tit);font-size:clamp(32px,8cqw,50px);font-weight:700;line-height:1.08;letter-spacing:-.015em;color:var(--a-fuerte);margin:0;text-wrap:balance;overflow-wrap:anywhere}
  .ar-firma{display:flex;align-items:center;gap:11px;margin:18px 0 28px;font-size:14px;line-height:1.35}
  .ar-firma img,.ar-firma i{width:42px;height:42px;border-radius:50%;object-fit:cover;flex-shrink:0;background:var(--a-banda);color:var(--a-fuerte);display:flex;align-items:center;justify-content:center;font:700 20px var(--a-tit)}
  .ar-firma b{display:block;color:var(--a-fuerte);font-weight:700;overflow-wrap:anywhere}
  .ar-texto{color:color-mix(in srgb,var(--a-fuerte) 86%,#fff);font-size:17.5px;line-height:1.75;overflow-wrap:anywhere}
  .ar-texto>*{margin:0 0 20px}
  .ar-texto>:last-child{margin-bottom:0}
  .ar-texto h2,.ar-texto h3{font-family:var(--a-tit);color:var(--a-fuerte);font-weight:700;text-wrap:balance}
  .ar-texto h2{font-size:29px;line-height:1.18;margin:38px 0 12px}
  .ar-texto h3{font-size:23px;line-height:1.25;margin:28px 0 8px}
  .ar-texto>:first-child{margin-top:0}
  .ar-texto strong{color:var(--a-fuerte);font-weight:700}
  .ar-texto ul,.ar-texto ol{padding-left:26px}
  .ar-texto ul{list-style:disc}.ar-texto ol{list-style:decimal}
  .ar-texto li{margin-bottom:9px;padding-left:4px}
  .ar-texto li::marker{color:var(--a-fuerte);font-weight:700}
  .ar-texto blockquote{background:color-mix(in srgb,var(--a-link) 12%,#fff);color:var(--a-fuerte);border-radius:20px;padding:18px 22px;font-size:18.5px;line-height:1.6;font-style:italic}
  .ar-texto a{color:var(--a-fuerte);text-decoration:underline;text-decoration-color:var(--a-link);text-underline-offset:3px;text-decoration-thickness:1.5px;font-weight:600}
  .ar-texto a:focus-visible{outline:2px solid var(--a-link);outline-offset:3px;border-radius:4px}
  .ar-nota{font-size:13px;line-height:1.5;margin:32px 0 0;padding-top:16px;border-top:1px solid rgba(20,14,26,.1);opacity:.8}
  @container (min-width:700px){.ar-caja{padding:36px 20px 48px}.ar-hoja{border-radius:34px;padding:14px 14px 34px}.ar-dentro{padding:18px 34px 0}.ar-portada{border-radius:24px}.ar-texto{font-size:18px}}
`

export default function ArticuloVista({ titulo, portada, html, autora, foto, fecha, minutos, tema, children }: {
  titulo: string; portada?: string | null; html: string; autora: string; foto?: string | null; fecha?: string | null; minutos: number; tema: Tema; children?: React.ReactNode
}) {
  const nombre = (autora || '').trim()
  const cuando = fechaLarga(fecha)
  return (
    <article className="ar" style={varsArticulo(tema)}>
      <style>{CSS_ARTICULO}</style>
      <div className="ar-caja">
        <div className="ar-hoja">
        {portada && <PortadaArticulo key={portada} url={portada} clase="ar-portada"/>}
        <div className="ar-dentro">
        <h1>{titulo}</h1>
        <div className="ar-firma">
          {foto ? <PortadaArticulo key={foto} url={foto}/> : nombre ? <i aria-hidden="true">{[...nombre][0].toUpperCase()}</i> : null}
          <div>
            {nombre && <b>{nombre}</b>}
            {cuando && <><time dateTime={fecha || undefined}>{cuando}</time> · </>}{minutos} min de lectura
          </div>
        </div>
        <div className="ar-texto" dangerouslySetInnerHTML={{ __html: conLinksSeguros(html) }}/>
        <p className="ar-nota">Contenido informativo, no reemplaza una consulta.</p>
        </div>
        </div>
        {children}
      </div>
    </article>
  )
}
