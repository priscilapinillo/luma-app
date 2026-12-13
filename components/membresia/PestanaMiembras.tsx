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
import { useCallback, useEffect, useRef, useState } from 'react'
import { Mail, RefreshCw, Users, XCircle } from 'lucide-react'
import HojaInferior from '@/components/HojaInferior'
import { toast } from '@/components/ToastProvider'
import { createClient } from '@/lib/supabase'
import { formatoPrecio } from '@/lib/membresia'

type Miembra = {
  id: string; plan: string; estado: string | null; monto: number | null; moneda: string | null
  acceso_hasta: string | null; proximo_cobro: string | null; cancelada_por: string | null; desde: string
  acceso: boolean; nombre: string; email: string; celular: string
}

const dia = (v: string | null) => {
  if (!v) return ''
  const d = new Date(v)
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
}

// el estado en palabras (y si es bueno, a revisar o terminado)
export function estadoMiembra(x: Pick<Miembra, 'estado' | 'acceso' | 'acceso_hasta'>): { texto: string; tono: 'ok' | 'ojo' | 'fin' } {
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
  const [trabajando, setTrabajando] = useState<'' | 'revisar' | 'cancelar'>('')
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

  if (error) return <div className="pm-caja pm-centro" role="alert"><p>{error}</p><button type="button" className="em-b" onClick={reintentar}>Reintentar</button><style>{CSS}</style></div>
  if (!lista) return <div className="pm-caja" aria-busy="true" aria-label="Cargando miembras"><i className="pm-sk"/><i className="pm-sk"/><i className="pm-sk"/><style>{CSS}</style></div>

  const alDia = lista.filter(x => x.acceso).length
  return (
    <div className="em-col">
      <style>{CSS}</style>
      <section className="pm-caja pm-res" aria-live="polite">
        <div><b>{alDia}</b><span>{alDia === 1 ? 'miembra al día' : 'miembras al día'}</span></div>
        <div><b>{lista.length}</b><span>en total</span></div>
      </section>
      {lista.length === 0 ? <section className="pm-caja pm-centro"><Users size={26}/><p>Todavía no hay miembras. Cuando alguien pague desde tu página de la membresía, aparece acá con su estado.</p></section>
        : <section className="pm-caja pm-lista">{lista.map(m => {
            const e = estadoMiembra(m)
            return (
              <button type="button" key={m.id} className="pm-fila" onClick={() => setAbierta(m)}>
                <span className="pm-av" aria-hidden>{(m.nombre[0] || '?').toUpperCase()}</span>
                <span className="pm-tx">
                  <b>{m.nombre}</b>
                  <small><i className={`pm-dot ${e.tono}`} aria-hidden/>{e.texto}{m.plan === 'anual' ? ' · Anual' : ' · Mensual'}</small>
                </span>
              </button>
            )
          })}</section>}
      <p className="em-nota">Luma revisa los cobros con Mercado Pago sola, cada hora. Cada miembra entra a los cursos mientras esté al día.</p>

      {abierta && !confirmar && <HojaInferior titulo={abierta.nombre} onCerrar={() => setAbierta(null)}>
        <dl className="pm-dl">
          <div><dt>Estado</dt><dd>{estadoMiembra(abierta).texto}</dd></div>
          <div><dt>Plan</dt><dd>{abierta.plan === 'anual' ? 'Anual' : 'Mensual'}{abierta.monto ? ` · ${formatoPrecio(abierta.monto, abierta.moneda || 'ARS')}` : ''}</dd></div>
          {dia(abierta.acceso_hasta) && <div><dt>Entra hasta</dt><dd>{dia(abierta.acceso_hasta)}</dd></div>}
          {dia(abierta.proximo_cobro) && abierta.estado !== 'cancelada' && <div><dt>Próximo cobro</dt><dd>{dia(abierta.proximo_cobro)}</dd></div>}
          {abierta.email && <div><dt>Mail</dt><dd className="pm-corta">{abierta.email}</dd></div>}
          <div><dt>Desde</dt><dd>{dia(abierta.desde)}</dd></div>
        </dl>
        <div className="pm-acc">
          <button type="button" className="em-op" disabled={!!trabajando} onClick={() => revisar(abierta)}><span><b>{trabajando === 'revisar' ? 'Revisando…' : 'Revisar con Mercado Pago'}</b><small>Trae su último cobro ahora.</small></span><RefreshCw size={18}/></button>
          {abierta.email && <a className="em-op" href={`mailto:${abierta.email}`}><span><b>Escribirle</b><small>Se abre tu mail.</small></span><Mail size={18}/></a>}
          {!soloLectura && abierta.estado !== 'cancelada' && abierta.estado !== null && <button type="button" className="em-op peligro" disabled={!!trabajando} onClick={() => setConfirmar(true)}><span><b>Cancelar su membresía</b><small>No se le cobra más. Entra hasta lo que pagó.</small></span><XCircle size={18}/></button>}
        </div>
      </HojaInferior>}
      {abierta && confirmar && <HojaInferior titulo="¿Cancelar su membresía?" onCerrar={() => setConfirmar(false)}
        pie={cerrar => <><button type="button" className="em-b lleno" disabled={!!trabajando} onClick={() => cancelar(abierta, () => { cerrar(); setConfirmar(false) })}>{trabajando === 'cancelar' ? 'Cancelando…' : 'Sí, cancelar'}</button><button type="button" className="em-b" onClick={cerrar}>Volver</button></>}>
        <p className="em-hp">Se cancela en Mercado Pago y no se le cobra más. {dia(abierta.acceso_hasta) && abierta.acceso ? `Sigue entrando hasta el ${dia(abierta.acceso_hasta)}, que ya pagó.` : ''} Si querés devolverle plata, hacelo desde tu Mercado Pago: Luma lo detecta y le descuenta ese período.</p>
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
.pm-sk{display:block;height:44px;border-radius:12px;background:var(--bg-input);margin:6px 0;animation:pm-lat 1.2s ease-in-out infinite}
@keyframes pm-lat{50%{opacity:.5}}
@media (prefers-reduced-motion:reduce){.pm-sk{animation:none}}
`
