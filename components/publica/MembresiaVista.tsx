'use client'
// Página de ventas de una membresía (idea 10), con el MISMO diseño que la página de un curso y la de reservas: portada con
// el fondo de su plantilla (Aura, Constelaciones o Herbal), franjas que alternan, tarjetas, preguntas desplegables y
// cierre con el precio. La usan la página pública y la vista previa del panel: son idénticas.
// Todo sale de lo que la terapeuta cargó UNA vez (pestaña "Página de ventas") más lo que se arma solo (cursos incluidos,
// artículos, próximo encuentro, comunidad, quién la da, preguntas de Luma).
// QUÉ HACE, PASO A PASO
// 1) portada: "MEMBRESÍA", título, foto (deslizable si hay varias), frase gancho, datos en chips, precio mensual/anual con
// la oferta y su cuenta regresiva, botón "Quiero unirme" y "Ver qué incluye"; 2) sobre esta membresía: el texto largo y
// quién la da; 3) lo que te llevás: los beneficios; 4) qué incluye: cursos con portada y clases, y artículos, encuentros,
// grupo y contacto; 5) para quién es; 6) preguntas (las de Luma + las suyas); 7) cierre con precio, botón y reembolsos.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
// 1 opcional vacío → esa franja no existe (y las franjas siguen alternando bien).  2 foto rota → se esconde; sin ninguna →
// bloque con ícono, como en cursos.  3 la oferta vence mirando → el reloj la saca y vuelve el precio normal.  4 oferta mal
// cargada → no existe (preciosHoy).  5 sin anual → sin selector.  6 título o palabra larguísima → baja de renglón.  7 curso
// sin portada o descripción → ícono y solo el título.  8 muchos cursos → grilla, nada escondido.  9 plantilla clara u
// oscura → colores del tema, igual que cursos.  10 fuente que no carga → respaldo.  11 celular → una columna; compu →
// portada en dos columnas.  12 teclado y lector → preguntas con aria-expanded, selector con aria-pressed, foco visible.
// 13 reducir movimiento → la luz del botón no gira.  14 el link del grupo nunca se muestra: solo "Grupo de WhatsApp".
// 15 hora distinta entre servidor y celular → el primer dibujo usa la del servidor y después sigue el reloj.  16 vista
// previa dentro del panel → los colores van en la caja, no en toda la app, y los botones no navegan.  17 doble toque en
// "Quiero unirme" → es un link común: abre una sola vez el pago.
import { useEffect, useRef, useState } from 'react'
import { BookOpen, CalendarDays, Check, ChevronDown, ChevronUp, Feather, Infinity as InfinityIcon, Mail, MessageCircle, PlayCircle, Shield, Sparkles, Star, Tag, Users } from 'lucide-react'
import type { TemaPagina } from '@/lib/plantillas'
import FondoPortada from './FondoPortada'
import { BOTON_POR_DEFECTO, ahorroAnual, formatoPrecio, preciosHoy, preguntasDeLuma, type Venta } from '@/lib/membresia'

export type CursoEnMembresia = { titulo: string; descripcion?: string | null; imagen?: string | null; clases: number }
export type DatosMembresiaPublica = {
  nombre: string; descripcion: string; precio_mensual: number; precio_anual: number | null; venta: Venta
  cursos: CursoEnMembresia[]; articulos: number; encuentro: { titulo: string; fecha: string } | null
  whatsapp: boolean; mail: boolean; moneda: string
  autora: { nombre: string; foto: string | null; especialidad: string | null; slug: string; whatsapp?: string | null }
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
export const textoFalta = (r: { d: number; h: number; m: number; s: number }) => `${r.d > 0 ? `${r.d}d ` : ''}${String(r.h).padStart(2, '0')}h ${String(r.m).padStart(2, '0')}m ${String(r.s).padStart(2, '0')}s`

// colores para la mini sección (Aura + hoja blanca)
export const varsMembresia = (t: Pick<TemaPagina, 'claro' | 'portada' | 'bg' | 'banda' | 'cream' | 'acento' | 'sobreAcento' | 'fontTitle' | 'fontBody'>) => ({
  '--m-bg': t.bg, '--m-banda': t.banda, '--m-fuerte': t.claro ? t.cream : t.bg, '--m-acento': t.acento, '--m-sobre': t.sobreAcento,
  '--m-aura': t.portada ? `url(/fondos/aura-${t.portada.clave}.webp)` : 'none', '--m-tit': t.fontTitle, '--m-cuerpo': t.fontBody,
}) as React.CSSProperties

export default function MembresiaVista({ d, tema: t, hrefUnirme, ahoraServidor, previa = false }: {
  d: DatosMembresiaPublica; tema: TemaPagina; hrefUnirme: string; ahoraServidor: number; previa?: boolean
}) {
  const v = d.venta
  const ahora = useAhora(ahoraServidor, !!v.oferta)
  const p = preciosHoy(d, v.oferta, ahora)
  const [plan, setPlan] = useState<'mensual' | 'anual'>('mensual')
  const [rotas, setRotas] = useState<string[]>([])
  const [abierta, setAbierta] = useState<number | null>(null)
  const incluyeRef = useRef<HTMLDivElement>(null)
  const fotos = v.fotos.filter(u => !rotas.includes(u))
  const elegido = p.anual && plan === 'anual' ? 'anual' : 'mensual'
  const precio = elegido === 'anual' ? p.anual! : p.mensual
  const antes = elegido === 'anual' ? p.anualAntes : p.mensualAntes
  const ahorro = ahorroAnual(p.mensual, p.anual)
  const r = p.hasta && antes ? faltaPara(p.hasta, ahora) : null
  const titulo = v.titulo || d.nombre
  const sobre = v.sobre || d.descripcion.trim()
  const clases = d.cursos.reduce((n, c) => n + (c.clases || 0), 0)
  const preguntas = [...preguntasDeLuma(d, d.autora.nombre), ...v.preguntas]
  const casa = `/p/${encodeURIComponent(d.autora.slug)}`
  const wa = (d.autora.whatsapp || '').replace(/\D/g, '')
  const extras = [
    ...(d.articulos > 0 ? [{ Ico: Feather, tit: 'Artículos', txt: d.articulos === 1 ? '1 solo para miembras' : `${d.articulos} solo para miembras` }] : []),
    ...(d.encuentro ? [{ Ico: CalendarDays, tit: 'En vivo', txt: `Próximo: ${new Date(d.encuentro.fecha).toLocaleString('es-AR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` }] : []),
    ...(d.whatsapp ? [{ Ico: MessageCircle, tit: 'Grupo', txt: 'De WhatsApp, solo para miembras' }] : []),
    ...(d.mail ? [{ Ico: Mail, tit: 'Contacto', txt: 'Directo por mail' }] : []),
    { Ico: InfinityIcon, tit: 'Clases nuevas', txt: 'Las que se sumen a estos cursos, sin pagar de más' },
  ]
  // franjas: cada sección visible alterna fondo base y franja (como en cursos)
  let n = 0
  const franja = () => (n++ % 2 === 0 ? 'franja franja-b' : 'franja')
  const link = previa ? undefined : `${hrefUnirme}${hrefUnirme.includes('?') ? '&' : '?'}plan=${elegido}`
  const boton = (clase: string) => (
    <span className="luz-marco"><span className="luz-giro" aria-hidden="true"/>
      <a className={clase} href={link} aria-disabled={previa || undefined}><Sparkles size={16}/> {v.boton || BOTON_POR_DEFECTO}</a>
    </span>
  )
  const bloquePrecio = (
    <div className="precio-bloque">
      {p.anual && <div className="planes" role="group" aria-label="Forma de pago">
        <button type="button" aria-pressed={elegido === 'mensual'} onClick={() => setPlan('mensual')}>Mensual</button>
        <button type="button" aria-pressed={elegido === 'anual'} onClick={() => setPlan('anual')}>Anual{ahorro > 0 && <em>−{ahorro}%</em>}</button>
      </div>}
      {antes && <div className="precio-fila">
        <span className="precio-viejo">{formatoPrecio(antes, d.moneda)}</span>
        <span className="oferta-badge" role="timer"><Tag size={11}/> OFERTA{r ? ` · TERMINA EN ${textoFalta(r).toUpperCase()}` : ''}</span>
      </div>}
      <div className="precio-grande">{formatoPrecio(precio, d.moneda)}</div>
      <div className="precio-sub">{elegido === 'anual' ? 'por año · se renueva solo' : 'por mes · cancelás cuando quieras'}</div>
    </div>
  )

  return (
    <div className="mp" style={{ fontFamily: 'var(--font-body)', background: 'var(--bg)', color: 'var(--text)' }}>
      <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${t.googleFonts}&display=swap`}/>
      <style>{`
        .mp{
          --bg:${t.bg};--primary:${t.primary};--text:${t.text};--text-dim:${t.textDim};--cream:${t.cream};--border:${t.border};
          --font-body:${t.fontBody};--font-title:${t.fontTitle};--superficie:${t.superficie};--banda:${t.banda};--acento:${t.acento};--sobre-acento:${t.sobreAcento};
          --chip:${t.chip};--chip-txt:${t.chipTxt};--linea:${t.linea};--icono:${t.icono};--luz:${t.luz};
          --final:${t.final};--final-txt:${t.finalTxt};--final-suave:${t.finalSuave};--cta-final-fondo:${t.ctaFinalFondo};--cta-final-txt:${t.ctaFinalTxt};
          min-height:100%;container-type:inline-size;
        }
        ${previa ? '' : `html,body{background:${t.bg}}`}
        .mp *{box-sizing:border-box;margin:0;padding:0}
        .mp .mandala{position:absolute;inset:0;z-index:0;pointer-events:none;opacity:${t.dark ? 0.2 : 0.16};background-image:url('${t.patronFondo}');background-size:cover;background-position:center;background-repeat:no-repeat}
        .mp .nav{position:sticky;top:0;z-index:100;background:${t.navBg};backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);padding:14px 20px;border-bottom:1px solid var(--border)}
        .mp .nav-inner{max-width:1040px;margin:0 auto;width:100%;display:flex;justify-content:space-between;align-items:center;gap:12px}
        .mp .nav-nombre{font-family:var(--font-title);font-size:18px;font-weight:700;color:var(--cream);text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .mp .nav-btn{padding:9px 18px;border-radius:50px;border:1.5px solid var(--cream);background:transparent;color:var(--cream);font-size:12px;font-weight:700;font-family:var(--font-body);flex-shrink:0;text-decoration:none}
        .mp .franja{position:relative;background:var(--bg)}
        .mp .franja-b{background:var(--banda)}
        .mp .seccion{padding:52px 20px;position:relative;max-width:1040px;margin:0 auto}
        .mp .etiqueta{font-size:10.5px;font-weight:700;letter-spacing:0.22em;text-transform:uppercase;color:var(--primary);text-align:center;margin-bottom:8px}
        .mp .seccion-titulo{font-family:var(--font-title);font-weight:600;font-size:clamp(28px,5vw,38px);line-height:1.08;color:var(--cream);text-align:center;margin-bottom:26px;overflow-wrap:anywhere}
        .mp .hero{position:relative;isolation:isolate;overflow:hidden;padding:44px 20px 56px;background:var(--bg)}
        .mp .hero-grid{position:relative;z-index:2;max-width:1040px;margin:0 auto;display:grid;grid-template-areas:"etiqueta" "titulo" "foto" "subtitulo" "chips" "precio" "boton";gap:18px;justify-items:center;text-align:center}
        @container (min-width:860px){
          .mp .hero-grid{grid-template-columns:1fr 1fr;grid-template-areas:"etiqueta foto" "titulo foto" "subtitulo foto" "chips foto" "precio foto" "boton foto";align-items:center;justify-items:start;text-align:left;gap:16px 56px;min-height:64vh}
          .mp .hero-grid .chips-row,.mp .hero-grid .precio-fila{justify-content:flex-start}
          .mp .hero-grid .precio-bloque,.mp .hero-grid .botones{align-items:flex-start}
        }
        .mp .ga-etiqueta{grid-area:etiqueta;margin:0}.mp .ga-titulo{grid-area:titulo}.mp .ga-subtitulo{grid-area:subtitulo}.mp .ga-chips{grid-area:chips}.mp .ga-precio{grid-area:precio}.mp .ga-boton{grid-area:boton;width:100%}
        .mp .ga-foto{grid-area:foto;width:100%;display:flex;justify-content:center}
        .mp .hero-titulo{font-family:var(--font-title);font-weight:600;font-size:clamp(34px,6vw,54px);line-height:1.04;color:var(--cream);overflow-wrap:anywhere}
        .mp .hero-foto-wrap{position:relative;width:100%;max-width:360px}
        .mp .hero-fotos{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border-radius:28px;box-shadow:0 22px 44px rgba(0,0,0,0.25)}
        .mp .hero-fotos::-webkit-scrollbar{display:none}
        .mp .hero-foto{flex:0 0 100%;width:100%;aspect-ratio:4/5;object-fit:cover;display:block;scroll-snap-align:center;background:${t.foto}}
        .mp .hero-foto-vacia{width:100%;aspect-ratio:4/5;border-radius:28px;background:${t.foto};display:flex;align-items:center;justify-content:center;color:${t.fotoTxt};box-shadow:0 22px 44px rgba(0,0,0,0.25)}
        .mp .hero-puntos{display:flex;justify-content:center;gap:6px;margin-top:10px}
        .mp .hero-puntos i{width:6px;height:6px;border-radius:50%;background:var(--cream);opacity:.35}
        .mp .hero-sticker{position:absolute;top:-12px;right:-10px;width:52px;height:52px;border-radius:50%;background:var(--superficie);display:flex;align-items:center;justify-content:center;transform:rotate(-12deg);box-shadow:0 10px 24px rgba(0,0,0,0.18)}
        .mp .hero-sub{font-family:var(--font-title);font-style:italic;font-size:19px;color:var(--text);line-height:1.4;max-width:440px;overflow-wrap:anywhere}
        .mp .chips-row{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;max-width:520px}
        .mp .chip{display:inline-flex;align-items:center;gap:6px;padding:7px 13px;border-radius:50px;background:var(--chip);color:var(--chip-txt);font-size:12px;font-weight:600}
        .mp .precio-bloque{display:flex;flex-direction:column;align-items:center;gap:6px}
        .mp .planes{display:inline-flex;gap:4px;padding:4px;border-radius:99px;background:var(--chip);margin-bottom:6px}
        .mp .planes button{min-height:40px;padding:0 18px;border:none;border-radius:99px;background:none;color:var(--chip-txt);font:700 13.5px var(--font-body);cursor:pointer;display:inline-flex;align-items:center;gap:6px}
        .mp .planes button[aria-pressed=true]{background:var(--superficie);color:var(--cream);box-shadow:0 2px 10px rgba(0,0,0,.12)}
        .mp .planes em{font-style:normal;font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:99px;background:var(--acento);color:var(--sobre-acento)}
        .mp .precio-fila{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center}
        .mp .precio-viejo{font-size:16px;color:var(--text-dim);text-decoration:line-through}
        .mp .oferta-badge{display:inline-flex;align-items:center;gap:5px;background:var(--acento);color:var(--sobre-acento);font-size:10.5px;font-weight:800;letter-spacing:0.08em;padding:5px 10px;border-radius:10px;font-variant-numeric:tabular-nums}
        .mp .precio-grande{font-family:var(--font-title);font-weight:700;font-size:44px;line-height:1;color:var(--cream)}
        .mp .precio-sub{font-size:12.5px;color:var(--text-dim)}
        .mp .botones{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%}
        .mp .luz-marco{position:relative;display:inline-flex;overflow:hidden;isolation:isolate;padding:2.5px;border-radius:32px;box-shadow:0 12px 24px rgba(0,0,0,0.16);max-width:360px;width:100%}
        .mp .luz-giro{position:absolute;z-index:-1;left:50%;top:50%;width:160%;aspect-ratio:1;transform:translate(-50%,-50%);background:conic-gradient(from 0deg,transparent 0deg,transparent 240deg,var(--luz) 300deg,transparent 360deg);animation:mpLuz 4s linear infinite}
        @keyframes mpLuz{to{transform:translate(-50%,-50%) rotate(360deg)}}
        .mp .hero-btn,.mp .btn-comprar{width:100%;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:16px 26px;background:var(--acento);color:var(--sobre-acento);border:none;border-radius:30px;font-size:14px;font-weight:800;letter-spacing:0.04em;font-family:var(--font-body);text-decoration:none;cursor:pointer;transition:transform .15s}
        .mp .hero-btn:active,.mp .btn-comprar:active,.mp .btn-sec:active{transform:scale(0.97)}
        .mp .hero-btn:focus-visible,.mp .btn-comprar:focus-visible{outline:3px solid var(--cream);outline-offset:3px}
        .mp .btn-sec{display:inline-flex;align-items:center;gap:6px;padding:12px 22px;border-radius:28px;border:1.5px solid var(--cream);background:transparent;color:var(--cream);font-size:13px;font-weight:700;cursor:pointer;font-family:var(--font-body)}
        .mp .desc-larga{max-width:680px;margin:0 auto;font-size:15.5px;line-height:1.7;color:var(--text);white-space:pre-line;text-align:left;overflow-wrap:anywhere}
        .mp .quien{display:flex;align-items:center;gap:14px;max-width:440px;margin:28px auto 0;padding:14px;border-radius:22px;background:var(--superficie);box-shadow:0 8px 20px rgba(0,0,0,0.08);text-decoration:none}
        .mp .quien-foto{width:58px;height:58px;border-radius:50%;object-fit:cover;flex-shrink:0;background:${t.foto}}
        .mp .quien-nombre{font-family:var(--font-title);font-size:20px;font-weight:700;color:var(--cream);line-height:1.1;display:block;overflow-wrap:anywhere}
        .mp .quien-esp{font-size:12px;color:var(--text-dim);margin-top:2px;display:block}
        .mp .bullets-grid{display:grid;grid-template-columns:1fr;gap:12px;max-width:720px;margin:0 auto}
        @container (min-width:640px){.mp .bullets-grid{grid-template-columns:1fr 1fr}}
        .mp .bullet-card{display:flex;align-items:center;gap:14px;background:var(--superficie);border-radius:20px;padding:16px;box-shadow:0 8px 20px rgba(0,0,0,0.08)}
        .mp .bullet-icon{width:44px;height:44px;border-radius:14px;background:var(--chip);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--icono)}
        .mp .bullet-texto{font-size:14px;font-weight:600;color:var(--cream);line-height:1.4;overflow-wrap:anywhere;min-width:0}
        .mp .curso-card{display:flex;gap:14px;align-items:center;background:var(--superficie);border-radius:20px;padding:12px;box-shadow:0 8px 20px rgba(0,0,0,0.08)}
        .mp .curso-img{width:72px;height:72px;border-radius:14px;object-fit:cover;flex-shrink:0;background:var(--chip);display:flex;align-items:center;justify-content:center;color:var(--icono)}
        .mp .curso-desc{display:block;font-size:12.5px;font-weight:500;opacity:.78;margin-top:3px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
        .mp .curso-clases{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:700;color:var(--text-dim);margin-top:5px}
        .mp .incluye-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;max-width:720px;margin:14px auto 0}
        @container (min-width:640px){.mp .incluye-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
        .mp .incluye-item{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;background:var(--superficie);border-radius:20px;padding:18px 10px;box-shadow:0 6px 16px rgba(0,0,0,0.08)}
        .mp .incluye-tit{font-family:var(--font-title);font-size:17px;font-weight:700;color:var(--cream);line-height:1.1}
        .mp .incluye-txt{font-size:11.5px;color:var(--text-dim);line-height:1.35}
        .mp .tildes{display:flex;flex-direction:column;gap:12px;max-width:560px;margin:0 auto}
        .mp .tilde-item{display:flex;align-items:flex-start;gap:12px;font-size:15px;color:var(--cream);line-height:1.45;overflow-wrap:anywhere}
        .mp .tilde-caja{width:26px;height:26px;border-radius:8px;background:var(--acento);color:var(--sobre-acento);display:flex;align-items:center;justify-content:center;flex-shrink:0}
        .mp .modulo-card{border-radius:20px;margin-bottom:12px;overflow:hidden;background:var(--superficie);box-shadow:0 8px 20px rgba(0,0,0,0.08)}
        .mp .modulo-header{display:flex;align-items:center;gap:14px;padding:16px 18px;cursor:pointer;width:100%;min-height:56px;background:none;border:none;text-align:left;font-family:inherit}
        .mp .modulo-titulo{flex:1;font-size:14.5px;font-weight:700;color:var(--cream);overflow-wrap:anywhere}
        .mp .respuesta{padding:0 18px 16px;font-size:14px;line-height:1.6;color:var(--text);white-space:pre-line;border-top:1px solid var(--linea);padding-top:12px}
        .mp .cierre-wrap{padding:24px 14px 8px}
        .mp .cierre{max-width:560px;margin:0 auto;padding:34px 22px;border-radius:28px;background:var(--final);color:var(--final-txt);display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center}
        .mp .cierre-foto{width:84px;height:84px;border-radius:24px;object-fit:cover;box-shadow:0 10px 24px rgba(0,0,0,0.3)}
        .mp .cierre-titulo{font-family:var(--font-title);font-size:32px;font-weight:600;line-height:1.05}
        .mp .cierre .precio-viejo,.mp .cierre .precio-sub{color:var(--final-suave)}
        .mp .cierre .precio-grande{color:var(--final-txt)}
        .mp .cierre .planes{background:rgba(127,127,127,.18)}
        .mp .cierre .planes button{color:var(--final-txt)}
        .mp .cierre .planes button[aria-pressed=true]{background:var(--final-txt);color:var(--final)}
        .mp .cierre .btn-comprar{background:var(--cta-final-fondo);color:var(--cta-final-txt)}
        .mp .cierre .luz-marco{--luz:var(--final-txt)}
        .mp .cierre-link{font-size:13px;font-weight:600;color:var(--final-txt);text-decoration:underline;text-underline-offset:3px}
        .mp .garantia-card{margin-top:6px;border-radius:16px;padding:12px 14px;font-size:12.5px;line-height:1.45;color:var(--final-txt);background:rgba(127,127,127,0.14);white-space:pre-line;text-align:left}
        .mp .ingresar-aula{text-align:center;padding:26px 20px 6px;font-size:13.5px;color:var(--text)}
        .mp .ingresar-aula a{color:var(--cream);font-weight:700;text-decoration:underline;text-underline-offset:3px}
        .mp .footer-curso{text-align:center;padding:18px 24px 30px;font-size:11px;color:var(--text-dim)}
        @media (prefers-reduced-motion:reduce){.mp .luz-giro{animation:none}.mp .hero-fotos{scroll-behavior:auto}}
      `}</style>

      <nav className="nav">
        <div className="nav-inner">
          <a className="nav-nombre" href={previa ? undefined : casa}>{d.autora.nombre}</a>
          <a className="nav-btn" href={previa ? undefined : '/aula'}>Ingresar</a>
        </div>
      </nav>

      {/* 1. PORTADA */}
      <div className="hero">
        {t.portada ? <FondoPortada portada={t.portada} estilo={t.estilo} enCurso/> : <div className="mandala"/>}
        <div className="hero-grid">
          <div className="etiqueta ga-etiqueta">MEMBRESÍA</div>
          <h1 className="hero-titulo ga-titulo">{titulo}</h1>
          <div className="ga-foto">
            <div className="hero-foto-wrap">
              {fotos.length
                ? <div className="hero-fotos" aria-label={fotos.length > 1 ? 'Fotos: deslizá para ver más' : undefined}>{fotos.map((u, i) => <img key={u} src={u} alt="" className="hero-foto" loading={i ? 'lazy' : 'eager'} onError={() => setRotas(x => [...x, u])}/>)}</div>
                : <div className="hero-foto-vacia"><Users size={44}/></div>}
              {fotos.length > 1 && <div className="hero-puntos" aria-hidden>{fotos.map(u => <i key={u}/>)}</div>}
              <div className="hero-sticker"><Star size={20} color={t.icono} fill={t.icono}/></div>
            </div>
          </div>
          {v.gancho && <p className="hero-sub ga-subtitulo">{v.gancho}</p>}
          <div className="chips-row ga-chips">
            {d.cursos.length > 0 && <span className="chip"><BookOpen size={13}/> {d.cursos.length === 1 ? '1 curso' : `${d.cursos.length} cursos`}</span>}
            {clases > 0 && <span className="chip"><PlayCircle size={13}/> {clases === 1 ? '1 clase' : `${clases} clases`}</span>}
            {d.encuentro && <span className="chip"><CalendarDays size={13}/> Encuentros en vivo</span>}
            {d.whatsapp && <span className="chip"><MessageCircle size={13}/> Grupo privado</span>}
            <span className="chip"><InfinityIcon size={13}/> Cancelás cuando quieras</span>
          </div>
          <div className="ga-precio">{bloquePrecio}</div>
          <div className="ga-boton botones">
            {boton('hero-btn')}
            <button type="button" className="btn-sec" onClick={() => incluyeRef.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })}>Ver qué incluye <ChevronDown size={15}/></button>
          </div>
        </div>
      </div>

      {/* 2. SOBRE ESTA MEMBRESÍA + quién la da */}
      <div className={franja()}>
        <div className="seccion">
          <div className="etiqueta">SOBRE ESTA MEMBRESÍA</div>
          {sobre && <p className="desc-larga">{sobre}</p>}
          <a className="quien" href={previa ? undefined : casa}>
            {d.autora.foto ? <img src={d.autora.foto} alt="" className="quien-foto"/> : <span className="quien-foto"/>}
            <span>
              <span style={{ display: 'block', fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.16em', color: 'var(--primary)' }}>TE ACOMPAÑA</span>
              <span className="quien-nombre">{d.autora.nombre}</span>
              {d.autora.especialidad && <span className="quien-esp">{d.autora.especialidad}</span>}
            </span>
          </a>
        </div>
      </div>

      {/* 3. LO QUE TE LLEVÁS */}
      {v.beneficios.length > 0 && <div className={franja()}>
        <div className="seccion">
          <h2 className="seccion-titulo">Lo que te llevás</h2>
          <div className="bullets-grid">{v.beneficios.map(b => <div key={b} className="bullet-card"><div className="bullet-icon"><Sparkles size={18}/></div><div className="bullet-texto">{b}</div></div>)}</div>
        </div>
      </div>}

      {/* 4. QUÉ INCLUYE: los cursos y lo demás, armado solo */}
      <div className={franja()} ref={incluyeRef} style={{ scrollMarginTop: 60 }}>
        <div className="seccion">
          <h2 className="seccion-titulo">Qué incluye</h2>
          {d.cursos.length > 0 && <div className="bullets-grid">{d.cursos.map(c => (
            <div key={c.titulo} className="curso-card">
              {c.imagen ? <img src={c.imagen} alt="" className="curso-img" loading="lazy"/> : <span className="curso-img"><BookOpen size={22}/></span>}
              <div className="bullet-texto">{c.titulo}{c.descripcion && <span className="curso-desc">{c.descripcion}</span>}<span className="curso-clases"><PlayCircle size={12}/> {c.clases === 1 ? '1 clase' : `${c.clases} clases`}</span></div>
            </div>
          ))}</div>}
          <div className="incluye-grid">{extras.map(x => (
            <div key={x.tit} className="incluye-item"><span className="bullet-icon"><x.Ico size={20}/></span><span className="incluye-tit">{x.tit}</span><span className="incluye-txt">{x.txt}</span></div>
          ))}</div>
        </div>
      </div>

      {/* 5. PARA QUIÉN ES */}
      {v.paraQuien.length > 0 && <div className={franja()}>
        <div className="seccion">
          <h2 className="seccion-titulo">¿Para quién es?</h2>
          <div className="tildes">{v.paraQuien.map(x => <div key={x} className="tilde-item"><span className="tilde-caja"><Check size={15}/></span><span>{x}</span></div>)}</div>
        </div>
      </div>}

      {/* 6. PREGUNTAS */}
      <div className={franja()}>
        <div className="seccion">
          <h2 className="seccion-titulo">Preguntas frecuentes</h2>
          <div style={{ maxWidth: 640, margin: '0 auto' }}>{preguntas.map((q, i) => (
            <div key={q.p} className="modulo-card">
              <button type="button" className="modulo-header" aria-expanded={abierta === i} onClick={() => setAbierta(abierta === i ? null : i)}>
                <span className="modulo-titulo">{q.p}</span>
                {abierta === i ? <ChevronUp size={16} color="var(--text-dim)"/> : <ChevronDown size={16} color="var(--text-dim)"/>}
              </button>
              {abierta === i && <p className="respuesta">{q.r}</p>}
            </div>
          ))}</div>
        </div>
      </div>

      {/* 7. CIERRE */}
      <div className="cierre-wrap">
        <div className="cierre">
          {fotos[0] && <img src={fotos[0]} alt="" className="cierre-foto"/>}
          <h2 className="cierre-titulo">Unite hoy</h2>
          {bloquePrecio}
          <div className="botones">{boton('btn-comprar')}</div>
          {wa && <a className="cierre-link" href={previa ? undefined : `https://wa.me/${wa}?text=${encodeURIComponent(`Hola! Tengo una duda sobre la membresía ${titulo}`)}`} target="_blank" rel="noopener noreferrer">¿Dudas? Escribime</a>}
          {v.reembolsos && <div className="garantia-card"><Shield size={16} style={{ verticalAlign: '-3px', marginRight: 6 }}/>{v.reembolsos}</div>}
        </div>
      </div>

      <div className="ingresar-aula">¿Ya sos parte? <a href={previa ? undefined : '/aula'}>Ingresar a mi cuenta</a></div>
      <div className="footer-curso">Creado con <a href="https://lumaapp.lat" style={{ color: 'var(--primary)', textDecoration: 'none', fontWeight: 700 }}>Luma</a></div>
    </div>
  )
}
