'use client'
// Pago de la membresía (lo que ve quien se quiere unir).
// QUÉ HACE, PASO A PASO:
//  1) Mira si ya entró con su cuenta. Si entró, le pregunta al servidor cómo está su membresía (y el servidor a Mercado Pago).
//  2) Según el estado muestra UNA cosa: el formulario para unirse, "ya sos miembra", "estamos confirmando tu pago",
//     "te falta terminar el pago", "tu pago fue rechazado" o "tu cuota no se pudo cobrar".
//  3) Para unirse: elige mensual o anual, escribe nombre, mail y contraseña (crea su cuenta o entra a la que tiene),
//     y toca "Pagar con Mercado Pago". El servidor calcula el precio y arma el link; la lleva a Mercado Pago.
//  4) Al volver (?volver=1) pregunta solo cada 8 segundos hasta que Mercado Pago confirma (máximo 2 minutos).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 doble toque o cien en pagar → candado + botón "Preparando…"; el servidor además deja crear de a uno.
//  2 todavía cargando la sesión → "Cargando…" (no se muestra un formulario que después desaparece).
//  3 falla el servidor o Mercado Pago → mensaje claro y el botón vuelve a andar.
//  4 sin internet o lenta → el pedido falla con mensaje; el estado real está en el servidor, recargar no duplica nada.
//  5 cierra la pestaña en Mercado Pago o vuelve con "atrás" → al entrar de nuevo ve el estado real (pendiente con su link).
//  6 abre el pago en dos pestañas → el servidor reutiliza el mismo link y cancela suscripciones de más.
//  7 vuelve de Mercado Pago en otro navegador, sin sesión → se le pide entrar para ver su membresía.
//  8 mail de una cuenta de terapeuta → se le explica que use otro.  9 contraseña equivocada → "Olvidé mi contraseña".
// 10 contraseña corta, mail mal escrito, nombre vacío → se avisa antes de mandar.
// 11 la oferta vence mientras mira → el precio cambia solo (reloj); igual el servidor cobra el precio del momento.
// 12 elige anual y no hay anual → se usa mensual.  13 precios enormes → formato con separadores, el texto se acomoda.
// 14 nombre de la membresía larguísimo → se corta en líneas sin romper el ancho.
// 15 tema claro u oscuro → colores de su plantilla con contraste del propio tema.  16 pantalla chica → una columna.
// 17 teclado y lector → etiquetas reales, errores con role=alert, estado con aria-live, botones de 48 px, sin animaciones si pide menos movimiento.
// 18 sesión vencida a mitad → el servidor dice 401 y se le pide entrar de nuevo.
// 19 la fuente no carga → caen las de sistema.  20 ya canceló y le quedan días → se le dice que no se le cobra hasta esa fecha.
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { formatoPrecio, ahorroAnual, preciosHoy, type Oferta } from '@/lib/membresia'
import { useAhora, faltaPara, textoFalta } from '@/components/publica/MembresiaVista'
import type { TemaPagina } from '@/lib/plantillas'
import type { ResumenMiembra, Plan } from '@/lib/membresiaCobro'

type Estado = (ResumenMiembra & { id?: string }) | { estado: null }
type Props = {
  membresiaId: string; nombre: string; precios: { precio_mensual: number; precio_anual: number | null }; oferta: Oferta | null
  reembolsos: string; moneda: string; autora: string; volverA: string; planInicial: Plan; volvioDeMP: boolean
  ahoraServidor: number; tema: TemaPagina
}

const dia = (v: string | null | undefined) => {
  if (!v) return ''
  const d = new Date(v)
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }) : ''
}
const mailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())

export default function CheckoutMembresia(p: Props) {
  const t = p.tema
  const ahora = useAhora(p.ahoraServidor, !!p.oferta)
  const hoy = preciosHoy(p.precios, p.oferta, ahora)
  const [plan, setPlan] = useState<Plan>(p.planInicial)
  const elegido: Plan = plan === 'anual' && hoy.anual ? 'anual' : 'mensual'
  const precio = elegido === 'anual' ? hoy.anual! : hoy.mensual
  const antes = elegido === 'anual' ? hoy.anualAntes : hoy.mensualAntes
  const ahorro = ahorroAnual(hoy.mensual, hoy.anual)
  const falta = hoy.hasta && antes ? faltaPara(hoy.hasta, ahora) : null

  const [cargando, setCargando] = useState(true)
  const [sesion, setSesion] = useState<{ email: string } | null>(null)
  const [estado, setEstado] = useState<Estado>({ estado: null })
  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [trabajando, setTrabajando] = useState(false)
  const candado = useRef(false)

  // le pregunta al servidor cómo está su membresía
  const consultar = useCallback(async (): Promise<Estado | null> => {
    const { data: { session } } = await createClient().auth.getSession()
    if (!session) return null
    const r = await fetch('/api/membresias/estado', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
      body: JSON.stringify({ membresiaId: p.membresiaId, accessToken: session.access_token }) })
    if (!r.ok) return null
    return await r.json() as Estado
  }, [p.membresiaId])

  // 1) sesión y estado al abrir
  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const { data: { user } } = await createClient().auth.getUser()
        if (!vivo) return
        if (user) {
          setSesion({ email: user.email || '' })
          const e = await consultar()
          if (vivo && e) setEstado(e)
        }
      } catch { if (vivo) setError('No pudimos cargar tus datos. Revisá tu conexión y recargá.') }
      finally { if (vivo) setCargando(false) }
    })()
    return () => { vivo = false }
  }, [consultar])

  // 4) volvió de Mercado Pago: pregunta sola cada 8 s hasta que se confirma (máximo 15 vueltas)
  const esperando = estado.estado === 'esperando_cobro' && !('acceso' in estado && estado.acceso)
  const sondear = !!sesion && (esperando || (p.volvioDeMP && (estado.estado === null || estado.estado === 'pendiente')))
  useEffect(() => {
    if (!sondear) return
    let vueltas = 0
    const id = setInterval(async () => {
      vueltas++
      const e = await consultar().catch(() => null)
      if (e) setEstado(e)
      const listo = e && 'acceso' in e && (e.acceso || e.estado === 'rechazada' || e.estado === 'con_problemas' || e.estado === 'cancelada')
      if (vueltas >= 15 || listo) clearInterval(id)
    }, 8000)
    return () => clearInterval(id)
  }, [sondear, consultar])

  // crea la cuenta o entra a la que ya tiene; deja lista su ficha de persona
  async function entrar(): Promise<boolean> {
    const s = createClient()
    if (!sesion) {
      if (!nombre.trim()) { setError('Escribí tu nombre.'); return false }
      if (!mailOk(email)) { setError('Revisá tu mail: parece que falta algo.'); return false }
      if (clave.length < 6) { setError('La contraseña tiene que tener al menos 6 caracteres.'); return false }
      const alta = await s.auth.signUp({ email: email.trim(), password: clave, options: { data: { full_name: nombre.trim() } } })
      let userId = alta.data.session ? alta.data.user?.id : undefined
      if (!userId) {
        // ya tenía cuenta (o el alta pide confirmar): se intenta entrar con esa contraseña
        const ing = await s.auth.signInWithPassword({ email: email.trim(), password: clave })
        if (ing.error || !ing.data.user) {
          setError(alta.error && !/already|registered/i.test(alta.error.message)
            ? 'No pudimos crear tu cuenta. Probá de nuevo.'
            : 'Ese mail ya tiene una cuenta en Luma y la contraseña no coincide. Si no te acordás, tocá «Olvidé mi contraseña».')
          return false
        }
        userId = ing.data.user.id
      }
      const { data: esTerapeuta } = await s.from('subscriptions').select('user_id').eq('user_id', userId).maybeSingle()
      if (esTerapeuta) { await s.auth.signOut(); setError('Este mail tiene una cuenta de terapeuta en Luma. Para unirte, usá otro mail.'); return false }
      setSesion({ email: email.trim() })
    }
    const { data: { user } } = await s.auth.getUser()
    if (!user) { setError('Tu sesión venció. Volvé a entrar.'); setSesion(null); return false }
    const { data: persona } = await s.from('persons').select('id').eq('auth_user_id', user.id).maybeSingle()
    if (!persona) {
      const partes = (nombre.trim() || (user.user_metadata?.full_name as string) || '').split(/\s+/)
      const { error: e } = await s.from('persons').insert({ email: user.email, nombre: partes[0] || '', apellido: partes.slice(1).join(' '), auth_user_id: user.id })
      if (e && e.code !== '23505') { setError('No pudimos guardar tus datos. Probá de nuevo.'); return false }
    }
    return true
  }

  async function pagar() {
    if (candado.current) return
    candado.current = true; setTrabajando(true); setError(''); setAviso('')
    let seVa = false
    try {
      if (!(await entrar())) return
      for (let intento = 0; intento < 4; intento++) {
        const { data: { session } } = await createClient().auth.getSession()
        const r = await fetch('/api/membresias/unirme', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ membresiaId: p.membresiaId, plan: elegido, accessToken: session?.access_token }) })
        const j = await r.json().catch(() => ({ estado: 'error' })) as { estado: string; link?: string; mensaje?: string }
        if (j.link) { seVa = true; window.location.href = j.link; return }
        if (j.estado === 'en_proceso') { await new Promise(ok => setTimeout(ok, 2500)); continue }
        if (j.estado === 'activa' || j.estado === 'esperando_cobro' || j.estado === 'con_problemas') { const e = await consultar(); if (e) setEstado(e); return }
        if (r.status === 401) setSesion(null)
        setError(j.mensaje || 'No se pudo conectar con Mercado Pago. Probá de nuevo.')
        return
      }
      setError('Mercado Pago está tardando. Esperá un momento y volvé a tocar el botón.')
    } catch { setError('Se cortó la conexión. Revisá tu internet y probá de nuevo.') }
    finally { if (!seVa) { candado.current = false; setTrabajando(false) } } // si se fue a Mercado Pago, queda bloqueado
  }

  async function olvide() {
    if (!mailOk(email)) { setError('Escribí tu mail arriba y volvé a tocar «Olvidé mi contraseña».'); return }
    const { error: e } = await createClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/auth/reset-password` })
    if (e) setError('No pudimos enviar el mail. Probá en unos minutos.')
    else { setError(''); setAviso('Te mandamos un mail para elegir una contraseña nueva.') }
  }

  async function otraCuenta() {
    await createClient().auth.signOut()
    setSesion(null); setEstado({ estado: null }); setError('')
  }

  const r = 'acceso' in estado ? estado : null
  const yaEs = !!r && r.acceso && (r.estado === 'activa' || r.estado === 'esperando_cobro')
  const vars = {
    '--c-bg': t.bg, '--c-sup': t.superficie, '--c-tx': t.text, '--c-dim': t.textDim, '--c-fuerte': t.cream,
    '--c-ac': t.acento, '--c-sobre': t.sobreAcento, '--c-linea': t.linea, '--c-tit': t.fontTitle, '--c-cuerpo': t.fontBody,
  } as React.CSSProperties

  return (
    <main className="cm" style={vars}>
      <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${t.googleFonts}&display=swap`}/>
      <style>{CSS}</style>
      <div className="cm-in">
        <a className="cm-volver" href={p.volverA}><ArrowLeft size={16}/> Volver</a>
        <p className="cm-et">Membresía{p.autora ? ` · ${p.autora}` : ''}</p>
        <h1 className="cm-tit">{p.nombre}</h1>

        {cargando ? <div className="cm-caja cm-centro" aria-busy="true"><Loader2 className="cm-gira" size={22}/><span>Cargando…</span></div>

        : yaEs ? <section className="cm-caja cm-centro" aria-live="polite">
            <span className="cm-ok"><Check size={22}/></span>
            <h2>Ya sos miembra</h2>
            <p>Entrás a todos los cursos desde tu cuenta, en «Mis cursos».{r!.acceso_hasta ? ` Tenés acceso hasta el ${dia(r!.acceso_hasta)}` : ''}{r!.proximo_cobro ? `; el próximo cobro es el ${dia(r!.proximo_cobro)}.` : '.'}</p>
            <Link className="cm-btn" href="/mi-cuenta/cursos">Entrar a mis cursos</Link>
          </section>

        : esperando || (p.volvioDeMP && sesion && (estado.estado === null || estado.estado === 'pendiente') && sondear) ? <section className="cm-caja cm-centro" aria-live="polite">
            <Loader2 className="cm-gira" size={22}/>
            <h2>Estamos confirmando tu pago</h2>
            <p>Mercado Pago tarda unos segundos (a veces unos minutos). Podés cerrar esta página: apenas se confirme, entrás desde tu cuenta en «Mis cursos».</p>
          </section>

        : <>
          {r?.estado === 'con_problemas' && <p className="cm-alerta" role="alert">Tu última cuota no se pudo cobrar. Actualizá tu tarjeta en Mercado Pago (Tu perfil → Suscripciones). {r.acceso ? `Seguís entrando hasta el ${dia(r.acceso_hasta)}.` : ''}</p>}
          {r?.estado === 'rechazada' && <p className="cm-alerta" role="alert">Mercado Pago rechazó el pago. Probá de nuevo con otra tarjeta.</p>}
          {r?.estado === 'pendiente' && r.link && <p className="cm-alerta" role="status">Te falta terminar el pago en Mercado Pago. <a href={r.link}>Seguir donde estaba</a></p>}
          {r?.estado === 'cancelada' && r.acceso && <p className="cm-alerta" role="status">Cancelaste, pero seguís entrando hasta el {dia(r.acceso_hasta)}. Si volvés ahora, no se te cobra hasta esa fecha.</p>}

          {r?.estado === 'con_problemas' && <Link className="cm-btn" href="/mi-cuenta/cursos">Ir a mi cuenta</Link>}
          {r?.estado !== 'con_problemas' && <section className="cm-caja">
            {hoy.anual ? <div className="cm-planes" role="radiogroup" aria-label="Elegí cómo pagar">
              {(['mensual', 'anual'] as Plan[]).map(k => (
                <button key={k} type="button" role="radio" aria-checked={elegido === k} className="cm-plan" onClick={() => setPlan(k)}>
                  <b>{k === 'anual' ? 'Anual' : 'Mensual'}</b>
                  <span>{formatoPrecio(k === 'anual' ? hoy.anual! : hoy.mensual, p.moneda)}{k === 'anual' ? ' por año' : ' por mes'}</span>
                  {k === 'anual' && ahorro > 0 && <em>Ahorrás {ahorro}%</em>}
                </button>
              ))}
            </div> : null}
            <div className="cm-precio">
              {antes ? <s>{formatoPrecio(antes, p.moneda)}</s> : null}
              <strong>{formatoPrecio(precio, p.moneda)}</strong><span>{elegido === 'anual' ? 'por año' : 'por mes'}</span>
            </div>
            {antes ? <p className="cm-nota">Precio de oferta{falta ? ` · termina en ${textoFalta(falta)}` : ''}. Lo mantenés mientras sigas en la membresía.</p> : null}
            <ul className="cm-lista">
              <li><Check size={15}/>Se renueva sola {elegido === 'anual' ? 'cada año' : 'cada mes'} con Mercado Pago.</li>
              <li><Check size={15}/>Cancelás cuando quieras desde tu cuenta y seguís entrando hasta lo que pagaste.</li>
              <li><Check size={15}/>Entrás a los cursos apenas se confirma el pago.</li>
            </ul>

            {sesion ? <p className="cm-cuenta">Entraste como <b>{sesion.email}</b>. <button type="button" onClick={otraCuenta}>Usar otra cuenta</button></p>
            : <div className="cm-form">
                <p className="cm-nota" style={{ marginTop: 0 }}>Con estos datos entrás después a tus cursos. Si ya tenés cuenta en Luma, usá el mismo mail y contraseña.</p>
                <label><span>Nombre</span><input autoComplete="name" value={nombre} maxLength={80} onChange={e => setNombre(e.target.value)}/></label>
                <label><span>Mail</span><input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} maxLength={120} onChange={e => setEmail(e.target.value)}/></label>
                <label><span>Contraseña</span><input type="password" autoComplete="current-password" value={clave} maxLength={72} onChange={e => setClave(e.target.value)}/></label>
                <button type="button" className="cm-link" onClick={olvide}>Olvidé mi contraseña</button>
              </div>}

            {error && <p className="cm-error" role="alert">{error}</p>}
            {aviso && <p className="cm-nota" role="status">{aviso}</p>}
            <button type="button" className="cm-btn" disabled={trabajando} onClick={pagar}>{trabajando ? 'Preparando el pago…' : 'Pagar con Mercado Pago'}</button>
            {p.reembolsos && <details className="cm-reemb"><summary>Política de reembolsos</summary><p>{p.reembolsos}</p></details>}
          </section>}
        </>}
      </div>
    </main>
  )
}

const CSS = `
.cm{min-height:100vh;min-height:100dvh;background:var(--c-bg);color:var(--c-tx);font-family:var(--c-cuerpo),system-ui,sans-serif;padding:20px 16px 48px;box-sizing:border-box}
.cm *{box-sizing:border-box}
html,body{background:var(--c-bg)}
.cm-in{max-width:460px;margin:0 auto}
.cm-volver{display:inline-flex;align-items:center;gap:6px;min-height:44px;color:var(--c-dim);text-decoration:none;font-size:14px}
.cm-et{margin:8px 0 4px;font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--c-dim);overflow-wrap:anywhere}
.cm-tit{margin:0 0 18px;font-family:var(--c-tit),Georgia,serif;font-weight:500;font-size:clamp(26px,7vw,34px);line-height:1.12;color:var(--c-fuerte);overflow-wrap:anywhere}
.cm-caja{background:var(--c-sup);border:1px solid var(--c-linea);border-radius:22px;padding:18px}
.cm-centro{display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px}
.cm-centro h2{margin:0;font-family:var(--c-tit),Georgia,serif;font-weight:500;font-size:22px;color:var(--c-fuerte)}
.cm-centro p{margin:0;font-size:14.5px;line-height:1.55;color:var(--c-dim)}
.cm-ok{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;background:var(--c-ac);color:var(--c-sobre)}
.cm-planes{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px}
.cm-plan{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-height:64px;padding:10px 12px;border-radius:14px;border:1.5px solid var(--c-linea);background:transparent;color:var(--c-tx);font:inherit;text-align:left;cursor:pointer;min-width:0}
.cm-plan[aria-checked=true]{border-color:var(--c-ac);box-shadow:0 0 0 1px var(--c-ac)}
.cm-plan b{font-size:14px}.cm-plan span{font-size:12.5px;color:var(--c-dim);overflow-wrap:anywhere}
.cm-plan em{font-style:normal;font-size:11px;font-weight:800;color:var(--c-ac)}
.cm-precio{display:flex;align-items:baseline;flex-wrap:wrap;gap:8px}
.cm-precio s{color:var(--c-dim);font-size:15px}
.cm-precio strong{font-size:clamp(28px,9vw,36px);line-height:1;color:var(--c-fuerte);overflow-wrap:anywhere}
.cm-precio span{color:var(--c-dim);font-size:14px}
.cm-nota{font-size:12.5px;line-height:1.5;color:var(--c-dim);margin:8px 0 0}
.cm-lista{list-style:none;padding:0;margin:14px 0;display:flex;flex-direction:column;gap:8px;font-size:13.5px;line-height:1.45}
.cm-lista li{display:flex;gap:8px}.cm-lista svg{flex-shrink:0;margin-top:2px;color:var(--c-ac)}
.cm-form{display:flex;flex-direction:column;gap:10px;margin:6px 0 4px;padding-top:14px;border-top:1px solid var(--c-linea)}
.cm-form label{display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:700;color:var(--c-dim)}
.cm-form input{min-height:48px;padding:0 14px;border-radius:12px;border:1px solid var(--c-linea);background:var(--c-bg);color:var(--c-tx);font:inherit;font-size:16px;width:100%}
.cm-form input:focus-visible,.cm-btn:focus-visible,.cm-plan:focus-visible{outline:2px solid var(--c-ac);outline-offset:2px}
.cm-link,.cm-cuenta button{align-self:flex-start;background:none;border:none;padding:6px 0;min-height:36px;color:var(--c-dim);text-decoration:underline;font:inherit;font-size:13px;cursor:pointer}
.cm-cuenta{font-size:13px;color:var(--c-dim);margin:4px 0;overflow-wrap:anywhere}
.cm-btn{display:flex;align-items:center;justify-content:center;width:100%;min-height:52px;margin-top:14px;border:none;border-radius:99px;background:var(--c-ac);color:var(--c-sobre);font:inherit;font-weight:800;font-size:15px;cursor:pointer;text-decoration:none}
.cm-btn:disabled{opacity:.6;cursor:wait}
.cm-error{margin:12px 0 0;padding:10px 12px;border-radius:12px;background:rgba(200,60,60,.12);color:inherit;font-size:13.5px;line-height:1.45}
.cm-alerta{margin:0 0 12px;padding:12px 14px;border-radius:16px;border:1px solid var(--c-linea);background:var(--c-sup);font-size:13.5px;line-height:1.5}
.cm-alerta a{color:inherit;font-weight:800}
.cm-reemb{margin-top:14px;font-size:13px;color:var(--c-dim)}
.cm-reemb summary{cursor:pointer;min-height:36px;display:flex;align-items:center}
.cm-reemb p{white-space:pre-line;margin:4px 0 0;line-height:1.5}
.cm-gira{animation:cm-g 1s linear infinite}
@keyframes cm-g{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.cm-gira{animation:none}}
`
