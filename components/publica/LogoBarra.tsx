'use client'
// Logo antes del nombre en la barra de la página de reservas (idea 1). 16/12: de 32 a 40 px (1,25 veces; 36 px en
// pantallas de 360 px o menos), entero y sin estirar (object-fit: contain), centrado con el nombre. Ver .nav-logo-img en app/p/[slug]/page.tsx.
// Más formas de romperse: logo muy ancho o muy alto → contain lo muestra entero dentro de los 40 px · nombre largo → el nombre se achica
// (min-width 0, 2 líneas) y el logo no se encoge (flex-shrink 0) · 320 px → logo de 36 px · zoom 200% o letra grande → el alto de la
// barra lo marca el botón, el logo no la agranda · plantilla clara u oscura → sin fondo propio, se ve sobre la barra de cada plantilla.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: sin logo o link raro → no ocupa lugar, la barra queda como siempre · la imagen no
// carga → se saca y queda el nombre · transparente → queda transparente, sin fondo ni sombra (así lo pidió Priscila) · no cuadrado → los nuevos
// ya se guardan cuadrados con el logo entero; los viejos, recorte redondo centrado · lector de pantalla → no se repite el nombre, que ya está al lado.
import { useState } from 'react'
export default function LogoBarra({ url }: { url: string }) {
  const [roto, setRoto] = useState(false)
  if (!url || roto) return null
  return <img src={url} alt="" className="nav-logo-img" width={40} height={40} onError={() => setRoto(true)}/>
}
