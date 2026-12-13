'use client'
// Mi cuenta → "Mis membresías": cada membresía de la alumna con su estado y lo que puede hacer.
// QUÉ HACE: 1) pide la lista al servidor (solo las suyas); 2) muestra nombre, de quién es, estado en palabras, hasta cuándo
// entra y el próximo cobro; 3) si está al día: grupo de WhatsApp y mail de contacto (solo si la terapeuta los cargó);
// 4) según el estado: "Completar el pago", "Probar con otra tarjeta", "Volver a unirme"; 5) "Cancelar" con confirmación en
// una hoja desde abajo (no se cobra más y conserva lo pagado). 6) Avisa a la página qué membresías tiene (para los cursos).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 doble toque en cancelar → candado + "Cancelando…".  2 cargando → no se muestra nada (no empuja la página).
//  3 falla la carga o sin internet → no tapa los cursos: un aviso chico con "Reintentar".  4 no tiene membresías → no se muestra.
//  5 nombre largo → se corta en líneas.  6 fechas inválidas → no se muestran.  7 la membresía se despublicó → no se ofrece
//  volver a unirse (no hay página).  8 canceló en otra pestaña → al volver a cargar se ve el estado real.
//  9 sesión vencida → no muestra nada.  10 cancelar falla en Mercado Pago → mensaje y queda como estaba.
// 11 teclado y lector → botones y links reales, estado en texto.  12 pantalla chica → una columna, toques de 44 px.
import { useCallback, useEffect, useRef, useState } from 'react'
import HojaInferior from '@/components/HojaInferior'
import { toast } from '@/components/ToastProvider'
import { createClient } from '@/lib/supabase'

export type MiMembresia = {
  id: string; membresia_id: string; estado: string | null; plan: 'mensual' | 'anual'; acceso: boolean
  acceso_hasta: string | null; proximo_cobro: string | null; link: string | null
  nombre: string; autora: string; url: string | null; checkout: string | null; whatsapp: string | null; mail: string | null
}

const dia = (v: string | null) => {
  if (!v) return ''
  const d = new Date(v)
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }) : ''
}

function texto(m: MiMembresia): string {
  if (m.estado === 'activa' || (m.estado === 'esperando_cobro' && m.acceso)) return `Al día${m.proximo_cobro ? ` · próximo cobro el ${dia(m.proximo_cobro)}` : ''}`
  if (m.estado === 'esperando_cobro') return 'Mercado Pago está confirmando tu pago. Apenas se confirme, entrás a los cursos.'
  if (m.estado === 'con_problemas') return `No se pudo cobrar tu cuota. Actualizá tu tarjeta en Mercado Pago (Tu perfil → Suscripciones).${m.acceso ? ` Entrás hasta el ${dia(m.acceso_hasta)}.` : ''}`
  if (m.estado === 'rechazada') return 'Mercado Pago rechazó el pago. No se te cobró nada.'
  if (m.estado === 'pendiente') return 'Te falta terminar el pago en Mercado Pago.'
  if (m.acceso) return `Cancelada · entrás hasta el ${dia(m.acceso_hasta)}`
  return 'Terminó'
}

export default function MisMembresias({ onCargar }: { onCargar?: (l: MiMembresia[]) => void }) {
  const [lista, setLista] = useState<MiMembresia[] | null>(null)
  const [fallo, setFallo] = useState(false)
  const [cancelar, setCancelar] = useState<MiMembresia | null>(null)
  const [trabajando, setTrabajando] = useState(false)
  const candado = useRef(false)

  const traer = useCallback(async (): Promise<MiMembresia[] | null> => {
    const { data: { session } } = await createClient().auth.getSession()
    if (!session) return []
    const r = await fetch('/api/membresias/mias', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
      body: JSON.stringify({ accessToken: session.access_token }) })
    if (!r.ok) return null
    return ((await r.json()).membresias || []) as MiMembresia[]
  }, [])

  const aplicar = useCallback((l: MiMembresia[] | null) => {
    if (l === null) { setFallo(true); return }
    setFallo(false); setLista(l); onCargar?.(l)
  }, [onCargar])

  useEffect(() => {
    let vivo = true
    traer().then(l => { if (vivo) aplicar(l) }, () => { if (vivo) aplicar(null) })
    return () => { vivo = false }
  }, [traer, aplicar])

  async function confirmarCancelar(m: MiMembresia, cerrar: () => void) {
    if (candado.current) return
    candado.current = true; setTrabajando(true)
    try {
      const { data: { session } } = await createClient().auth.getSession()
      const r = await fetch('/api/membresias/cancelar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ suscripcionId: m.id, accessToken: session?.access_token }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || !j.ok) { toast(j.mensaje || 'No se pudo cancelar. Probá de nuevo.', 'error'); return }
      toast(m.acceso ? `Listo: no se te cobra más. Entrás hasta el ${dia(m.acceso_hasta)}.` : 'Listo: no se te cobra más.')
      cerrar(); setCancelar(null)
      aplicar(await traer().catch(() => null))
    } catch { toast('Se cortó la conexión. Probá de nuevo.', 'error') } finally { candado.current = false; setTrabajando(false) }
  }

  if (fallo) return <div className="mm-caja mm-fallo" role="alert">No pudimos cargar tus membresías. <button type="button" onClick={() => traer().then(aplicar, () => aplicar(null))}>Reintentar</button><style>{CSS}</style></div>
  if (!lista || lista.length === 0) return null
  return (
    <section className="mm" aria-label="Mis membresías">
      <style>{CSS}</style>
      <h2 className="mm-tit">Mis membresías</h2>
      {lista.map(m => {
        const viva = ['activa', 'esperando_cobro', 'con_problemas', 'pendiente', 'rechazada'].includes(m.estado || '')
        return (
          <article key={m.id} className="mm-caja">
            <b className="mm-nom">{m.nombre}</b>
            {m.autora && <small className="mm-aut">{m.autora} · {m.plan === 'anual' ? 'Anual' : 'Mensual'}</small>}
            <p className="mm-est" aria-live="polite">{texto(m)}</p>
            <div className="mm-acc">
              {m.whatsapp && <a className="mm-b" href={m.whatsapp} target="_blank" rel="noopener noreferrer">Grupo de WhatsApp</a>}
              {m.mail && <a className="mm-b" href={`mailto:${m.mail}`}>Escribirle</a>}
              {m.estado === 'pendiente' && m.link && <a className="mm-b lleno" href={m.link}>Completar el pago</a>}
              {(m.estado === 'rechazada' || (!viva && m.estado !== null)) && m.checkout && <a className="mm-b lleno" href={m.checkout}>{m.estado === 'rechazada' ? 'Probar con otra tarjeta' : 'Volver a unirme'}</a>}
              {viva && <button type="button" className="mm-b suave" onClick={() => setCancelar(m)}>Cancelar</button>}
            </div>
          </article>
        )
      })}
      {cancelar && <HojaInferior titulo="¿Cancelar tu membresía?" onCerrar={() => setCancelar(null)}
        pie={cerrar => <><button type="button" className="mm-b lleno" disabled={trabajando} onClick={() => confirmarCancelar(cancelar, cerrar)}>{trabajando ? 'Cancelando…' : 'Sí, cancelar'}</button><button type="button" className="mm-b" onClick={cerrar}>Volver</button></>}>
        <p style={{ margin: 0, lineHeight: 1.55, fontSize: 14 }}>No se te cobra más.{cancelar.acceso ? ` Seguís entrando a los cursos hasta el ${dia(cancelar.acceso_hasta)}, que ya pagaste.` : ''} Tu progreso queda guardado si algún día volvés.</p>
      </HojaInferior>}
    </section>
  )
}

const CSS = `
.mm{display:flex;flex-direction:column;gap:10px;margin:0 0 18px}
.mm-tit{margin:0;font-size:13px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.75}
.mm-caja{border-radius:18px;padding:14px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);display:flex;flex-direction:column;gap:4px;min-width:0}
.mm-nom{font-size:16px;overflow-wrap:anywhere}
.mm-aut{font-size:12px;opacity:.7;overflow-wrap:anywhere}
.mm-est{margin:6px 0 0;font-size:13.5px;line-height:1.5}
.mm-acc{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.mm-b{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 16px;border-radius:99px;border:1px solid currentColor;background:none;color:inherit;font:inherit;font-size:13px;font-weight:700;text-decoration:none;cursor:pointer}
.mm-b.lleno{background:#EC4899;border-color:#EC4899;color:#fff}
.mm-b.suave{border-color:transparent;opacity:.75;text-decoration:underline}
.mm-b:disabled{opacity:.6;cursor:wait}
.mm-b:focus-visible{outline:2px solid #EC4899;outline-offset:2px}
.mm-fallo{flex-direction:row;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px;margin-bottom:14px}
.mm-fallo button{background:none;border:none;color:inherit;text-decoration:underline;font:inherit;cursor:pointer;min-height:36px}
`
