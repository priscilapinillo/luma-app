'use client'
// Pestaña "Miembras" de la membresía: quién está, cómo está su pago y hasta cuándo entra.
// QUÉ HACE: 1) pide la lista al servidor (solo la dueña la recibe); 2) arriba, cuántas están al día; 3) cada miembra con su
// estado en palabras, plan, monto, hasta cuándo entra y el próximo cobro; 4) al tocarla, una hoja desde abajo con
// "Revisar con Mercado Pago" (le pregunta a Mercado Pago por ella sola), escribirle por mail y "Cancelar su membresía"
// (con confirmación: conserva lo pagado).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 doble toque o cien en revisar o cancelar → un solo candado y el botón dice "Revisando…/Cancelando…".
//  2 todavía cargando → esqueleto con aria-busy.  3 falla la carga o sin internet → mensaje y "Reintentar".
//  4 sin miembras → estado vacío que explica cómo llegan.  5 muchas → la lista se deja leer (las 500 más nuevas).
//  6 nombres o mails larguísimos → se cortan con puntos suspensivos y el mail completo está en la hoja.
//  7 sin nombre o sin mail → "Sin nombre" y no se ofrece el mail.  8 montos null → no se muestran.
//  9 fechas inválidas → no se muestran.  10 sesión vencida → mensaje para volver a entrar.
// 11 plan Básico (solo lectura) → ve la lista pero no cancela.  12 otra pestaña canceló → al revisar se ve el estado real.
// 13 tema oscuro o claro → usa las variables del panel.  14 pantalla chica → una columna, toques de 44 px.
// 15 teclado y lector → botones reales, estado con texto (no solo color).  16 cambia la membresía abierta → se vuelve a pedir.
// 17 la cancelación falla en Mercado Pago → se avisa y no se marca cancelada.
// PAGOS A MANO (transferencia, dólares, WhatsApp), igual que «Confirmar pago recibido» y «Habilitar mes siguiente» de los cursos:
// 18 avisó que pagó → arriba "N para confirmar" y en su hoja «Confirmar pago recibido» con el monto sugerido (editable).
// 19 monto vacío o raro → no se manda (el servidor lo vuelve a revisar).  20 doble toque o dos pestañas → candado acá y el
//    servidor cambia la fecha una sola vez.  21 dólares → se piden dólares y se anotan aparte de los pesos.
// 22 le quedan 5 días o menos (o venció) → aviso con «Avisar por WhatsApp» y «Habilitar mes/año siguiente».
// 23 sin celular → no se ofrece WhatsApp.  24 confirmar con días pagos → el servidor suma desde lo pagado (no se pierden días).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Mail, MessageCircle, RefreshCw, Users, XCircle } from 'lucide-react'
import HojaInferior from '@/components/HojaInferior'
import { toast } from '@/components/ToastProvider'
import { createClient } from '@/lib/supabase'
import { formatoPrecio } from '@/lib/membresia'

type Miembra = {
  id: string; plan: string; estado: string | null; monto: number | null; moneda: string | null
  acceso_hasta: string | null; proximo_cobro: string | null; cancelada_por: string | null; desde: string
  acceso: boolean; nombre: string; email: string; celular: string
  metodo: 'mercadopago' | 'transferencia' | 'usd' | 'whatsapp'; monto_usd: number | null; aviso_pago_at: string | null
}
const METODO: Record<string, string> = { transferencia: 'transferencia', usd: 'dólares', whatsapp: 'WhatsApp' }
const esManual = (m: Pick<Miembra, 'metodo'>) => m.metodo === 'transferencia' || m.metodo === 'usd' || m.metodo === 'whatsapp'
// días que le quedan (negativo = ya venció; null = sin fecha)
const diasQueQuedan = (v: string | null) => {
  const t = v ? new Date(v).getTime() : NaN
  return Number.isFinite(t) ? Math.ceil((t - Date.now()) / 86400000) : null
}

const dia = (v: string | null) => {
  if (!v) return ''
  const d = new Date(v)
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
}

// el estado en palabras (y si es bueno, a revisar o terminado)
export function estadoMiembra(x: Pick<Miembra, 'estado' | 'acceso' | 'acceso_hasta'> & { metodo?: string }): { texto: string; tono: 'ok' | 'ojo' | 'fin' } {
  if (x.estado === 'por_confirmar') return { texto: x.acceso ? 'Avisó que pagó otra vez · confirmalo' : `Avisó que pagó${x.metodo === 'usd' ? ' en dólares' : ''} · confirmalo`, tono: 'ojo' }
  if (x.estado === 'manual') {
    const d = diasQueQuedan(x.acceso_hasta)
    if (!x.acceso) return { texto: 'Venció · no renovó', tono: 'ojo' }
    return d !== null && d <= 5 ? { texto: `Vence en ${d} día${d === 1 ? '' : 's'}`, tono: 'ojo' } : { texto: 'Al día', tono: 'ok' }
  }
  if (x.estado === 'activa') return { texto: 'Al día', tono: 'ok' }
  if (x.estado === 'esperando_cobro') return x.acceso ? { texto: 'Al día', tono: 'ok' } : { texto: 'Esperando el primer cobro', tono: 'ojo' }
  if (x.estado === 'con_problemas') return { texto: x.acceso ? 'Cuota rechazada · días de gracia' : 'Cuota rechazada', tono: 'ojo' }
  if (x.estado === 'rechazada') return { texto: 'Su pago fue rechazado', tono: 'ojo' }
  if (x.estado === 'pendiente') return { texto: 'No terminó de pagar', tono: 'ojo' }
  if (x.acceso) return { texto: `Canceló · entra hasta el ${dia(x.acceso_hasta)}`, tono: 'ojo' }
  return { texto: 'Terminó', tono: 'fin' }
}

export default function PestanaMiembras({ membresiaId, soloLectura }: { membresiaId: string; soloLectura: boolean }) {
  const [lista, setLista] = useState<Miembra[] | null>(null)
  const [error, setError] = useState('')
  const [abierta, setAbierta] = useState<Miembra | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [trabajando, setTrabajando] = useState<'' | 'revisar' | 'cancelar' | 'pago'>('')
  // confirmar un pago a mano: el monto que escribe (arranca con el sugerido)
  const [pago, setPago] = useState<{ monto: string; renovar: boolean } | null>(null)
  const candado = useRef(false)

  const pedir = useCallback(async (revisar?: string) => {
    const { data: { session } } = await createClient().auth.getSession()
    const r = await fetch('/api/membresias/miembras', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
      body: JSON.stringify({ membresiaId, accessToken: session?.access_token, revisar }) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(r.status === 401 ? 'Tu sesión venció. Volvé a entrar.' : j.error || 'No se pudo cargar.')
    return j.miembras as Miembra[]
  }, [membresiaId])

  useEffect(() => {
    let vivo = true
    pedir().then(l => { if (vivo) { setLista(l); setError('') } }, e => { if (vivo) setError(e.message || 'No se pudo cargar.') })
    return () => { vivo = false }
  }, [pedir])

  const reintentar = () => { setError(''); setLista(null); pedir().then(setLista, e => setError(e.message || 'No se pudo cargar.')) }

  async function revisar(m: Miembra) {
    if (candado.current) return
    candado.current = true; setTrabajando('revisar')
    try {
      const l = await pedir(m.id)
      setLista(l); setAbierta(l.find(x => x.id === m.id) || null); toast('Revisado con Mercado Pago.')
    } catch (e) { toast((e as Error).message || 'No se pudo revisar. Probá de nuevo.', 'error') } finally { candado.current = false; setTrabajando('') }
  }

  async function cancelar(m: Miembra, cerrar: () => void) {
    if (candado.current) return
    candado.current = true; setTrabajando('cancelar')
    try {
      const { data: { session } } = await createClient().auth.getSession()
      const r = await fetch('/api/membresias/cancelar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ suscripcionId: m.id, accessToken: session?.access_token }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || !j.ok) { toast(j.mensaje || 'No se pudo cancelar. Probá de nuevo.', 'error'); return }
      const l = await pedir().catch(() => null)
      if (l) setLista(l)
      toast('Membresía cancelada. No se le cobra más; entra hasta lo que pagó.')
      cerrar(); setAbierta(null)
    } catch { toast('No se pudo cancelar. Revisá tu conexión.', 'error') } finally { candado.current = false; setTrabajando('') }
  }

  // «Confirmar pago recibido» / «Habilitar mes siguiente»: el servidor suma el período y anota el pago en tus ingresos
  async function confirmarPago(m: Miembra, monto: string, cerrar: () => void) {
    if (candado.current) return
    if (!monto.trim()) { toast('Escribí cuánto te pagó (0 si no querés anotarlo).', 'error'); return }
    candado.current = true; setTrabajando('pago')
    try {
      const { data: { session } } = await createClient().auth.getSession()
      const r = await fetch('/api/membresias/confirmar-pago', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ suscripcionId: m.id, monto, accessToken: session?.access_token }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || !j.ok) { toast(j.mensaje || 'No se pudo confirmar. Probá de nuevo.', 'error'); return }
      const l = await pedir().catch(() => null)
      if (l) { setLista(l); setAbierta(l.find(x => x.id === m.id) || null) }
      toast(j.mensaje || `Listo: entra hasta el ${dia(j.acceso_hasta)}.`, j.mensaje ? 'error' : undefined)
      cerrar(); setPago(null)
    } catch { toast('No se pudo confirmar. Revisá tu conexión.', 'error') } finally { candado.current = false; setTrabajando('') }
  }
  const sugerido = (m: Miembra) => String((m.metodo === 'usd' ? m.monto_usd : m.monto) ?? '')
  const linkWa = (m: Miembra) => {
    const tel = m.celular.replace(/\D/g, '').replace(/^0+/, '')
    if (!tel) return null
    const d = diasQueQuedan(m.acceso_hasta)
    const cuando = d !== null && d < 0 ? 'tu acceso a la membresía venció' : `tu acceso a la membresía vence en ${d} día${d === 1 ? '' : 's'}`
    return `https://wa.me/${tel}?text=${encodeURIComponent(`Hola ${m.nombre.split(' ')[0]}! Te escribo porque ${cuando}. ¿Me pasás el comprobante del próximo ${m.plan === 'anual' ? 'año' : 'mes'} para renovarte el acceso?`)}`
  }

  if (error) return <div className="pm-caja pm-centro" role="alert"><p>{error}</p><button type="button" className="em-b" onClick={reintentar}>Reintentar</button><style>{CSS}</style></div>
  if (!lista) return <div className="pm-caja" aria-busy="true" aria-label="Cargando miembras"><i className="pm-sk"/><i className="pm-sk"/><i className="pm-sk"/><style>{CSS}</style></div>

  const alDia = lista.filter(x => x.acceso).length
  const porConfirmar = lista.filter(x => x.estado === 'por_confirmar').length
  return (
    <div className="em-col">
      <style>{CSS}</style>
      <section className="pm-caja pm-res" aria-live="polite">
        <div><b>{alDia}</b><span>{alDia === 1 ? 'miembra al día' : 'miembras al día'}</span></div>
        <div><b>{lista.length}</b><span>en total</span></div>
        {porConfirmar > 0 && <p className="pm-aviso">{porConfirmar === 1 ? '1 pago para confirmar' : `${porConfirmar} pagos para confirmar`}: tocá a la miembra cuando te llegue.</p>}
      </section>
      {lista.length === 0 ? <section className="pm-caja pm-centro"><Users size={26}/><p>Todavía no hay miembras. Cuando alguien pague desde tu página de la membresía, aparece acá con su estado.</p></section>
        : <section className="pm-caja pm-lista">{lista.map(m => {
            const e = estadoMiembra(m)
            return (
              <button type="button" key={m.id} className="pm-fila" onClick={() => setAbierta(m)}>
                <span className="pm-av" aria-hidden>{(m.nombre[0] || '?').toUpperCase()}</span>
                <span className="pm-tx">
                  <b>{m.nombre}</b>
                  <small><i className={`pm-dot ${e.tono}`} aria-hidden/>{e.texto}{m.plan === 'anual' ? ' · Anual' : ' · Mensual'}{esManual(m) ? ` · ${METODO[m.metodo]}` : ''}</small>
                </span>
              </button>
            )
          })}</section>}
      <p className="em-nota">Luma revisa los cobros con Mercado Pago sola, cada hora. Los pagos por transferencia o en dólares los confirmás vos acá. Cada miembra entra a los cursos mientras esté al día.</p>

      {abierta && !confirmar && !pago && <HojaInferior titulo={abierta.nombre} onCerrar={() => setAbierta(null)}>
        <dl className="pm-dl">
          <div><dt>Estado</dt><dd>{estadoMiembra(abierta).texto}</dd></div>
          <div><dt>Plan</dt><dd>{abierta.plan === 'anual' ? 'Anual' : 'Mensual'}{abierta.metodo === 'usd' && abierta.monto_usd ? ` · USD ${abierta.monto_usd}` : abierta.monto ? ` · ${formatoPrecio(abierta.monto, abierta.moneda || 'ARS')}` : ''}</dd></div>
          <div><dt>Paga con</dt><dd>{esManual(abierta) ? METODO[abierta.metodo] : 'Mercado Pago (se renueva solo)'}</dd></div>
          {dia(abierta.acceso_hasta) && <div><dt>Entra hasta</dt><dd>{dia(abierta.acceso_hasta)}</dd></div>}
          {dia(abierta.proximo_cobro) && abierta.estado !== 'cancelada' && <div><dt>Próximo cobro</dt><dd>{dia(abierta.proximo_cobro)}</dd></div>}
          {abierta.email && <div><dt>Mail</dt><dd className="pm-corta">{abierta.email}</dd></div>}
          <div><dt>Desde</dt><dd>{dia(abierta.desde)}</dd></div>
        </dl>
        {abierta.estado === 'por_confirmar' && <p className="pm-aviso">{abierta.metodo === 'usd' ? `Eligió pagar en dólares${abierta.monto_usd ? ` (USD ${abierta.monto_usd})` : ''} y avisó que pagó.` : abierta.metodo === 'whatsapp' ? 'Quiere unirse y te va a escribir para coordinar el pago.' : 'Avisó que te transfirió.'} Revisá tu cuenta y confirmalo cuando te llegue.</p>}
        {abierta.estado === 'manual' && (diasQueQuedan(abierta.acceso_hasta) ?? 99) <= 5 && <p className="pm-aviso">{(diasQueQuedan(abierta.acceso_hasta) ?? 0) < 0 ? 'El acceso ya venció.' : `Vence en ${diasQueQuedan(abierta.acceso_hasta)} día${diasQueQuedan(abierta.acceso_hasta) === 1 ? '' : 's'}.`} Pedile el comprobante para renovarle.</p>}
        <div className="pm-acc">
          {!soloLectura && abierta.estado === 'por_confirmar' && <button type="button" className="em-op" disabled={!!trabajando} onClick={() => setPago({ monto: sugerido(abierta), renovar: false })}><span><b>Confirmar pago recibido</b><small>Le da acceso por {abierta.plan === 'anual' ? 'un año' : 'un mes'}.</small></span><Check size={18}/></button>}
          {!soloLectura && esManual(abierta) && abierta.estado !== 'por_confirmar' && <button type="button" className="em-op" disabled={!!trabajando} onClick={() => setPago({ monto: sugerido(abierta), renovar: true })}><span><b>Habilitar {abierta.plan === 'anual' ? 'año' : 'mes'} siguiente</b><small>Cuando te pague la renovación.</small></span><Check size={18}/></button>}
          {esManual(abierta) && abierta.estado === 'manual' && (diasQueQuedan(abierta.acceso_hasta) ?? 99) <= 5 && linkWa(abierta) && <a className="em-op" href={linkWa(abierta)!} target="_blank" rel="noopener noreferrer"><span><b>Avisar por WhatsApp</b><small>Le pide el comprobante del próximo {abierta.plan === 'anual' ? 'año' : 'mes'}.</small></span><MessageCircle size={18}/></a>}
          {!esManual(abierta) && <button type="button" className="em-op" disabled={!!trabajando} onClick={() => revisar(abierta)}><span><b>{trabajando === 'revisar' ? 'Revisando…' : 'Revisar con Mercado Pago'}</b><small>Trae su último cobro ahora.</small></span><RefreshCw size={18}/></button>}
          {abierta.email && <a className="em-op" href={`mailto:${abierta.email}`}><span><b>Escribirle</b><small>Se abre tu mail.</small></span><Mail size={18}/></a>}
          {!soloLectura && abierta.estado !== 'cancelada' && abierta.estado !== null && <button type="button" className="em-op peligro" disabled={!!trabajando} onClick={() => setConfirmar(true)}><span><b>Cancelar su membresía</b><small>{esManual(abierta) ? 'No se le pide más la renovación.' : 'No se le cobra más.'} Entra hasta lo que pagó.</small></span><XCircle size={18}/></button>}
        </div>
      </HojaInferior>}
      {abierta && confirmar && <HojaInferior titulo="¿Cancelar su membresía?" onCerrar={() => setConfirmar(false)}
        pie={cerrar => <><button type="button" className="em-b lleno" disabled={!!trabajando} onClick={() => cancelar(abierta, () => { cerrar(); setConfirmar(false) })}>{trabajando === 'cancelar' ? 'Cancelando…' : 'Sí, cancelar'}</button><button type="button" className="em-b" onClick={cerrar}>Volver</button></>}>
        <p className="em-hp">{esManual(abierta) ? 'Deja de figurar como activa y no se le pide más la renovación.' : 'Se cancela en Mercado Pago y no se le cobra más.'} {dia(abierta.acceso_hasta) && abierta.acceso ? `Sigue entrando hasta el ${dia(abierta.acceso_hasta)}, que ya pagó.` : ''} {esManual(abierta) ? '' : 'Si querés devolverle plata, hacelo desde tu Mercado Pago: Luma lo detecta y le descuenta ese período.'}</p>
      </HojaInferior>}
      {abierta && pago && <HojaInferior titulo={pago.renovar ? `Habilitar ${abierta.plan === 'anual' ? 'año' : 'mes'} siguiente` : 'Confirmar pago recibido'} onCerrar={() => setPago(null)}
        pie={cerrar => <><button type="button" className="em-b lleno" disabled={!!trabajando} onClick={() => confirmarPago(abierta, pago.monto, cerrar)}>{trabajando === 'pago' ? 'Confirmando…' : 'Confirmar y dar acceso'}</button><button type="button" className="em-b" onClick={cerrar}>Volver</button></>}>
        <p className="em-hp">{pago.renovar ? `Le das ${abierta.plan === 'anual' ? 'un año' : 'un mes'} más` : `Le das acceso por ${abierta.plan === 'anual' ? 'un año' : 'un mes'}`}{abierta.acceso && dia(abierta.acceso_hasta) ? `, contado desde el ${dia(abierta.acceso_hasta)} (no pierde los días que ya pagó)` : ', desde hoy'}.</p>
        <label className="pm-monto">
          <span>{abierta.metodo === 'usd' ? '¿Cuántos DÓLARES te pagó?' : '¿Cuánto te pagó?'}</span>
          <input className="em-in" inputMode="decimal" value={pago.monto} autoFocus placeholder={abierta.metodo === 'usd' ? 'Ej.: 15' : 'Ej.: 12000'}
            onChange={e => setPago({ ...pago, monto: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }}/>
          <small>{abierta.metodo === 'usd' ? 'Se suma aparte en tus ingresos (nunca a los pesos). Si cobraste distinto, corregilo.' : 'Se suma a tus ingresos. Si cobraste distinto, corregilo.'}</small>
        </label>
      </HojaInferior>}
    </div>
  )
}

const CSS = `
.pm-caja{background:var(--bg-card);border:.5px solid var(--border-light);border-radius:18px;padding:14px}
.pm-centro{display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;color:var(--text-muted);font-size:13.5px;line-height:1.5;padding:22px 16px}
.pm-centro p{margin:0;max-width:340px}
.pm-res{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.pm-res div{display:flex;flex-direction:column;gap:2px}
.pm-res b{font-size:24px;line-height:1.1;color:var(--text-primary)}
.pm-res span{font-size:12px;color:var(--text-muted)}
.pm-lista{display:flex;flex-direction:column;padding:6px}
.pm-fila{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px;border:none;background:none;border-radius:12px;text-align:left;cursor:pointer;color:inherit;font:inherit;width:100%;min-width:0}
.pm-fila+.pm-fila{border-top:.5px solid var(--border-light)}
.pm-fila:focus-visible{outline:2px solid var(--accent,#7c6bd6);outline-offset:2px}
.pm-av{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--bg-input);color:var(--text-primary);font-weight:800;flex-shrink:0}
.pm-tx{display:flex;flex-direction:column;min-width:0;gap:2px}
.pm-tx b,.pm-corta{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px}
.pm-tx small{font-size:12px;color:var(--text-muted);display:flex;align-items:center;gap:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pm-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0;background:#9aa0a6}
.pm-dot.ok{background:#3a9b6a}.pm-dot.ojo{background:#d68a2e}
.pm-dl{display:flex;flex-direction:column;gap:8px;margin:0 0 12px}
.pm-dl div{display:flex;justify-content:space-between;gap:12px;font-size:13.5px;min-width:0}
.pm-dl dt{color:var(--text-muted)}.pm-dl dd{margin:0;font-weight:700;text-align:right;min-width:0}
.pm-acc{display:flex;flex-direction:column;gap:6px}
.pm-aviso{grid-column:1/-1;margin:8px 0 0;font-size:12.5px;line-height:1.5;padding:9px 11px;border-radius:10px;background:var(--bg-input);color:var(--text-primary)}
.pm-dl+.pm-aviso{margin:0 0 10px}
.pm-monto{display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:700}
.pm-monto small{font-weight:400;color:var(--text-muted);font-size:12px;line-height:1.45}
.pm-sk{display:block;height:44px;border-radius:12px;background:var(--bg-input);margin:6px 0;animation:pm-lat 1.2s ease-in-out infinite}
@keyframes pm-lat{50%{opacity:.5}}
@media (prefers-reduced-motion:reduce){.pm-sk{animation:none}}
`
