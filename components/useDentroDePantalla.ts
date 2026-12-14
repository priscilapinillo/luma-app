'use client'

// useDentroDePantalla: una lista desplegable (menú) nunca se corta por el borde de la pantalla.
//
// QUÉ HACE, PASO A PASO
// 1. Cuando el menú se abre, mira dónde está su botón (el contenedor con position:relative).
// 2. Si el botón está en la mitad izquierda de la pantalla → el menú se alinea a su borde izquierdo y crece
//    hacia la derecha. Si está en la mitad derecha → se alinea a su borde derecho y crece hacia la izquierda.
//    (Así un botón a la derecha, como "Crear" en Inicio del Altar, sigue abriéndose como siempre.)
// 3. Si aun así no entra (pantalla muy angosta, menú ancho), lo corre lo justo para dejar 12 px de margen.
// 4. La animación de apertura sale desde la esquina del botón (transform-origin del lado correcto).
// 5. Si la pantalla cambia de tamaño o se rota con el menú abierto, se vuelve a ubicar.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// 1. Medir durante la animación (escala 0,96) daría números chicos → se mide con offsetWidth y el rect del
//    contenedor, que no están escalados.
// 2. Menú más ancho que la pantalla → el menú ya tiene ancho máximo (100vw − 36 px); el corrimiento lo centra en el margen.
// 3. Contenedor o menú todavía sin montar (ref null) → no hace nada.
// 4. Rotar el celu / barra del navegador que cambia el ancho → escucha resize y recalcula.
// 5. Se cierra antes de medir → el efecto se limpia y no toca nada.
// 6. Estilos previos (right:0 en el CSS del menú) → se pisan con estilos en línea en cada apertura.
// 7. Abrir y cerrar muchas veces → cada apertura parte de cero (se borran left/right/margen anteriores).
// 8. Barra de scroll vertical en compu → se usa el ancho del documento (clientWidth), no innerWidth.
// 9. Pantallas en RTL → no aplica (Luma es en español, izquierda a derecha).
import { useLayoutEffect, useRef, type RefObject } from 'react'

// Devuelve la ref que va en el menú: <div ref={lista} …>. El contenedor (botón + menú) es el que tiene position:relative.
export function useDentroDePantalla<T extends HTMLElement = HTMLDivElement>(abierto: boolean, contenedor: RefObject<HTMLElement | null>, margen = 12) {
  const menu = useRef<T | null>(null)
  useLayoutEffect(() => {
    if (!abierto) return
    const ubicar = () => {
      const m = menu.current, c = contenedor.current
      if (!m || !c) return
      const vw = document.documentElement.clientWidth
      const rc = c.getBoundingClientRect()
      const izquierda = rc.left + rc.width / 2 < vw / 2
      const ancho = m.offsetWidth
      m.style.left = izquierda ? '0px' : 'auto'
      m.style.right = izquierda ? 'auto' : '0px'
      m.style.transformOrigin = izquierda ? 'top left' : 'top right'
      // dónde quedaría el menú (sin escala) y cuánto hay que correrlo para que entre
      const desde = izquierda ? rc.left : rc.right - ancho
      let dx = 0
      if (desde + ancho > vw - margen) dx = vw - margen - (desde + ancho)
      if (desde + dx < margen) dx = margen - desde
      m.style.marginLeft = dx ? `${Math.round(dx)}px` : ''
    }
    ubicar()
    window.addEventListener('resize', ubicar)
    return () => window.removeEventListener('resize', ubicar)
  }, [abierto, contenedor, margen])
  return menu
}
