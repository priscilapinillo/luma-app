'use client'
// Pestaña "Novedades" de la membresía (la terapeuta): un tablero de solo lectura para sus miembras. Sin comentarios.
// QUÉ HACE: 1) trae las novedades (solo la dueña); 2) arriba, escribir una novedad (texto y link opcional) y "Publicar y
// avisar": se guarda y le llega un aviso al celular a cada miembra al día que activó los avisos; 3) abajo, la lista con a
// cuántas les llegó el aviso, y "Borrar" (con confirmación).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 doble toque o spam en Publicar → candado + "Publicando…"; además el servidor no repite el mismo texto en 2 minutos.
//  2 cargando → esqueleto.  3 falla o sin internet → mensaje y "Reintentar"; lo escrito NO se borra si falla publicar.
//  4 sin novedades → texto que explica para qué sirve.  5 texto vacío → el botón no hace nada y lo dice.
//  6 texto larguísimo → contador y tope de 2000 letras.  7 link raro → el servidor lo rechaza con el motivo.
//  8 más de 20 por día → el servidor frena y se avisa.  9 sesión vencida → mensaje; lo escrito queda en el campo.
// 10 falta el SQL → aviso claro.  11 Básico (solo lectura) → ve la lista, no publica ni borra.
// 12 borrar dos veces u otra pestaña ya la borró → igual queda "borrada" sin error.  13 cambia de membresía → se vuelve a pedir.
// 14 todavía sin miembras → se puede publicar igual (las que entren después la ven); se dice "todavía no le llegó a nadie".
// 15 texto con código → se muestra como texto.  16 teclado y lector → campos con etiqueta, aria-live en los resultados.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Megaphone, Trash2 } from 'lucide-react'
import HojaInferior from '@/components/HojaInferior'
import { toast } from '@/components/ToastProvider'
import { createClient } from '@/lib/supabase'

const MAX = 2000
type Novedad = { id: string; texto: string; link: string | null; creada_at: string; avisadas?: number }

async function pedir(cuerpo: Record<string, unknown>) {
  const { data: { session } } = await createClient().auth.getSession()
  if (!session) return { ok: false, error: 'Tu sesión venció. Volvé a entrar: lo que escribiste sigue acá.' }
  const r = await fetch('/api/membresias/novedades', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...cuerpo, accessToken: session.access_token }) })
  return await r.json().catch(() => ({ ok: false, error: 'No se pudo. Probá de nuevo.' }))
}
const fecha = (s: string) => { const d = new Date(s); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) }

export default function PestanaNovedades({ membresiaId, soloLectura }: { membresiaId: string; soloLectura?: boolean }) {
  const [lista, setLista] = useState<Novedad[] | null>(null)
  const [error, setError] = useState('')
  const [faltaSql, setFaltaSql] = useState(false)
  const [texto, setTexto] = useState('')
  const [link, setLink] = useState('')
  const [trabajando, setTrabajando] = useState<'' | 'publicar' | 'borrar'>('')
  const [borrar, setBorrar] = useState<Novedad | null>(null)
  const candado = useRef(false)

  const traer = useCallback(async () => {
    setError('')
    try {
      const r = await pedir({ accion: 'listar', membresiaId })
      if (!r.ok) { setError(r.error || 'No se pudieron cargar las novedades.'); return }
      setLista(r.novedades || []); setFaltaSql(!!r.falta_sql)
    } catch { setError('Se cortó la conexión. Revisá tu internet.') }
  }, [membresiaId])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar al abrir la pestaña
  useEffect(() => { setLista(null); void traer() }, [traer])

  async function publicar() {
    if (candado.current || soloLectura) return
    if (!texto.trim()) { toast('Escribí la novedad.', 'info'); return }
    candado.current = true; setTrabajando('publicar')
    try {
      const r = await pedir({ accion: 'crear', membresiaId, texto, link })
      if (!r.ok) { toast(r.error || 'No se pudo publicar. Probá de nuevo.', 'error'); return }
      setLista(l => [r.novedad, ...(l || []).filter(n => n.id !== r.novedad.id)])
      setTexto(''); setLink('')
      toast(r.avisadas > 0 ? `Publicada. Le llegó el aviso a ${r.avisadas === 1 ? '1 miembra' : `${r.avisadas} miembras`}.` : 'Publicada. La ven tus miembras en Mi cuenta (ninguna tiene los avisos al celular activados todavía).')
    } catch { toast('Se cortó la conexión. Lo que escribiste sigue acá: probá de nuevo.', 'error') } finally { candado.current = false; setTrabajando('') }
  }

  async function confirmarBorrar(n: Novedad, cerrar: () => void) {
    if (candado.current) return
    candado.current = true; setTrabajando('borrar')
    try {
      const r = await pedir({ accion: 'borrar', membresiaId, id: n.id })
      if (!r.ok) { toast(r.error || 'No se pudo borrar. Probá de nuevo.', 'error'); return }
      setLista(l => (l || []).filter(x => x.id !== n.id)); cerrar(); toast('Novedad borrada.')
    } catch { toast('Se cortó la conexión. Probá de nuevo.', 'error') } finally { candado.current = false; setTrabajando('') }
  }

  const largo = [...texto].length
  return (
    <div className="pn">
      <style>{CSS}</style>
      {faltaSql && <p className="pn-aviso" role="alert">Falta correr el SQL de novedades (SQL-membresia-5.sql). Hasta entonces no se pueden publicar.</p>}
      {!soloLectura && (
        <section className="pn-caja">
          <label className="em-campo"><span className="em-et">Nueva novedad</span>
            <textarea className="em-in em-ta" value={texto} maxLength={MAX} rows={4} onChange={e => setTexto(e.target.value)}
              placeholder="Ej: El jueves a las 19 h hay encuentro en vivo. El link está en el curso."/>
            <span className="em-ay" aria-live="polite">{largo}/{MAX} · La leen tus miembras al día en Mi cuenta y les llega un aviso al celular si lo activaron.</span>
          </label>
          <label className="em-campo"><span className="em-et">Link (opcional)</span>
            <input className="em-in" inputMode="url" autoCapitalize="none" autoCorrect="off" value={link} maxLength={500} onChange={e => setLink(e.target.value)} placeholder="https://…"/>
          </label>
          <button type="button" className="em-b lleno" disabled={!!trabajando || faltaSql} onClick={publicar}>{trabajando === 'publicar' ? 'Publicando…' : 'Publicar y avisar'}</button>
        </section>
      )}
      {error ? <section className="pn-caja pn-centro" role="alert"><p>{error}</p><button type="button" className="em-b" onClick={() => void traer()}>Reintentar</button></section>
        : !lista ? <section className="pn-caja" aria-busy="true" aria-label="Cargando novedades"><i className="pn-sk"/><i className="pn-sk"/></section>
        : lista.length === 0 ? <section className="pn-caja pn-centro"><Megaphone size={26}/><p>Todavía no publicaste novedades. Usalas para avisar encuentros, cursos nuevos o lo que quieras contarles a todas juntas.</p></section>
        : <section className="pn-caja pn-lista" aria-label="Novedades publicadas">{lista.map(n => (
            <article key={n.id} className="pn-nov">
              <div className="pn-cab"><time dateTime={n.creada_at}>{fecha(n.creada_at)}</time>
                {!soloLectura && <button type="button" className="pn-x" aria-label="Borrar esta novedad" onClick={() => setBorrar(n)}><Trash2 size={16}/></button>}</div>
              <p>{n.texto}</p>
              {n.link && <a href={n.link} target="_blank" rel="noopener noreferrer">{n.link.replace(/^https:\/\//, '').slice(0, 60)}</a>}
              <small>{n.avisadas ? `Aviso enviado a ${n.avisadas === 1 ? '1 miembra' : `${n.avisadas} miembras`}` : 'Sin avisos al celular'}</small>
            </article>
          ))}</section>}
      {borrar && <HojaInferior titulo="¿Borrar esta novedad?" onCerrar={() => setBorrar(null)}
        pie={cerrar => <><button type="button" className="em-b peligro" disabled={!!trabajando} onClick={() => confirmarBorrar(borrar, cerrar)}>{trabajando === 'borrar' ? 'Borrando…' : 'Sí, borrar'}</button><button type="button" className="em-b" onClick={cerrar}>Volver</button></>}>
        <p style={{ margin: 0, lineHeight: 1.55, fontSize: 14 }}>Deja de verse en Mi cuenta de tus miembras. El aviso al celular que ya les llegó no se puede borrar.</p>
      </HojaInferior>}
    </div>
  )
}

const CSS = `
.pn{display:flex;flex-direction:column;gap:12px}
.pn-caja{background:var(--bg-card);border:.5px solid var(--border-light);border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:12px}
.pn-caja .em-b{flex:0 0 auto;align-self:flex-start}
.pn-centro{align-items:center;text-align:center;color:var(--text-muted);font-size:13.5px;line-height:1.5;padding:26px 16px}
.pn-centro p{margin:0;max-width:360px}
.pn-aviso{margin:0;font-size:12.5px;line-height:1.5;padding:9px 11px;border-radius:10px;background:#FEF3C7;color:#92400E}
.pn-lista{gap:0;padding:6px 14px}
.pn-nov{padding:12px 0;display:flex;flex-direction:column;gap:6px;min-width:0}
.pn-nov+.pn-nov{border-top:.5px solid var(--border-light)}
.pn-cab{display:flex;align-items:center;justify-content:space-between;gap:8px}
.pn-cab time{font-size:12px;font-weight:700;color:var(--text-muted)}
.pn-x{width:40px;height:40px;border:none;border-radius:50%;background:none;color:var(--text-muted);display:grid;place-items:center;cursor:pointer}
.pn-x:focus-visible{outline:2px solid var(--accent,#7c6bd6)}
.pn-nov p{margin:0;font-size:14px;line-height:1.55;white-space:pre-line;overflow-wrap:anywhere;color:var(--text-primary)}
.pn-nov a{font-size:13px;font-weight:700;color:var(--text-primary);overflow-wrap:anywhere}
.pn-nov small{font-size:11.5px;color:var(--text-muted)}
.pn-sk{display:block;height:54px;border-radius:12px;background:var(--bg-input);margin:4px 0}
@media (prefers-reduced-motion:no-preference){.pn-sk{animation:pn-lat 1.2s ease-in-out infinite}}
@keyframes pn-lat{50%{opacity:.5}}
`
