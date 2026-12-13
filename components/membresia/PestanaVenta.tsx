'use client'
// Pestaña "Página de ventas" de una membresía (idea 10, parte 2). Lo que se carga acá sale en la página completa
// (/p/<slug>/membresia/<nombre>), en la mini sección de la página de reservas y en el checkout: se escribe UNA vez.
// QUÉ HACE, PASO A PASO
// 1) interruptor "Mostrar en mi página de reservas" (una sola membresía por cuenta; se guarda en el momento);
// 2) fotos de portada (1 a 3): subir, ordenar, cambiar, quitar; 3) título corto, frase gancho y hasta 3 beneficios
// (obligatorios para publicar); 4) para quién es, preguntas propias, oferta con fecha de fin, texto del botón y
// reembolsos (opcionales: vacíos no se muestran); 5) todo se guarda con la barra "Guardar cambios" del editor.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
// 1 doble toque al subir o al prender el interruptor → candado mientras trabaja.  2 se corta internet subiendo → quedan las
// fotos que terminaron y se avisa.  3 elegir 10 fotos → se suben las que entran y se avisa.  4 foto rota → cuadro con aviso
// para cambiarla.  5 textos larguísimos → topes con contador.  6 renglones vacíos → no se guardan.  7 más de 6 preguntas →
// el botón de sumar desaparece.  8 pregunta sin respuesta → se marca y no se muestra.  9 oferta sin fecha, con fecha pasada
// o más cara que el precio normal → se marca en rojo y en la página no aparece.  10 la oferta vence mientras la miran → la
// página la saca sola (lo decide ofertaVigente con la hora actual).  11 zona horaria → la fecha se elige en la hora de ella
// y se guarda en UTC.  12 plan Básico → solo lectura.  13 sin conexión al prender el interruptor → vuelve atrás y avisa.
// 14 otra membresía ya estaba en la página → se apaga sola y se avisa.  15 teclado y lector → todo con etiqueta, 44 px.
// 16 pantalla chica → una columna; fotos en fila con scroll.  17 "Completar" desde la lista de lo que falta → cada campo
// tiene id (mv-<campo>) para llevar el cursor justo ahí.
import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ImagePlus, Plus, Trash2, X } from 'lucide-react'
import { toast } from '@/components/ToastProvider'
import { subirImagenPerfil } from '@/lib/imagenesPerfil'
import { BOTON_POR_DEFECTO, TOPES_VENTA, formatoPrecio, leerPrecio, type Venta } from '@/lib/membresia'

export type VentaForm = {
  fotos: string[]; titulo: string; gancho: string; sobre: string; beneficios: string[]; paraQuien: string
  preguntas: { p: string; r: string }[]; ofMensual: string; ofAnual: string; ofHasta: string; boton: string; reembolsos: string
}

// ISO (UTC) ⇄ "2026-12-20T18:00" en la hora de quien mira (lo que usa <input type="datetime-local">)
const aLocal = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }
const aIso = (local: string) => { const d = new Date(local); return local && !Number.isNaN(d.getTime()) ? d.toISOString() : '' }

export const ventaAForm = (v: Venta): VentaForm => ({
  fotos: [...v.fotos], titulo: v.titulo, gancho: v.gancho, sobre: v.sobre, beneficios: [0, 1, 2].map(i => v.beneficios[i] || ''), paraQuien: v.paraQuien.join('\n'),
  preguntas: v.preguntas.map(q => ({ ...q })), ofMensual: v.oferta?.mensual ? String(v.oferta.mensual) : '', ofAnual: v.oferta?.anual ? String(v.oferta.anual) : '',
  ofHasta: v.oferta ? aLocal(v.oferta.hasta) : '', boton: v.boton, reembolsos: v.reembolsos,
})
// lo que se manda a la base (después lo limpia datosVenta al leerlo, así que nada raro llega a la página)
export const formAVenta = (f: VentaForm) => ({
  fotos: f.fotos, titulo: f.titulo.trim(), gancho: f.gancho.trim(), sobre: f.sobre.trim(), beneficios: f.beneficios.map(b => b.trim()).filter(Boolean),
  paraQuien: f.paraQuien.split('\n').map(x => x.trim()).filter(Boolean), preguntas: f.preguntas.map(q => ({ p: q.p.trim(), r: q.r.trim() })).filter(q => q.p && q.r),
  oferta: aIso(f.ofHasta) && (leerPrecio(f.ofMensual) || leerPrecio(f.ofAnual)) ? { mensual: leerPrecio(f.ofMensual) || null, anual: leerPrecio(f.ofAnual) || null, hasta: aIso(f.ofHasta) } : null,
  boton: f.boton.trim(), reembolsos: f.reembolsos.trim(),
})
// errores de la oferta para marcar en rojo (la página igual la ignora si está mal)
export function erroresOferta(f: VentaForm, mensual: number, anual: number) {
  const om = leerPrecio(f.ofMensual), oa = leerPrecio(f.ofAnual), hay = !!(f.ofMensual.trim() || f.ofAnual.trim())
  return {
    mensual: !!f.ofMensual.trim() && (!om ? 'Ese precio no se entiende.' : mensual && om >= mensual ? `Tiene que ser menor que ${formatoPrecio(mensual)}.` : ''),
    anual: !!f.ofAnual.trim() && (!anual ? 'Primero poné un precio anual en «Qué incluye».' : !oa ? 'Ese precio no se entiende.' : oa >= anual ? `Tiene que ser menor que ${formatoPrecio(anual)}.` : ''),
    hasta: hay && !f.ofHasta ? 'Elegí hasta cuándo dura la oferta.' : f.ofHasta && !(Date.parse(aIso(f.ofHasta)) > Date.now()) ? 'Esa fecha ya pasó.' : '',
  }
}

export default function PestanaVenta({ v, poner, soloLectura, mensual, anual, moneda, destacada, onDestacar }: {
  v: VentaForm; poner: (c: Partial<VentaForm>) => void; soloLectura: boolean; mensual: number; anual: number; moneda: string
  destacada: boolean; onDestacar: (valor: boolean) => Promise<void>
}) {
  const [subiendo, setSubiendo] = useState(false)
  const [rotas, setRotas] = useState<string[]>([])
  const [cambiando, setCambiando] = useState(false)
  const candado = useRef(false)
  const err = erroresOferta(v, mensual, anual)
  const cuenta = (t: string, max: number) => `${[...t].length}/${max}`

  async function subir(e: React.ChangeEvent<HTMLInputElement>) {
    const elegidas = Array.from(e.target.files || []); e.target.value = ''
    if (!elegidas.length || candado.current || soloLectura) return
    const lugar = TOPES_VENTA.fotos - v.fotos.length
    if (lugar <= 0) return
    if (elegidas.length > lugar) toast(`Entran hasta ${TOPES_VENTA.fotos} fotos: subimos ${lugar === 1 ? 'la primera' : `las primeras ${lugar}`}.`, 'info')
    candado.current = true; setSubiendo(true)
    const nuevas: string[] = []
    try {
      for (const file of elegidas.slice(0, lugar)) nuevas.push(await subirImagenPerfil(file, 'galeria'))
    } catch (x) {
      toast(x instanceof Error && x.message ? x.message : 'No se pudo subir la foto. Revisá tu conexión.', 'error')
    } finally {
      if (nuevas.length) poner({ fotos: [...v.fotos, ...nuevas].slice(0, TOPES_VENTA.fotos) })
      candado.current = false; setSubiendo(false)
    }
  }
  const mover = (i: number, d: -1 | 1) => { const n = [...v.fotos]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; poner({ fotos: n }) }

  async function destacar() {
    if (cambiando || soloLectura) return
    setCambiando(true)
    try { await onDestacar(!destacada) } finally { setCambiando(false) }
  }

  const campo = (id: string, etiqueta: string, ayuda: React.ReactNode, input: React.ReactNode, error?: string | false) => (
    <label className="em-campo" htmlFor={id}><span className="em-et">{etiqueta}</span>{input}{error ? <span className="em-err">{error}</span> : ayuda ? <span className="em-ay">{ayuda}</span> : null}</label>
  )

  return (
    <div className="em-col">
      <section className="em-caja">
        <button type="button" className="em-curso" role="switch" aria-checked={destacada} disabled={soloLectura || cambiando} onClick={destacar} style={{ border: 'none', padding: 0 }}>
          <span><b>Mostrar en mi página de reservas</b><small>{destacada ? 'Se ve una invitación a esta membresía en tu página. El lugar lo elegís en Ajustes.' : 'Aparece una invitación a esta membresía en tu página (solo si está publicada). Puede ser una sola.'}</small></span>
          <em className="em-sw"/>
        </button>
      </section>

      <section className="em-caja">
        <h2>Portada</h2>
        <p className="em-nota" style={{ marginTop: -4 }}>De 1 a 3 fotos. La primera es la que se ve en tu página de reservas.</p>
        <div className="mv-fotos" id="mv-fotos" tabIndex={-1}>
          {v.fotos.map((u, i) => (
            <figure key={u} className="mv-foto">
              {rotas.includes(u) ? <div className="mv-rota">No se pudo ver esta foto</div> : <img src={u} alt={`Foto ${i + 1}`} onError={() => setRotas(r => [...r, u])}/>}
              {i === 0 && <span className="mv-prim">Principal</span>}
              {!soloLectura && <div className="mv-acc">
                <button type="button" aria-label="Mover a la izquierda" disabled={i === 0} onClick={() => mover(i, -1)}><ArrowLeft size={15}/></button>
                <button type="button" aria-label="Mover a la derecha" disabled={i === v.fotos.length - 1} onClick={() => mover(i, 1)}><ArrowRight size={15}/></button>
                <button type="button" aria-label="Quitar foto" onClick={() => poner({ fotos: v.fotos.filter(x => x !== u) })}><Trash2 size={15}/></button>
              </div>}
            </figure>
          ))}
          {v.fotos.length < TOPES_VENTA.fotos && !soloLectura && (
            <label className={`mv-sumar${subiendo ? ' cargando' : ''}`}>
              <input type="file" accept="image/*" multiple onChange={subir} disabled={subiendo} hidden/>
              <ImagePlus size={22}/>{subiendo ? 'Subiendo…' : 'Sumar foto'}
            </label>
          )}
        </div>
        <p className="em-nota">Las fotos son públicas: se ven en tu página.</p>
      </section>

      <section className="em-caja">
        <h2>Lo que se ve primero</h2>
        {campo('mv-titulo', 'Título corto', cuenta(v.titulo, TOPES_VENTA.titulo), <input id="mv-titulo" className="em-in" value={v.titulo} maxLength={TOPES_VENTA.titulo} readOnly={soloLectura} placeholder="Ej.: Aprendé tarot conmigo" onChange={e => poner({ titulo: e.target.value })}/>)}
        {campo('mv-gancho', 'Frase gancho', cuenta(v.gancho, TOPES_VENTA.gancho), <textarea id="mv-gancho" className="em-in em-ta" rows={2} value={v.gancho} maxLength={TOPES_VENTA.gancho} readOnly={soloLectura} placeholder="Ej.: Una clase nueva cada mes y un grupo para acompañarte." onChange={e => poner({ gancho: e.target.value.replace(/\n/g, ' ') })}/>)}
        <div className="em-campo"><span className="em-et">Beneficios (hasta 3)</span>
          {v.beneficios.map((b, i) => (
            <input key={i} id={i === 0 ? 'mv-beneficios' : undefined} className="em-in" style={{ marginBottom: 8 }} value={b} maxLength={TOPES_VENTA.beneficio} readOnly={soloLectura} aria-label={`Beneficio ${i + 1}`}
              placeholder={['Ej.: Todos mis cursos en un solo lugar', 'Ej.: Encuentros en vivo cada mes', 'Ej.: Grupo privado de WhatsApp'][i]}
              onChange={e => { const n = [...v.beneficios]; n[i] = e.target.value; poner({ beneficios: n }) }}/>
          ))}
          <span className="em-ay">Cortos: hasta {TOPES_VENTA.beneficio} letras cada uno.</span>
        </div>
      </section>

      <section className="em-caja">
        <h2>Sobre la membresía <small className="mv-op">opcional</small></h2>
        {campo('mv-sobre', 'El texto largo de tu página', `${cuenta(v.sobre, TOPES_VENTA.sobre)} · Contá con tus palabras qué es, cómo funciona y qué va a vivir quien se una. Dejá un renglón en blanco entre párrafos.`,
          <textarea id="mv-sobre" className="em-in em-ta" rows={9} value={v.sobre} maxLength={TOPES_VENTA.sobre} readOnly={soloLectura} onChange={e => poner({ sobre: e.target.value })}/>)}
      </section>

      <section className="em-caja">
        <h2>Para quién es <small className="mv-op">opcional</small></h2>
        {campo('mv-para', 'Un renglón por idea (hasta 5)', `${v.paraQuien.split('\n').filter(x => x.trim()).length}/${TOPES_VENTA.paraQuien} renglones`,
          <textarea id="mv-para" className="em-in em-ta" rows={4} value={v.paraQuien} readOnly={soloLectura} placeholder={'Ej.: Si querés aprender a tu ritmo\nSi te gusta estudiar acompañada'}
            onChange={e => poner({ paraQuien: e.target.value.split('\n').slice(0, TOPES_VENTA.paraQuien).map(x => x.slice(0, TOPES_VENTA.renglon)).join('\n') })}/>)}
      </section>

      <section className="em-caja">
        <h2>Oferta <small className="mv-op">opcional</small></h2>
        <p className="em-nota" style={{ marginTop: -4 }}>Un precio más bajo hasta una fecha. Se muestra con cuenta regresiva y se va sola cuando termina. Quien se une durante la oferta sigue pagando ese precio mientras siga en la membresía.</p>
        <div className="em-fila2">
          {campo('mv-ofm', `Por mes en oferta (${moneda})`, mensual ? `Normal: ${formatoPrecio(mensual, moneda)}` : null, <input id="mv-ofm" className="em-in" inputMode="decimal" value={v.ofMensual} readOnly={soloLectura} onChange={e => poner({ ofMensual: e.target.value })}/>, err.mensual)}
          {campo('mv-ofa', `Por año en oferta (${moneda})`, anual ? `Normal: ${formatoPrecio(anual, moneda)}` : 'Solo si tenés precio anual', <input id="mv-ofa" className="em-in" inputMode="decimal" value={v.ofAnual} readOnly={soloLectura} onChange={e => poner({ ofAnual: e.target.value })}/>, err.anual)}
        </div>
        {campo('mv-ofh', 'Termina', 'En tu hora.', <input id="mv-ofh" className="em-in" type="datetime-local" value={v.ofHasta} readOnly={soloLectura} onChange={e => poner({ ofHasta: e.target.value })}/>, err.hasta)}
        {(v.ofMensual || v.ofAnual || v.ofHasta) && !soloLectura && <button type="button" className="mv-link" onClick={() => poner({ ofMensual: '', ofAnual: '', ofHasta: '' })}><X size={14}/>Quitar oferta</button>}
      </section>

      <section className="em-caja">
        <h2>Preguntas frecuentes <small className="mv-op">opcional</small></h2>
        <p className="em-nota" style={{ marginTop: -4 }}>Luma ya responde cómo se entra, cómo se cancela y qué pasa con los cursos. Sumá las tuyas.</p>
        {v.preguntas.map((q, i) => (
          <div key={i} className="mv-preg">
            <input className="em-in" value={q.p} maxLength={TOPES_VENTA.pregunta} readOnly={soloLectura} aria-label={`Pregunta ${i + 1}`} placeholder="Pregunta"
              onChange={e => poner({ preguntas: v.preguntas.map((x, k) => k === i ? { ...x, p: e.target.value } : x) })}/>
            <textarea className="em-in em-ta" rows={2} value={q.r} maxLength={TOPES_VENTA.respuesta} readOnly={soloLectura} aria-label={`Respuesta ${i + 1}`} placeholder="Respuesta"
              onChange={e => poner({ preguntas: v.preguntas.map((x, k) => k === i ? { ...x, r: e.target.value } : x) })}/>
            {(q.p.trim() && !q.r.trim()) || (!q.p.trim() && q.r.trim()) ? <span className="em-err">Le falta {q.p.trim() ? 'la respuesta' : 'la pregunta'}: así no se muestra.</span> : null}
            {!soloLectura && <button type="button" className="mv-link" onClick={() => poner({ preguntas: v.preguntas.filter((_, k) => k !== i) })}><Trash2 size={14}/>Quitar</button>}
          </div>
        ))}
        {v.preguntas.length < TOPES_VENTA.preguntas && !soloLectura && <button type="button" className="mv-mas" onClick={() => poner({ preguntas: [...v.preguntas, { p: '', r: '' }] })}><Plus size={16}/>Sumar pregunta</button>}
      </section>

      <section className="em-caja">
        <h2>Detalles <small className="mv-op">opcional</small></h2>
        {campo('mv-boton', 'Texto del botón', `${cuenta(v.boton, TOPES_VENTA.boton)} · Vacío = «${BOTON_POR_DEFECTO}»`, <input id="mv-boton" className="em-in" value={v.boton} maxLength={TOPES_VENTA.boton} readOnly={soloLectura} placeholder={BOTON_POR_DEFECTO} onChange={e => poner({ boton: e.target.value })}/>)}
        {campo('mv-reemb', 'Reembolsos', `${cuenta(v.reembolsos, TOPES_VENTA.reembolsos)} · Si lo dejás vacío, no se muestra.`, <textarea id="mv-reemb" className="em-in em-ta" rows={3} value={v.reembolsos} maxLength={TOPES_VENTA.reembolsos} readOnly={soloLectura} placeholder="Tu política, con tus palabras." onChange={e => poner({ reembolsos: e.target.value })}/>)}
      </section>
      <style>{CSS}</style>
    </div>
  )
}

const CSS = `
.mv-fotos{display:flex;gap:10px;overflow-x:auto;padding:2px 2px 6px;scrollbar-width:thin;outline:none}
.mv-foto{position:relative;flex:0 0 150px;height:112px;margin:0;border-radius:16px;overflow:hidden;background:var(--bg-input);border:.5px solid var(--border-light)}
.mv-foto img{width:100%;height:100%;object-fit:cover;display:block}
.mv-rota{display:flex;align-items:center;justify-content:center;height:100%;padding:10px;text-align:center;font-size:12px;color:var(--text-muted)}
.mv-prim{position:absolute;top:7px;left:7px;font-size:9.5px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;padding:3px 8px;border-radius:20px;background:rgba(255,255,255,.92);color:#1f2937}
.mv-acc{position:absolute;right:6px;bottom:6px;display:flex;gap:4px}
.mv-acc button{width:30px;height:30px;border:none;border-radius:50%;background:rgba(255,255,255,.92);color:#1f2937;display:flex;align-items:center;justify-content:center;cursor:pointer}
.mv-acc button:disabled{opacity:.35;cursor:default}
.mv-sumar{flex:0 0 150px;height:112px;border-radius:16px;border:1.5px dashed var(--border);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:var(--text-muted);font-size:13px;font-weight:700;cursor:pointer}
.mv-sumar.cargando{opacity:.6;cursor:progress}
.mv-sumar:focus-within{outline:2px solid var(--accent);outline-offset:2px}
.mv-op{font-size:11px;font-weight:600;color:var(--text-muted);background:none!important;padding:0!important}
.mv-preg{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:14px;background:var(--bg-input);margin-bottom:10px}
.mv-link{align-self:flex-start;display:inline-flex;align-items:center;gap:5px;min-height:36px;padding:0 4px;border:none;background:none;color:var(--text-muted);font:700 12.5px inherit;font-family:inherit;cursor:pointer}
.mv-mas{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 16px;border-radius:12px;border:1px dashed var(--border);background:none;color:var(--text-primary);font:700 13px inherit;font-family:inherit;cursor:pointer}
`
