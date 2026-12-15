'use client'
// Panel de UNA membresía (idea 10). Pestañas: "Qué incluye", "Página de ventas" y "Comunidad y contacto".
// Arriba, un indicador dice qué falta para publicar; "Completar" lleva al campo justo. (Miembras, Novedades e Ingresos
// se suman con el cobro.)
// QUÉ HACE, PASO A PASO
// 1) carga la membresía, los cursos de la terapeuta y cuáles están incluidos; 2) nombre, descripción y precios se editan
// y se guardan con "Guardar cambios" (también Ctrl+S); 3) el % de ahorro del anual se calcula solo; 4) sumar o sacar un
// curso pide confirmación y se guarda en el momento; 5) "Publicar" guarda lo pendiente, muestra lo que falta y le pide al
// servidor que publique; 6) "Despublicar" y "Borrar" (solo borradores) están en «…».
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
// 1 doble o cien toques en guardar, publicar, sumar curso o borrar → un solo candado.  2 sale con cambios sin guardar → el
// navegador avisa.  3 otro dispositivo guardó → no se pisa: se avisa y se ofrece traer lo último.  4 sin internet → lo
// escrito queda en pantalla y dice qué no se guardó.  5 sesión vencida → mensaje y lo escrito sigue.  6 precio con puntos,
// comas o letras → se entiende o se marca.  7 anual más caro que 12 meses → se marca en rojo y no deja publicar.
// 8 curso en borrador o descargable → se ve apagado con el motivo.  9 sin cursos → explica cómo crear uno.  10 nombre o
// descripción larguísimos → contador y tope.  11 link de WhatsApp que no es de un grupo → se marca.  12 publicar con datos
// incompletos → lista de lo que falta.  13 sin Mercado Pago → lo dice el servidor con la salida (Ajustes).  14 plan Básico →
// solo lectura.  15 teclado y lector de pantalla → pestañas con rol, interruptores con estado, todo 44 px.
// 16 pantalla chica → una columna, barra de guardar abajo fija sin tapar el menú.  17 quitar un curso con miembras → se avisa
// que dejan de verlo (salvo quien lo compró aparte).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, BookOpen, ExternalLink, Eye, Link2, Mail, MessageCircle, MoreHorizontal, Trash2 } from 'lucide-react'
import VistaPreviaMembresia, { type PerfilPrevia } from './VistaPreviaMembresia'
import HojaInferior from '@/components/HojaInferior'
import { avisoHuerfano } from '@/lib/cursoVisibilidad'
import { toast } from '@/components/ToastProvider'
import { createClient } from '@/lib/supabase'
import PestanaMiembras from './PestanaMiembras'
import PestanaNovedades from './PestanaNovedades'
import PestanaIngresos from './PestanaIngresos'
import PestanaVenta, { formAVenta, ventaAForm, type VentaForm } from './PestanaVenta'
import { faltaVenta, MAX_DESCRIPCION_MEMBRESIA, MAX_NOMBRE_MEMBRESIA, ahorroAnual, datosMembresia, faltaParaPublicarMembresia, formatoPrecio, leerPrecio, linkGrupoWhatsapp, mailValido, type Membresia } from '@/lib/membresia'

export type CursoPropio = { id: string; titulo: string; estado: string; tipo?: string | null; imagen_url?: string | null
  visibilidad?: string // 'membresia' = no se vende suelto (lib/cursoVisibilidad)
  enMembresias?: number // en cuántas membresías está (para avisar antes de sacarlo de la última)
}
type Form = { nombre: string; descripcion: string; precio_mensual: string; precio_anual: string; precio_usd_mensual: string; precio_usd_anual: string; incluye_escritos: boolean; whatsapp_grupo: string; mail_contacto: string; venta: VentaForm }
type Pestana = 'incluye' | 'venta' | 'comunidad' | 'miembras' | 'novedades' | 'ingresos'
type Falta = { texto: string; pestana: Pestana; campo?: string }
type Hoja = null | 'sumar' | 'sacar' | 'mas' | 'borrar' | 'falta' | 'conflicto'
// cambió el precio de un plan que ya tiene miembras: se le pregunta qué pagan ellas (igual que en los cursos mensuales)
type PreguntaPrecio = { plan: 'mensual' | 'anual'; antes: number; ahora: number; miembras: number }

const aForm = (m: Membresia): Form => ({
  nombre: m.nombre, descripcion: m.descripcion, precio_mensual: m.precio_mensual ? String(m.precio_mensual) : '', precio_anual: m.precio_anual ? String(m.precio_anual) : '',
  precio_usd_mensual: m.precio_usd_mensual ? String(m.precio_usd_mensual) : '', precio_usd_anual: m.precio_usd_anual ? String(m.precio_usd_anual) : '',
  incluye_escritos: m.incluye_escritos, whatsapp_grupo: m.whatsapp_grupo, mail_contacto: m.mail_contacto, venta: { ...ventaAForm(m.venta), sobre: m.venta.sobre || m.descripcion },
})
const aFila = (f: Form) => ({
  nombre: f.nombre.trim().slice(0, MAX_NOMBRE_MEMBRESIA), descripcion: f.descripcion.slice(0, MAX_DESCRIPCION_MEMBRESIA),
  precio_mensual: leerPrecio(f.precio_mensual), precio_anual: leerPrecio(f.precio_anual) || null, incluye_escritos: f.incluye_escritos,
  // en dólares: opcional, como en los cursos (el anual en USD solo si hay plan anual)
  precio_usd_mensual: leerPrecio(f.precio_usd_mensual) || null, precio_usd_anual: (leerPrecio(f.precio_anual) && leerPrecio(f.precio_usd_anual)) || null,
  whatsapp_grupo: linkGrupoWhatsapp(f.whatsapp_grupo) || f.whatsapp_grupo.trim(), mail_contacto: f.mail_contacto.trim(), venta: formAVenta(f.venta),
})
// todo lo que falta para publicar, con la pestaña (y el campo) donde se completa
function todoLoQueFalta(m: Membresia, f: Form, incluidos: string[]): Falta[] {
  const fila = { ...m, ...aFila(f), venta: datosMembresia({ venta: formAVenta(f.venta) }).venta }
  return [
    ...faltaParaPublicarMembresia(fila, incluidos).map(texto => ({ texto, pestana: (/WhatsApp|mail/i.test(texto) ? 'comunidad' : 'incluye') as Pestana })),
    ...faltaVenta(fila.venta).map(x => ({ texto: x.texto, pestana: 'venta' as Pestana, campo: x.campo })),
  ]
}

export default function EditorMembresia({ inicial, cursos, incluidosIniciales, moneda, perfil, soloLectura, onSalir }: {
  inicial: Membresia; cursos: CursoPropio[]; incluidosIniciales: string[]; moneda: string; perfil: PerfilPrevia; soloLectura: boolean; onSalir: () => void
}) {
  // la membresía tal como está en pantalla, para la vista previa (se arma al abrirla, así no se recalcula al escribir)
  const [previa, setPrevia] = useState<Membresia | null>(null)
  const [fila, setFila] = useState(inicial)
  const [f, setF] = useState<Form>(() => aForm(inicial))
  const [guardadoForm, setGuardadoForm] = useState<Form>(() => aForm(inicial))
  const [incluidos, setIncluidos] = useState<Set<string>>(() => new Set(incluidosIniciales))
  const [pestana, setPestana] = useState<Pestana>('incluye')
  const [hoja, setHoja] = useState<Hoja>(null)
  const [cursoHoja, setCursoHoja] = useState<CursoPropio | null>(null)
  const [falta, setFalta] = useState<Falta[]>([])
  const [trabajando, setTrabajando] = useState('')
  const candado = useRef(false)
  // CAMBIO DE PRECIO — QUÉ HACE: al guardar un precio distinto, si ese plan ya tiene miembras, aparece una hoja con dos opciones:
  // «Mantienen su precio» (recomendado, no se toca nada) o «Pasan a pagar el nuevo» (desde su próxima cuota, con aviso en su cuenta).
  // Cambian los dos planes → una pregunta por plan, de a una. CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: doble toque → candado y botón
  // "Aplicando…" · sin red al contar → no se pregunta y nada cambia (siguen con su precio) · falla al aplicar → mensaje y la
  // hoja sigue abierta para reintentar · algunas fallan en Mercado Pago → se dice cuántas siguen con el precio anterior ·
  // cierra la hoja → es "mantienen su precio" (lo más seguro) · borrador sin miembras → no aparece nada.
  const [preguntas, setPreguntas] = useState<PreguntaPrecio[]>([])
  const [aplicando, setAplicando] = useState(false)
  const candadoPrecio = useRef(false) // el estado tarda un render: el candado frena el segundo toque al instante
  const pregunta = preguntas[0] || null

  const sucio = JSON.stringify(f) !== JSON.stringify(guardadoForm)
  const publicada = fila.estado === 'publicada'
  const mensual = leerPrecio(f.precio_mensual), anual = leerPrecio(f.precio_anual)
  const ahorro = ahorroAnual(mensual, anual)
  const anualMal = !!anual && mensual > 0 && ahorro <= 0
  const waMal = !!f.whatsapp_grupo.trim() && !linkGrupoWhatsapp(f.whatsapp_grupo)
  const mailMal = !!f.mail_contacto.trim() && !mailValido(f.mail_contacto)
  const elegibles = useMemo(() => cursos.filter(c => c.tipo !== 'descargable'), [cursos])
  const poner = (c: Partial<Form>) => setF(x => ({ ...x, ...c }))
  const ponerVenta = (c: Partial<VentaForm>) => setF(x => ({ ...x, venta: { ...x.venta, ...c } }))
  const abrirPrevia = () => setPrevia({ ...fila, ...aFila(f), venta: datosMembresia({ venta: formAVenta(f.venta) }).venta })
  const cerrarPrevia = useCallback(() => setPrevia(null), [])
  const urlPublica = publicada && fila.slug && perfil.slug ? `${typeof location !== 'undefined' ? location.origin : 'https://lumaapp.lat'}/p/${encodeURIComponent(perfil.slug)}/membresia/${fila.slug}` : ''
  const pendientes = todoLoQueFalta(fila, f, [...incluidos])
  const faltaEn = (p: Pestana) => pendientes.filter(x => x.pestana === p).length
  // lleva a la pestaña y al campo justo (los campos de la pestaña de ventas tienen id mv-<campo>)
  const completar = (x: Falta) => { setHoja(null); setPestana(x.pestana); setTimeout(() => { const el = x.campo && document.getElementById(`mv-${x.campo}`); if (el) { el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); el.focus({ preventScroll: true }) } else window.scrollTo({ top: 0 }) }, 320) }

  useEffect(() => {
    if (!sucio) return
    const avisar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [sucio])

  async function conCandado(que: string, fn: () => Promise<void>) {
    if (candado.current || soloLectura) return
    candado.current = true; setTrabajando(que)
    try { await fn() } catch { toast('No se pudo. Revisá tu conexión y probá de nuevo.', 'error') } finally { candado.current = false; setTrabajando('') }
  }

  // ¿cambió algún precio de un plan que ya tiene miembras? (en segundo plano: guardar no espera esto)
  async function preguntarPorPrecio(antes: Membresia, ahora: Membresia) {
    const cambios = (['mensual', 'anual'] as const)
      .map(plan => ({ plan, antes: Number(plan === 'anual' ? antes.precio_anual : antes.precio_mensual) || 0, ahora: Number(plan === 'anual' ? ahora.precio_anual : ahora.precio_mensual) || 0 }))
      .filter(x => x.antes > 0 && x.ahora > 0 && x.antes !== x.ahora)
    if (!cambios.length) return
    try {
      const { data: { session } } = await createClient().auth.getSession()
      const nuevas: PreguntaPrecio[] = []
      for (const x of cambios) {
        const r = await fetch('/api/membresias/cambio-precio', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ membresiaId: ahora.id, plan: x.plan, accion: 'contar', accessToken: session?.access_token }) })
        const j = await r.json().catch(() => ({}))
        if (j.ok && j.miembras > 0) nuevas.push({ ...x, miembras: j.miembras })
      }
      if (nuevas.length) setPreguntas(p => [...p.filter(q => !nuevas.some(n => n.plan === q.plan)), ...nuevas])
    } catch (e) { console.error('membresía: contar miembras', e) }
  }

  // guarda solo si hay cambios; compara la fecha de la base para no pisar lo de otro dispositivo
  const guardar = useCallback(async (): Promise<boolean> => {
    if (!sucio) return true
    const enviado = f
    const { data, error } = await createClient().from('membresias').update(aFila(enviado)).eq('id', fila.id).eq('updated_at', fila.updated_at).select('*').maybeSingle()
    if (error) { toast(error.code === 'PGRST301' || /JWT/.test(error.message) ? 'Tu sesión venció. Volvé a entrar: lo que escribiste sigue acá.' : 'No se pudo guardar. Revisá tu conexión y probá de nuevo.', 'error'); return false }
    if (!data) { setHoja('conflicto'); return false }
    const nueva = datosMembresia(data)
    const antes = fila
    setFila(nueva); setGuardadoForm(enviado)
    void preguntarPorPrecio(antes, nueva)
    return true
  }, [f, fila.id, fila.updated_at, sucio])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); conCandado('guardar', async () => { if (await guardar()) toast('Guardado.') }) } }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  })

  async function resolverPrecio(aplicar: boolean, cerrar: () => void) {
    if (!pregunta || candadoPrecio.current) return
    if (!aplicar) { cerrar(); setPreguntas(p => p.slice(1)); return } // mantienen su precio: no se toca nada
    candadoPrecio.current = true; setAplicando(true)
    try {
      const { data: { session } } = await createClient().auth.getSession()
      const r = await fetch('/api/membresias/cambio-precio', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ membresiaId: fila.id, plan: pregunta.plan, accion: 'aplicar', accessToken: session?.access_token }) })
      const j = await r.json().catch(() => ({ ok: false }))
      if (!r.ok || !j.ok) { toast(j.mensaje || 'No se pudo aplicar. Probá de nuevo.', 'error'); return }
      const fallidas = Number(j.fallidas) || 0
      toast(`Listo: ${j.cambiadas || 0} miembra(s) pasan a pagar el precio nuevo desde su próxima cuota. Les dejamos un aviso en su cuenta.${fallidas ? ` ${fallidas === 1 ? '1 no se pudo cambiar: sigue' : `${fallidas} no se pudieron cambiar: siguen`} con el precio anterior.` : ''}`, fallidas ? 'error' : 'success')
      cerrar(); setPreguntas(p => p.slice(1))
    } catch { toast('No se pudo aplicar. Revisá tu conexión.', 'error') } finally { candadoPrecio.current = false; setAplicando(false) }
  }

  async function traerUltima() {
    const { data } = await createClient().from('membresias').select('*').eq('id', fila.id).maybeSingle()
    if (!data) { toast('Esta membresía ya no está.', 'error'); onSalir(); return }
    const m = datosMembresia(data); setFila(m); setF(aForm(m)); setGuardadoForm(aForm(m)); toast('Trajimos lo último guardado.')
  }

  async function pedir(accion: 'publicar' | 'despublicar' | 'destacar', updatedAt: string, valor?: boolean) {
    const s = createClient()
    const { data: { session } } = await s.auth.getSession()
    const r = await fetch('/api/membresias', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ accion, id: fila.id, updated_at: updatedAt, valor }) })
    return await r.json().catch(() => ({ ok: false, error: 'No se pudo. Probá de nuevo.' })) as { ok: boolean; error?: string; falta?: string[]; slug?: string; updated_at?: string }
  }
  const publicar = () => conCandado('publicar', async () => {
    if (pendientes.length) { setFalta(pendientes); setHoja('falta'); return }
    if (!await guardar()) return
    // la fecha cambió al guardar: se lee la última de la base justo antes de pedir
    const { data: ultima } = await createClient().from('membresias').select('updated_at').eq('id', fila.id).maybeSingle()
    const r = await pedir('publicar', ultima?.updated_at || fila.updated_at)
    if (!r.ok) { if (r.falta?.length) { setFalta(r.falta.map(texto => ({ texto, pestana: 'incluye' as Pestana }))); setHoja('falta') } else toast(r.error || 'No se pudo publicar.', 'error'); return }
    setFila(x => ({ ...x, estado: 'publicada', slug: r.slug || x.slug, updated_at: r.updated_at || x.updated_at }))
    toast('Tu membresía está publicada.')
  })
  const despublicar = (cerrar: () => void) => conCandado('otro', async () => {
    const r = await pedir('despublicar', fila.updated_at)
    if (!r.ok) { toast(r.error || 'No se pudo.', 'error'); return }
    setFila(x => ({ ...x, estado: 'borrador', updated_at: r.updated_at || x.updated_at })); cerrar()
    toast('Ya no está a la venta. Queda guardada como borrador.')
  })
  const borrar = () => conCandado('otro', async () => {
    const { error, count } = await createClient().from('membresias').delete({ count: 'exact' }).eq('id', fila.id).eq('estado', 'borrador')
    // con miembras (aunque hayan cancelado) no se borra: sus cobros y su historial dependen de ella
    if (error?.code === '23503') { toast('Esta membresía tiene o tuvo miembras, así que no se puede borrar. Dejala sin publicar: nadie nuevo puede unirse.', 'error'); return }
    if (error || !count) { toast('No se pudo borrar. Si está publicada, despublicala primero.', 'error'); return }
    setGuardadoForm(f); toast('Membresía borrada.'); onSalir()
  })

  // "Mostrar en mi página de reservas": se guarda en el momento (lo hace el servidor, que apaga la que estaba)
  async function destacar(valor: boolean) {
    if (candado.current || soloLectura) return
    candado.current = true
    try {
      const r = await pedir('destacar', fila.updated_at, valor)
      if (!r.ok) { toast(r.error || 'No se pudo. Probá de nuevo.', 'error'); return }
      setFila(x => ({ ...x, destacada: valor, updated_at: r.updated_at || x.updated_at }))
      toast(valor ? (publicada ? 'Ya se ve en tu página de reservas.' : 'Se va a ver en tu página cuando la publiques.') : 'Ya no se ve en tu página de reservas.')
    } catch { toast('No se pudo. Revisá tu conexión y probá de nuevo.', 'error') } finally { candado.current = false }
  }

  function tocarCurso(c: CursoPropio) {
    if (soloLectura || trabajando) return
    if (c.estado !== 'publicado' && !incluidos.has(c.id)) { toast('Publicá ese curso primero: solo los cursos publicados pueden ir en una membresía.', 'info'); return }
    setCursoHoja(c); setHoja(incluidos.has(c.id) ? 'sacar' : 'sumar')
  }
  const confirmarCurso = (cerrar: () => void) => conCandado('curso', async () => {
    const c = cursoHoja; if (!c) return
    const s = createClient()
    if (incluidos.has(c.id)) {
      const { error } = await s.from('membresia_cursos').delete().eq('membresia_id', fila.id).eq('course_id', c.id)
      if (error) throw error
      setIncluidos(x => { const n = new Set(x); n.delete(c.id); return n })
      c.enMembresias = Math.max(0, (c.enMembresias ?? 1) - 1) // así el aviso de "última membresía" sigue bien
    } else {
      const { error } = await s.from('membresia_cursos').insert({ membresia_id: fila.id, course_id: c.id })
      if (error && error.code !== '23505') throw error
      setIncluidos(x => new Set(x).add(c.id))
      c.enMembresias = (c.enMembresias ?? 0) + 1
    }
    cerrar()
  })

  const campo = (etiqueta: string, ayuda: string | null, input: React.ReactNode, error?: string | false) => (
    <label className="em-campo"><span className="em-et">{etiqueta}</span>{input}{error ? <span className="em-err">{error}</span> : ayuda ? <span className="em-ay">{ayuda}</span> : null}</label>
  )

  return (
    <div className="em">
      <style>{CSS}</style>
      <header className="em-top">
        <button type="button" className="em-i" aria-label="Volver a tus membresías" onClick={onSalir}><ArrowLeft size={20}/></button>
        <div className="em-tt">
          <b>{f.nombre.trim() || 'Membresía sin nombre'}</b>
          <span className={`em-badge ${fila.estado}`}>{publicada ? 'Publicada' : 'Borrador'}</span>
        </div>
        <button type="button" className="em-i" aria-label="Vista previa de la página de ventas" title="Vista previa" onClick={abrirPrevia}><Eye size={20}/></button>
        <button type="button" className="em-i" aria-label="Más opciones" onClick={() => setHoja('mas')}><MoreHorizontal size={20}/></button>
        {!publicada && <button type="button" className="em-pub" onClick={publicar} disabled={!!trabajando || soloLectura}>{trabajando === 'publicar' ? 'Publicando…' : 'Publicar'}</button>}
      </header>
      {soloLectura && <div className="em-aviso">Tu plan es Básico: podés mirar tu membresía, pero para cambiarla o publicarla necesitás Premium. <Link href="/suscripcion">Ver Premium</Link></div>}

      <div role="tablist" aria-label="Partes de la membresía" className="em-tabs">
        {([['incluye', 'Qué incluye'], ['venta', 'Página de ventas'], ['comunidad', 'Comunidad'], ['miembras', 'Miembras'], ['novedades', 'Novedades'], ['ingresos', 'Ingresos']] as [Pestana, string][]).map(([k, t]) => (
          <button key={k} role="tab" aria-selected={pestana === k} onClick={() => setPestana(k)}>{t}{faltaEn(k) > 0 && !publicada && <i className="em-punto" aria-label={`falta completar ${faltaEn(k)}`}/>}</button>
        ))}
      </div>
      {!publicada && <div className={`em-avance${pendientes.length ? '' : ' listo'}`} role="status">
        {pendientes.length ? <><span>{pendientes.length === 1 ? 'Falta 1 cosa para publicar' : `Faltan ${pendientes.length} cosas para publicar`}</span><button type="button" onClick={() => completar(pendientes[0])}>Completar</button></> : <span>Lista para publicar</span>}
      </div>}

      {pestana === 'miembras' ? <PestanaMiembras membresiaId={fila.id} soloLectura={soloLectura}/>
      : pestana === 'novedades' ? <PestanaNovedades membresiaId={fila.id} soloLectura={soloLectura}/>
      : pestana === 'ingresos' ? <PestanaIngresos membresiaId={fila.id} moneda={moneda}/>
      : pestana === 'venta' ? <PestanaVenta v={f.venta} poner={ponerVenta} soloLectura={soloLectura} mensual={mensual} anual={anual} moneda={moneda} destacada={fila.destacada} onDestacar={destacar}/>
      : pestana === 'incluye' ? <div className="em-col">
        <section className="em-caja">
          {campo('Nombre', `${[...f.nombre].length}/${MAX_NOMBRE_MEMBRESIA}`, <input className="em-in" value={f.nombre} maxLength={MAX_NOMBRE_MEMBRESIA} readOnly={soloLectura} placeholder="Ej.: Círculo de Luna" onChange={e => poner({ nombre: e.target.value })}/>)}
          <p className="em-nota" style={{ margin: 0 }}>El texto que presenta la membresía se escribe en la pestaña «Página de ventas».</p>
        </section>

        <section className="em-caja">
          <h2>Precio</h2>
          <div className="em-fila2">
            {campo(`Por mes (${moneda})`, mensual > 0 ? `${formatoPrecio(mensual, moneda)} cada mes` : null, <input className="em-in" inputMode="decimal" value={f.precio_mensual} readOnly={soloLectura} placeholder="Ej.: 12000" onChange={e => poner({ precio_mensual: e.target.value })}/>, !!f.precio_mensual.trim() && !mensual && 'Ese precio no se entiende.')}
            {campo(`Por año (${moneda}, opcional)`, ahorro > 0 ? `Ahorran ${ahorro}% pagando por año` : 'Vacío = solo pago mensual', <input className="em-in" inputMode="decimal" value={f.precio_anual} readOnly={soloLectura} placeholder={mensual ? `Menos de ${formatoPrecio(mensual * 12, moneda)}` : 'Ej.: 120000'} onChange={e => poner({ precio_anual: e.target.value })}/>, anualMal && `Tiene que ser menor que 12 meses (${formatoPrecio(mensual * 12, moneda)}).`)}
          </div>
          <div className="em-fila2">
            {campo('Por mes en dólares (opcional)', leerPrecio(f.precio_usd_mensual) ? `USD ${leerPrecio(f.precio_usd_mensual)} cada mes` : 'Para quien te paga en dólares', <input className="em-in" inputMode="decimal" value={f.precio_usd_mensual} readOnly={soloLectura} placeholder="Ej.: 15" onChange={e => poner({ precio_usd_mensual: e.target.value })}/>, !!f.precio_usd_mensual.trim() && !leerPrecio(f.precio_usd_mensual) && 'Ese precio no se entiende.')}
            {anual > 0 && campo('Por año en dólares (opcional)', leerPrecio(f.precio_usd_anual) ? `USD ${leerPrecio(f.precio_usd_anual)} cada año` : 'Vacío = el anual solo en tu moneda', <input className="em-in" inputMode="decimal" value={f.precio_usd_anual} readOnly={soloLectura} placeholder="Ej.: 150" onChange={e => poner({ precio_usd_anual: e.target.value })}/>, !!f.precio_usd_anual.trim() && !leerPrecio(f.precio_usd_anual) && 'Ese precio no se entiende.')}
          </div>
          <p className="em-nota">Se cobra con lo que tengas en Ajustes → Página de reservas → Cobros, igual que tus cursos: Mercado Pago (se renueva solo), transferencia o dólares (los confirmás vos en Miembras). Si cambiás el precio y ya tenés miembras, te preguntamos si lo pagan ellas también o solo las nuevas. Sin días de prueba gratis. Luma no cobra comisión.</p>
        </section>

        <section className="em-caja">
          <h2>Cursos incluidos <small>{incluidos.size}</small></h2>
          <p className="em-nota" style={{ marginTop: -4 }}>Las clases nuevas de un curso incluido se ven solas. Los cursos nuevos no entran solos: los sumás vos.</p>
          {elegibles.length === 0 ? <div className="em-vacio"><BookOpen size={26}/>Todavía no tenés cursos. Creá uno en la pestaña Cursos y después sumalo acá.</div>
            : <div className="em-cursos">{elegibles.map(c => {
                const on = incluidos.has(c.id), apagado = c.estado !== 'publicado'
                return (
                  <button type="button" key={c.id} className={`em-curso${on ? ' on' : ''}${apagado ? ' off' : ''}`} role="switch" aria-checked={on} disabled={soloLectura} onClick={() => tocarCurso(c)}>
                    {c.imagen_url ? <img src={c.imagen_url} alt=""/> : <i><BookOpen size={18}/></i>}
                    <span><b>{c.titulo || 'Curso sin título'}</b><small>{apagado ? (c.estado === 'archivado' ? 'Archivado' : 'En borrador: publicalo para sumarlo') : (on ? 'Incluido' : 'No incluido') + (c.visibilidad === 'membresia' ? ' · solo para membresía' : '')}</small></span>
                    <em className="em-sw"/>
                  </button>
                )
              })}</div>}
        </section>

        <section className="em-caja">
          <button type="button" className="em-curso" role="switch" aria-checked={f.incluye_escritos} disabled={soloLectura} onClick={() => poner({ incluye_escritos: !f.incluye_escritos })} style={{ border: 'none', padding: 0 }}>
            <span><b>Incluir mis artículos</b><small>Podés marcar artículos del blog como «solo para miembras». Los demás siguen siendo para todo el mundo.</small></span>
            <em className="em-sw"/>
          </button>
        </section>
      </div> : <div className="em-col">
        <section className="em-caja">
          <p className="em-nota" style={{ marginTop: 0 }}>Solo lo ven las miembras al día, en su cuenta. Nada de esto aparece en tu página pública.</p>
          {campo('Grupo de WhatsApp (opcional)', 'El link de invitación del grupo: chat.whatsapp.com/…', <div className="em-ico"><MessageCircle size={17}/><input className="em-in" inputMode="url" autoCapitalize="none" value={f.whatsapp_grupo} readOnly={soloLectura} placeholder="chat.whatsapp.com/…" onChange={e => poner({ whatsapp_grupo: e.target.value })}/></div>, waMal && 'Tiene que ser un link de grupo (chat.whatsapp.com/…).')}
          {campo('Mail de contacto (opcional)', 'Para que te escriban por dudas de la membresía.', <div className="em-ico"><Mail size={17}/><input className="em-in" type="email" inputMode="email" autoCapitalize="none" value={f.mail_contacto} readOnly={soloLectura} placeholder="tu@mail.com" onChange={e => poner({ mail_contacto: e.target.value })}/></div>, mailMal && 'Ese mail no parece completo.')}
          <p className="em-nota">Quien deja la membresía pierde el acceso al botón, pero si ya copió el link del grupo no se puede evitar que lo tenga.</p>
        </section>
      </div>}

      {!soloLectura && <div className={`em-guardar${sucio ? ' ver' : ''}`} aria-hidden={!sucio}>
        <span>Tenés cambios sin guardar</span>
        <button type="button" tabIndex={sucio ? 0 : -1} disabled={!!trabajando || anualMal} onClick={() => conCandado('guardar', async () => { if (await guardar()) toast('Guardado.') })}>{trabajando === 'guardar' ? 'Guardando…' : 'Guardar cambios'}</button>
      </div>}

      {(hoja === 'sumar' || hoja === 'sacar') && cursoHoja && <HojaInferior titulo={hoja === 'sumar' ? 'Sumar curso a la membresía' : 'Sacar curso de la membresía'} onCerrar={() => setHoja(null)}
        pie={cerrar => <><button type="button" className="em-b lleno" disabled={!!trabajando} onClick={() => confirmarCurso(cerrar)}>{trabajando === 'curso' ? 'Guardando…' : hoja === 'sumar' ? 'Sí, sumarlo' : 'Sí, sacarlo'}</button><button type="button" className="em-b" onClick={cerrar}>Cancelar</button></>}>
        <p className="em-hp"><b>{cursoHoja.titulo}</b></p>
        <p className="em-hp">{hoja === 'sumar'
          ? 'Todas las miembras, las de ahora y las que se unan, van a poder entrar a este curso completo mientras estén al día. Si después lo sacás, dejan de verlo.'
          : 'Las miembras dejan de ver este curso. Quien lo compró aparte lo conserva: solo se quita el acceso que venía de la membresía.'}</p>
        {hoja === 'sacar' && avisoHuerfano(cursoHoja.visibilidad, cursoHoja.enMembresias ?? 1) && <p className="em-hp" role="note" style={{ background: '#F7ECD3', color: '#5A4416', borderRadius: 12, padding: '10px 12px' }}>{avisoHuerfano(cursoHoja.visibilidad, cursoHoja.enMembresias ?? 1)}</p>}
      </HojaInferior>}
      {pregunta && <HojaInferior titulo={`${pregunta.ahora > pregunta.antes ? 'Subiste' : 'Bajaste'} el precio ${pregunta.plan}: ${formatoPrecio(pregunta.antes, moneda)} → ${formatoPrecio(pregunta.ahora, moneda)}`} onCerrar={() => setPreguntas(p => p.slice(1))}>{cerrar => <>
        <p className="em-hp">Tenés {pregunta.miembras} miembra{pregunta.miembras !== 1 ? 's' : ''} con el plan {pregunta.plan}. ¿Qué precio pagan ellas? Las que se unan desde ahora pagan el precio nuevo igual.</p>
        <button type="button" className="em-op" disabled={aplicando} onClick={() => resolverPrecio(false, cerrar)}><span><b>Mantienen su precio de {formatoPrecio(pregunta.antes, moneda)}</b><small>Recomendado: es lo que menos reclamos genera.</small></span></button>
        <button type="button" className="em-op" disabled={aplicando} onClick={() => resolverPrecio(true, cerrar)}><span><b>{aplicando ? 'Aplicando…' : `Pasan a pagar ${formatoPrecio(pregunta.ahora, moneda)}`}</b><small>Desde su próxima cuota, nunca la de este período. Les dejamos un aviso en su cuenta.</small></span></button>
      </>}</HojaInferior>}
      {hoja === 'falta' && <HojaInferior titulo="Antes de publicar" onCerrar={() => setHoja(null)} pie={cerrar => <button type="button" className="em-b lleno" onClick={cerrar}>Entendido</button>}>
        <ul className="em-falta">{falta.map(x => <li key={x.texto}><span>{x.texto}</span><button type="button" onClick={() => completar(x)}>Completar</button></li>)}</ul>
      </HojaInferior>}
      {hoja === 'mas' && <HojaInferior titulo="Opciones de la membresía" onCerrar={() => setHoja(null)}>{cerrar => <>
        <button type="button" className="em-op" onClick={() => { cerrar(); abrirPrevia() }}><span><b>Vista previa</b><small>Cómo se ve la página de ventas, con lo que tenés escrito.</small></span><Eye size={18}/></button>
        {urlPublica && <a className="em-op" href={urlPublica} target="_blank" rel="noopener noreferrer" onClick={cerrar}><span><b>Ver la página publicada</b><small>Se abre en otra pestaña.</small></span><ExternalLink size={18}/></a>}
        {urlPublica && <button type="button" className="em-op" onClick={() => { navigator.clipboard?.writeText(urlPublica).then(() => toast('Link copiado.'), () => toast(urlPublica, 'info')); cerrar() }}><span><b>Copiar link</b><small>Para compartirla donde quieras.</small></span><Link2 size={18}/></button>}
        {publicada && <button type="button" className="em-op" disabled={!!trabajando} onClick={() => despublicar(cerrar)}><span><b>Despublicar</b><small>Deja de estar a la venta. Lo que cargaste queda guardado.</small></span></button>}
        <button type="button" className="em-op peligro" disabled={!!trabajando || soloLectura} onClick={() => { if (publicada) { toast('Despublicala primero.', 'info'); return } setHoja('borrar') }}><span><b>Borrar membresía</b><small>{publicada ? 'Primero despublicala.' : 'Se borra para siempre.'}</small></span><Trash2 size={18}/></button>
      </>}</HojaInferior>}
      {hoja === 'borrar' && <HojaInferior titulo="¿Borrar esta membresía?" onCerrar={() => setHoja(null)} pie={cerrar => <><button type="button" className="em-b peligro" disabled={!!trabajando} onClick={borrar}>Sí, borrar para siempre</button><button type="button" className="em-b" onClick={cerrar}>Cancelar</button></>}>
        <p className="em-hp">«{f.nombre.trim() || 'Sin nombre'}» se borra para siempre. Tus cursos no se tocan.</p>
      </HojaInferior>}
      {previa && <VistaPreviaMembresia m={previa} perfil={perfil} onCerrar={cerrarPrevia}/>}
      {hoja === 'conflicto' && <HojaInferior titulo="Se cambió en otro dispositivo" onCerrar={() => setHoja(null)} pie={cerrar => <><button type="button" className="em-b lleno" onClick={() => { cerrar(); traerUltima() }}>Traer lo último guardado</button><button type="button" className="em-b" onClick={cerrar}>Seguir acá</button></>}>
        <p className="em-hp">Esta membresía se guardó desde otra pestaña o dispositivo. Para no pisar esos cambios, no guardamos los tuyos. Si traés lo último, lo que escribiste acá se pierde.</p>
      </HojaInferior>}
    </div>
  )
}

const CSS = `
.em-punto{display:inline-block;width:7px;height:7px;border-radius:50%;background:#D97706;margin-left:6px;vertical-align:middle}
.em-avance{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 8px 8px 14px;margin:-4px 0 14px;border-radius:14px;background:#FFF7ED;color:#9A3412;font-size:13px;font-weight:700}
.em-avance.listo{background:#ECFDF5;color:#166534;padding:12px 14px}
.em-avance button,.em-falta button{flex-shrink:0;min-height:36px;padding:0 14px;border:none;border-radius:10px;background:rgba(255,255,255,.85);color:inherit;font:800 12.5px inherit;font-family:inherit;cursor:pointer}
.em-falta li{display:flex;align-items:center;justify-content:space-between;gap:10px}
.em-falta button{background:var(--bg-input);color:var(--text-primary)}
.em{max-width:760px;margin:0 auto;padding:0 16px 140px;color:var(--text-primary)}
.em-top{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:6px;padding:10px 0;background:var(--bg-app,var(--bg-primary,#F4F1EC))}
.em-i{width:44px;height:44px;flex-shrink:0;border:none;border-radius:50%;background:none;color:inherit;display:flex;align-items:center;justify-content:center;cursor:pointer}
.em-i:hover{background:var(--bg-input)}
.em-tt{flex:1;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:3px;line-height:1.2}
.em-tt b{max-width:100%}
.em-tt b{font:800 17px Manrope,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.em-badge{flex-shrink:0;font-size:9.5px;font-weight:800;letter-spacing:1px;text-transform:uppercase;padding:2px 8px;border-radius:20px;background:#FEF9C3;color:#92400E}
.em-badge.publicada{background:#DCFCE7;color:#166534}
.em-pub{flex-shrink:0;min-height:44px;padding:0 20px;border:none;border-radius:14px;background:linear-gradient(135deg,var(--accent),var(--accent-strong));color:#fff;font:800 13.5px inherit;font-family:inherit;cursor:pointer}
.em-pub:disabled{opacity:.6;cursor:default}
.em-aviso{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px 14px;border-radius:14px;font-size:13px;line-height:1.5;margin-bottom:12px}
.em-aviso{background:#FFFBEB;border:.5px solid #FDE68A;color:#92400E}.em-aviso a{color:inherit;font-weight:800}
.em-tabs{display:flex;gap:4px;padding:4px;border-radius:99px;background:var(--bg-input);border:.5px solid var(--border-light);margin:4px 0 14px;overflow-x:auto;scrollbar-width:none}
.em-tabs button{flex:1 0 auto;min-height:40px;padding:0 16px;border:none;border-radius:99px;background:none;color:var(--text-muted);font:700 13px inherit;font-family:inherit;cursor:pointer;white-space:nowrap}
.em-tabs button[aria-selected=true]{background:var(--bg-card);color:var(--text-primary);box-shadow:0 2px 8px var(--shadow)}
.em-col{display:flex;flex-direction:column;gap:12px}
.em-caja{background:var(--bg-card);border:.5px solid var(--border-light);border-radius:20px;padding:16px;display:flex;flex-direction:column;gap:14px}
.em-caja h2{margin:0;font:800 15px Manrope,sans-serif;display:flex;align-items:center;gap:8px}
.em-caja h2 small{font-size:11px;padding:2px 8px;border-radius:20px;background:var(--accent-light);color:var(--accent)}
.em-campo{display:flex;flex-direction:column;gap:6px;min-width:0}
.em-et{font-size:12px;font-weight:700;color:var(--text-secondary,var(--text-muted))}
.em-in{width:100%;box-sizing:border-box;min-height:46px;padding:11px 13px;border-radius:12px;border:.5px solid var(--border);background:var(--bg-input);color:var(--text-primary);font:500 16px inherit;font-family:inherit}
.em-in:focus{outline:2px solid var(--accent);outline-offset:0;border-color:transparent}
.em-ta{resize:vertical;min-height:96px;line-height:1.5}
.em-ay{font-size:11.5px;color:var(--text-muted);overflow-wrap:anywhere}
.em-err{font-size:11.5px;font-weight:700;color:#B42318}
.em-fila2{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}
.em-nota{margin:0;font-size:12px;line-height:1.5;color:var(--text-muted)}
.em-ico{position:relative}.em-ico svg{position:absolute;left:13px;top:50%;transform:translateY(-50%);color:var(--text-muted)}.em-ico .em-in{padding-left:38px}
.em-vacio{display:flex;flex-direction:column;align-items:center;gap:8px;padding:22px;text-align:center;font-size:13px;color:var(--text-muted)}
.em-cursos{display:flex;flex-direction:column;gap:8px}
.em-curso{display:flex;align-items:center;gap:12px;width:100%;min-height:58px;padding:8px 12px 8px 8px;border-radius:16px;border:.5px solid var(--border-light);background:none;color:inherit;text-align:left;font-family:inherit;cursor:pointer;transition:background .15s}
.em-curso.on{background:var(--accent-light);border-color:transparent}
.em-curso.off{opacity:.6}
.em-curso img,.em-curso i{width:44px;height:44px;border-radius:12px;object-fit:cover;flex-shrink:0;background:var(--bg-input);display:flex;align-items:center;justify-content:center;color:var(--accent)}
.em-curso>span{flex:1;min-width:0}.em-curso b{display:block;font-size:14px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.em-curso small{display:block;font-size:12px;line-height:1.45;color:var(--text-muted)}
.em-sw{position:relative;width:44px;height:26px;border-radius:99px;background:var(--border);flex-shrink:0;transition:background .2s}
.em-sw::after{content:'';position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.2);transition:transform .22s cubic-bezier(.3,1.4,.5,1)}
[aria-checked=true]>.em-sw{background:var(--accent)}[aria-checked=true]>.em-sw::after{transform:translateX(18px)}
.em-guardar{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));z-index:40;display:flex;align-items:center;gap:12px;padding:8px 8px 8px 18px;border-radius:99px;background:#27344A;color:#F0E6D8;box-shadow:0 14px 34px rgba(20,14,26,.3);font-size:13px;font-weight:700;transform:translate(-50%,140%);opacity:0;pointer-events:none;transition:transform .3s cubic-bezier(.3,1.3,.5,1),opacity .2s;max-width:calc(100vw - 24px);box-sizing:border-box}
.em-guardar.ver{transform:translate(-50%,0);opacity:1;pointer-events:auto}
.em-guardar button{min-height:44px;padding:0 18px;border:none;border-radius:99px;background:#F0E6D8;color:#27344A;font:800 13.5px inherit;font-family:inherit;cursor:pointer;white-space:nowrap}
.em-guardar button:disabled{opacity:.6}
/* celu: la barra de navegación flotante llega a ~82 px del borde; el botón queda ~24 px arriba de ella */
@media(max-width:767px){.em-guardar{bottom:calc(106px + env(safe-area-inset-bottom))}.em-guardar span{display:none}.em-guardar{padding:6px}}
.em-b{min-height:48px;padding:0 20px;border-radius:14px;border:1px solid var(--al-borde,#E4DCCF);background:none;color:inherit;font:800 14px inherit;font-family:inherit;cursor:pointer;flex:1 1 140px}
.em-b.lleno{background:#27344A;color:#F0E6D8;border:none}.em-b.peligro{background:#A24B47;color:#fff;border:none}
.em-b:disabled{opacity:.6}
.em-hp{margin:0;font-size:14px;line-height:1.55}
.em-falta{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px;font-size:14px;line-height:1.5}
.em-op{display:flex;align-items:center;gap:12px;width:100%;min-height:58px;flex-shrink:0;padding:10px 14px;border:1px solid var(--al-borde,#E4DCCF);border-radius:18px;background:none;color:inherit;text-decoration:none;box-sizing:border-box;text-align:left;font-family:inherit;cursor:pointer}
.em-op span{flex:1}.em-op b{display:block;font-size:15px;font-weight:800}.em-op small{display:block;font-size:12.5px;line-height:1.4;opacity:.75}
.em-op.peligro{color:#A24B47}.em-op:disabled{opacity:.55}
@media(prefers-reduced-motion:reduce){.em-guardar,.em-sw,.em-sw::after,.em-curso{transition:none}}
`
