'use client'
// Altar de ideas: páginas «Pizarras y documentos» y «Cursos» (estructura 12/12/2026). Crear va en el menú compartido (NavAltar).
// La papelera de 30 días se ve en las dos (cada una con lo suyo). Contenido tiene su propia página.
// Los documentos y los cuadernos para crear un curso son solo de Premium: con Básico ni se piden (y la base tampoco los mostraría).
import { useContext, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { LayoutGrid, CalendarDays, Lightbulb, Trash2, RotateCcw, ChevronDown, Lock, Sparkles, FileText, NotebookPen, X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { toast } from '@/components/ToastProvider'
import { mensajeAltar, piezasDe, NOMBRES_PLANTILLA, type Plantilla, type PizarraFila } from '@/lib/altar'
import { PlanAltar } from '@/components/altar/PlanAltar'
import { SelectorAltar, MenuCrear, EstilosAltar } from '@/components/altar/NavAltar'
import { primerTitulo, mensajeDocumento, type DocumentoFila } from '@/lib/documento'
import { cuadernoNuevo, ideaActual, idsDelCuaderno, mensajeCuaderno, normalizar, progreso } from '@/lib/cuaderno'

type CuadernoFila = { id: string; nombre: string; datos: unknown; estado: string; borrada_en: string | null; updated_at: string }
const CLAVE_NOVEDAD_CURSO = 'luma-novedad-cuaderno-curso'

const ICONO: Record<Plantilla, any> = { libre: LayoutGrid, planner: CalendarDays, banco: Lightbulb }
const DIA = 86400000
function haceCuanto(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'recién'
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60); if (h < 24) return `hace ${h} h`
  const d = Math.round(h / 24); return d === 1 ? 'ayer' : `hace ${d} días`
}

export default function ListaAltar({ que }: { que: 'pizarras' | 'cursos' }) {
  const router = useRouter()
  const { nivel } = useContext(PlanAltar)
  const [filas, setFilas] = useState<PizarraFila[] | null>(null)
  const [creando, setCreando] = useState(false)
  const [verPapelera, setVerPapelera] = useState(false)
  const [confirmarBorrar, setConfirmarBorrar] = useState<string | null>(null)
  const [docs, setDocs] = useState<DocumentoFila[]>([])
  const [filtro, setFiltro] = useState<'todo' | 'pizarras' | 'documentos'>('todo')
  const [cuadernos, setCuadernos] = useState<CuadernoFila[]>([])
  const [novedad, setNovedad] = useState(false)
  const [ahoraMs] = useState(() => Date.now()) // para "quedan N días" en la papelera (fija al abrir: alcanza)

  async function cargar() {
    const s = createClient()
    const [{ data, error }, rDocs, rCur] = await Promise.all([
      s.from('pizarras').select('id, user_id, nombre, plantilla, fondo, datos, version, borrada_en, created_at, updated_at').order('updated_at', { ascending: false }),
      nivel === 'premium'
        ? s.from('documentos').select('id, user_id, nombre, datos, version, borrada_en, created_at, updated_at').order('updated_at', { ascending: false })
        : Promise.resolve({ data: [], error: null }),
      nivel === 'premium'
        ? s.from('luma_cursos_cuaderno').select('id, nombre, datos, estado, borrada_en, updated_at').order('updated_at', { ascending: false })
        : Promise.resolve({ data: [], error: null }),
    ])
    // si la tabla de cuadernos todavía no existe (falta el SQL de diciembre), el Altar sigue igual
    setCuadernos(rCur.error ? [] : ((rCur.data || []) as CuadernoFila[]))
    // si la tabla de documentos todavía no existe (falta el SQL), el Altar sigue igual
    setDocs(rDocs.error ? [] : ((rDocs.data || []) as DocumentoFila[]))
    if (error) { toast('No pudimos traer tus pizarras. Probá de nuevo.', 'error'); setFilas([]); return }
    setFilas((data || []) as PizarraFila[])
  }
  useEffect(() => { cargar() }, [nivel])
  // novedad de una sola vez (solo Premium): "Nuevo: crear un curso"
  useEffect(() => {
    if (nivel !== 'premium') return
    let ver = false
    try { ver = !localStorage.getItem(CLAVE_NOVEDAD_CURSO) } catch {}
    if (!ver) return
    createClient().auth.getUser().then(({ data }) => {
      if (data.user?.user_metadata?.[CLAVE_NOVEDAD_CURSO] === 'visto') { try { localStorage.setItem(CLAVE_NOVEDAD_CURSO, 'visto') } catch {} return }
      setNovedad(true)
    }, () => {})
  }, [nivel])
  const cerrarNovedad = () => {
    setNovedad(false)
    try { localStorage.setItem(CLAVE_NOVEDAD_CURSO, 'visto') } catch {}
    createClient().auth.updateUser({ data: { [CLAVE_NOVEDAD_CURSO]: 'visto' } }).catch(() => {})
  }
  const activas = (filas || []).filter(f => !f.borrada_en)
  const docsActivos = docs.filter(d => !d.borrada_en)
  const papelera = (filas || []).filter(f => f.borrada_en)
  const docsPapelera = docs.filter(d => d.borrada_en)
  const cursosActivos = cuadernos.filter(c => !c.borrada_en)
  const cursosPapelera = cuadernos.filter(c => c.borrada_en)
  // El curso es la carpeta: sus documentos y pizarras (clases, garabatos) no aparecen sueltos en la lista.
  // Si el curso va a la papelera, vuelven a verse sueltos (nunca se pierden).
  const enCursos = new Set(cursosActivos.flatMap(c => [...idsDelCuaderno(normalizar(c.datos))]))
  const pizarrasSueltas = activas.filter(f => !enCursos.has(f.id) && f.plantilla !== 'planner')
  const docsSueltos = docsActivos.filter(d => !enCursos.has(d.id))
  const premium = nivel === 'premium'

  // Cuaderno para crear un curso (Premium). Una sola vez aunque se toque dos veces (botón deshabilitado mientras crea).
  async function nuevoCurso() {
    setNovedad(false)
    if (creando) return
    if (!premium) { toast('El cuaderno para crear un curso es de Premium.', 'info'); return }
    setCreando(true)
    const { data, error } = await createClient().from('luma_cursos_cuaderno').insert({ nombre: 'Mi curso', datos: cuadernoNuevo() }).select('id').single()
    setCreando(false)
    if (error || !data) { toast(mensajeCuaderno(error).texto, 'error'); cargar(); return }
    try { localStorage.setItem(CLAVE_NOVEDAD_CURSO, 'visto') } catch {}
    toast('Cuaderno creado ✓')
    router.push(`/altar/curso/${data.id}`)
  }
  async function recuperarCurso(c: CuadernoFila) {
    const { error } = await createClient().from('luma_cursos_cuaderno').update({ borrada_en: null }).eq('id', c.id)
    if (error) { toast(mensajeCuaderno(error).texto, 'error'); return }
    toast('Recuperado.'); cargar()
  }
  async function borrarCursoDelTodo(c: CuadernoFila) {
    setConfirmarBorrar(null)
    const { data, error } = await createClient().from('luma_cursos_cuaderno').delete().eq('id', c.id).not('borrada_en', 'is', null).select('id')
    if (error || !data?.length) { toast('No se pudo borrar. Probá de nuevo.', 'error'); return }
    toast('Borrado para siempre. Sus documentos y pizarras siguen en tu Altar.', 'info'); cargar()
  }
  async function recuperarDoc(d: DocumentoFila) {
    const { error } = await createClient().from('documentos').update({ borrada_en: null }).eq('id', d.id)
    if (error) { toast(mensajeDocumento(error).texto, 'error'); return }
    toast('Recuperado.'); cargar()
  }
  async function borrarDocDelTodo(d: DocumentoFila) {
    setConfirmarBorrar(null)
    const { data, error } = await createClient().from('documentos').delete().eq('id', d.id).not('borrada_en', 'is', null).select('id')
    if (error || !data?.length) { toast('No se pudo borrar. Probá de nuevo.', 'error'); return }
    toast('Borrado para siempre.', 'info'); cargar()
  }
  async function recuperar(f: PizarraFila) {
    const { error } = await createClient().from('pizarras').update({ borrada_en: null }).eq('id', f.id)
    if (error) { toast(mensajeAltar(error).texto, 'error'); return }
    toast('Recuperada.'); cargar()
  }
  async function borrarDelTodo(f: PizarraFila) {
    setConfirmarBorrar(null)
    const { data, error } = await createClient().from('pizarras').delete().eq('id', f.id).not('borrada_en', 'is', null).select('id')
    if (error || !data?.length) { toast('No se pudo borrar. Probá de nuevo.', 'error'); return }
    toast('Borrada para siempre.', 'info'); cargar()
  }

  return (
    <div style={{ maxWidth: 980, margin: '0 auto', padding: '28px 18px 60px' }}>
      {/* el menú de «Nueva» sale hacia adentro de la pantalla: en la compu hacia la izquierda del botón, en el celu hacia la derecha */}
      <style>{`.al-menu-nueva{right:0}@media(max-width:640px){.al-menu-nueva{right:auto;left:0;transform-origin:top left}}`}</style>
      <EstilosAltar/>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
        <SelectorAltar activa={que}/>
        <MenuCrear/>
      </div>
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontSize: 12.5, fontWeight: 900, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--al-acento)' }}>Altar de ideas</div>
        <h1 className="al-f" style={{ fontSize: 38, margin: '4px 0 2px', lineHeight: 1.1 }}>{que === 'cursos' ? 'Cursos' : 'Pizarras y documentos'}</h1>
        <div style={{ fontWeight: 700, color: 'var(--al-texto2)', fontSize: 14.5 }}>{que === 'cursos' ? 'Cada curso es una carpeta: sus clases (documentos y pizarras) viven adentro.' : 'Tus pizarras libres y tus documentos sueltos.'}</div>
      </div>

      {que === 'pizarras' && premium && docsSueltos.length > 0 && pizarrasSueltas.length > 0 && (
        <div role="group" aria-label="Mostrar" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          {([['todo', 'Todo'], ['pizarras', 'Pizarras'], ['documentos', 'Documentos']] as const).map(([f, n]) => (
            <button key={f} aria-pressed={filtro === f} onClick={() => setFiltro(f)}
              style={{ height: 38, padding: '0 16px', borderRadius: 19, border: filtro === f ? 'none' : '1px solid var(--al-borde)', background: filtro === f ? '#27344A' : 'var(--al-tarjeta)', color: filtro === f ? '#F0E6D8' : 'var(--al-acento)', font: '800 13px Nunito,sans-serif', cursor: 'pointer' }}>{n}</button>
          ))}
        </div>
      )}

      {que === 'cursos' && novedad && (
        <div className="luma-desplegable" role="status" style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginBottom: 16, padding: '14px 16px', borderRadius: 20, background: 'var(--al-tarjeta)', border: '1px solid var(--al-borde)', boxShadow: '0 12px 30px rgba(39,52,74,.10)' }}>
          <span style={{ width: 40, height: 40, borderRadius: 13, background: '#E2EDE4', color: '#284633', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><NotebookPen size={19}/></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 900, fontSize: 15 }}>Nuevo: un cuaderno para crear tu curso</div>
            <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--al-texto2)', lineHeight: 1.45, marginTop: 2 }}>Para ir de la idea suelta al curso armado, a tu ritmo: sin orden obligatorio ni fechas. Lo encontrás en «Nueva».</div>
            <button onClick={nuevoCurso} disabled={creando} style={{ marginTop: 10, height: 40, padding: '0 16px', borderRadius: 20, border: 'none', background: 'var(--al-acento)', color: 'var(--al-sobre-acento)', font: '900 13.5px Nunito,sans-serif', cursor: 'pointer' }}>Probarlo</button>
          </div>
          <button onClick={cerrarNovedad} aria-label="Cerrar" style={{ border: 'none', background: 'none', color: 'var(--al-texto2)', cursor: 'pointer', padding: 6, minWidth: 32, minHeight: 32 }}><X size={16}/></button>
        </div>
      )}

      {filas === null && <div style={{ color: 'var(--al-texto2)', fontWeight: 700 }}>Cargando…</div>}

      {filas !== null && que === 'pizarras' && pizarrasSueltas.length === 0 && docsSueltos.length === 0 && (
        <div style={{ textAlign: 'center', padding: '44px 20px', borderRadius: 26, background: 'var(--al-tarjeta)', border: '1px solid var(--al-borde)' }}>
          <Sparkles size={30} color="var(--al-oro)"/>
          <div className="al-f" style={{ fontSize: 24, margin: '10px 0 6px' }}>Todavía no hay pizarras ni documentos</div>
          <div style={{ fontWeight: 700, color: 'var(--al-texto2)' }}>Con «Crear» armás una pizarra (para pensar suelto) o un documento (para textos largos).</div>
        </div>
      )}
      {filas !== null && que === 'cursos' && cursosActivos.length === 0 && (
        <div style={{ textAlign: 'center', padding: '44px 20px', borderRadius: 26, background: 'var(--al-tarjeta)', border: '1px solid var(--al-borde)' }}>
          <NotebookPen size={30} color="var(--al-oro)"/>
          <div className="al-f" style={{ fontSize: 24, margin: '10px 0 6px' }}>Todavía no planificaste ningún curso</div>
          <div style={{ fontWeight: 700, color: 'var(--al-texto2)', marginBottom: premium ? 18 : 0 }}>{premium ? 'El cuaderno te lleva de la idea suelta al curso armado, a tu ritmo.' : 'El cuaderno para crear un curso es de Premium.'}</div>
          {premium ? <button onClick={nuevoCurso} disabled={creando} style={{ height: 46, padding: '0 22px', borderRadius: 23, border: 'none', background: 'var(--al-acento)', color: 'var(--al-sobre-acento)', font: '900 14.5px Nunito,sans-serif', cursor: 'pointer' }}>Crear un curso</button>
            : <Link href="/suscripcion" style={{ color: 'var(--al-acento)', fontWeight: 900 }}>Ver Premium</Link>}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(250px,1fr))', gap: 12 }}>
        {que === 'cursos' && cursosActivos.map(c => {
          const dc = normalizar(c.datos)
          const idea = ideaActual(dc)
          return (
            <Link key={'c' + c.id} href={`/altar/curso/${c.id}`} style={{ display: 'block', textDecoration: 'none', color: 'var(--al-texto)', background: 'var(--al-tarjeta)', border: '1px solid var(--al-borde)', borderRadius: 22, padding: 16, boxShadow: '0 6px 18px rgba(39,52,74,.06)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <span style={{ width: 40, height: 40, borderRadius: 13, background: '#E2EDE4', color: '#284633', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><NotebookPen size={19}/></span>
                <span style={{ flex: 1 }}/>
                <span style={{ fontSize: 11, fontWeight: 900, padding: '3px 9px', borderRadius: 20, background: '#F7ECD3', color: '#5A4416' }}>{c.estado === 'madurando' ? 'Madurando' : 'En borrador'}</span>
              </div>
              <div className="al-f" style={{ fontSize: 20, lineHeight: 1.15, wordBreak: 'break-word' }}>{c.nombre}</div>
              {idea && <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--al-texto2)', marginTop: 4, overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{idea}</div>}
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--al-texto2)', marginTop: 4 }}>Curso · {dc.modulos.length} {dc.modulos.length === 1 ? 'módulo' : 'módulos'} · {dc.modulos.reduce((a, m) => a + m.clases.length, 0)} clases{progreso(dc.modulos).total ? ` · ${progreso(dc.modulos).pct} % terminado` : ''} · {haceCuanto(c.updated_at)}</div>
            </Link>
          )
        })}
        {que === 'pizarras' && filtro !== 'pizarras' && docsSueltos.map(d => {
          const titulo = primerTitulo(d.datos?.html || '') || d.nombre
          return (
            <Link key={'d' + d.id} href={`/altar/documento/${d.id}`} style={{ display: 'block', textDecoration: 'none', color: 'var(--al-texto)', background: 'var(--al-tarjeta)', border: '1px solid var(--al-borde)', borderRadius: 22, padding: 16, boxShadow: '0 6px 18px rgba(39,52,74,.06)' }}>
              <div style={{ position: 'relative', height: 110, borderRadius: 14, background: '#E9E1D4', display: 'flex', justifyContent: 'center', alignItems: 'flex-end', overflow: 'hidden', marginBottom: 12 }} aria-hidden="true">
                <div style={{ width: 120, height: 96, padding: '12px 12px 0', background: '#FFFDF9', borderRadius: '3px 3px 0 0', boxShadow: '0 6px 16px rgba(39,52,74,.14)', display: 'flex', flexDirection: 'column', gap: 5, boxSizing: 'border-box' }}>
                  <span style={{ font: '900 9px Fraunces,Georgia,serif', color: '#27344A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{titulo}</span>
                  {[90, 100, 64, 84].map((w, i) => <span key={i} style={{ height: 3, width: `${w}%`, borderRadius: 2, background: i === 2 ? '#F6D3D1' : '#E6DCCE' }}/>)}
                </div>
                <span style={{ position: 'absolute', top: 8, left: 8, display: 'flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 10, background: '#F7ECD3', color: '#5A4416', font: '900 10.5px Nunito,sans-serif' }}><FileText size={11}/> Documento</span>
              </div>
              <div className="al-f" style={{ fontSize: 20, lineHeight: 1.15, wordBreak: 'break-word' }}>{d.nombre}</div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--al-texto2)', marginTop: 4 }}>Documento · {haceCuanto(d.updated_at)}</div>
            </Link>
          )
        })}
        {que === 'pizarras' && filtro !== 'documentos' && pizarrasSueltas.map((f, n) => {
          const Ico = ICONO[f.plantilla] || LayoutGrid
          const lectura = nivel === 'basico' && n > 0
          const cant = piezasDe(f.datos)
          return (
            <Link key={f.id} href={`/altar/${f.id}`} style={{ display: 'block', textDecoration: 'none', color: 'var(--al-texto)', background: 'var(--al-tarjeta)', border: '1px solid var(--al-borde)', borderRadius: 22, padding: 16, boxShadow: '0 6px 18px rgba(39,52,74,.06)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <span style={{ width: 40, height: 40, borderRadius: 13, background: 'var(--al-suave)', color: 'var(--al-acento)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Ico size={19}/></span>
                <span style={{ flex: 1 }}/>
                {lectura && <span style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 11, fontWeight: 900, padding: '3px 9px', borderRadius: 20, background: 'var(--al-suave)', color: 'var(--al-texto2)' }}><Lock size={11}/> Para mirar</span>}
              </div>
              <div className="al-f" style={{ fontSize: 20, lineHeight: 1.15, wordBreak: 'break-word' }}>{f.nombre}</div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--al-texto2)', marginTop: 4 }}>
                {NOMBRES_PLANTILLA[f.plantilla]} · {cant} {cant === 1 ? 'pieza' : 'piezas'} · {haceCuanto(f.updated_at)}
              </div>
            </Link>
          )
        })}
      </div>

      {(que === 'cursos' ? cursosPapelera.length : papelera.length + docsPapelera.length) > 0 && (
        <div style={{ marginTop: 30 }}>
          <button onClick={() => setVerPapelera(v => !v)} aria-expanded={verPapelera} style={{ display: 'flex', alignItems: 'center', gap: 7, border: 'none', background: 'none', color: 'var(--al-texto2)', font: '800 13.5px Nunito,sans-serif', cursor: 'pointer', padding: 0 }}>
            <Trash2 size={15}/> Papelera ({que === 'cursos' ? cursosPapelera.length : papelera.length + docsPapelera.length}) <ChevronDown size={14} style={{ rotate: verPapelera ? '180deg' : '0deg', transition: 'rotate .15s' }}/>
          </button>
          {verPapelera && (
            <div className="luma-desplegable luma-desplegable-izq" style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--al-texto2)' }}>Lo que está acá se borra solo a los 30 días.</div>
              {que === 'pizarras' && papelera.map(f => {
                const quedan = Math.max(0, 30 - Math.floor((ahoraMs - new Date(f.borrada_en!).getTime()) / DIA))
                return (
                  <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 14px', borderRadius: 16, background: 'var(--al-tarjeta)', border: '1px solid var(--al-borde)' }}>
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <div style={{ fontWeight: 800, fontSize: 14 }}>{f.nombre}</div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--al-texto2)' }}>{NOMBRES_PLANTILLA[f.plantilla]} · {quedan === 0 ? 'se borra hoy' : quedan === 1 ? 'queda 1 día' : `quedan ${quedan} días`}</div>
                    </div>
                    {confirmarBorrar === f.id ? (
                      <div className="luma-desplegable" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12.5, fontWeight: 800 }}>¿Borrar para siempre?</span>
                        <button onClick={() => borrarDelTodo(f)} style={{ ...chico, background: 'var(--al-peligro)', color: '#fff', borderColor: 'transparent' }}>Sí, borrar</button>
                        <button onClick={() => setConfirmarBorrar(null)} style={chico}>No</button>
                      </div>
                    ) : (<>
                      <button onClick={() => recuperar(f)} style={chico}><RotateCcw size={14}/> Recuperar</button>
                      <button onClick={() => setConfirmarBorrar(f.id)} style={{ ...chico, color: 'var(--al-peligro)' }} aria-label="Borrar para siempre"><Trash2 size={14}/></button>
                    </>)}
                  </div>
                )
              })}
              {que === 'cursos' && cursosPapelera.map(c => {
                const quedan = Math.max(0, 30 - Math.floor((ahoraMs - new Date(c.borrada_en!).getTime()) / DIA))
                const clave = 'c' + c.id
                return (
                  <div key={clave} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 14px', borderRadius: 16, background: 'var(--al-tarjeta)', border: '1px solid var(--al-borde)' }}>
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <div style={{ fontWeight: 800, fontSize: 14, overflowWrap: 'anywhere' }}>{c.nombre}</div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--al-texto2)' }}>Crear un curso · {quedan === 0 ? 'se borra hoy' : quedan === 1 ? 'queda 1 día' : `quedan ${quedan} días`}</div>
                    </div>
                    {confirmarBorrar === clave ? (
                      <div className="luma-desplegable" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12.5, fontWeight: 800 }}>¿Borrar para siempre?</span>
                        <button onClick={() => borrarCursoDelTodo(c)} style={{ ...chico, background: 'var(--al-peligro)', color: '#fff', borderColor: 'transparent' }}>Sí, borrar</button>
                        <button onClick={() => setConfirmarBorrar(null)} style={chico}>No</button>
                      </div>
                    ) : (<>
                      <button onClick={() => recuperarCurso(c)} style={chico}><RotateCcw size={14}/> Recuperar</button>
                      <button onClick={() => setConfirmarBorrar(clave)} style={{ ...chico, color: 'var(--al-peligro)' }} aria-label="Borrar para siempre"><Trash2 size={14}/></button>
                    </>)}
                  </div>
                )
              })}
              {que === 'pizarras' && docsPapelera.map(d => {
                const quedan = Math.max(0, 30 - Math.floor((ahoraMs - new Date(d.borrada_en!).getTime()) / DIA))
                const clave = 'd' + d.id
                return (
                  <div key={clave} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 14px', borderRadius: 16, background: 'var(--al-tarjeta)', border: '1px solid var(--al-borde)' }}>
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <div style={{ fontWeight: 800, fontSize: 14 }}>{d.nombre}</div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--al-texto2)' }}>Documento · {quedan === 0 ? 'se borra hoy' : quedan === 1 ? 'queda 1 día' : `quedan ${quedan} días`}</div>
                    </div>
                    {confirmarBorrar === clave ? (
                      <div className="luma-desplegable" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12.5, fontWeight: 800 }}>¿Borrar para siempre?</span>
                        <button onClick={() => borrarDocDelTodo(d)} style={{ ...chico, background: 'var(--al-peligro)', color: '#fff', borderColor: 'transparent' }}>Sí, borrar</button>
                        <button onClick={() => setConfirmarBorrar(null)} style={chico}>No</button>
                      </div>
                    ) : (<>
                      <button onClick={() => recuperarDoc(d)} style={chico}><RotateCcw size={14}/> Recuperar</button>
                      <button onClick={() => setConfirmarBorrar(clave)} style={{ ...chico, color: 'var(--al-peligro)' }} aria-label="Borrar para siempre"><Trash2 size={14}/></button>
                    </>)}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const chico: React.CSSProperties = { display: 'inline-flex', gap: 5, alignItems: 'center', padding: '7px 11px', borderRadius: 12, border: '1px solid var(--al-borde)', background: 'var(--al-tarjeta)', color: 'var(--al-texto)', font: '800 12.5px Nunito,sans-serif', cursor: 'pointer' }
