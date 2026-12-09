'use client'
// Tarjeta de la cápsula del tiempo en el Inicio (solo se descarga cuando el servidor dice que corresponde).
// Enero: "Tu cápsula del tiempo está abierta" (o "Seguí tu cápsula: N de 12"). Cerrada: discreta, sin contenido.
// 1/12: "Tu cápsula del tiempo se abre hoy" con botón dorado que late. Respeta "reducir movimiento".
import Link from 'next/link'
import type { DatosTemporada } from '@/components/TarjetaTemporada'

export default function TarjetaCapsula({ d }: { d: DatosTemporada }) {
  const enero = d.fase === 'creacion'
  const abre = d.fase === 'apertura' && d.estado === 'sellada'
  const titulo = abre ? 'Tu cápsula del tiempo se abre hoy'
    : enero ? (d.estado ? `Seguí tu cápsula del tiempo · ${d.contestadas} de 12` : 'Tu cápsula del tiempo está abierta')
    : 'Tu cápsula del tiempo está guardada'
  const texto = abre ? 'Hace un año te escribiste esto. Leelo de a una, sin apuro.'
    : enero ? 'Escribite a vos dentro de un año. La podés armar hasta el 15 de enero.'
    : 'Se abre el 1 de diciembre. Mientras tanto nadie puede verla, ni siquiera vos.'
  const discreta = !enero && !abre
  return (
    <Link href="/capsula" className="tcap" data-discreta={discreta ? '1' : undefined} aria-label={`${titulo}. ${texto}`}>
      <span className="tcap-sello" aria-hidden="true">✦</span>
      <span className="tcap-txt"><b>{titulo}</b><small>{texto}</small></span>
      {!discreta && <span className={`tcap-btn${abre ? ' tcap-late' : ''}`}>{abre ? 'Abrir' : d.estado ? 'Seguir' : 'Empezar'}</span>}
      <style>{`
        .tcap{display:flex;align-items:center;gap:12px;margin:0 0 14px;padding:14px 16px;border-radius:20px;background:linear-gradient(135deg,#1F2A3D,#27344A 55%,#4C5580);color:#F0E6D8;text-decoration:none;box-shadow:0 10px 26px rgba(31,42,61,.22);animation:tcapEntra .3s ease both}
        .tcap[data-discreta]{background:var(--bg-card);color:var(--text-primary);border:1px solid var(--border);box-shadow:none}
        .tcap-sello{width:42px;height:42px;border-radius:50%;border:2px solid #D9B96E;color:#D9B96E;display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0}
        .tcap-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
        .tcap-txt b{font-size:15px;font-weight:800}
        .tcap-txt small{font-size:12.5px;opacity:.8;line-height:1.4}
        .tcap-btn{flex-shrink:0;padding:9px 14px;border-radius:999px;background:#D9B96E;color:#27344A;font-weight:900;font-size:13px}
        .tcap-late{animation:tcapLatido 2.4s ease-in-out infinite}
        .tcap:focus-visible{outline:3px solid #D9B96E;outline-offset:3px}
        @keyframes tcapEntra{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
        @keyframes tcapLatido{0%,100%{box-shadow:0 0 0 0 rgba(217,185,110,.6)}50%{box-shadow:0 0 0 10px rgba(217,185,110,0)}}
        @media (prefers-reduced-motion:reduce){.tcap,.tcap-late{animation:none}}
      `}</style>
    </Link>
  )
}
