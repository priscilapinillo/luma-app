'use client'
// Logo redondo antes del nombre en la barra de la página de reservas (idea 1).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: sin logo o link raro → no ocupa lugar, la barra queda como siempre · la imagen no
// carga → se saca y queda el nombre · transparente → queda transparente, sin fondo ni sombra (así lo pidió Priscila) · no cuadrado → los nuevos
// ya se guardan cuadrados con el logo entero; los viejos, recorte redondo centrado · lector de pantalla → no se repite el nombre, que ya está al lado.
import { useState } from 'react'
export default function LogoBarra({ url }: { url: string }) {
  const [roto, setRoto] = useState(false)
  if (!url || roto) return null
  return <img src={url} alt="" className="nav-logo-img" width={32} height={32} onError={() => setRoto(true)}/>
}
