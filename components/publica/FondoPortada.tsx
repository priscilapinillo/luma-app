'use client'
// Dibujo de fondo de la portada: Constelaciones, Herbal o Aura. Lo usan la página de reservas, los cursos y Ajustes.
// QUÉ HACE: 1) recibe los colores de la plantilla y el estilo; 2) Constelaciones y Herbal son una máscara: el mismo
// archivo toma el color de cada plantilla; 3) Aura es una imagen ya pintada (alta en celular, ancha en compu) más un
// mosaico chico de grano. Siempre queda detrás de todo y nunca recibe toques.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  estilo raro → el tema ya lo convirtió en Constelaciones · imagen que falla o tarda → se ve el color de la portada,
//  que está debajo · navegador sin máscaras → no se dibuja nada (sería un bloque de color) · cambia la plantilla →
//  la clave cambia y vuelve a probar la imagen aunque la anterior haya fallado · pantallas de 1920 px → Herbal se repite
//  sin cortes y Aura usa la versión ancha · pantalla rotada → <picture> elige sola · celular lento → cada Aura pesa
//  menos de 12 KB y el grano 30 KB, sin filtros ni animaciones · lector de pantalla → está oculto · toques → los deja
//  pasar · "reducir movimiento" → no se mueve · tapar textos → va en la capa de más abajo (z-index -1) · texto
//  ilegible → el degradé o el velo lo pone la página; en los cursos el Aura va más suave · varias a la vez (miniaturas)
//  → cada una es independiente · servidor y navegador → mismo resultado, no usa azar · imprimir → no estorba.
import { useState } from 'react'
import type { EstiloFondo, Portada } from '@/lib/plantillas'

const capa: React.CSSProperties = { position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none' }

export default function FondoPortada({ portada, estilo, mini = false, enCurso = false }: { portada: Portada; estilo: EstiloFondo; mini?: boolean; enCurso?: boolean }) {
  const [fallo, setFallo] = useState('') // clave de la imagen que no cargó

  if (estilo === 'aura') {
    if (fallo === portada.clave) return null
    const alta = `/fondos/aura-${portada.clave}.webp`
    return (
      <div aria-hidden="true" style={{ ...capa, overflow: 'hidden', opacity: enCurso ? portada.auraCurso : 1 }}>
        <picture>
          {!mini && <source media="(min-aspect-ratio: 1/1)" srcSet={`/fondos/aura-${portada.clave}-ancho.webp`} />}
          <img key={portada.clave} src={alta} alt="" decoding="async" onError={() => setFallo(portada.clave)}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        </picture>
        <div style={{ position: 'absolute', inset: 0, opacity: 0.4, backgroundImage: 'url(/fondos/grano.png)', backgroundSize: mini ? 70 : 100 }} />
      </div>
    )
  }

  const herbal = estilo === 'herbal'
  const mascara = herbal ? `url(/fondos/herbal.webp) top left / ${mini ? 130 : 270}px repeat` : 'url(/fondos/constelaciones.webp) center / cover no-repeat'
  return (
    <div aria-hidden="true" className="fondo-mascara" style={{ ...capa, background: portada.dibujo, opacity: herbal ? 0.4 : 0.3, WebkitMask: mascara, mask: mascara }}>
      <style>{`@supports not ((mask-image:url(a.png)) or (-webkit-mask-image:url(a.png))){.fondo-mascara{display:none}}`}</style>
    </div>
  )
}
