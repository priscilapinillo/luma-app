'use client'
// MODAL ABIERTO EN EL PANEL = FONDO QUIETO Y SIN BARRA DE ABAJO (pedido del 2026-12-14)
// Problema: en el celu, la barra de navegación de abajo (y el botón flotante del menú) quedaban ENCIMA de los modales viejos
// (nuevo servicio, nuevo paciente, nuevo turno…) y tapaban el botón Guardar; y al deslizar, scrolleaba la página de atrás.
//
// QUÉ HACE, PASO A PASO
//  1. Mira el panel (.panel-luma) con un MutationObserver: cada vez que aparece o desaparece algo, revisa si hay un modal abierto.
//  2. Cuenta como modal: las clases de modal del panel (mo-overlay, det-overlay, ficha, confirm, modal-overlay, al-mo, hoja-vieja,
//     cg-overlay, cel-velo, al-hoja-fondo, la HojaInferior nueva) y cualquier capa "position: fixed; inset: 0" que tenga contenido.
//  3. Si hay uno, pone la clase `panel-modal-abierto` en <html>. El CSS (globals.css) entonces: oculta la barra de abajo y el botón
//     flotante, y deja quietos html, body y el <main> del panel. El scroll queda solo dentro del modal.
//  4. Cuando se cierra el último modal, saca la clase y todo vuelve a la normalidad (el scroll queda donde estaba).
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
//  1/2. Abrir y cerrar rápido o 100 veces → se revisa una vez por cuadro (requestAnimationFrame), sin trabajo de más.
//  3. Dos modales abiertos a la vez (uno encima de otro) → se cuenta si hay AL MENOS uno; cerrar el de arriba no libera el fondo.
//  4. Un modal que se desmonta sin avisar (cambio de página) → el observer lo nota; y al salir del panel se limpia la clase.
//  5. La capa vacía que cierra el menú del celu (sin contenido) → no cuenta como modal (así el botón del menú no desaparece).
//  6. Modales nuevos con otra clase → entran por la regla "fixed + inset 0 + con contenido", sin tener que acordarse de sumarlos.
//  7. Navegador viejo sin MutationObserver → no hace nada (queda como antes, no rompe).
//  8. Compu (sin barra de abajo) → solo frena el scroll del fondo, que también está bien.
//  9. La HojaInferior ya frenaba el body: esto no la pisa (la clase en <html> es aparte del style del body).
// 10. Modo oscuro, plantillas, fuentes, imágenes: no aplica (no dibuja nada).
// 11. Barra del navegador del celu que cambia el alto → el modal usa dvh (globals.css); el fondo quieto no se mueve.
// 12. Recarga o atrás con un modal abierto → el modal no está al volver, la clase no se pone.
// 13. Lector de pantalla → la barra oculta tampoco se anuncia detrás del modal (display:none).
import { useEffect } from 'react'

const CLASES = '.mo-overlay, .det-overlay, .ficha-modal-overlay, .confirm-overlay, .modal-overlay, .al-mo, .hoja-vieja, .cg-overlay, .cel-velo, .al-hoja-fondo, .hi-capa'

export function hayModalAbierto(raiz: ParentNode): boolean {
  if (raiz.querySelector(CLASES)) return true
  // capas armadas con estilos en línea: fijas, a pantalla completa y con algo adentro
  for (const el of Array.from(raiz.querySelectorAll<HTMLElement>('div[style*="position: fixed"]'))) {
    const s = el.style
    if (s.inset === '0px' || (s.top === '0px' && s.left === '0px' && s.right === '0px' && s.bottom === '0px')) {
      if (el.children.length > 0) return true
    }
  }
  return false
}

export default function FondoQuietoConModal() {
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return
    const raiz = document.querySelector('.panel-luma') || document.body
    const html = document.documentElement
    let cuadro = 0
    const revisar = () => {
      cuadro = 0
      html.classList.toggle('panel-modal-abierto', hayModalAbierto(raiz))
    }
    const pedir = () => { if (!cuadro) cuadro = requestAnimationFrame(revisar) }
    const obs = new MutationObserver(pedir)
    obs.observe(raiz, { childList: true, subtree: true })
    revisar()
    return () => { obs.disconnect(); if (cuadro) cancelAnimationFrame(cuadro); html.classList.remove('panel-modal-abierto') }
  }, [])
  return null
}
