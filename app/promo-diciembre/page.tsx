import type { Metadata } from 'next'
import Link from 'next/link'

// Términos y condiciones de la promo de diciembre 2026. Página pública y estática (no depende de la base).
// PRISCILA: revisá este texto antes del deploy. Los montos salen de los precios de hoy ($9.900 / $28.000) con 50 %.
export const metadata: Metadata = {
  title: 'Promo de diciembre · Términos y condiciones · Luma',
  description: 'Condiciones de la promo de diciembre 2026: mitad de precio en el primer cobro de los planes de Luma.',
}

export default function PromoDiciembre() {
  return (
    <>
      <style>{`
        @font-face{font-family:'Avigea';src:url('/fonts/Avigea.ttf') format('truetype');font-display:swap}
        .tyc{min-height:100vh;background:#F5EEE4;color:#27344A;font-family:'Inter',sans-serif;padding:48px 20px 72px}
        .tyc-in{max-width:680px;margin:0 auto}
        .tyc-logo{font-family:'Avigea','Cormorant Garamond',serif;font-size:34px;color:#27344A;text-decoration:none}
        .tyc h1{margin:28px 0 6px;font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;font-size:clamp(38px,9vw,56px);line-height:.92}
        .tyc-sub{margin:0 0 28px;color:#4C5580;font-size:15px;line-height:1.5}
        .tyc-card{background:#FFFCF7;border:1px solid #E6DCCE;border-radius:24px;padding:22px 22px 8px;box-shadow:0 18px 44px rgba(39,52,74,.10)}
        .tyc ol{margin:0;padding-left:22px}
        .tyc li{margin:0 0 14px;font-size:15px;line-height:1.6}
        .tyc b{color:#27344A}
        .tyc-precios{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 20px}
        .tyc-precio{background:#DCD3E6;border-radius:18px;padding:14px}
        .tyc-precio small{display:block;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#4C5580}
        .tyc-precio strong{display:block;font-size:24px;letter-spacing:-.02em;margin-top:4px}
        .tyc-precio span{font-size:13px;color:#4C5580}
        .tyc-volver{display:inline-flex;align-items:center;min-height:48px;margin-top:24px;padding:0 20px;border-radius:14px;background:#27344A;color:#F0E6D8;text-decoration:none;font-weight:700}
        @media(max-width:420px){.tyc-precios{grid-template-columns:1fr}}
      `}</style>
      <main className="tyc">
        <div className="tyc-in">
          <Link href="/" className="tyc-logo">Luma</Link>
          <h1>Promo de diciembre</h1>
          <p className="tyc-sub">Mitad de precio en el primer cobro de tu plan. Estas son las condiciones, cortas y claras.</p>

          <div className="tyc-precios" aria-label="Precios de la promo">
            <div className="tyc-precio"><small>Básico</small><strong>$4.950</strong><span>el primer mes, después $9.900 por mes</span></div>
            <div className="tyc-precio"><small>Premium</small><strong>$14.000</strong><span>el primer mes, después $28.000 por mes</span></div>
          </div>

          <div className="tyc-card">
            <ol>
              <li><b>Vigencia:</b> del 1 al 31 de diciembre de 2026, hasta las 23:59 (hora de Argentina). Vale la fecha en la que armás el pago: si lo armaste antes de ese horario y Mercado Pago lo aprueba después, se respeta.</li>
              <li><b>Quiénes:</b> solo cuentas que nunca pagaron un plan de Luma (puede ser una cuenta en prueba gratis o en Luma Links).</li>
              <li><b>Una vez por cuenta.</b> Si después cambiás de plan (por ejemplo, de Básico a Premium), el plan nuevo se paga a precio normal.</li>
              <li><b>Solo el primer cobro</b> del plan mensual con cobro automático (tarjeta de crédito o débito). No aplica al pago de un mes por Mercado Pago, a la transferencia ni al plan anual.</li>
              <li><b>Desde el segundo cobro</b> se paga el precio normal ($9.900 Básico / $28.000 Premium por mes), con el mismo cobro automático. Unos días antes del segundo cobro te avisamos.</li>
              <li><b>Si estás en la prueba gratis,</b> el primer cobro (con la promo) se hace cuando termina tu prueba: no perdés días.</li>
              <li><b>Cómo cancelar:</b> desde Ajustes, en tu plan, tocás «Cancelar cobro automático» antes del segundo cobro. Conservás todo hasta el último día pagado.</li>
              <li><b>No es acumulable</b> con otras promociones o descuentos.</li>
            </ol>
          </div>
          <a className="tyc-volver" href="/suscripcion">Ver los planes</a>
        </div>
      </main>
    </>
  )
}
