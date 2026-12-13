// Marco de las páginas del blog: barra de arriba con la autora y "Reservar", tipografías y colores de su plantilla.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: nombre larguísimo → puntos suspensivos, el botón no se aplasta · sin foto → solo el
// nombre · modo oscuro del panel abierto en el mismo navegador → no afecta: los colores salen de la plantilla de ella ·
// iPhone con muesca → respeta el área segura · sin JavaScript → se lee y navega igual (todo llega armado del servidor).
import Link from 'next/link'
import { temaPagina } from '@/lib/plantillas'

type Autora = { slug: string; nombre_profesional: string | null; avatar_url: string | null; template: string | null; template_modo: string | null }
export default function MarcoBlog({ autora, children }: { autora: Autora; children: React.ReactNode }) {
  const t = temaPagina(autora.template, autora.template_modo)
  const casa = `/p/${encodeURIComponent(autora.slug)}`
  return (
    <div className="mb">
      <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${t.googleFonts}&display=swap`}/>
      <style>{`
        .mb{--bg:${t.bg};--superficie:${t.superficie};--banda:${t.banda};--chip:${t.chip};--chip-txt:${t.chipTxt};--primary:${t.primary};--text:${t.text};--cream:${t.cream};--border:${t.border};--font-title:${t.fontTitle};--font-body:${t.fontBody};--acento:${t.acento};--sobre-acento:${t.sobreAcento};
          min-height:100dvh;background:var(--bg);color:var(--text);font-family:var(--font-body)}
        html,html.dark,body,html.dark body{background:${t.bg} !important;margin:0;color-scheme:${t.claro ? 'light' : 'dark'}}
        .mb *{box-sizing:border-box}
        .mb-nav{position:sticky;top:0;z-index:20;background:${t.navBg};backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid var(--border);padding:calc(8px + env(safe-area-inset-top)) 16px 8px}
        .mb-nav>div{max-width:1040px;margin:0 auto;display:flex;align-items:center;gap:12px}
        .mb-yo{flex:1;min-width:0;min-height:44px;display:flex;align-items:center;gap:10px;font-family:var(--font-title);font-size:20px;font-weight:700;color:var(--cream);text-decoration:none}
        .mb-yo span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .mb-yo img{width:32px;height:32px;border-radius:50%;object-fit:cover;flex-shrink:0}
        .mb-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 24px;border-radius:99px;border:none;background:var(--acento);color:var(--sobre-acento);font:700 15.5px var(--font-body);text-decoration:none;cursor:pointer;transition:transform .15s}
        .mb-btn.sec{background:transparent;color:var(--cream);border:1.5px solid var(--border)}
        .mb-btn.chico{min-height:44px;padding:0 18px;font-size:14px;flex-shrink:0}
        .mb-btn:active{transform:scale(.97)}
        .mb a:focus-visible,.mb button:focus-visible{outline:2.5px solid var(--primary);outline-offset:3px}
        @media(prefers-reduced-motion:reduce){.mb-btn{transition:none}}
      `}</style>
      <header className="mb-nav"><div>
        <Link href={casa} className="mb-yo">
          {autora.avatar_url && <img src={autora.avatar_url} alt=""/>}<span>{(autora.nombre_profesional || '').trim() || 'Inicio'}</span>
        </Link>
        <Link href={casa} className="mb-btn chico">Reservar</Link>
      </div></header>
      <main>{children}</main>
    </div>
  )
}
