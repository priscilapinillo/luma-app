'use client'
// Reloj de cuenta regresiva de la promo: días, horas, minutos y segundos hasta el fin (hora del SERVIDOR).
//
// QUÉ DEBE HACER
// 1. Mostrar lo que falta, actualizándose cada segundo, con la hora del servidor (desfase que da usePromo).
// 2. Los números que cambian entran con un deslizamiento corto (220 ms). En las últimas 24 h el reloj se vuelve
//    protagonista: color de acento y un latido suave.
// 3. Al llegar a cero: avisa una sola vez (onFin) y la página saca el bloque con una transición.
//
// LAS FORMAS DE ROMPERSE Y CÓMO SE EVITA
//  - Saltos de diseño cuando cambia un dígito: cada número tiene ancho fijo (tabular-nums + min-width).
//  - Pestaña oculta: no corre (no gasta batería); al volver recalcula de inmediato (visibilitychange).
//  - Reloj del celu mal: usa el desfase con el servidor.
//  - Tiempo negativo / NaN: partesReloj nunca da negativos; con 0 se dispara onFin una vez.
//  - prefers-reduced-motion: se actualiza sin animar y sin latido.
//  - Lector de pantalla: el reloj completo es UN texto que se lee al entrar, sin anunciar cada segundo (aria-live off);
//    hay una frase completa ("Termina en 3 días y 4 horas") para quien no ve los números.
//  - Celu chico: los 4 bloques entran en 300 px (se achican con clamp).
//  - Modo oscuro / fondo claro: colores por variables (--promo-*), con valores Blue Hour por defecto.
import { useEffect, useRef, useState } from 'react'
import { partesReloj } from '@/lib/promo'

const dos = (n: number) => String(n).padStart(2, '0')

export default function RelojPromo({ hasta, desfase, onFin, compacto = false }: {
  hasta: number; desfase: number; onFin?: () => void; compacto?: boolean
}) {
  const calcular = () => hasta - (Date.now() + desfase)
  const [resta, setResta] = useState(calcular)
  const avisado = useRef(false)

  useEffect(() => {
    let t: ReturnType<typeof setInterval> | null = null
    const tic = () => setResta(hasta - (Date.now() + desfase))
    const arrancar = () => { if (!t) { tic(); t = setInterval(tic, 1000) } }
    const parar = () => { if (t) { clearInterval(t); t = null } }
    const alCambiar = () => (document.visibilityState === 'visible' ? arrancar() : parar())
    alCambiar()
    document.addEventListener('visibilitychange', alCambiar)
    return () => { parar(); document.removeEventListener('visibilitychange', alCambiar) }
  }, [hasta, desfase])

  useEffect(() => {
    if (resta <= 0 && !avisado.current) { avisado.current = true; onFin?.() }
  }, [resta, onFin])

  const p = partesReloj(resta)
  const urgente = resta > 0 && resta <= 86400000
  const frase = p.dias > 0 ? `Termina en ${p.dias} día${p.dias === 1 ? '' : 's'} y ${p.horas} hora${p.horas === 1 ? '' : 's'}` : `Termina en ${p.horas} h ${p.minutos} min`
  const bloques: [number, string][] = [[p.dias, p.dias === 1 ? 'día' : 'días'], [p.horas, 'horas'], [p.minutos, 'min'], [p.segundos, 'seg']]

  return (
    <div className={`rp${urgente ? ' rp-urgente' : ''}${compacto ? ' rp-compacto' : ''}`} role="timer" aria-live="off" aria-label={frase}>
      {bloques.map(([v, l], i) => (
        <div className="rp-b" key={l} aria-hidden="true">
          <span className="rp-n"><span key={v} className="rp-d">{i === 0 ? v : dos(v)}</span></span>
          <span className="rp-l">{l}</span>
        </div>
      ))}
      <style>{`
        .rp{display:flex;gap:clamp(6px,2vw,10px);justify-content:center;align-items:stretch;font-family:'Inter',sans-serif}
        .rp-b{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:clamp(52px,15vw,66px);padding:10px 6px 8px;border-radius:14px;
          background:var(--promo-caja,rgba(255,252,247,.10));border:1px solid var(--promo-borde,rgba(240,230,216,.22));
          box-shadow:0 10px 26px var(--promo-sombra,rgba(39,52,74,.18));transition:background .3s,border-color .3s}
        .rp-n{position:relative;display:block;overflow:hidden;height:1.05em;font:800 clamp(24px,6.5vw,32px)/1.05 'Inter',sans-serif;
          font-variant-numeric:tabular-nums;letter-spacing:-.02em;color:var(--promo-num,#F0E6D8)}
        .rp-d{display:block;animation:rpEntra .22s ease both}
        .rp-l{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--promo-label,#A99BB8)}
        .rp-compacto .rp-b{min-width:46px;padding:7px 4px 6px}
        .rp-compacto .rp-n{font-size:22px}
        .rp-urgente .rp-b{background:var(--promo-urgente,rgba(214,166,165,.22));border-color:var(--promo-acento,#D6A6A5);animation:rpLatido 2s ease-in-out infinite}
        .rp-urgente .rp-l{color:var(--promo-acento,#D6A6A5)}
        @keyframes rpEntra{from{transform:translateY(40%);opacity:0}to{transform:none;opacity:1}}
        @keyframes rpLatido{0%,100%{transform:scale(1)}50%{transform:scale(1.035)}}
        @media (prefers-reduced-motion:reduce){.rp-d,.rp-urgente .rp-b{animation:none}}
      `}</style>
    </div>
  )
}
