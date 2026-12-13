'use client'
// Página de ventas de una membresía (idea 10), tal como la ve quien entra. La usan la página pública y la vista previa del
// panel: son idénticas. Todo sale de lo que la terapeuta cargó UNA vez (pestaña "Página de ventas") más lo que se arma solo
// (cursos incluidos, artículos, próximo encuentro, comunidad, quién la da, preguntas de Luma).
// QUÉ HACE, PASO A PASO
// 1) sobre el Aura con grano de su plantilla, una tarjeta blanca; 2) fotos (deslizables si hay más de una), título corto,
// frase gancho, beneficios; 3) descripción y "para quién es"; 4) qué incluye: cursos con portada y clases, artículos,
// encuentros en vivo, comunidad; 5) quién la da; 6) precio: mensual/anual con % de ahorro y la oferta con cuenta
// regresiva; 7) preguntas (las de Luma + las suyas) y reembolsos; 8) botón para unirse, fijo abajo en el celular.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
// 1 opcional vacío → esa parte no se muestra (ni su título).  2 foto que no carga → se esconde y quedan las otras; sin
// ninguna → el Aura con la inicial.  3 oferta que vence mientras mira → el reloj la saca y vuelve el precio normal.
// 4 oferta mal cargada (más cara, sin fecha) → no existe (preciosHoy).  5 sin precio anual → no hay selector.  6 título o
// palabra larguísima → baja de renglón.  7 curso sin portada o sin descripción → ícono y solo el título.  8 muchos cursos →
// lista simple, sin carrusel que esconda.  9 plantilla clara u oscura → hoja blanca con el oscuro de la plantilla: siempre se
// lee.  10 fuente que no carga → serif y sans de respaldo.  11 celular chico → una columna; el botón fijo respeta la barra
// del iPhone.  12 compu → la tarjeta se centra con ancho de lectura.  13 teclado y lector → preguntas con details/summary,
// selector con aria-pressed, foco visible.  14 reducir movimiento → sin deslizamientos animados.  15 precios con decimales o
// moneda extranjera → formatoPrecio.  16 el link del grupo nunca se muestra acá: solo "Grupo de WhatsApp" como beneficio.
// 17 hora distinta entre servidor y celular → el primer dibujo usa la hora que mandó el servidor y después sigue el reloj.
import { useEffect, useState } from 'react'
import { BookOpen, CalendarDays, Check, Feather, Mail, MessageCircle, PlayCircle } from 'lucide-react'
import type { TemaPagina } from '@/lib/plantillas'
import { BOTON_POR_DEFECTO, ahorroAnual, formatoPrecio, preciosHoy, preguntasDeLuma, type Venta } from '@/lib/membresia'

type Tema = Pick<TemaPagina, 'claro' | 'portada' | 'bg' | 'banda' | 'cream' | 'acento' | 'sobreAcento' | 'fontTitle' | 'fontBody'>
export type CursoEnMembresia = { titulo: string; descripcion?: string | null; imagen?: string | null; clases: number }
export type DatosMembresiaPublica = {
  nombre: string; descripcion: string; precio_mensual: number; precio_anual: number | null; venta: Venta
  cursos: CursoEnMembresia[]; articulos: number; encuentro: { titulo: string; fecha: string } | null
  whatsapp: boolean; mail: boolean; autora: { nombre: string; foto: string | null; especialidad: string | null }; moneda: string
}

// el reloj de la oferta: arranca con la hora del servidor (igual en los dos lados) y después sigue solo
export function useAhora(inicial: number, activo: boolean) {
  const [ahora, setAhora] = useState(inicial)
  useEffect(() => {
    if (!activo) return
    const id = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(id)
  }, [activo])
  return ahora
}
export function faltaPara(hasta: string, ahora: number) {
  const ms = Math.max(0, Date.parse(hasta) - ahora)
  return { d: Math.floor(ms / 864e5), h: Math.floor(ms / 36e5) % 24, m: Math.floor(ms / 6e4) % 60, s: Math.floor(ms / 1e3) % 60 }
}
const dos = (n: number) => String(n).padStart(2, '0')

export const varsMembresia = (t: Tema) => ({
  '--m-bg': t.bg, '--m-banda': t.banda, '--m-fuerte': t.claro ? t.cream : t.bg, '--m-acento': t.acento, '--m-sobre': t.sobreAcento,
  '--m-aura': t.portada ? `url(/fondos/aura-${t.portada.clave}.webp)` : 'none', '--m-tit': t.fontTitle, '--m-cuerpo': t.fontBody,
}) as React.CSSProperties

export default function MembresiaVista({ d, tema, hrefUnirme, ahoraServidor, previa = false }: {
  d: DatosMembresiaPublica; tema: Tema; hrefUnirme: string; ahoraServidor: number; previa?: boolean
}) {
  const v = d.venta
  const ahora = useAhora(ahoraServidor, !!v.oferta)
  const p = preciosHoy(d, v.oferta, ahora)
  const [plan, setPlan] = useState<'mensual' | 'anual'>('mensual')
  const [rotas, setRotas] = useState<string[]>([])
  const fotos = v.fotos.filter(u => !rotas.includes(u))
  const conAnual = !!p.anual
  const elegido = conAnual && plan === 'anual' ? 'anual' : 'mensual'
  const precio = elegido === 'anual' ? p.anual! : p.mensual
  const antes = elegido === 'anual' ? p.anualAntes : p.mensualAntes
  const ahorro = ahorroAnual(p.mensual, p.anual)
  const titulo = v.titulo || d.nombre
  const boton = v.boton || BOTON_POR_DEFECTO
  const preguntas = [...preguntasDeLuma(d, d.autora.nombre), ...v.preguntas]
  const r = p.hasta ? faltaPara(p.hasta, ahora) : null
  const linkUnirme = (extra = '') => previa ? undefined : `${hrefUnirme}${hrefUnirme.includes('?') ? '&' : '?'}plan=${elegido}${extra}`
  const incluye = [
    ...(d.articulos > 0 ? [{ ico: <Feather size={19}/>, t: 'Artículos solo para miembras', s: d.articulos === 1 ? '1 artículo, y los que vaya sumando' : `${d.articulos} artículos, y los que vaya sumando` }] : []),
    ...(d.encuentro ? [{ ico: <CalendarDays size={19}/>, t: 'Encuentros en vivo', s: `Próximo: ${d.encuentro.titulo} · ${new Date(d.encuentro.fecha).toLocaleString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` }] : []),
    ...(d.whatsapp ? [{ ico: <MessageCircle size={19}/>, t: 'Grupo de WhatsApp', s: 'Un espacio privado para las miembras' }] : []),
    ...(d.mail ? [{ ico: <Mail size={19}/>, t: 'Contacto directo', s: `Para escribirle a ${d.autora.nombre.split(' ')[0] || 'ella'} con tus dudas` }] : []),
  ]

  return (
    <article className="mm" style={varsMembresia(tema)}>
      <style>{CSS}</style>
      <div className="mm-caja">
        <div className="mm-hoja">
          {fotos.length ? (
            <div className="mm-fotos" aria-label={fotos.length > 1 ? 'Fotos, deslizá para ver más' : undefined}>
              {fotos.map((u, i) => <img key={u} src={u} alt="" loading={i ? 'lazy' : 'eager'} onError={() => setRotas(x => [...x, u])}/>)}
            </div>
          ) : <div className="mm-sinfoto" aria-hidden><span>{titulo.trim().charAt(0).toUpperCase()}</span></div>}
          {fotos.length > 1 && <div className="mm-puntos" aria-hidden>{fotos.map(u => <i key={u}/>)}</div>}

          <div className="mm-dentro">
            <span className="mm-tag">Membresía</span>
            <h1>{titulo}</h1>
            {v.gancho && <p className="mm-gancho">{v.gancho}</p>}
            {v.beneficios.length > 0 && <ul className="mm-ben">{v.beneficios.map(b => <li key={b}><Check size={16} strokeWidth={3}/>{b}</li>)}</ul>}

            {d.descripcion.trim() && <section className="mm-sec"><p className="mm-texto">{d.descripcion}</p></section>}

            {v.paraQuien.length > 0 && <section className="mm-sec">
              <h2>Para quién es</h2>
              <ul className="mm-para">{v.paraQuien.map(x => <li key={x}>{x}</li>)}</ul>
            </section>}

            <section className="mm-sec">
              <h2>Qué incluye</h2>
              {d.cursos.length > 0 && <ul className="mm-cursos">{d.cursos.map(c => (
                <li key={c.titulo}>
                  {c.imagen ? <img src={c.imagen} alt="" loading="lazy"/> : <i><BookOpen size={20}/></i>}
                  <div><b>{c.titulo}</b>{c.descripcion && <p>{c.descripcion}</p>}<small><PlayCircle size={13}/>{c.clases === 1 ? '1 clase' : `${c.clases} clases`}</small></div>
                </li>
              ))}</ul>}
              {incluye.length > 0 && <ul className="mm-extra">{incluye.map(x => <li key={x.t}>{x.ico}<div><b>{x.t}</b><small>{x.s}</small></div></li>)}</ul>}
              <p className="mm-nota">Si suma clases a estos cursos, las ves sin pagar de más.</p>
            </section>

            <section className="mm-sec mm-yo">
              {d.autora.foto ? <img src={d.autora.foto} alt=""/> : <i>{d.autora.nombre.charAt(0)}</i>}
              <div><small>Te acompaña</small><b>{d.autora.nombre}</b>{d.autora.especialidad && <span>{d.autora.especialidad}</span>}</div>
            </section>

            <section className="mm-sec mm-precio" id="precio">
              {conAnual && <div className="mm-planes" role="group" aria-label="Forma de pago">
                <button type="button" aria-pressed={elegido === 'mensual'} onClick={() => setPlan('mensual')}>Mensual</button>
                <button type="button" aria-pressed={elegido === 'anual'} onClick={() => setPlan('anual')}>Anual{ahorro > 0 && <em>−{ahorro}%</em>}</button>
              </div>}
              {r && antes && <div className="mm-oferta" role="timer" aria-label="Tiempo que queda de oferta">
                <span>Oferta, termina en</span>
                <b>{r.d > 0 && <>{r.d}<small>d</small> </>}{dos(r.h)}<small>h</small> {dos(r.m)}<small>m</small> {dos(r.s)}<small>s</small></b>
              </div>}
              <div className="mm-monto">
                {antes && <s>{formatoPrecio(antes, d.moneda)}</s>}
                <b>{formatoPrecio(precio, d.moneda)}</b><span>{elegido === 'anual' ? 'por año' : 'por mes'}</span>
              </div>
              <p className="mm-nota">{elegido === 'anual' ? 'Un pago por año. Se renueva solo; cancelás cuando quieras.' : 'Se renueva cada mes; cancelás cuando quieras.'} Sin días de prueba.</p>
              <a className="mm-btn" href={linkUnirme()} aria-disabled={previa || undefined}>{boton}</a>
            </section>

            <section className="mm-sec">
              <h2>Preguntas frecuentes</h2>
              <div className="mm-faq">{preguntas.map(q => <details key={q.p}><summary>{q.p}</summary><p>{q.r}</p></details>)}</div>
            </section>

            {v.reembolsos && <section className="mm-sec"><h2>Reembolsos</h2><p className="mm-texto">{v.reembolsos}</p></section>}
          </div>
        </div>
      </div>

      <div className="mm-fijo">
        <div><b>{formatoPrecio(precio, d.moneda)}</b><small>{elegido === 'anual' ? 'por año' : 'por mes'}{r && antes ? ' · en oferta' : ''}</small></div>
        <a className="mm-btn" href={linkUnirme()} aria-disabled={previa || undefined}>{boton}</a>
      </div>
    </article>
  )
}

const CSS = `
  .mm{position:relative;isolation:isolate;container-type:inline-size;min-height:100%;background:var(--m-bg) var(--m-aura) center/cover;font-family:var(--m-cuerpo),'Nunito',system-ui,sans-serif;color:var(--m-fuerte);-webkit-font-smoothing:antialiased}
  .mm::before{content:'';position:absolute;inset:0;z-index:-1;background:url(/fondos/grano.png) 0 0/100px;opacity:.35;pointer-events:none}
  .mm *{box-sizing:border-box}
  .mm-caja{max-width:680px;margin:0 auto;padding:14px 12px 110px}
  .mm-hoja{background:#FFFEFC;border-radius:28px;padding:10px 10px 24px;box-shadow:0 18px 44px rgba(20,14,26,.16)}
  .mm-fotos{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border-radius:20px}
  .mm-fotos::-webkit-scrollbar{display:none}
  .mm-fotos img{flex:0 0 100%;width:100%;aspect-ratio:16/11;object-fit:cover;border-radius:20px;scroll-snap-align:center;background:var(--m-banda)}
  .mm-sinfoto{aspect-ratio:16/9;border-radius:20px;background:var(--m-bg) var(--m-aura) center/cover;display:flex;align-items:center;justify-content:center}
  .mm-sinfoto span{font:600 96px/1 var(--m-tit),Georgia,serif;color:#fff;text-shadow:0 2px 18px rgba(0,0,0,.2)}
  .mm-puntos{display:flex;justify-content:center;gap:6px;margin-top:9px}
  .mm-puntos i{width:6px;height:6px;border-radius:50%;background:var(--m-fuerte);opacity:.25}
  .mm-dentro{padding:18px 12px 0}
  .mm-tag{display:inline-block;font-size:11px;font-weight:800;letter-spacing:1.6px;text-transform:uppercase;padding:5px 11px;border-radius:99px;background:color-mix(in srgb,var(--m-acento) 14%,#fff);color:var(--m-fuerte)}
  .mm h1{font-family:var(--m-tit),Georgia,serif;font-size:clamp(32px,8.5cqw,52px);font-weight:700;line-height:1.06;letter-spacing:-.015em;margin:12px 0 0;text-wrap:balance;overflow-wrap:anywhere}
  .mm-gancho{font-size:18px;line-height:1.5;margin:12px 0 0;opacity:.86;overflow-wrap:anywhere}
  .mm-ben{list-style:none;padding:0;margin:20px 0 0;display:flex;flex-direction:column;gap:10px}
  .mm-ben li{display:flex;align-items:flex-start;gap:10px;font-size:16px;font-weight:700;line-height:1.4;overflow-wrap:anywhere}
  .mm-ben svg{flex-shrink:0;width:26px;height:26px;padding:5px;border-radius:50%;background:var(--m-acento);color:var(--m-sobre);margin-top:-2px}
  .mm-sec{margin-top:32px;padding-top:26px;border-top:1px solid rgba(20,14,26,.08)}
  .mm h2{font-family:var(--m-tit),Georgia,serif;font-size:26px;font-weight:700;line-height:1.15;margin:0 0 14px}
  .mm-texto{font-size:16.5px;line-height:1.7;margin:0;white-space:pre-line;overflow-wrap:anywhere;opacity:.9}
  .mm-para{margin:0;padding-left:22px;font-size:16.5px;line-height:1.6;display:flex;flex-direction:column;gap:6px}
  .mm-para li::marker{color:var(--m-acento)}
  .mm-cursos,.mm-extra{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:10px}
  .mm-cursos li{display:flex;gap:13px;align-items:flex-start;padding:10px;border-radius:18px;background:color-mix(in srgb,var(--m-acento) 7%,#fff)}
  .mm-cursos img,.mm-cursos i{width:76px;height:76px;border-radius:14px;object-fit:cover;flex-shrink:0;background:var(--m-banda);display:flex;align-items:center;justify-content:center;color:var(--m-fuerte)}
  .mm-cursos div{min-width:0;padding-top:2px}
  .mm-cursos b{display:block;font-size:16px;line-height:1.3;overflow-wrap:anywhere}
  .mm-cursos p{margin:3px 0 0;font-size:13.5px;line-height:1.45;opacity:.78;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .mm-cursos small{display:inline-flex;align-items:center;gap:4px;margin-top:6px;font-size:12.5px;font-weight:700;opacity:.75}
  .mm-extra{margin-top:12px}
  .mm-extra li{display:flex;gap:12px;align-items:flex-start;padding:4px 4px}
  .mm-extra svg{flex-shrink:0;margin-top:2px;color:var(--m-acento)}
  .mm-extra b{display:block;font-size:15.5px}
  .mm-extra small{display:block;font-size:13.5px;line-height:1.45;opacity:.75;margin-top:2px}
  .mm-nota{font-size:13px;line-height:1.5;opacity:.7;margin:14px 0 0}
  .mm-yo{display:flex;align-items:center;gap:14px}
  .mm-yo img,.mm-yo i{width:60px;height:60px;border-radius:50%;object-fit:cover;flex-shrink:0;background:var(--m-banda);display:flex;align-items:center;justify-content:center;font:700 24px var(--m-tit),Georgia,serif}
  .mm-yo small{display:block;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;opacity:.6}
  .mm-yo b{display:block;font-family:var(--m-tit),Georgia,serif;font-size:22px;line-height:1.2;overflow-wrap:anywhere}
  .mm-yo span{display:block;font-size:14px;opacity:.75}
  .mm-precio{text-align:center}
  .mm-planes{display:inline-flex;gap:4px;padding:4px;border-radius:99px;background:color-mix(in srgb,var(--m-acento) 10%,#fff);margin-bottom:16px}
  .mm-planes button{min-height:42px;padding:0 20px;border:none;border-radius:99px;background:none;color:var(--m-fuerte);font:700 14.5px var(--m-cuerpo),system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:7px}
  .mm-planes button[aria-pressed=true]{background:#fff;box-shadow:0 2px 10px rgba(20,14,26,.1)}
  .mm-planes em{font-style:normal;font-size:11.5px;font-weight:800;padding:2px 7px;border-radius:99px;background:var(--m-acento);color:var(--m-sobre)}
  .mm-oferta{display:flex;flex-direction:column;align-items:center;gap:3px;margin:0 auto 14px;padding:10px 18px;border-radius:16px;background:color-mix(in srgb,var(--m-acento) 14%,#fff);width:fit-content}
  .mm-oferta span{font-size:11.5px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;opacity:.75}
  .mm-oferta b{font-size:20px;font-variant-numeric:tabular-nums}
  .mm-oferta small{font-size:12px;font-weight:700;opacity:.6;margin-left:1px}
  .mm-monto{display:flex;align-items:baseline;justify-content:center;flex-wrap:wrap;gap:4px 10px}
  .mm-monto s{font-size:18px;opacity:.5}
  .mm-monto b{font-family:var(--m-tit),Georgia,serif;font-size:clamp(40px,11cqw,54px);line-height:1;font-weight:700}
  .mm-monto span{font-size:15px;font-weight:700;opacity:.7}
  .mm-btn{display:flex;align-items:center;justify-content:center;width:100%;min-height:54px;margin-top:18px;padding:0 24px;border-radius:99px;background:var(--m-acento);color:var(--m-sobre);font:800 16px var(--m-cuerpo),system-ui,sans-serif;text-decoration:none;text-align:center;transition:transform .15s}
  .mm-btn:active{transform:scale(.97)}
  .mm-btn:focus-visible{outline:3px solid var(--m-fuerte);outline-offset:3px}
  .mm-btn[aria-disabled]{cursor:default}
  .mm-faq details{border-bottom:1px solid rgba(20,14,26,.08)}
  .mm-faq summary{list-style:none;cursor:pointer;min-height:52px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:15.5px;font-weight:700;line-height:1.35;padding:10px 0}
  .mm-faq summary::-webkit-details-marker{display:none}
  .mm-faq summary::after{content:'+';flex-shrink:0;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--m-acento) 12%,#fff);font-size:18px;font-weight:600}
  .mm-faq details[open] summary::after{content:'−'}
  .mm-faq p{margin:0 0 16px;font-size:15px;line-height:1.6;opacity:.82}
  .mm-fijo{position:fixed;left:0;right:0;bottom:0;z-index:30;display:flex;align-items:center;gap:12px;padding:10px 14px calc(10px + env(safe-area-inset-bottom));background:rgba(255,254,252,.96);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:0 -8px 24px rgba(20,14,26,.1)}
  .mm-fijo>div{flex-shrink:0;line-height:1.15}
  .mm-fijo b{display:block;font-size:18px}
  .mm-fijo small{font-size:12px;opacity:.7}
  .mm-fijo .mm-btn{margin:0;min-height:48px;font-size:15px}
  @container (min-width:700px){.mm-caja{padding:36px 20px 60px}.mm-hoja{border-radius:34px;padding:14px 14px 36px}.mm-dentro{padding:26px 36px 0}.mm-fijo{display:none}}
  @media(prefers-reduced-motion:reduce){.mm-fotos{scroll-behavior:auto}.mm-btn{transition:none}}
`
