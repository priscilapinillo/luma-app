'use client'
// Marco con la estética del aula de cursos de Luma (la misma de /mi-cuenta/cursos): barra blanca con "Luma.", fondo gris
// claro, tarjetas blancas con borde fino, violeta de Luma y la tarjeta oscura con dorado (Blue Hour) para lo principal.
// Lo usan las pantallas nuevas que ve la alumna/miembra, así todas se sienten el mismo lugar. (Los artículos NO: esos
// llevan el diseño del blog con la plantilla de la terapeuta.)
// QUÉ HACE, PASO A PASO: 1) pinta la barra con el logo y un "volver"; 2) centra el contenido a 900 px como el aula;
// 3) deja disponibles las clases au-* (tarjeta, título, botón, aviso, esqueleto) para que cada pantalla no repita estilos.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 Avigea no carga → cae a Cormorant/Georgia con font-display:swap (no queda texto invisible).
//  2 pantalla de 320 px → paddings chicos y botones que pasan de renglón (flex-wrap).  3 pantalla enorme → máximo 900 px.
//  4 barra del navegador del celu que se mueve → min-height en dvh.  5 iPhone con muesca → safe-area arriba y abajo.
//  6 textos larguísimos o sin espacios → overflow-wrap:anywhere en títulos y párrafos.
//  7 modo oscuro del panel abierto en el mismo navegador → los colores son fijos del aula (no dependen de html.dark).
//  8 teclado → foco visible violeta en links y botones.  9 áreas táctiles → botones de 44 px o más.
// 10 reducir movimiento → sin transiciones.  11 doble toque en el "volver" → es un link común, no duplica nada.
import Link from 'next/link'

export const CSS_AULA = `
@font-face{font-family:'Avigea';src:url('/fonts/Avigea.ttf') format('truetype');font-display:swap}
.au{min-height:100dvh;background:#FAFAFA;font-family:'Geist',system-ui,sans-serif;color:#0A0A0A}
.au *{box-sizing:border-box}
.au-nav{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:calc(12px + env(safe-area-inset-top)) 20px 12px;background:#fff;border-bottom:1px solid #E5E5E5}
.au-logo{font-size:18px;font-weight:900;color:#0A0A0A;text-decoration:none}
.au-logo span{color:#626B91}
.au-volver{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #E5E5E5;background:#fff;font-size:13px;font-weight:600;color:#525252;text-decoration:none}
.au-wrap{max-width:900px;margin:0 auto;padding:24px 16px calc(40px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:14px}
@media(min-width:640px){.au-wrap{padding:32px 20px 48px}}
.au-card{background:#fff;border:1px solid #E5E5E5;border-radius:14px;padding:18px 16px}
.au-hero{border-radius:16px;padding:20px 18px;background:linear-gradient(135deg,#2A1B4D,#140F24);color:#F4EFE6;border:1px solid rgba(201,168,76,.35)}
.au-hero h1{font-family:'Avigea','Cormorant Garamond',Georgia,serif;font-weight:400;font-size:clamp(28px,7vw,36px);line-height:1.1;margin:0;overflow-wrap:anywhere;text-wrap:balance}
.au-t{font-size:24px;font-weight:800;margin:0;overflow-wrap:anywhere}
.au-h2{font-size:16px;font-weight:800;margin:0 0 12px;color:#0A0A0A}
.au-p{font-size:14px;line-height:1.55;color:#525252;margin:8px 0 14px;overflow-wrap:anywhere}
.au-b{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid #E5E5E5;background:#fff;color:#0A0A0A;font:inherit;font-size:13.5px;font-weight:700;text-decoration:none;cursor:pointer}
.au-b.lleno{background:#626B91;border-color:#626B91;color:#fff}
.au-b.oro{background:#C9A84C;border-color:#C9A84C;color:#1A1230}
.au-b:disabled{opacity:.6;cursor:wait}
.au-aviso{padding:12px 14px;border-radius:10px;background:#F1ECF4;color:#27344A;font-size:13px;line-height:1.5}
.au-esq{height:14px;border-radius:7px;background:#EDEDED;margin:10px 0}
.au a:focus-visible,.au button:focus-visible{outline:2px solid #626B91;outline-offset:2px}
@media(prefers-reduced-motion:reduce){.au *{transition:none!important;animation:none!important}}
`

export default function MarcoAula({ volver = '/mi-cuenta/cursos', textoVolver = 'Mi cuenta', children }: { volver?: string; textoVolver?: string; children: React.ReactNode }) {
  return (
    <div className="au">
      <style>{CSS_AULA}</style>
      <nav className="au-nav" aria-label="Luma">
        <Link href="/mi-cuenta/cursos" className="au-logo">Luma<span>.</span></Link>
        <Link href={volver} className="au-volver">← {textoVolver}</Link>
      </nav>
      <main className="au-wrap">{children}</main>
    </div>
  )
}
