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
//
// TECLADO DEL CELULAR (pedido del 2026-12-15: en el historial, notas y post sesión el teclado tapaba lo que se escribía)
//  1. En el iPhone, al abrir el teclado la pantalla "de diseño" no se achica: la hoja pegada abajo quedaba DEBAJO del teclado.
//  2. Se mide la parte visible de verdad (visualViewport: alto y cuánto se corrió) y se guarda en --vv-alto y --vv-arriba.
//  3. El CSS ubica el velo de los modales justo en esa parte visible: la hoja queda apoyada ARRIBA del teclado.
//  4. Al tocar CUALQUIER campo del panel (modal o en la página, como "Contexto general" o la nota Post-sesión del historial),
//     cuando el teclado terminó de subir (~350 ms) se revisa si quedó tapado; si sí, se lo centra en lo visible.
//  5. Con el teclado abierto se pone `panel-teclado` en <html>: la barra de abajo se esconde para no tapar lo que se escribe.
//  Se rompe si… navegador sin visualViewport → no se ponen las variables y queda como antes (inset 0) ·
//  teclado que sube en dos tiempos (iOS con barra de sugerencias) → se vuelve a medir en cada resize/scroll ·
//  girar el celu → el resize vuelve a medir · cerrar el teclado → vuelve al alto completo solo ·
//  campo que se desmonta antes de los 350 ms → se revisa que siga en la página antes de centrarlo.
import { useEffect } from 'react'

const CAJAS = '.mo-box, .det-panel, .ficha-modal-box, .confirm-box, .modal-box, .al-mo-box, .hoja-vieja-caja'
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

    // parte visible real (con el teclado abierto es más chica que la ventana)
    const vv = window.visualViewport
    const medir = () => {
      if (!vv) return
      html.style.setProperty('--vv-alto', Math.round(vv.height) + 'px')
      html.style.setProperty('--vv-arriba', Math.round(vv.offsetTop) + 'px')
      // teclado abierto = lo visible es bastante más bajo que la ventana (120 px deja afuera la barra del navegador)
      html.classList.toggle('panel-teclado', window.innerHeight - vv.height > 120)
    }
    medir()
    vv?.addEventListener('resize', medir); vv?.addEventListener('scroll', medir)

    // al enfocar un campo de un modal, centrarlo en la hoja cuando el teclado ya subió
    let timer: ReturnType<typeof setTimeout> | undefined
    const alEnfocar = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null
      if (!el || !el.matches?.('input, textarea, select, [contenteditable="true"]')) return
      if (!raiz.contains(el)) return
      const enModal = !!el.closest(CAJAS)
      clearTimeout(timer)
      timer = setTimeout(() => {
        medir()
        if (!el.isConnected) return
        // en un modal siempre se centra; en la página, solo si el teclado lo tapa o quedó arriba fuera de la vista
        const r = el.getBoundingClientRect(), visible = vv ? vv.height + vv.offsetTop : window.innerHeight, techo = vv ? vv.offsetTop : 0
        const tapado = r.top + Math.min(r.height, 60) > visible - 16 || r.top < techo + 8
        // en la página no se centra (subía de más, 15/12): queda abajo, apoyado sobre el teclado con lugar para el botón de guardar
        const altoVisible = visible - techo
        if (enModal) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
        else if (tapado) {
          // cuánto mover: el fondo del campo queda 110 px arriba del teclado (lugar para Guardar); si no entra, se ve su principio
          const delta = r.height > altoVisible - 140 ? r.top - (techo + 24) : r.bottom - (visible - 110)
          // se mueve lo que scrollea: el contenedor con scroll más cercano o, si no hay, la página
          let cont: HTMLElement | null = el.parentElement
          while (cont && cont !== document.body) {
            const o = getComputedStyle(cont).overflowY
            if ((o === 'auto' || o === 'scroll') && cont.scrollHeight > cont.clientHeight + 1) break
            cont = cont.parentElement
          }
          if (cont && cont !== document.body) cont.scrollBy({ top: delta, behavior: 'smooth' })
          else window.scrollBy({ top: delta, behavior: 'smooth' })
        }
      }, 350)
    }
    document.addEventListener('focusin', alEnfocar)

    return () => {
      obs.disconnect(); if (cuadro) cancelAnimationFrame(cuadro); html.classList.remove('panel-modal-abierto')
      vv?.removeEventListener('resize', medir); vv?.removeEventListener('scroll', medir)
      document.removeEventListener('focusin', alEnfocar); clearTimeout(timer); html.classList.remove('panel-teclado')
      html.style.removeProperty('--vv-alto'); html.style.removeProperty('--vv-arriba')
    }
  }, [])
  return null
}
