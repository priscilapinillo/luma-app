'use client'
// Editor de un artículo del blog (idea 9, Premium). Usa el mismo guardado que el Documento del Altar.
// QUÉ HACE, PASO A PASO: 1) portada, título, resumen y texto, en una sola hoja; 2) barra corta: Título, Subtítulo, negrita,
// cursiva, link, listas, cita y deshacer; 3) guarda el borrador solo; 4) vista previa de celular en vivo (al costado en la
// compu, en una hoja desde abajo en el celular); 5) Publicar guarda lo pendiente y le pide al servidor que limpie y publique
// una copia; 6) editar después NO cambia lo publicado hasta tocar «Publicar cambios»; 7) en «…»: ocultar de Google,
// despublicar y papelera.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
// 1 doble o cien toques en Publicar, despublicar o papelera → un solo candado.  2 publica con cambios sin guardar → guarda
// antes; si no pudo, no publica.  3 sin internet → sigue escribiendo y se guarda al volver; publicar avisa.  4 sesión vencida →
// lo dice el servidor, lo escrito queda.  5 sin título o sin texto → lleva el cursor a lo que falta.  6 otro dispositivo guardó
// → pregunta con cuál quedarse.  7 pega desde Word, Docs o una web → entra limpio, sin estilos, fotos ni código.  8 arrastra una
// foto al texto → se explica que va en la portada.  9 texto enorme → aviso y no se pierde lo anterior.  10 título con Enter →
// pasa al resumen.  11 link sin texto marcado o raro → se explica.  12 portada que falla → queda la de antes; la anterior se
// borra recién cuando el cambio quedó guardado y si no es la publicada.  13 cierra la pestaña a mitad → avisa y guarda.
// 14 botones que sacan el cursor → no lo sacan, y la selección se recuerda.  15 pestaña dormida → la vista previa sigue al volver.
// 16 celular chico → la barra se desliza, todo mide 44 px.  17 tema oscuro → la hoja es clara y legible; la vista previa usa su
// plantilla.  18 página apagada o sin dirección → se publica y se avisa que nadie la ve todavía.  19 teclado y lector de
// pantalla → botones con nombre y estado, Ctrl+S guarda.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertCircle, ArrowLeft, Bold, Check, CloudOff, ExternalLink, Eye, ImagePlus, Italic, Link2, List, ListOrdered, Loader2, MoreHorizontal, Quote, Redo2, Trash2, Undo2 } from 'lucide-react'
import HojaInferior from '@/components/HojaInferior'
import CompartirLink from '@/components/CompartirLink'
import CompartirHistoria from '@/components/publica/CompartirHistoria'
import { toast } from '@/components/ToastProvider'
import { EstilosAltar } from '@/components/altar/NavAltar'
import { useGuardado } from '@/components/altar/useGuardado'
import ArticuloVista from '@/components/publica/ArticuloVista'
import { borrarImagenesPerfil, subirImagenPerfil } from '@/lib/imagenesPerfil'
import { createClient } from '@/lib/supabase'
import { temaPagina } from '@/lib/plantillas'
import { MAX_HTML_ARTICULO, MAX_RESUMEN, MAX_TITULO, datosArticulo, faltaParaPublicar, limpiarArticulo, linkSeguro, mensajeArticulo, minutosLectura, palabrasDe, resumenAuto, textoDe, type ArticuloFila, type DatosArticulo } from '@/lib/articulo'

export type AutoraEditor = { nombre_profesional?: string | null; avatar_url?: string | null; slug?: string | null; template?: string | null; template_modo?: string | null; pagina_activa?: boolean | null }
type Hoja = null | 'vista' | 'mas' | 'listo' | 'link'
const VACIO = '<p><br></p>'
const sinCursor = (e: React.SyntheticEvent) => e.preventDefault() // así el botón no le saca el cursor al texto

export default function EditorArticulo({ fila, autora, onSalir, local }: { fila: ArticuloFila; autora: AutoraEditor; onSalir: () => void; local?: boolean }) {
  const g = useGuardado(fila, { tabla: 'articulos', mensaje: mensajeArticulo, local })
  const { cambiar, setAviso, guardar } = g
  const [inicial] = useState(() => datosArticulo(fila.datos))
  const actual = useRef<DatosArticulo>(inicial)
  const [d, setD] = useState<DatosArticulo>(inicial)
  const ed = useRef<HTMLDivElement>(null), tit = useRef<HTMLTextAreaElement>(null), res = useRef<HTMLTextAreaElement>(null), campoFoto = useRef<HTMLInputElement>(null)
  const rango = useRef<Range | null>(null), timer = useRef<ReturnType<typeof setTimeout> | null>(null), candado = useRef(false)
  // las palabras marcadas al abrir la hoja del link: al cerrarla, el foco vuelve al texto y el navegador mueve el cursor al principio
  const rangoLink = useRef<Range | null>(null)
  const estadoRef = useRef(g.estado)
  useEffect(() => { estadoRef.current = g.estado }, [g.estado])
  useEffect(() => {
    if (local) return
    let vivo = true
    ;(async () => {
      const sb = createClient()
      const { data: { user } } = await sb.auth.getUser()
      if (!user) return
      const { data, error } = await sb.from('membresias').select('id').eq('user_id', user.id).eq('incluye_escritos', true).limit(1)
      if (vivo && !error) setHayMembresia(!!data?.length)
    })().catch(() => {})
    return () => { vivo = false }
  }, [local])
  const [activo, setActivo] = useState({ b: false, i: false, ul: false, ol: false, a: false, bloque: 'p' })
  const [hoja, setHoja] = useState<Hoja>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [trabajando, setTrabajando] = useState<'' | 'publicar' | 'otro'>('')
  const [url, setUrl] = useState('')
  const [pub, setPub] = useState({ estado: fila.estado, slug: fila.slug, fecha: fila.publicado_en, portada: (fila as { pub_portada?: string | null }).pub_portada || '', oculto: fila.oculto_google, miembras: (fila as { acceso?: string }).acceso === 'membresia' })
  // ¿tiene una membresía que incluya artículos? (sin eso, "solo para miembras" no tendría quién lo lea). null = no se sabe todavía
  const [hayMembresia, setHayMembresia] = useState<boolean | null>(local ? true : null)
  const [falta, setFalta] = useState<'' | 'titulo' | 'texto'>('')
  const [sinPublicar, setSinPublicar] = useState(fila.estado === 'publicado' && fila.version !== fila.pub_version)

  const poner = useCallback((c: Partial<DatosArticulo>) => {
    actual.current = { ...actual.current, ...c }
    estadoRef.current = 'pendiente' // al instante: Publicar no puede creer que ya estaba guardado
    setD(actual.current); setSinPublicar(true); setFalta('')
    cambiar(actual.current)
  }, [cambiar])

  // ── texto: sale limpio de la hoja, con una pausa corta para no trabajar en cada letra
  const emitir = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
    if (!ed.current) return
    const crudo = ed.current.innerHTML
    if (crudo.length > MAX_HTML_ARTICULO) { setAviso({ texto: 'Este artículo llegó al tamaño máximo. Lo último no se guarda: seguí en otro artículo.', tipo: 'grande' }); return }
    const html = limpiarArticulo(crudo, { vacios: true })
    if (html !== actual.current.html && !(html === VACIO && !actual.current.html)) poner({ html })
  }, [poner, setAviso])
  // El aviso "Empezá a escribir…" se apaga en el mismo toque (no espera los 350 ms del guardado): data-lleno
  // lo pone el DOM y React no lo pisa. Si se borra todo, vuelve a aparecer.
  const alEscribir = useCallback(() => {
    if (ed.current) ed.current.dataset.lleno = ed.current.textContent?.trim() ? '1' : '0'
    if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(emitir, 350)
  }, [emitir])
  useEffect(() => {
    if (ed.current) { ed.current.innerHTML = limpiarArticulo(inicial.html, { vacios: true }) || VACIO; delete ed.current.dataset.lleno }
    try { document.execCommand('defaultParagraphSeparator', false, 'p') } catch {}
  }, [inicial])
  useEffect(() => () => { if (timer.current) emitir() }, [emitir])
  // el alto del título y del resumen acompaña lo escrito (y el giro de la pantalla)
  useEffect(() => {
    const ajustar = () => { for (const t of [tit.current, res.current]) if (t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px` } }
    ajustar()
    window.addEventListener('resize', ajustar)
    document.fonts?.ready.then(ajustar, () => {})
    return () => window.removeEventListener('resize', ajustar)
  }, [d.titulo, d.resumen])

  // ── dónde está el cursor: pinta los botones y se recuerda para volver
  useEffect(() => {
    const ver = () => {
      const sel = document.getSelection()
      if (!ed.current || !sel?.rangeCount || !ed.current.contains(sel.getRangeAt(0).commonAncestorContainer)) return
      rango.current = sel.getRangeAt(0).cloneRange()
      const nodo = sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement
      try {
        setActivo({ b: document.queryCommandState('bold'), i: document.queryCommandState('italic'), ul: document.queryCommandState('insertUnorderedList'), ol: document.queryCommandState('insertOrderedList'),
          a: !!nodo?.closest('a'), bloque: nodo?.closest('h2,h3,blockquote')?.tagName.toLowerCase() || 'p' })
      } catch {}
    }
    document.addEventListener('selectionchange', ver)
    return () => document.removeEventListener('selectionchange', ver)
  }, [])
  const volver = () => {
    const e = ed.current, sel = document.getSelection()
    if (!e || !sel) return
    e.focus({ preventScroll: true })
    if (rango.current && e.contains(rango.current.commonAncestorContainer)) { sel.removeAllRanges(); sel.addRange(rango.current) }
    else { const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); sel.removeAllRanges(); sel.addRange(r) }
  }
  const comando = (c: string, v?: string) => { if (g.soloLectura) return; volver(); try { document.execCommand(c, false, v) } catch {} if (/List$/.test(c)) arreglarListas(); alEscribir() }
  // el navegador a veces deja la lista adentro de un párrafo (<p><ul>…): se saca afuera, sin perder el cursor
  const arreglarListas = () => { ed.current?.querySelectorAll('p > ul, p > ol').forEach(l => { const p = l.parentElement!; if (p.textContent?.trim() === l.textContent?.trim()) p.replaceWith(l) }) }
  const bloque = (b: 'h2' | 'h3' | 'blockquote') => {
    if (activo.ul) comando('insertUnorderedList')
    if (activo.ol) comando('insertOrderedList')
    comando('formatBlock', activo.bloque === b ? '<p>' : `<${b}>`)
  }
  const pegar = (e: React.ClipboardEvent) => {
    e.preventDefault()
    const html = e.clipboardData.getData('text/html'), plano = e.clipboardData.getData('text/plain')
    const escapado = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    // el navegador primero arma el HTML aparte (sin ejecutarlo ni bajar fotos) y recién después se limpia
    const limpio = limpiarArticulo(html ? new DOMParser().parseFromString(html, 'text/html').body.innerHTML : plano.split(/\r?\n/).map(l => `<p>${escapado(l)}</p>`).join(''))
    if (!limpio) { if (e.clipboardData.files.length) toast('La foto va en la portada. El artículo es solo texto.', 'info'); return }
    if (limpio.length + actual.current.html.length > MAX_HTML_ARTICULO) { toast('Es demasiado texto para un solo artículo. Pegalo en partes.', 'error'); return }
    const uno = /^<p>((?:(?!<\/p>).)*)<\/p>$/.exec(limpio)
    comando('insertHTML', uno ? uno[1] : limpio)
  }
  const tecla = (e: React.KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return
    if (e.key.toLowerCase() === 's') { e.preventDefault(); emitir(); guardar().then(() => { if (estadoRef.current !== 'error' && estadoRef.current !== 'sinred') toast('Guardado.') }) }
    if (e.key.toLowerCase() === 'u') e.preventDefault() // sin subrayado: se confunde con un link
  }

  // ── link
  const nodoLink = () => { const n = rango.current?.startContainer; return (n instanceof Element ? n : n?.parentElement)?.closest('a') || null }
  function abrirLink() {
    const a = nodoLink()
    if (!a && (!rango.current || rango.current.collapsed)) { toast('Primero marcá las palabras que van a llevar el link.', 'info'); return }
    rangoLink.current = rango.current?.cloneRange() || null
    setUrl(a?.getAttribute('href') || ''); setHoja('link')
  }
  function aplicarLink(cerrar: () => void, sacar = false) {
    const u = sacar ? '' : linkSeguro(url)
    if (!u && !sacar) { toast('Ese link no parece completo. Por ejemplo: instagram.com/tu-nombre', 'error'); return }
    const a = nodoLink()
    const elegido = (() => { if (a) { const r = document.createRange(); r.selectNodeContents(a); return r } return rangoLink.current })()
    cerrar()
    setTimeout(() => { rango.current = elegido; comando(sacar ? 'unlink' : 'createLink', u || undefined); emitir() }, 280) // cuando la hoja ya bajó y devolvió el foco
  }

  // ── portada
  async function elegirFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f || subiendo) return
    setSubiendo(true)
    try { await ponerPortada(local ? URL.createObjectURL(f) : await subirImagenPerfil(f, 'articulo')) }
    catch (err) { toast(err instanceof Error ? err.message : 'No se pudo subir la portada.', 'error') }
    finally { setSubiendo(false) }
  }
  async function ponerPortada(nueva: string) {
    const vieja = actual.current.portada, v = g.version.current
    poner({ portada: nueva })
    await guardar()
    if (vieja && vieja !== pub.portada && g.version.current > v && !local) borrarImagenesPerfil([vieja], fila.user_id)
  }

  // ── publicar, despublicar, Google y papelera: un solo candado
  async function conCandado(que: 'publicar' | 'otro', fn: () => Promise<void>) {
    if (candado.current) return
    candado.current = true; setTrabajando(que)
    try { await fn() } catch { toast('No se pudo. Revisá tu conexión y probá de nuevo.', 'error') } finally { candado.current = false; setTrabajando('') }
  }
  async function guardado(): Promise<boolean> {
    emitir()
    await guardar()
    // si justo había un guardado en camino, se espera a que termine el último
    for (let i = 0; i < 24; i++) {
      if (estadoRef.current === 'guardado') return true
      if (estadoRef.current === 'error' || estadoRef.current === 'sinred') return false
      await new Promise(ok => setTimeout(ok, 250))
    }
    return false
  }
  async function pedir(accion: 'publicar' | 'despublicar' | 'acceso', valor?: 'libre' | 'membresia'): Promise<{ ok: boolean; error?: string; slug?: string; publicado_en?: string }> {
    if (local) return { ok: true, slug: pub.slug || 'ejemplo', publicado_en: pub.fecha || new Date().toISOString() }
    const { data: { session } } = await createClient().auth.getSession()
    const r = await fetch('/api/articulos', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ accion, id: fila.id, version: g.version.current, ...(valor ? { valor } : {}) }) })
    return await r.json()
  }
  const publicar = () => conCandado('publicar', async () => {
    emitir()
    const f = faltaParaPublicar(actual.current)
    if (f) { setFalta(f); toast(f === 'titulo' ? 'Falta el título.' : 'Todavía no escribiste el texto.', 'info'); (f === 'titulo' ? tit.current : ed.current)?.focus(); return }
    if (!await guardado()) { toast('Todavía no pudimos guardar tus cambios, así que no publicamos. Revisá tu conexión y probá de nuevo.', 'error'); return }
    const enviado = actual.current
    const r = await pedir('publicar')
    if (!r.ok) { toast(r.error || 'No se pudo publicar. Probá de nuevo.', 'error'); return }
    setPub(p => ({ ...p, estado: 'publicado', slug: r.slug || p.slug, fecha: r.publicado_en || p.fecha, portada: enviado.portada }))
    setSinPublicar(actual.current !== enviado) // si siguió escribiendo mientras publicaba, eso queda pendiente
    setHoja('listo')
  })
  const despublicar = (cerrar: () => void) => conCandado('otro', async () => {
    const r = await pedir('despublicar')
    if (!r.ok) { toast(r.error || 'No se pudo. Probá de nuevo.', 'error'); return }
    setPub(p => ({ ...p, estado: 'borrador' })); cerrar(); toast('Ya no se ve en tu página. Sigue guardado como borrador.')
  })
  const ocultar = () => conCandado('otro', async () => {
    const v = !pub.oculto
    if (!await guardado() || !await g.actualizar({ oculto_google: v })) { toast('No se pudo cambiar. Probá de nuevo.', 'error'); return }
    setPub(p => ({ ...p, oculto: v })); toast(v ? 'Oculto de Google. Con el link se sigue viendo.' : 'Google ya puede mostrarlo.')
  })
  // SOLO PARA MIEMBRAS: se aplica al instante en el servidor (publicado o no). Doble toque → el candado deja uno solo.
  // Sin membresía con artículos → el servidor lo frena y se explica. Volver a público → se ve en la página otra vez.
  const cambiarMiembras = () => conCandado('otro', async () => {
    const v = !pub.miembras
    const r = await pedir('acceso', v ? 'membresia' : 'libre')
    if (!r.ok) { toast(r.error || 'No se pudo cambiar. Probá de nuevo.', 'error'); return }
    setPub(p => ({ ...p, miembras: v }))
    toast(v ? 'Listo: solo lo leen tus miembras, en Mi cuenta. Ya no se ve en tu página ni en Google.' : 'Listo: vuelve a ser público.')
  })
  const papelera = () => conCandado('otro', async () => {
    if (!await guardado() || !await g.actualizar({ borrada_en: new Date().toISOString() })) { toast('No se pudo mandar a la papelera. Probá de nuevo.', 'error'); return }
    toast('Está en la papelera 30 días. Desde ahí lo recuperás.', 'info'); onSalir()
  })
  async function resolver(cual: 'mia' | 'otra') {
    const otra = g.conflicto
    await g.resolverConflicto(cual)
    if (cual === 'mia' || !otra) { toast('Te quedaste con la de acá.'); return }
    actual.current = datosArticulo(otra.datos); setD(actual.current)
    if (ed.current) { ed.current.innerHTML = limpiarArticulo(actual.current.html, { vacios: true }) || VACIO; delete ed.current.dataset.lleno }
    toast('Trajimos la del otro dispositivo.')
  }

  const limpio = useMemo(() => limpiarArticulo(d.html), [d.html])
  const texto = useMemo(() => textoDe(limpio), [limpio])
  const palabras = palabrasDe(texto), minutos = minutosLectura(texto)
  const publicado = pub.estado === 'publicado'
  // el de miembras no tiene link público (se lee adentro de Mi cuenta)
  const link = autora.slug && pub.slug && !pub.miembras ? `https://lumaapp.lat/p/${encodeURIComponent(autora.slug)}/blog/${pub.slug}` : ''
  const aca = link.replace('https://lumaapp.lat', '')
  const seVe = !!autora.slug && !!autora.pagina_activa
  const tema = useMemo(() => temaPagina(autora.template, autora.template_modo), [autora.template, autora.template_modo])
  const vista = <ArticuloVista titulo={d.titulo.trim() || 'El título de tu artículo'} portada={d.portada} html={limpio || '<p>Acá se va a ver tu texto, tal como lo van a leer en el celular.</p>'}
    autora={autora.nombre_profesional || ''} foto={autora.avatar_url} fecha={pub.fecha || fila.created_at} minutos={minutos} tema={tema}/>
  const Ico = g.estado === 'guardado' ? Check : g.estado === 'sinred' ? CloudOff : g.estado === 'error' ? AlertCircle : Loader2
  const gira = g.estado === 'guardando' || g.estado === 'pendiente'
  const boton = (I: typeof Bold | null, nombre: string, on: boolean | null, fn: () => void) => (
    <button key={nombre} type="button" className={`ea-b${I ? '' : ' txt'}${on ? ' on' : ''}`} aria-label={nombre} title={nombre} aria-pressed={on ?? undefined} disabled={g.soloLectura} onPointerDown={sinCursor} onMouseDown={sinCursor} onClick={fn}>{I ? <I size={18}/> : nombre}</button>
  )

  return (
    <div className="ea">
      <EstilosAltar/>
      <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${tema.googleFonts}&display=swap`}/>
      <style>{CSS}</style>
      <header className="ea-top">
        <button type="button" className="ea-i" aria-label="Volver a tus artículos" onClick={onSalir}><ArrowLeft size={20}/></button>
        <div className="ea-est" aria-live="polite">
          <b>{!publicado ? 'Borrador' : sinPublicar ? 'Con cambios' : 'Publicado'}</b>
          <button type="button" disabled={g.estado !== 'error' && g.estado !== 'sinred'} onClick={() => { g.setAviso(null); guardar() }}><Ico size={12} className={gira ? 'ea-gira' : undefined}/> {g.textoEstado}</button>
        </div>
        <button type="button" className="ea-i ea-ver" aria-label="Vista previa en el celular" onClick={() => { emitir(); setHoja('vista') }}><Eye size={20}/></button>
        <button type="button" className="ea-i" aria-label="Más opciones" onClick={() => setHoja('mas')}><MoreHorizontal size={20}/></button>
        <button type="button" className="al-boton al-boton-lleno ea-pub" onClick={publicar} disabled={!!trabajando || g.soloLectura || (publicado && !sinPublicar)}>{trabajando === 'publicar' ? 'Publicando…' : !publicado ? 'Publicar' : sinPublicar ? 'Publicar cambios' : 'Al día'}</button>
      </header>
      {g.aviso && <div role="alert" className="ea-aviso"><AlertCircle size={16}/><span>{g.aviso.texto}</span>{g.aviso.tipo === 'plan' && <Link href="/suscripcion">Ver Premium</Link>}</div>}

      <div className="ea-cuerpo">
        <div className="ea-izq">
          <div className="ea-barra" role="toolbar" aria-label="Estilo del texto">
            {boton(null, 'Título', activo.bloque === 'h2', () => bloque('h2'))}
            {boton(null, 'Subtítulo', activo.bloque === 'h3', () => bloque('h3'))}
            <i/>
            {boton(Bold, 'Negrita', activo.b, () => comando('bold'))}
            {boton(Italic, 'Cursiva', activo.i, () => comando('italic'))}
            {boton(Link2, 'Link', activo.a, abrirLink)}
            <i/>
            {boton(List, 'Lista con viñetas', activo.ul, () => comando('insertUnorderedList'))}
            {boton(ListOrdered, 'Lista numerada', activo.ol, () => comando('insertOrderedList'))}
            {boton(Quote, 'Cita', activo.bloque === 'blockquote', () => bloque('blockquote'))}
            <i/>
            {boton(Undo2, 'Deshacer', null, () => comando('undo'))}
            {boton(Redo2, 'Rehacer', null, () => comando('redo'))}
          </div>
          <div className="ea-hoja">
            {d.portada ? (
              <div className="ea-portada">
                <img src={d.portada} alt="Portada del artículo"/>
                <div><button type="button" onClick={() => campoFoto.current?.click()} disabled={subiendo}>{subiendo ? 'Subiendo…' : 'Cambiar'}</button><button type="button" onClick={() => ponerPortada('')} disabled={subiendo} aria-label="Quitar la portada"><Trash2 size={16}/></button></div>
              </div>
            ) : <button type="button" className="ea-foto" onClick={() => campoFoto.current?.click()} disabled={subiendo || g.soloLectura}>{subiendo ? <Loader2 size={20} className="ea-gira"/> : <ImagePlus size={20}/>}{subiendo ? 'Subiendo…' : 'Agregar portada'}</button>}
            <input ref={campoFoto} type="file" accept="image/*" hidden onChange={elegirFoto}/>
            <textarea ref={tit} className={`ea-tit${falta === 'titulo' ? ' falta' : ''}`} rows={1} value={d.titulo} maxLength={MAX_TITULO} placeholder="Título del artículo" aria-label="Título del artículo" readOnly={g.soloLectura}
              onChange={e => poner({ titulo: e.target.value.replace(/\n/g, ' ') })} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); res.current?.focus() } }}/>
            <div className="ea-res">
              <textarea ref={res} rows={1} value={d.resumen} maxLength={MAX_RESUMEN} placeholder="Resumen corto: lo muestran Google y WhatsApp" aria-label="Resumen del artículo" readOnly={g.soloLectura}
                onChange={e => poner({ resumen: e.target.value.replace(/\n/g, ' ') })} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); ed.current?.focus() } }}/>
              <small aria-hidden="true">{[...d.resumen].length}/{MAX_RESUMEN}</small>
            </div>
            <div ref={ed} className={`ea-texto${texto ? '' : ' vacio'}${falta === 'texto' ? ' falta' : ''}`} contentEditable={!g.soloLectura} suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Texto del artículo" spellCheck lang="es"
              onInput={alEscribir} onBlur={() => { if (timer.current) emitir() }} onPaste={pegar} onKeyDown={tecla}
              onDrop={e => { e.preventDefault(); toast(e.dataTransfer.files.length ? 'La foto va en la portada. El artículo es solo texto.' : 'Para mover texto, cortalo y pegalo.', 'info') }}/>
          </div>
          <div className="ea-pie">{palabras} {palabras === 1 ? 'palabra' : 'palabras'} · {minutos} min de lectura</div>
        </div>
        <aside className="ea-der" aria-label="Vista previa en el celular"><div className="ea-cel">{vista}</div></aside>
      </div>

      {hoja === 'vista' && <HojaInferior titulo="Así se lee en el celular" alto="alta" onCerrar={() => setHoja(null)}><div className="ea-vista">{vista}</div></HojaInferior>}
      {hoja === 'link' && <HojaInferior titulo="Link" onCerrar={() => setHoja(null)} pie={cerrar => <><button type="button" className="al-boton al-boton-lleno" onClick={() => aplicarLink(cerrar)}>Poner link</button>{activo.a && <button type="button" className="al-boton" onClick={() => aplicarLink(cerrar, true)}>Quitar link</button>}</>}>{cerrar => (
        <input className="al-campo" style={{ width: '100%', minHeight: 50, flexShrink: 0, fontSize: 16 }} inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="instagram.com/tu-nombre" aria-label="Dirección del link" value={url} maxLength={2000} data-autofocus
          onChange={e => setUrl(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); aplicarLink(cerrar) } }}/>
      )}</HojaInferior>}
      {hoja === 'listo' && <HojaInferior titulo={<span className="al-f" style={{ fontSize: 23 }}>Tu artículo está publicado</span>} onCerrar={() => setHoja(null)}>
        <div style={{ fontWeight: 700, fontSize: 14.5, lineHeight: 1.5, color: 'var(--al-texto2)' }}>{pub.miembras ? 'Lo leen solo tus miembras al día, adentro de su membresía en Mi cuenta. No aparece en tu página ni en Google.' : seVe ? 'Ya aparece en la sección Blog de tu página. Compartilo en tus historias o por WhatsApp.' : autora.slug ? 'Tu página está apagada: nadie puede verlo hasta que la actives en Ajustes.' : 'Todavía no elegiste la dirección de tu página. Cuando la tengas, tu artículo va a tener su link.'}</div>
        {pub.miembras ? null : seVe && link ? <>
          <div className="ea-link">{link.replace('https://', '')}</div>
          <div className="ea-fila">
            <CompartirLink url={link} titulo={d.titulo} className="al-boton al-boton-lleno"/>
            <CompartirLink url={link} soloCopiar className="al-boton"/>
            <CompartirHistoria url={link} className="al-boton" datos={{ titulo: d.titulo, inicio: resumenAuto(texto), portada: d.portada, minutos, autora: autora.nombre_profesional || '', direccion: link.replace('https://', ''), tema }}/>
            <a className="al-boton" href={aca} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/> Verlo</a>
          </div>
        </> : <div className="ea-fila"><Link href="/settings" className="al-boton al-boton-lleno">Ir a Ajustes</Link></div>}
      </HojaInferior>}
      {hoja === 'mas' && <HojaInferior titulo="Opciones del artículo" onCerrar={() => setHoja(null)}>{cerrar => <>
        {publicado && seVe && link && <div className="ea-fila"><CompartirLink url={link} titulo={d.titulo} className="al-boton"/><a className="al-boton" href={aca} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/> Ver publicado</a></div>}
        <button type="button" className="ea-op" role="switch" aria-checked={pub.miembras} disabled={!!trabajando || (!pub.miembras && hayMembresia === false)} onClick={cambiarMiembras}><span><b>Solo para miembras</b><small>{!pub.miembras && hayMembresia === false ? 'Primero sumá tus artículos a una membresía (Cursos → Membresías → Qué incluye).' : 'Lo leen solo tus miembras al día, en Mi cuenta. No sale en tu página ni en Google.'}</small></span><i className="ea-sw"/></button>
        {!pub.miembras && <button type="button" className="ea-op" role="switch" aria-checked={pub.oculto} disabled={!!trabajando} onClick={ocultar}><span><b>Ocultar de Google</b><small>No aparece en los buscadores. Con el link se lee igual.</small></span><i className="ea-sw"/></button>}
        {publicado && <button type="button" className="ea-op" disabled={!!trabajando} onClick={() => despublicar(cerrar)}><span><b>Despublicar</b><small>Sale de tu página y el link deja de andar. Podés volver a publicarlo.</small></span></button>}
        <button type="button" className="ea-op" disabled={!!trabajando} onClick={papelera} style={{ color: 'var(--al-peligro)' }}><span><b>Mandar a la papelera</b><small>{publicado ? 'Deja de verse en tu página. ' : ''}Queda guardado 30 días.</small></span><Trash2 size={18}/></button>
      </>}</HojaInferior>}
      {g.conflicto && <HojaInferior titulo={<span className="al-f" style={{ fontSize: 21 }}>Este artículo cambió en otro lado</span>} onCerrar={() => resolver('mia')}>{cerrar => <>
        <div style={{ fontWeight: 700, fontSize: 14, lineHeight: 1.5, color: 'var(--al-texto2)' }}>Se guardó desde otro dispositivo o pestaña. ¿Con cuál te quedás? La otra se pierde.</div>
        <button type="button" className="al-boton al-boton-lleno" onClick={cerrar}>Quedarme con la de acá</button>
        <button type="button" className="al-boton" onClick={() => resolver('otra')}>Traer la del otro dispositivo</button>
      </>}</HojaInferior>}
    </div>
  )
}

const CSS = `
.ea{min-height:100dvh;background:var(--al-bg);padding-bottom:calc(30px + env(safe-area-inset-bottom))}
@media(max-width:767px){.ea{padding-bottom:calc(120px + env(safe-area-inset-bottom))}}
.ea-top{position:sticky;top:0;z-index:30;display:flex;align-items:center;gap:6px;padding:8px 14px 8px 8px;background:var(--al-tarjeta);border-bottom:1px solid var(--al-borde)}
.ea-i{width:44px;height:44px;border:none;border-radius:50%;background:none;color:var(--al-texto);display:flex;align-items:center;justify-content:center;flex-shrink:0;cursor:pointer}
.ea-i:hover{background:var(--al-suave)}
.ea-est{flex:1;min-width:0;line-height:1.25}
.ea-est b{display:block;font:900 14.5px Nunito,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ea-est button{display:flex;align-items:center;gap:4px;border:none;background:none;padding:0;font:700 12px Nunito,sans-serif;color:var(--al-texto2);text-align:left;cursor:pointer}
.ea-est button:disabled{cursor:default}
.ea-pub{flex-shrink:0}
.ea-gira{animation:eaGira .9s linear infinite}@keyframes eaGira{to{transform:rotate(360deg)}}
.ea-aviso{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:12px auto 0;max-width:720px;width:calc(100% - 24px);box-sizing:border-box;padding:12px 16px;border-radius:18px;background:#F6E4E2;color:#5E2B29;font-weight:700;font-size:14px}
.ea-aviso span{flex:1 1 200px}.ea-aviso a{color:inherit;font-weight:900}
.ea-cuerpo{display:flex;gap:28px;justify-content:center;align-items:flex-start;max-width:1200px;margin:0 auto;padding:14px 12px 0}
.ea-izq{flex:1 1 0;min-width:0;max-width:720px}
.ea-barra{position:sticky;top:69px;z-index:20;display:flex;align-items:center;gap:2px;width:max-content;max-width:100%;box-sizing:border-box;margin:0 auto 12px;padding:4px;border-radius:99px;background:#27344A;box-shadow:0 10px 26px rgba(39,52,74,.24);overflow-x:auto;scrollbar-width:none}
.ea-barra::-webkit-scrollbar{display:none}
.ea-barra>i{width:1px;height:22px;background:rgba(240,230,216,.22);flex-shrink:0;margin:0 3px}
.ea-b{width:44px;height:44px;flex-shrink:0;border:none;border-radius:50%;background:none;color:#F0E6D8;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:background .15s}
.ea-b.txt{width:auto;padding:0 13px;border-radius:99px;font:800 14px Nunito,sans-serif}
.ea-b.on{background:#F0E6D8;color:#27344A}
.altar .ea-b:focus-visible{outline-color:#F0E6D8;outline-offset:-4px}
.ea-hoja{background:#FFFDF9;color:#27344A;border-radius:28px;padding:18px;box-shadow:0 12px 34px rgba(39,52,74,.09)}
@media(min-width:700px){.ea-hoja{padding:28px 40px 40px}}
.ea-foto{width:100%;min-height:64px;display:flex;align-items:center;justify-content:center;gap:9px;border:1.5px dashed #B9B1C9;border-radius:20px;background:#F7F4F9;color:#4C5580;font:800 14.5px Nunito,sans-serif;cursor:pointer}
.ea-portada{position:relative}
.ea-portada img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:20px;background:#ECE7F2}
.ea-portada>div{position:absolute;right:10px;bottom:10px;display:flex;gap:6px}
.ea-portada button{min-width:44px;height:44px;padding:0 14px;border:none;border-radius:99px;background:rgba(255,253,249,.95);color:#27344A;font:800 14px Nunito,sans-serif;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 4px 14px rgba(39,52,74,.2)}
.ea-hoja textarea{display:block;width:100%;box-sizing:border-box;border:none;background:none;resize:none;overflow:hidden;color:inherit;padding:0;outline:none !important}
.ea-hoja textarea::placeholder{color:#6E6B82;opacity:1}
.ea-hoja .ea-tit{font:700 clamp(28px,6vw,40px)/1.12 'Cormorant Garamond',Georgia,serif;font-size:clamp(28px,6vw,40px) !important;margin:20px 0 8px;overflow-wrap:anywhere}
.ea-tit.falta::placeholder{color:#A24B47}
.ea-res{display:flex;gap:10px;align-items:flex-end;padding-bottom:14px;margin-bottom:18px;border-bottom:1px solid #E6DCCE}
.ea-res textarea{flex:1;font:600 15.5px/1.45 Nunito,sans-serif;color:#565B73}
.ea-res small{font:700 11.5px Nunito,sans-serif;color:#6E7388;flex-shrink:0}
.ea-texto{position:relative;min-height:38vh;outline:none !important;font:400 17px/1.75 Inter,system-ui,sans-serif;overflow-wrap:anywhere}
.ea-texto>*{margin:0 0 16px}
.ea-texto.vacio:not([data-lleno='1'])>p:first-child:last-child::before{content:'Empezá a escribir…';position:absolute;color:#6E6B82;pointer-events:none}
.ea-texto.falta.vacio>p:first-child:last-child::before{color:#A24B47}
.ea-texto h2,.ea-texto h3{font-family:'Cormorant Garamond',Georgia,serif;font-weight:700;line-height:1.2}
.ea-texto h2{font-size:28px;margin-top:28px}.ea-texto h3{font-size:22.5px;margin-top:22px}
.ea-texto>:first-child{margin-top:0}
.ea-texto ul,.ea-texto ol{padding-left:26px}.ea-texto ul{list-style:disc}.ea-texto ol{list-style:decimal}.ea-texto li{margin-bottom:6px}
.ea-texto blockquote{background:#ECE7F2;border-radius:18px;padding:14px 18px;font-style:italic}
.ea-texto a{color:#4C5580;text-decoration:underline;text-underline-offset:3px;font-weight:600}
.ea-texto strong,.ea-texto b{font-weight:700}
.ea-pie{padding:12px 6px;text-align:center;font:700 13px Nunito,sans-serif;color:var(--al-texto2)}
.ea-der{display:none}
.ea-cel{height:min(760px,calc(100dvh - 120px));width:375px;box-sizing:content-box;overflow-y:auto;overscroll-behavior:contain;border:9px solid #27344A;border-radius:46px;background:#27344A;box-shadow:0 22px 50px rgba(39,52,74,.25);scrollbar-width:none}
.ea-cel::-webkit-scrollbar{display:none}
.ea-cel .ar{min-height:100%;border-radius:37px;overflow:hidden}
@media(min-width:1180px){.ea-der{display:block;position:sticky;top:82px}.ea-ver{display:none}}
.ea-vista{border-radius:24px;overflow:hidden;border:1px solid var(--al-borde);flex-shrink:0;width:100%;max-width:430px;margin:0 auto;box-sizing:border-box}
.ea-link{padding:13px 16px;border-radius:16px;background:var(--al-bg);font:800 14px Nunito,sans-serif;overflow-wrap:anywhere}
.ea-fila{display:flex;flex-wrap:wrap;gap:8px}.ea-fila a{text-decoration:none}
.ea-op{display:flex;align-items:center;gap:12px;width:100%;min-height:58px;flex-shrink:0;padding:10px 14px;border:1px solid var(--al-borde);border-radius:18px;background:none;color:var(--al-texto);text-align:left;cursor:pointer}
.ea-op:disabled{opacity:.6}
.ea-op span{flex:1}.ea-op b{display:block;font:900 15px Nunito,sans-serif}.ea-op small{display:block;font:700 12.5px/1.4 Nunito,sans-serif;color:var(--al-texto2)}
.ea-sw{position:relative;width:46px;height:26px;border-radius:99px;background:#B9B1C9;flex-shrink:0;transition:background .2s}
.ea-sw::after{content:'';position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:transform .22s cubic-bezier(.3,1.4,.5,1)}
[aria-checked=true]>.ea-sw{background:#5E8F6B}[aria-checked=true]>.ea-sw::after{transform:translateX(20px)}
@media(max-width:430px){.ea-pub{padding:0 13px}.ea-top{gap:2px;padding-right:10px}}
@media(prefers-reduced-motion:reduce){.ea-gira{animation-duration:2.5s}.ea-b,.ea-sw,.ea-sw::after{transition:none}}
`
