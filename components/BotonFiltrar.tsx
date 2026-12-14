'use client'

// BotonFiltrar: el botoncito "Filtrar" (ícono de embudo) que reemplaza a las filas de filtros sueltos. Al tocarlo sube una
// HojaInferior con los grupos de opciones. Se usa en Contenido (Calendario, Banco de ideas, Ganchos) y en Finanzas → Historial.
//
// QUÉ HACE, PASO A PASO
// 1. Muestra un botón chico "Filtrar". Si hay filtros activos, suma un numerito y al lado "Quitar filtros".
// 2. Al tocarlo abre la hoja desde abajo con los grupos (GrupoFiltro) y sus opciones (OpcionFiltro).
// 3. Cada opción se toca para activarla y se vuelve a tocar para sacarla (la pantalla de atrás se actualiza al instante).
// 4. Abajo, fijos: "Quitar filtros" y el botón principal (ej. "Ver 9 piezas") que cierra la hoja.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// 1/2. Doble toque o spam en "Filtrar" → abre una sola hoja (estado booleano, no una pila).
// 3–5. Carga, error, sin internet → filtrar es local, no pide nada; cada pantalla maneja sus datos.
// 6. Sin opciones (un grupo vacío) → cada pantalla decide no mostrar el grupo; la hoja sigue teniendo título y X.
// 7. Muchas opciones (muchos cursos o canales) → las opciones se envuelven en filas y la hoja scrollea adentro.
// 8. Cantidad null/NaN → se trata como 0 (no se muestra el numerito).
// 9. Nombres larguísimos → la opción rompe línea (overflow-wrap) y nunca pasa el ancho de la hoja.
// 10. Tema oscuro, Altar o panel → colores por variables con respaldo (--al-* del Altar, si no las del panel).
// 11. Pantalla chica / teclado → la hoja ya maneja alto con dvh y área segura.
// 12–14. Sesión, recarga, dos pestañas → no aplica: los filtros son de la vista, no se guardan.
// 15. Fuente que no carga → tamaños fijos, no dependen de la fuente.
// 16. Accesibilidad → aria-pressed en cada opción, grupos con nombre, botón con aria-label que dice cuántos filtros hay;
//     el botón es chico a la vista pero su área táctil llega a 40 px.
import { useState, type ReactNode } from 'react'
import { Filter, X } from 'lucide-react'
import HojaInferior from '@/components/HojaInferior'

export function BotonFiltrar({ cantidad, onQuitar, textoListo = 'Listo', children }: {
  cantidad: number
  onQuitar: () => void
  textoListo?: string
  children: ReactNode
}) {
  const [abierto, setAbierto] = useState(false)
  const n = Number.isFinite(cantidad) && cantidad > 0 ? cantidad : 0
  return (
    <span className="bf-fila">
      <style>{CSS}</style>
      <button type="button" className={'bf-boton' + (n ? ' on' : '')} onClick={() => setAbierto(true)} aria-haspopup="dialog"
        aria-label={n ? `Filtrar: ${n} ${n === 1 ? 'filtro activo' : 'filtros activos'}` : 'Filtrar'}>
        <Filter size={14} aria-hidden="true"/> Filtrar{n > 0 && <span className="bf-n" aria-hidden="true">{n}</span>}
      </button>
      {n > 0 && <button type="button" className="bf-quitar" onClick={onQuitar}>Quitar filtros</button>}
      {abierto && (
        <HojaInferior titulo={<span className="bf-titulo">Filtrar</span>} onCerrar={() => setAbierto(false)}
          pie={cerrar => <>
            <button type="button" className="bf-pie-quitar" onClick={onQuitar} disabled={!n}><X size={14}/> Quitar filtros</button>
            <button type="button" className="bf-pie-listo" onClick={cerrar}>{textoListo}</button>
          </>}>
          {children}
        </HojaInferior>
      )}
    </span>
  )
}

export function GrupoFiltro({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="bf-grupo" role="group" aria-label={titulo}>
      <h3>{titulo}</h3>
      <div className="bf-ops">{children}</div>
    </div>
  )
}

export function OpcionFiltro({ activa, onClick, children }: { activa: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" className="bf-op" aria-pressed={activa} onClick={onClick}>{children}</button>
}

// colores: primero las variables del Altar (--al-*), si no existen las del panel (--accent, --border…), y si no, fijos
const AC = 'var(--al-acento, var(--accent, #626B91))'
const SOBRE = 'var(--al-sobre-acento, #FFFFFF)'
const BORDE = 'var(--al-borde, var(--border, #E4DCCF))'
const TEXTO = 'var(--al-texto, var(--text-primary, #27344A))'
const TEXTO2 = 'var(--al-texto2, var(--text-secondary, #6E7388))'
const TARJETA = 'var(--al-tarjeta, var(--bg-card, #FFFCF7))'
const SUAVE = 'var(--al-suave, rgba(98,107,145,.12))'
const CSS = `
.bf-fila{display:inline-flex;align-items:center;gap:12px;flex-wrap:wrap}
.bf-boton{position:relative;display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 13px;border-radius:999px;border:1.5px solid ${BORDE};background:${TARJETA};color:${TEXTO};font:800 13px Nunito,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.bf-boton::after{content:'';position:absolute;inset:-4px 0}
.bf-boton.on{border-color:${AC};background:${SUAVE}}
.bf-n{min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:99px;background:${AC};color:${SOBRE};font:900 11.5px Nunito,system-ui,sans-serif;display:inline-grid;place-items:center}
.bf-quitar{border:none;background:none;padding:8px 2px;color:${AC};font:800 13px Nunito,system-ui,sans-serif;text-decoration:underline;cursor:pointer}
.bf-titulo{font:850 22px Fraunces,Georgia,serif}
.bf-grupo{display:flex;flex-direction:column;gap:8px;padding:4px 0 8px}
.bf-grupo h3{margin:0;font:900 11.5px Nunito,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:${TEXTO2}}
.bf-ops{display:flex;flex-wrap:wrap;gap:6px}
.bf-op{min-height:40px;max-width:100%;padding:6px 15px;border-radius:999px;border:1.5px solid ${BORDE};background:transparent;color:${TEXTO};font:800 13.5px Nunito,system-ui,sans-serif;cursor:pointer;overflow-wrap:anywhere;text-align:left;display:inline-flex;align-items:center;gap:7px}
.bf-op[aria-pressed="true"]{background:${AC};color:${SOBRE};border-color:${AC}}
.bf-pie-quitar,.bf-pie-listo{min-height:44px;padding:0 16px;border-radius:999px;font:800 14px Nunito,system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.bf-pie-quitar{border:1.5px solid ${BORDE};background:transparent;color:${TEXTO}}
.bf-pie-quitar:disabled{opacity:.5;cursor:default}
.bf-pie-listo{margin-left:auto;border:none;background:${AC};color:${SOBRE}}
`
