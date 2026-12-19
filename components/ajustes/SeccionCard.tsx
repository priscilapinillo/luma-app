'use client'
// Tarjeta de una sección en Ajustes > paso 5 (idea 3). Solo cambia lo visual: guardar sigue igual que siempre.
// QUÉ HACE: 1) pinta la tarjeta con el color fijo de la sección; 2) dice "Activa" o "Desactivada" al lado del título;
// 3) el interruptor la prende o apaga; 4) al prenderla, los campos aparecen con una animación corta.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: 2 o 100 toques → cada toque manda el valor contrario al que se ve, y el guardado
// junta los cambios · depender solo del color → hay palabra, interruptor y color · contraste → color mezclado suave con la
// tarjeta, textos con los colores del panel · modo oscuro → la mezcla sale de las mismas variables · navegador sin
// color-mix → queda el fondo de siempre con la barra de color · título largo → baja de renglón y la etiqueta no se aplasta ·
// 320 px → el interruptor queda a la derecha, no abajo · apagada → se atenúa, nunca se borra lo escrito · teclado y lector →
// role switch con nombre, foco visible, área de 44 px · reducir movimiento → sin animación.
import { SECCIONES, type IdSeccion } from '@/lib/seccionesPagina'

export const CSS_SECCIONES = `
  .sc{position:relative;border-radius:18px;margin-bottom:10px;padding:0 14px;background:var(--bg-input);border:1px solid var(--border);overflow:hidden;transition:background .25s,border-color .25s}
  .sc::before{content:'';position:absolute;left:0;top:0;bottom:0;width:5px;background:var(--sec)}
  @supports (background:color-mix(in srgb,red,blue)){
    .sc{background:color-mix(in srgb,var(--sec) 15%,var(--bg-card));border-color:color-mix(in srgb,var(--sec) 38%,var(--bg-card))}
    .sc{--text-secondary:color-mix(in srgb,var(--text-primary) 80%,var(--bg-card));--text-muted:var(--text-secondary)}
    .sc.off{background:color-mix(in srgb,var(--sec) 5%,var(--bg-card));border-color:color-mix(in srgb,var(--sec) 20%,var(--bg-card))}
  }
  .sc.off::before{opacity:.4}
  .sc-cab{display:flex;align-items:center;gap:10px;padding:11px 0 11px 4px}
  .sc-txt{flex:1;min-width:0}
  .sc-tit{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:14px;font-weight:800;color:var(--text-primary);overflow-wrap:anywhere}
  .sc-est{font-size:10.5px;font-weight:800;padding:3px 9px;border-radius:99px;white-space:nowrap;background:var(--bg-card);color:var(--text-secondary);border:1px solid var(--border)}
  .sc:not(.off) .sc-est{background:#DFF3E6;color:#14532D;border-color:#B4DFC3}
  .sc-desc{font-size:11.5px;line-height:1.4;color:var(--text-secondary);margin-top:2px}
  .sc-sw{position:relative;width:50px;height:44px;flex-shrink:0;border:none;background:none;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
  .sc-sw i{position:absolute;left:3px;top:10px;width:44px;height:24px;border-radius:24px;background:var(--border);transition:background .2s}
  .sc-sw i::after{content:'';position:absolute;left:3px;top:3px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.2);transition:transform .22s cubic-bezier(.3,1.4,.5,1)}
  .sc-sw[aria-checked=true] i{background:var(--accent-deep)}
  .sc-sw[aria-checked=true] i::after{transform:translateX(20px)}
  .sc-sw:focus-visible{outline:2px solid var(--accent);border-radius:14px}
  .sc-form{padding:2px 0 14px 4px;animation:scAbre .24s ease both}
  @keyframes scAbre{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
  .sc-form .field input,.sc-form .field textarea,.sc-form .field select{background:var(--bg-card)}
  @media (prefers-reduced-motion:reduce){.sc,.sc-sw i,.sc-sw i::after{transition:none}.sc-form{animation:none}}
`

// La tarjeta de color, sola (la usan las secciones del paso 5 y los medios de pago de Cobros).
// Sin alCambiar no hay interruptor y el contenido se ve siempre (ej. la Membresía, o Dólares con sus propias casillas).
// estado: texto de la etiqueta si no alcanza con Activa/Desactivada (ej. "No hace falta").
export function TarjetaColor({ color, nombre, desc, activa, alCambiar, etiquetaSwitch, estado, idDom, children }: {
  color: string; nombre: string; desc?: React.ReactNode; activa: boolean; alCambiar?: (v: boolean) => void
  etiquetaSwitch?: string; estado?: string; idDom?: string; children?: React.ReactNode
}) {
  return (
    <div className={`sc${activa ? '' : ' off'}`} id={idDom} style={{ '--sec': color } as React.CSSProperties}>
      <div className="sc-cab">
        <div className="sc-txt">
          <div className="sc-tit">{nombre}<span className="sc-est">{estado || (activa ? 'Activa' : 'Desactivada')}</span></div>
          {desc && <div className="sc-desc">{desc}</div>}
        </div>
        {alCambiar && <button type="button" className="sc-sw" role="switch" aria-checked={activa} aria-label={etiquetaSwitch || nombre} onClick={() => alCambiar(!activa)}><i/></button>}
      </div>
      {(activa || !alCambiar) && children && <div className="sc-form">{children}</div>}
    </div>
  )
}

// sin alCambiar no hay interruptor (la Membresía se prende desde su propio panel)
export default function SeccionCard({ id, activa, alCambiar, children }: { id: IdSeccion; activa: boolean; alCambiar?: (v: boolean) => void; children?: React.ReactNode }) {
  const s = SECCIONES[id]
  return <TarjetaColor color={s.color} nombre={s.nombre} desc={s.desc} activa={activa} alCambiar={alCambiar} etiquetaSwitch={`Mostrar ${s.nombre} en tu página`} idDom={`seccion-${id}`}>{children}</TarjetaColor>
}
