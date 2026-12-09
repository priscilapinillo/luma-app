'use client'
// Cuaderno para crear un curso (Altar, Premium). Acompaña el proceso: idea, garabato, duda, cambio de rumbo y vuelta atrás.
// Sin orden obligatorio, sin fechas ni cronogramas. Se puede ir y volver a cualquiera de las 7 estaciones.
//
// QUÉ DEBE HACER, PASO A PASO
// 1. Mostrar arriba una frase acompañante por estación (con "Otra frase") y el camino de 7 estaciones (la actual late).
// 2. Cada estación se abre con un deslizamiento corto. Todo se guarda solo 2 s después de dejar de tocar (useGuardado).
// 3. La chispa: la idea; cada cambio guardado es una versión; se puede volver a una (crea una versión nueva).
// 4. Garabatear: "Abrir pizarra libre" (una sola, enlazada) y "Lo que rescaté de mi hoja" (una idea por línea, tachables).
// 5. El objetivo: "Quiero un curso de ___ para ___ que les enseñe a ___" (se puede dejar incompleta); historial.
// 6. La forma: formatos (ninguno, uno o varios), cantidad de módulos (1 a 20), para quién, de qué hablar.
// 7. Los módulos: título + Documento o Pizarra del Altar (se crean enlazados), subir/bajar, estado de cada uno.
// 8. Las dudas: cómo te cae hoy (un registro por día), diario y cajón de descartados (todo se restaura).
// 9. El cierre: dejarlo madurar o guardarlo como borrador. "Armarlo en Luma Cursos" figura como "Pronto".
//
// LAS FORMAS DE ROMPERSE Y CÓMO SE EVITAN
//  1-2. Doble toque / 100 toques: useAccionUnica en todo lo que crea algo; el id del documento/pizarra se genera ANTES
//       de crearlo, así repetir el pedido no crea dos (la base responde "ya existe" y se usa ese).
//  3.   Carga lenta: la página muestra "Cargando…"; los estados de los módulos muestran "Revisando…" hasta saberlo.
//  4.   Falla al guardar: el indicador lo dice y se toca para reintentar; los errores de la base se explican (mensajeCuaderno).
//  5.   Sin conexión: lo escrito queda en la pantalla y se guarda al volver internet ("Sin conexión: se guarda cuando vuelva").
//  6.   Vacío o poco: cada estación tiene su texto de arranque y ejemplos en gris; nada se guarda vacío.
//  7.   Mucho texto: topes con contador visible; el campo no deja escribir de más (nunca recorta en silencio).
//  8.   Datos raros o viejos: normalizar() completa todo con valores seguros.
//  9.   Textos larguísimos sin espacios: overflow-wrap:anywhere en títulos, chips y listas.
//  10.  Modo oscuro: todos los colores de la estructura salen de las variables del Altar (--al-*).
//  11.  Celu chico: estaciones en grilla que se acomoda; botones de 44 px o más; subir/bajar en vez de arrastrar.
//  12.  Plan vencido o Básico: lo frena la página (candado "Ver Premium") y la base; no se borra nada.
//  13.  Cerrar a mitad / volver: la estación actual se guarda con el cuaderno; al volver abre donde estabas.
//  14.  Dos dispositivos: cada guardado lleva versión; si cambió en otro lado, pregunta con cuál quedarse.
//  15.  La fuente no carga: Fraunces → Georgia; Nunito → system-ui.
//  16.  Accesibilidad: botones reales con aria-pressed / aria-current, etiquetas en cada campo, foco visible,
//       sin animaciones con "reducir movimiento".
//  17.  Efecto dominó: si el documento o la pizarra de un módulo está en la papelera, el módulo lo dice y ofrece
//       recuperarlo o crear otro; si se borró para siempre, el módulo vuelve a "Sin empezar". Nunca un enlace roto.
//  +    Otra cuenta: la base solo deja enlazar documentos y pizarras de la misma cuenta (trigger del SQL).
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Check, CloudOff, Loader2, AlertCircle, FileText, LayoutGrid, ChevronUp, ChevronDown, RotateCcw, Trash2, Minus, Plus, Strikethrough, ExternalLink, X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { toast } from '@/components/ToastProvider'
import { useGuardado } from '@/components/altar/useGuardado'
import { useAccionUnica } from '@/lib/useAccionUnica'
import { datosIniciales, fechaLocal, mensajeAltar } from '@/lib/altar'
import { mensajeDocumento } from '@/lib/documento'
import {
  ESTACIONES, FORMATOS, FRASES, HUMORES, MENSAJE_RACHA, RESPUESTA_HUMOR, TOPES, alternarFormato, cambiarCantidad, editarRescatada,
  enlazarClase, guardarIdea, guardarObjetivo, ideaActual, moverModulo, normalizar, rachaNoConvence, registrarDuda, restaurar,
  soltarClase, sumarRescatada, tacharRescatada, tituloModulo, volverAVersion, mensajeCuaderno, sumarClase, tituloClase, moverClase, descartarClase,
  ESTADOS_CLASE, estadoClase, tacharClase, progreso, type EstadoClase,
  type DatosCuaderno, type Modulo, type Clase, type Ref,
} from '@/lib/cuaderno'

export type FilaCuaderno = { id: string; user_id: string; nombre: string; datos: unknown; version: number; estado: string; borrada_en: string | null; created_at: string; updated_at: string }
type EstadoRef = 'ok' | 'papelera' | 'no_existe' | 'revisando'

const nuevoUuid = () => crypto.randomUUID()
const fechaCorta = (iso: string) => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '' }
const diaCorto = (dia: string) => { const t = Date.parse(dia + 'T12:00:00-03:00'); return Number.isFinite(t) ? new Date(t).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' }) : dia }
const PASTEL = ['#F7ECD3', '#E2EDE4', '#DFE5F2', '#F6E4E2', '#ECE7F2'] // cristales del Altar (papel claro también en modo oscuro)

export default function CuadernoCurso({ fila, onPapelera }: { fila: FilaCuaderno; onPapelera: () => void }) {
  const router = useRouter()
  const g = useGuardado({ id: fila.id, nombre: fila.nombre, datos: normalizar(fila.datos), version: fila.version }, { tabla: 'luma_cursos_cuaderno', mensaje: mensajeCuaderno })
  const d = useMemo(() => normalizar(g.datos), [g.datos])
  const cambiar = useCallback((nuevo: DatosCuaderno, grupo?: string) => g.cambiar(nuevo, grupo), [g])
  const { correr, ocupado } = useAccionUnica(500)
  const [frase, setFrase] = useState(0)
  const [estados, setEstados] = useState<Record<string, EstadoRef>>({})
  const [estadoCuaderno, setEstadoCuaderno] = useState(fila.estado)
  const ahora = () => new Date().toISOString()
  const hoy = fechaLocal()

  const ir = (n: number) => { setFrase(0); if (n !== d.etapa) cambiar({ ...d, etapa: n }, 'etapa') }

  // Estado de los documentos y pizarras enlazados (efecto dominó con la papelera del Altar)
  const refs = useMemo(() => {
    const r: Ref[] = d.modulos.flatMap(m => m.clases.map(c => c.ref)).filter((x): x is Ref => !!x)
    if (d.pizarraId) r.push({ tipo: 'pizarra', id: d.pizarraId })
    return r
  }, [d.modulos, d.pizarraId])
  const claveRefs = refs.map(r => r.tipo + r.id).sort().join(',')
  useEffect(() => {
    if (!refs.length) return
    let vivo = true
    const revisar = async () => {
      const s = createClient()
      const ids = (t: Ref['tipo']) => refs.filter(r => r.tipo === t).map(r => r.id)
      const [docs, pizs] = await Promise.all([
        ids('documento').length ? s.from('documentos').select('id, borrada_en').in('id', ids('documento')) : Promise.resolve({ data: [], error: null }),
        ids('pizarra').length ? s.from('pizarras').select('id, borrada_en').in('id', ids('pizarra')) : Promise.resolve({ data: [], error: null }),
      ])
      if (!vivo) return
      const nuevo: Record<string, EstadoRef> = {}
      for (const [res, lista] of [[docs, ids('documento')], [pizs, ids('pizarra')]] as const) {
        if (res.error) continue // sin conexión o error: no se toca nada (nunca se suelta un enlace por un error de red)
        for (const id of lista) {
          const f = (res.data || []).find((x: { id: string }) => x.id === id) as { borrada_en: string | null } | undefined
          nuevo[id] = !f ? 'no_existe' : f.borrada_en ? 'papelera' : 'ok'
        }
      }
      setEstados(nuevo)
    }
    revisar()
    const alVolver = () => { if (document.visibilityState === 'visible') revisar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { vivo = false; document.removeEventListener('visibilitychange', alVolver) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveRefs])
  // si algo se borró para siempre, el módulo vuelve a "Sin empezar" (y la pizarra de garabatos se suelta)
  useEffect(() => {
    let nuevo = d, cambio = false
    for (const m of d.modulos) for (const c of m.clases) if (c.ref && estados[c.ref.id] === 'no_existe') { nuevo = soltarClase(nuevo, m.id, c.id); cambio = true }
    if (d.pizarraId && estados[d.pizarraId] === 'no_existe') { nuevo = { ...nuevo, pizarraId: null }; cambio = true }
    if (cambio) cambiar(nuevo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estados])

  // ── crear documento o pizarra enlazado (una sola vez aunque se toque mil veces)
  async function crear(tipo: Ref['tipo'], nombre: string): Promise<string | null> {
    const id = nuevoUuid()
    const s = createClient()
    const { error } = tipo === 'documento'
      ? await s.from('documentos').insert({ id, nombre: nombre.slice(0, 80), datos: { html: '<p><br></p>' } })
      : await s.from('pizarras').insert({ id, nombre: nombre.slice(0, 80), plantilla: 'libre', datos: datosIniciales('libre') })
    if (error && error.code !== '23505') { toast((tipo === 'documento' ? mensajeDocumento(error) : mensajeAltar(error)).texto, 'error'); return null }
    return id
  }
  // ?curso=… hace que el botón de volver del documento o la pizarra lleve a este cuaderno (la "carpeta" del curso)
  const urlRef = (r: Ref) => (r.tipo === 'documento' ? `/altar/documento/${r.id}` : `/altar/${r.id}`) + `?curso=${fila.id}`
  const abrirRef = (r: Ref) => router.push(urlRef(r))
  const recuperarRef = (r: Ref) => correr(async () => {
    const { error } = await createClient().from(r.tipo === 'documento' ? 'documentos' : 'pizarras').update({ borrada_en: null }).eq('id', r.id)
    if (error) { toast('No se pudo recuperar. Probá de nuevo.', 'error'); return }
    setEstados(e => ({ ...e, [r.id]: 'ok' })); toast('Recuperado ✓')
  })

  const abrirPizarra = () => correr(async () => {
    if (d.pizarraId && estados[d.pizarraId] === 'ok') { abrirRef({ tipo: 'pizarra', id: d.pizarraId }); return }
    if (d.pizarraId && estados[d.pizarraId] === 'papelera') { toast('Tu pizarra de garabatos está en la papelera: recuperala desde acá abajo o creá otra.', 'info'); return }
    const id = await crear('pizarra', `Garabatos · ${g.nombre}`)
    if (!id) return
    cambiar({ ...d, pizarraId: id })
    await g.guardar() // el enlace queda guardado antes de salir
    router.push(`/altar/${id}`)
  })

  // Una clase se escribe en un documento o en una pizarra. Se crea uno solo (aunque se toque mil veces) y se abre.
  const elegirTipo = (m: Modulo, n: number, c: Clase, k: number, tipo: Ref['tipo']) => correr(async () => {
    if (c.ref?.tipo === tipo && estados[c.ref.id] !== 'papelera') { abrirRef(c.ref); return }
    if (c.ref && c.ref.tipo !== tipo && !window.confirm(`¿Pasar esta clase a ${tipo === 'documento' ? 'Documento' : 'Pizarra'}? Lo que hiciste queda guardado como «versión anterior»: no se convierte ni se borra.`)) return
    const nombre = `${c.titulo.trim() || `Clase ${k}`} · ${m.titulo.trim() || `Módulo ${n}`}`
    const id = await crear(tipo, nombre)
    if (!id) return
    cambiar(enlazarClase(d, m.id, c.id, { tipo, id }))
    await g.guardar()
    toast(tipo === 'documento' ? 'Documento creado ✓' : 'Pizarra creada ✓')
    router.push(urlRef({ tipo, id }))
  })

  // ── Crear el curso en Luma Cursos (borrador, sin publicar). TODO O NADA y sin duplicar:
  // 1) se elige el id del curso y se guarda en el cuaderno ANTES de crearlo (si se corta, el reintento usa el mismo id);
  // 2) se crean curso, módulos y clases (con el texto de cada documento); 3) si algo falla, se borra lo creado.
  const [cursoListo, setCursoListo] = useState<string | null>(null)
  useEffect(() => {
    if (!d.cursoId) return
    let vivo = true
    createClient().from('courses').select('id').eq('id', d.cursoId).maybeSingle().then(({ data, error }) => {
      if (!vivo || error) return
      setCursoListo(data ? d.cursoId : null)
    }, () => {})
    return () => { vivo = false }
  }, [d.cursoId])
  const crearCurso = () => correr(async () => {
    if (cursoListo) { router.push(`/courses/${cursoListo}`); return }
    if (!d.modulos.length) { toast('Primero armá al menos un módulo en «Los módulos».', 'info'); ir(5); return }
    const s = createClient()
    const cursoId = d.cursoId || nuevoUuid()
    if (!d.cursoId) { cambiar({ ...d, cursoId }); await g.guardar() }
    const { data: ya } = await s.from('courses').select('id').eq('id', cursoId).maybeSingle()
    if (ya) { setCursoListo(cursoId); toast('Tu curso ya estaba creado: lo abrimos.'); router.push(`/courses/${cursoId}`); return }
    const { data: { user } } = await s.auth.getUser()
    if (!user) { toast('Tu sesión se cerró. Entrá de nuevo.', 'error'); return }
    const obj = d.objetivo[d.objetivo.length - 1]
    const frase = obj ? `Un curso de ${obj.curso || '…'} para ${obj.para || '…'} que les enseña a ${obj.ensena || '…'}.` : ''
    const base = (g.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 60)) || 'mi-curso'
    let creado = false
    try {
      let error: { code?: string; message?: string } | null = null
      for (let i = 1; i <= 6; i++) {
        const r = await s.from('courses').insert({
          id: cursoId, user_id: user.id, titulo: g.nombre.trim().slice(0, 120), slug: i === 1 ? base : `${base}-${i}`,
          descripcion_corta: frase || null, descripcion_larga: d.forma.temas || null, precio: 0, modalidad: 'unico',
          nivel: 'principiante', idioma: 'Español', estado: 'borrador',
          para_quien: d.forma.paraQuien.trim() ? [d.forma.paraQuien.trim()] : [], que_aprenderas: obj?.ensena ? [obj.ensena] : [], requisitos: [],
        })
        error = r.error
        if (!error || error.code !== '23505') break
      }
      if (error) throw error
      creado = true
      for (const [i, m] of d.modulos.entries()) {
        const { data: mod, error: eM } = await s.from('modules').insert({ course_id: cursoId, titulo: m.titulo.trim() || `Módulo ${i + 1}`, descripcion: null, orden: i }).select('id').single()
        if (eM || !mod) throw eM || new Error('modulo')
        for (const [k, c] of m.clases.entries()) {
          let texto: string | null = null
          if (c.ref?.tipo === 'documento') {
            const { data: doc } = await s.from('documentos').select('datos').eq('id', c.ref.id).maybeSingle()
            texto = htmlATexto((doc?.datos as { html?: string } | null)?.html || '') || null
          }
          const { error: eL } = await s.from('lessons').insert({
            module_id: mod.id, titulo: c.titulo.trim() || `Clase ${k + 1}`, tipo: 'texto', contenido_texto: texto, orden: k,
            es_preview: false, descripcion: c.ref?.tipo === 'pizarra' ? 'Esta clase la armaste como pizarra en tu Altar.' : null,
          })
          if (eL) throw eL
        }
      }
      setCursoListo(cursoId)
      toast('Tu curso quedó creado como borrador en Luma Cursos ✓')
    } catch (e) {
      console.error('cuaderno: crear curso', e)
      if (creado) {
        // todo o nada: se borra lo que se llegó a crear
        const { data: mods } = await s.from('modules').select('id').eq('course_id', cursoId)
        const ids = (mods || []).map((x: { id: string }) => x.id)
        if (ids.length) await s.from('lessons').delete().in('module_id', ids)
        await s.from('modules').delete().eq('course_id', cursoId)
        await s.from('courses').delete().eq('id', cursoId)
      }
      cambiar({ ...normalizar(g.datos), cursoId: null })
      toast('No pudimos crear el curso. No quedó nada a medias: probá de nuevo en un rato.', 'error')
    }
  })

  const mandarAPapelera = () => correr(async () => {
    if (!window.confirm('¿Mandar este cuaderno a la papelera? Lo podés recuperar durante 30 días. Sus documentos y pizarras no se tocan.')) return
    if (!(await g.actualizar({ borrada_en: ahora() }))) { toast('No se pudo mandar a la papelera. Probá de nuevo.', 'error'); return }
    toast('Mandado a la papelera.', 'info'); onPapelera()
  })
  const cambiarEstado = (nuevo: 'borrador' | 'madurando') => correr(async () => {
    if (!(await g.actualizar({ estado: nuevo }))) { toast('No se pudo guardar. Probá de nuevo.', 'error'); return }
    setEstadoCuaderno(nuevo)
    toast(nuevo === 'madurando' ? 'Lo dejás madurar. Acá te espera, tal cual ✓' : 'Guardado como borrador ✓')
  })

  const frases = FRASES[d.etapa] || FRASES[1]
  const IcoEstado = g.estado === 'guardado' ? Check : g.estado === 'guardando' || g.estado === 'pendiente' ? Loader2 : g.estado === 'sinred' ? CloudOff : AlertCircle
  const textoEstado = g.estado === 'sinred' ? 'Sin conexión: se guarda cuando vuelva' : g.textoEstado
  const cambiosIdea = Math.max(0, d.idea.length - 1)

  return (
    <div className="cu" style={{ maxWidth: 1080, margin: '0 auto', padding: '22px 16px 70px' }}>
      <style>{ESTILOS}</style>

      {/* cabecera */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Link href="/altar" className="cu-btn cu-btn-sec" style={{ paddingLeft: 12 }}><ArrowLeft size={16} /> Altar</Link>
        <span style={{ flex: 1 }} />
        <button type="button" className="cu-estado" data-estado={g.estado} onClick={() => { if (g.estado === 'error' || g.estado === 'sinred') { g.setAviso(null); g.guardar() } }} aria-live="polite">
          <IcoEstado size={13} className={g.estado === 'guardando' || g.estado === 'pendiente' ? 'cu-girar' : undefined} /> {textoEstado}
        </button>
        <button type="button" className="cu-btn cu-btn-sec" onClick={mandarAPapelera} disabled={ocupado} aria-label="Mandar a la papelera"><Trash2 size={16} /></button>
      </div>
      {g.aviso && <div className="cu-aviso" role="alert">{g.aviso.texto}</div>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 18 }}>
        <div style={{ flex: '1 1 420px', minWidth: 0 }}>
          <div className="cu-eyebrow">Altar de ideas · Crear un curso</div>
          <NombreEditable nombre={g.nombre} onGuardar={async n => { if (!(await g.renombrar(n))) toast('No se pudo cambiar el nombre. Probá de nuevo.', 'error') }} />
          <div className="cu-gris" style={{ fontSize: 15 }}>
            {cambiosIdea > 0 ? `Tu idea ya cambió ${cambiosIdea} ${cambiosIdea === 1 ? 'vez' : 'veces'}. Es parte del proceso: todo queda guardado.` : 'Empezá por donde quieras. Todo queda guardado.'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="cu-chip" style={{ background: 'var(--al-suave)', color: 'var(--al-texto)' }}>Premium</span>
          <span className="cu-chip" style={{ background: '#F7ECD3', color: '#5A4416' }}>{estadoCuaderno === 'madurando' ? 'Madurando' : 'En borrador'}</span>
        </div>
      </div>

      {/* frase acompañante */}
      <div className="cu-card" style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap', marginBottom: 18 }}>
        <div className="cu-orbe" aria-hidden="true" />
        <p key={d.etapa + '-' + frase} className="al-f cu-entra" style={{ flex: '1 1 300px', fontSize: 21, lineHeight: 1.4, margin: 0 }}>{frases[frase % frases.length]}</p>
        <button type="button" className="cu-btn cu-btn-suave" onClick={() => setFrase(f => f + 1)}>Otra frase</button>
      </div>

      {/* camino de estaciones */}
      <nav aria-label="Estaciones del cuaderno" style={{ marginBottom: 20 }}>
        <div className="cu-camino" aria-hidden="true" />
        <div className="cu-estaciones">
          {ESTACIONES.map((nombre, i) => {
            const n = i + 1, act = n === d.etapa
            return (
              <button key={n} type="button" onClick={() => ir(n)} aria-current={act ? 'step' : undefined} className={`cu-estacion${act ? ' act cu-late' : ''}`}>
                <span className="cu-est-num">Estación {n}</span>
                <span className="cu-est-nom">{nombre}</span>
              </button>
            )
          })}
        </div>
        <div className="cu-gris" style={{ fontSize: 13, marginTop: 10 }}>Podés ir y volver a cualquier estación cuando quieras. No hay orden obligatorio ni fechas.</div>
      </nav>

      <section key={d.etapa} className="cu-entra" aria-label={`Estación ${d.etapa}: ${ESTACIONES[d.etapa - 1]}`}>
        {d.etapa === 1 && <Chispa d={d} cambiar={cambiar} ahora={ahora} />}
        {d.etapa === 2 && <Garabatear d={d} cambiar={cambiar} ahora={ahora} estadoPizarra={d.pizarraId ? estados[d.pizarraId] || 'revisando' : null} abrirPizarra={abrirPizarra} ocupado={ocupado}
          recuperar={() => d.pizarraId && recuperarRef({ tipo: 'pizarra', id: d.pizarraId })} crearOtra={() => { cambiar({ ...d, pizarraId: null }); toast('Listo: tocá «Abrir pizarra libre» para empezar otra.') }} />}
        {d.etapa === 3 && <Objetivo d={d} cambiar={cambiar} ahora={ahora} />}
        {d.etapa === 4 && <Forma d={d} cambiar={cambiar} ahora={ahora} />}
        {d.etapa === 5 && <Modulos d={d} cambiar={cambiar} ahora={ahora} estados={estados} elegirTipo={elegirTipo} recuperar={recuperarRef} ocupado={ocupado} ir={ir} urlRef={urlRef} />}
        {d.etapa === 6 && <Dudas d={d} cambiar={cambiar} hoy={hoy} />}
        {d.etapa === 7 && (
          <div className="cu-cierre">
            <div className="cu-eyebrow" style={{ color: 'var(--al-oro)' }}>7 · El cierre</div>
            <h2 className="al-f" style={{ fontSize: 34, lineHeight: 1.2, margin: 0, maxWidth: 720 }}>¿Lo convertimos en un curso?</h2>
            <p style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.5, maxWidth: 640, margin: 0, opacity: .85 }}>No hay respuesta equivocada. Podés dejarlo madurar, o guardarlo como borrador en Luma Cursos (sin publicar) con tus módulos y clases ya armados.</p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button type="button" className="cu-btn cu-btn-lav" onClick={() => cambiarEstado('madurando')} disabled={ocupado} aria-pressed={estadoCuaderno === 'madurando'}>Todavía no, lo dejo madurar</button>
              <button type="button" className="cu-btn cu-btn-oro" onClick={crearCurso} disabled={ocupado}>{ocupado ? 'Creando tu curso…' : cursoListo ? 'Abrir mi curso en Luma Cursos' : 'Guardar como borrador en Luma Cursos'}</button>
            </div>
            <div className="cu-pronto">{cursoListo
              ? 'Tu curso ya está en Luma Cursos como borrador: ahí le ponés precio, portada y lo publicás cuando quieras. El cuaderno queda acá, tal cual.'
              : 'Se crea en Luma Cursos sin publicar: el nombre, tu objetivo, los módulos y cada clase con el texto de su documento. Nadie lo ve hasta que lo publiques.'}</div>
          </div>
        )}
      </section>

      {g.conflicto && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(26,34,50,.35)', zIndex: 300, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div role="dialog" aria-modal="true" aria-label="Dos versiones" className="cu-entra" style={{ width: '100%', maxWidth: 520, background: 'var(--al-tarjeta)', borderRadius: '24px 24px 0 0', padding: '22px 18px calc(22px + env(safe-area-inset-bottom))' }}>
            <div className="al-f" style={{ fontSize: 22, marginBottom: 6 }}>Este cuaderno cambió en otro lado</div>
            <div className="cu-gris" style={{ fontSize: 14, marginBottom: 18 }}>Lo abriste en otro dispositivo (o en otra pestaña) y se guardó ahí. ¿Con cuál te quedás? La otra se pierde.</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button type="button" className="cu-btn" onClick={() => { g.resolverConflicto('mia'); toast('Te quedaste con la de acá.') }}>Quedarme con la de acá</button>
              <button type="button" className="cu-btn cu-btn-borde-claro" onClick={() => { g.resolverConflicto('otra'); toast('Trajimos la del otro dispositivo.') }}>Traer la del otro dispositivo</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── piezas chicas ───────────────────────────────────────────────────────────────────────────────
type P = { d: DatosCuaderno; cambiar: (n: DatosCuaderno, grupo?: string) => void; ahora: () => string }

function Contador({ n, tope }: { n: number; tope: number }) {
  return <span className="cu-contador" data-lleno={n >= tope ? '1' : undefined} aria-live="polite">{n}/{tope}</span>
}

function NombreEditable({ nombre, onGuardar }: { nombre: string; onGuardar: (n: string) => void }) {
  const [v, setV] = useState(nombre)
  const [antes, setAntes] = useState(nombre)
  if (nombre !== antes) { setAntes(nombre); setV(nombre) }
  return (
    <textarea aria-label="Nombre del cuaderno" className="al-f cu-nombre" rows={1} value={v} maxLength={TOPES.nombre}
      onChange={e => setV(e.target.value.replace(/\n/g, ' '))} onBlur={() => { const t = v.trim(); if (!t) setV(nombre); else if (t !== nombre) onGuardar(t) }}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLTextAreaElement).blur() } }} />
  )
}

function Chispa({ d, cambiar, ahora }: P) {
  const actual = ideaActual(d)
  const [texto, setTexto] = useState(actual)
  const [antes, setAntes] = useState(actual)
  if (actual !== antes) { setAntes(actual); setTexto(actual) }
  const guardar = () => { const n = guardarIdea(d, texto, ahora()); if (n !== d) { cambiar(n); toast('Versión guardada ✓') } }
  return (
    <div className="cu-grid">
      <div className="cu-card cu-col">
        <div className="cu-eyebrow">1 · La chispa</div>
        <div className="cu-gris">Te levantaste y se te ocurrió algo. Anotala tal cual, sin pulir.</div>
        <label className="cu-sr" htmlFor="cu-idea">Tu idea</label>
        <textarea id="cu-idea" className="al-f cu-input cu-idea" rows={3} maxLength={TOPES.idea} value={texto} placeholder="¿Y si hago un curso de péndulo?"
          onChange={e => setTexto(e.target.value)} onBlur={guardar} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="cu-btn" onClick={guardar} disabled={!texto.trim() || texto.trim() === actual}>Guardar esta versión</button>
          <Contador n={texto.length} tope={TOPES.idea} />
        </div>
        <div className="cu-gris" style={{ fontSize: 14 }}>Tu idea puede deformarse con el tiempo, o no. Cada cambio queda guardado como versión.</div>
      </div>
      <div className="cu-card cu-col">
        <div style={{ fontSize: 16, fontWeight: 900 }}>Cómo fue cambiando tu idea</div>
        {d.idea.length === 0 && <div className="cu-gris">Todavía no hay versiones: la primera aparece acá cuando la guardes.</div>}
        {[...d.idea].map((v, i) => ({ v, i })).reverse().map(({ v, i }) => {
          const ult = i === d.idea.length - 1
          return (
            <div key={i} className="cu-version" style={{ background: PASTEL[i % PASTEL.length], border: ult ? '2px solid #D6A6A5' : '2px solid transparent' }}>
              <div style={{ minWidth: 0 }}><b>Versión {i + 1} · {ult ? 'actual' : fechaCorta(v.f)}</b><br />{v.t}</div>
              {!ult && <button type="button" className="cu-mini" onClick={() => { cambiar(volverAVersion(d, i, ahora())); toast('Volviste a esa versión: quedó como versión nueva ✓') }}><RotateCcw size={13} /> Volver a esta</button>}
            </div>
          )
        })}
        {d.idea.length > 1 && <div className="cu-gris" style={{ fontSize: 14 }}>Podés volver a cualquier versión: se suma como una nueva, nunca pisa las otras.</div>}
      </div>
    </div>
  )
}

function Garabatear({ d, cambiar, ahora, estadoPizarra, abrirPizarra, ocupado, recuperar, crearOtra }: P & {
  estadoPizarra: 'ok' | 'papelera' | 'no_existe' | 'revisando' | null; abrirPizarra: () => void; ocupado: boolean; recuperar: () => void; crearOtra: () => void
}) {
  const [nueva, setNueva] = useState('')
  const [editando, setEditando] = useState<{ id: string; t: string } | null>(null)
  const sumar = () => {
    const r = sumarRescatada(d, nueva)
    if (r.motivo === 'repetida') { toast('Esa idea ya está en tu lista.', 'info'); return }
    if (r.motivo === 'tope') { toast(`Llegaste a ${TOPES.rescatadas} ideas. Tachá alguna para sumar otra.`, 'info'); return }
    if (r.motivo === 'vacia') return
    cambiar(r.datos); setNueva('')
  }
  return (
    <div className="cu-grid">
      <div className="cu-card cu-col">
        <div className="cu-eyebrow">2 · Garabatear</div>
        <div className="al-f" style={{ fontSize: 26, lineHeight: 1.25 }}>Agarrá una hoja y una birome.</div>
        <div className="cu-gris" style={{ fontSize: 16, lineHeight: 1.5 }}>Hay cosas que no se piensan escribiendo prolijo: se garabatean, se tachan, se flechan. Hacelo a mano y, cuando algo te sirva, pasalo a una nota de la pizarra o a tu lista de acá abajo.</div>
        {estadoPizarra === 'papelera' ? (
          <div className="cu-aviso-suave">Tu pizarra de garabatos está en la papelera.
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <button type="button" className="cu-mini" onClick={recuperar} disabled={ocupado}><RotateCcw size={13} /> Recuperarla</button>
              <button type="button" className="cu-mini" onClick={crearOtra}>Empezar otra</button>
            </div>
          </div>
        ) : (
          <div><button type="button" className="cu-btn" onClick={abrirPizarra} disabled={ocupado || estadoPizarra === 'revisando'}>
            <LayoutGrid size={16} /> {ocupado ? 'Abriendo…' : d.pizarraId ? 'Abrir mi pizarra de garabatos' : 'Abrir pizarra libre'}
          </button></div>
        )}
        <div style={{ borderTop: '1.5px solid var(--al-borde)', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="al-f" style={{ fontSize: 20 }}>Lo que rescaté de mi hoja</div>
          <div className="cu-gris" style={{ fontSize: 14 }}>Una idea por línea. Después las ves al lado cuando armás tu objetivo.</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <label className="cu-sr" htmlFor="cu-rescatar">Sumar una idea</label>
            <input id="cu-rescatar" className="cu-input" style={{ flex: '1 1 200px' }} maxLength={TOPES.rescatada} value={nueva} placeholder="+ Sumar una idea"
              onChange={e => setNueva(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); sumar() } }} />
            <button type="button" className="cu-btn cu-btn-suave" onClick={sumar} disabled={!nueva.trim()}>Sumar</button>
          </div>
          {nueva.length > TOPES.rescatada * 0.8 && <Contador n={nueva.length} tope={TOPES.rescatada} />}
          <ul className="cu-chips" aria-label="Ideas rescatadas">
            {d.rescatadas.map((r, i) => (
              <li key={r.id} className="cu-chip-idea" style={{ background: PASTEL[i % PASTEL.length] }}>
                {editando?.id === r.id ? (
                  <input aria-label="Editar idea" autoFocus className="cu-input-chip" maxLength={TOPES.rescatada} value={editando.t}
                    onChange={e => setEditando({ id: r.id, t: e.target.value })}
                    onBlur={() => { cambiar(editarRescatada(d, r.id, editando.t)); setEditando(null) }}
                    onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEditando(null) }} />
                ) : (
                  <button type="button" className="cu-chip-texto" onClick={() => setEditando({ id: r.id, t: r.t })} aria-label={`Editar: ${r.t}`}>{r.t}</button>
                )}
                <button type="button" className="cu-chip-tachar" aria-label={`Tachar: ${r.t} (va al cajón de descartados)`} onClick={() => { cambiar(tacharRescatada(d, r.id, ahora())); toast('Tachada: quedó en el cajón de descartados.') }}><Strikethrough size={14} /></button>
              </li>
            ))}
          </ul>
          {d.rescatadas.length === 0 && <div className="cu-gris" style={{ fontSize: 14 }}>Todavía no rescataste ninguna. Ejemplos: «limpiezas con péndulo», «mamás con poco tiempo».</div>}
        </div>
      </div>
    </div>
  )
}

function Objetivo({ d, cambiar, ahora }: P) {
  const ult = d.objetivo[d.objetivo.length - 1]
  const [o, setO] = useState({ curso: ult?.curso || '', para: ult?.para || '', ensena: ult?.ensena || '' })
  const igual = ult && o.curso.trim() === ult.curso && o.para.trim() === ult.para && o.ensena.trim() === ult.ensena
  const guardar = () => { const n = guardarObjetivo(d, o, ahora()); if (n !== d) { cambiar(n); toast('Frase guardada ✓') } }
  const hueco = (k: keyof typeof o, ph: string, fondo: string) => (
    <input aria-label={ph} className="al-f cu-hueco" style={{ background: fondo }} maxLength={TOPES.objetivoParte} value={o[k]} placeholder={ph}
      onChange={e => setO({ ...o, [k]: e.target.value })} size={Math.max(8, Math.min(28, o[k].length + 1))} />
  )
  return (
    <div className="cu-card cu-col">
      <div className="cu-eyebrow">3 · Tu objetivo en una frase</div>
      <p className="al-f" style={{ fontSize: 'clamp(22px,4.4vw,30px)', lineHeight: 1.7, margin: 0 }}>
        Quiero un curso de {hueco('curso', 'péndulo', '#F7ECD3')} para {hueco('para', 'madres solteras', '#F6E4E2')} que les enseñe a {hueco('ensena', 'limpiar sus energías', '#E2EDE4')}.
      </p>
      <div><button type="button" className="cu-btn" onClick={guardar} disabled={!!igual || !(o.curso.trim() || o.para.trim() || o.ensena.trim())}>Guardar esta frase</button></div>
      {d.rescatadas.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <span style={{ fontSize: 14, fontWeight: 900, color: 'var(--al-acento)' }}>Tus ideas rescatadas:</span>
          {d.rescatadas.map((r, i) => <span key={r.id} className="cu-chip" style={{ background: PASTEL[i % PASTEL.length], color: '#27344A' }}>{r.t}</span>)}
        </div>
      )}
      <div className="cu-gris" style={{ fontSize: 15 }}>Se puede guardar incompleta. Si mañana te parece otra cosa, la reescribís: la anterior queda en tu historial.</div>
      {d.objetivo.length > 1 && (
        <details>
          <summary style={{ cursor: 'pointer', fontWeight: 900 }}>Historial ({d.objetivo.length})</summary>
          <ul style={{ margin: '10px 0 0', paddingLeft: 18 }}>
            {[...d.objetivo].reverse().map((v, i) => <li key={i} style={{ marginBottom: 6, overflowWrap: 'anywhere' }}><b>{fechaCorta(v.f)}:</b> Quiero un curso de {v.curso || '___'} para {v.para || '___'} que les enseñe a {v.ensena || '___'}.</li>)}
          </ul>
        </details>
      )}
    </div>
  )
}

function Forma({ d, cambiar, ahora }: P) {
  const [preguntar, setPreguntar] = useState<{ n: number; nombres: string[] } | null>(null)
  const cant = d.forma.cantidad || d.modulos.length || 0
  const pedir = (n: number) => {
    const r = cambiarCantidad(d, n, ahora())
    if (r.conContenido.length) { setPreguntar({ n, nombres: r.conContenido.map((m, k) => m.titulo || `Módulo ${n + k + 1}`) }); return }
    cambiar(r.datos)
  }
  return (
    <div className="cu-grid">
      <div className="cu-card cu-col">
        <div className="cu-eyebrow">4 · La forma</div>
        <div style={{ fontSize: 18, fontWeight: 900 }}>¿Cómo lo darías?</div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }} role="group" aria-label="Formatos">
          {FORMATOS.map(f => {
            const on = d.forma.formatos.includes(f.id)
            return <button key={f.id} type="button" aria-pressed={on} className={`cu-toggle${on ? ' on' : ''}`} onClick={() => cambiar(alternarFormato(d, f.id))}>{f.nombre}</button>
          })}
        </div>
        <div className="cu-gris" style={{ fontSize: 14 }}>Podés elegir más de uno o dejarlo abierto.</div>
      </div>
      <div className="cu-card cu-col">
        <div style={{ fontSize: 18, fontWeight: 900 }}>¿Cuántos módulos?</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button type="button" className="cu-redondo" aria-label="Un módulo menos" disabled={cant <= 1} onClick={() => pedir(cant - 1)}><Minus size={18} /></button>
          <span className="al-f" style={{ fontSize: 56, color: 'var(--al-acento)', lineHeight: 1, minWidth: 64, textAlign: 'center' }} aria-live="polite">{cant || '–'}</span>
          <button type="button" className="cu-redondo" aria-label="Un módulo más" disabled={cant >= TOPES.modulos} onClick={() => pedir(cant + 1)}><Plus size={18} /></button>
        </div>
        <div className="cu-gris" style={{ fontSize: 14 }}>Entre 1 y {TOPES.modulos}. Se puede cambiar cuando quieras.</div>
        {preguntar && (
          <div className="cu-aviso-suave cu-entra" role="alertdialog" aria-label="Módulos con contenido">
            Bajar a {preguntar.n} deja afuera módulos que ya tienen algo: <b>{preguntar.nombres.join(', ')}</b>. No se borra nada: van al cajón de descartados y los podés restaurar.
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <button type="button" className="cu-mini" onClick={() => { cambiar(cambiarCantidad(d, preguntar.n, ahora(), true).datos); setPreguntar(null); toast('Listo: quedaron en el cajón de descartados.') }}>Sí, al cajón</button>
              <button type="button" className="cu-mini" onClick={() => setPreguntar(null)}>Mejor no</button>
            </div>
          </div>
        )}
      </div>
      <div className="cu-card cu-col">
        <label htmlFor="cu-quien" style={{ fontSize: 18, fontWeight: 900 }}>¿Para quién es?</label>
        <textarea id="cu-quien" className="cu-input" rows={3} maxLength={TOPES.paraQuien} value={d.forma.paraQuien} placeholder="Madres solteras con poco tiempo que quieren armar algo propio…"
          onChange={e => cambiar({ ...d, forma: { ...d.forma, paraQuien: e.target.value } }, 'paraQuien')} />
        <Contador n={d.forma.paraQuien.length} tope={TOPES.paraQuien} />
        <label htmlFor="cu-temas" style={{ fontSize: 18, fontWeight: 900, marginTop: 6 }}>¿De qué te gustaría hablar?</label>
        <textarea id="cu-temas" className="cu-input" rows={3} maxLength={TOPES.temas} value={d.forma.temas} placeholder="Limpiezas, rutina simple, primer ingreso, cómo ofrecerlo…"
          onChange={e => cambiar({ ...d, forma: { ...d.forma, temas: e.target.value } }, 'temas')} />
        <Contador n={d.forma.temas.length} tope={TOPES.temas} />
      </div>
    </div>
  )
}

/** Texto de un documento del Altar para la clase del aula (el aula muestra texto con saltos de línea). */
function htmlATexto(html: string): string {
  if (!html || typeof DOMParser === 'undefined') return ''
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const lineas: string[] = []
  doc.body.querySelectorAll('h1,h2,h3,p,li,blockquote').forEach(el => {
    if (el.tagName === 'P' && el.closest('li')) return
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim()
    lineas.push(el.tagName === 'LI' ? `• ${t}` : t)
  })
  return lineas.join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 100000)
}

// Estación 5: cada módulo con su nombre y sus CLASES. Cada clase se escribe en un documento o una pizarra, que viven
// adentro de este curso (no aparecen sueltos en la lista del Altar): el curso es la carpeta.
function Modulos({ d, cambiar, ahora, estados, elegirTipo, recuperar, ocupado, ir, urlRef }: P & {
  estados: Record<string, EstadoRef>; elegirTipo: (m: Modulo, n: number, c: Clase, k: number, t: Ref['tipo']) => void
  recuperar: (r: Ref) => void; ocupado: boolean; ir: (n: number) => void; urlRef: (r: Ref) => string
}) {
  if (d.modulos.length === 0) return (
    <div className="cu-card cu-col" style={{ alignItems: 'flex-start' }}>
      <div className="cu-eyebrow">5 · Los módulos</div>
      <div className="al-f" style={{ fontSize: 24 }}>Todavía no hay módulos</div>
      <div className="cu-gris">Elegí cuántos querés (después se cambia), o empezá con tres.</div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" className="cu-btn" onClick={() => cambiar(cambiarCantidad(d, 3, ahora()).datos)}>Empezar con 3 módulos</button>
        <button type="button" className="cu-btn cu-btn-suave" onClick={() => ir(4)}>Ir a «La forma»</button>
      </div>
    </div>
  )
  return (
    <div className="cu-card cu-col">
      <div className="cu-eyebrow">5 · Los módulos y sus clases</div>
      <Avance d={d} />
      <div className="cu-gris" style={{ maxWidth: 760 }}>Cada módulo tiene sus clases. Cada clase se escribe en su propio documento (texto, guion, PDF) o en una pizarra (algo más visual). Todo queda guardado adentro de este curso, no suelto en tu Altar.</div>
      {d.modulos.map((m, i) => {
        const n = i + 1
        return (
          <div key={m.id} className="cu-modulo" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <div className="cu-num" aria-hidden="true">{n}</div>
              <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                <label className="cu-sr" htmlFor={`cu-mod-${m.id}`}>Nombre del módulo {n}</label>
                <input id={`cu-mod-${m.id}`} className="cu-input cu-input-mod" maxLength={TOPES.tituloModulo} value={m.titulo} placeholder={`Módulo ${n}`}
                  onChange={e => cambiar({ ...d, modulos: d.modulos.map(x => (x.id === m.id ? { ...x, titulo: e.target.value } : x)) }, 'mod-' + m.id)}
                  onBlur={e => cambiar(tituloModulo(d, m.id, e.target.value))} />
              </div>
              <span className="cu-est-mod">{(() => { const p = progreso([m]); return m.clases.length === 0 ? '0 clases' : `${p.terminadas} de ${p.total} terminadas` })()}</span>
              <button type="button" className="cu-redondo cu-chico" aria-label={`Subir el módulo ${n}`} disabled={i === 0} onClick={() => cambiar(moverModulo(d, m.id, -1))}><ChevronUp size={16} /></button>
              <button type="button" className="cu-redondo cu-chico" aria-label={`Bajar el módulo ${n}`} disabled={i === d.modulos.length - 1} onClick={() => cambiar(moverModulo(d, m.id, 1))}><ChevronDown size={16} /></button>
            </div>
            <ol className="cu-clases" aria-label={`Clases del módulo ${n}`}>
              {m.clases.map((c, j) => {
                const k = j + 1
                const est = c.ref ? estados[c.ref.id] || 'revisando' : null
                const textoEst = !c.ref ? 'Sin empezar' : est === 'papelera' ? 'En la papelera' : est === 'revisando' ? 'Revisando…' : 'Abierta'
                return (
                  <li key={c.id} className="cu-clase">
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className="cu-clase-num" aria-hidden="true">{n}.{k}</span>
                      <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                        <label className="cu-sr" htmlFor={`cu-cl-${c.id}`}>Nombre de la clase {k} del módulo {n}</label>
                        <input id={`cu-cl-${c.id}`} className={`cu-input cu-input-clase${c.tachada ? ' cu-tachada' : ''}`} maxLength={TOPES.tituloClase} value={c.titulo} placeholder={`Clase ${k}`}
                          onChange={e => cambiar(tituloClase(d, m.id, c.id, e.target.value, false), 'cl-' + c.id)}
                          onBlur={e => cambiar(tituloClase(d, m.id, c.id, e.target.value))} />
                      </div>
                      <EtiquetaClase estado={c.estado} onCambiar={e => { cambiar(estadoClase(d, m.id, c.id, e)); if (e === 'terminada') toast('¡Clase terminada! ✓') }} />
                    </div>
                    <span className="cu-est-mod" data-est={est || 'vacio'} style={{ fontSize: 12 }}>{c.ref ? (c.ref.tipo === 'documento' ? 'Documento · ' : 'Pizarra · ') : ''}{textoEst}</span>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      {(['documento', 'pizarra'] as const).map(t => (
                        <button key={t} type="button" aria-pressed={c.ref?.tipo === t} className={`cu-toggle cu-toggle-chico${c.ref?.tipo === t ? ' on' : ''}`} disabled={ocupado} onClick={() => elegirTipo(m, n, c, k, t)}>
                          {t === 'documento' ? <FileText size={14} /> : <LayoutGrid size={14} />} {c.ref?.tipo === t && est === 'ok' ? 'Abrir' : t === 'documento' ? 'Documento' : 'Pizarra'}
                          {c.ref?.tipo === t && est === 'ok' && <ExternalLink size={12} aria-hidden="true" />}
                        </button>
                      ))}
                      <span style={{ flex: 1 }} />
                      <button type="button" className="cu-redondo cu-chico" aria-label={`Subir la clase ${k}`} disabled={j === 0} onClick={() => cambiar(moverClase(d, m.id, c.id, -1))}><ChevronUp size={15} /></button>
                      <button type="button" className="cu-redondo cu-chico" aria-label={`Bajar la clase ${k}`} disabled={j === m.clases.length - 1} onClick={() => cambiar(moverClase(d, m.id, c.id, 1))}><ChevronDown size={15} /></button>
                      <button type="button" className="cu-mini" aria-pressed={c.tachada} onClick={() => cambiar(tacharClase(d, m.id, c.id))}><Strikethrough size={13} /> {c.tachada ? 'Destachar' : 'Tachar'}</button>
                      <button type="button" className="cu-mini" aria-label={`Sacar la clase ${k} (va al cajón de descartados)`} onClick={() => { cambiar(descartarClase(d, m.id, c.id, ahora())); toast(c.ref || c.titulo.trim() ? 'La clase quedó en el cajón de descartados.' : 'Clase quitada.') }}><X size={13} /> Sacar</button>
                    </div>
                    {c.anteriores.length > 0 && <span className="cu-gris" style={{ fontSize: 12.5 }}>{c.anteriores.length === 1 ? 'Tiene una versión anterior guardada' : `Tiene ${c.anteriores.length} versiones anteriores guardadas`}: {c.anteriores.map((a, x) => <a key={x} href={urlRef(a)} style={{ color: 'var(--al-acento)', fontWeight: 900, marginLeft: 4 }}>{a.tipo === 'documento' ? 'documento' : 'pizarra'} {x + 1}</a>)}</span>}
                    {est === 'papelera' && c.ref && (
                      <div className="cu-aviso-suave">Su {c.ref.tipo === 'documento' ? 'documento' : 'pizarra'} está en la papelera.
                        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                          <button type="button" className="cu-mini" onClick={() => recuperar(c.ref!)} disabled={ocupado}><RotateCcw size={13} /> Recuperar</button>
                          <button type="button" className="cu-mini" onClick={() => elegirTipo(m, n, { ...c, ref: null }, k, c.ref!.tipo)} disabled={ocupado}>Crear uno nuevo</button>
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
            <button type="button" className="cu-btn cu-btn-suave" style={{ alignSelf: 'flex-start' }} disabled={m.clases.length >= TOPES.clasesPorModulo}
              onClick={() => { const r = sumarClase(d, m.id); if (r.motivo) toast(`Un módulo puede tener hasta ${TOPES.clasesPorModulo} clases.`, 'info'); else cambiar(r.datos) }}>
              <Plus size={15} /> Sumar clase
            </button>
          </div>
        )
      })}
    </div>
  )
}

// Etiqueta de proceso de una clase: un toque abre las opciones; se ve el color de cada paso.
function EtiquetaClase({ estado, onCambiar }: { estado: EstadoClase; onCambiar: (e: EstadoClase) => void }) {
  const e = ESTADOS_CLASE.find(x => x.id === estado) || ESTADOS_CLASE[0]
  return (
    <label className="cu-etiqueta" style={{ background: e.fondo, color: e.texto }}>
      <span className="cu-sr">Estado de la clase</span>
      {estado === 'terminada' && <Check size={13} aria-hidden="true" />}
      <select value={estado} onChange={ev => onCambiar(ev.target.value as EstadoClase)} style={{ color: e.texto }}>
        {ESTADOS_CLASE.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
      </select>
    </label>
  )
}

// Barra de avance del curso: clases terminadas sobre las que cuentan (las tachadas no cuentan). Al 100 %, festeja.
function Avance({ d }: { d: DatosCuaderno }) {
  const p = progreso(d.modulos)
  if (!p.total) return null
  return (
    <div className="cu-avance" aria-label={`Avance del curso: ${p.pct} %`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', fontWeight: 900, fontSize: 14 }}>
        <span>{p.pct === 100 ? '¡Tu curso está terminado al 100 %!' : `Tu curso va por el ${p.pct} %`}</span>
        <span className="cu-gris">{p.terminadas} de {p.total} clases terminadas</span>
      </div>
      <div className="cu-barra"><span className={p.pct === 100 ? 'cu-barra-llena' : undefined} style={{ width: `${p.pct}%` }} /></div>
      {p.pct === 100 && <div className="cu-gris cu-entra" style={{ fontSize: 14 }}>Todas tus clases están listas. Cuando quieras, en «El cierre» lo pasás a Luma Cursos.</div>}
    </div>
  )
}

function Dudas({ d, cambiar, hoy }: { d: DatosCuaderno; cambiar: (n: DatosCuaderno, g?: string) => void; hoy: string }) {
  const deHoy = d.dudas.find(x => x.dia === hoy)
  const [nota, setNota] = useState(deHoy?.nota || '')
  const racha = rachaNoConvence(d)
  const pastel = ['#E2EDE4', '#F7ECD3', '#F6E4E2'], borde = ['#8FB39A', '#D9B96E', '#D6A6A5']
  return (
    <div className="cu-grid">
      <div className="cu-card cu-col">
        <div className="cu-eyebrow">6 · Dudar también es crear</div>
        <div className="al-f" style={{ fontSize: 24, lineHeight: 1.3 }}>Hoy, ¿cómo te cae tu curso?</div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }} role="group" aria-label="Cómo te cae hoy">
          {HUMORES.map((h, i) => (
            <button key={h} type="button" aria-pressed={deHoy?.humor === i} className="cu-humor" style={{ background: pastel[i], borderColor: deHoy?.humor === i ? '#27344A' : borde[i] }}
              onClick={() => cambiar(registrarDuda(d, hoy, i as 0 | 1 | 2))}>{h}</button>
          ))}
        </div>
        {deHoy && <div className="cu-gris cu-entra" key={deHoy.humor} style={{ fontSize: 16, lineHeight: 1.5 }}>{RESPUESTA_HUMOR[deHoy.humor]}</div>}
        {racha >= 3 && <div className="cu-aviso-suave cu-entra">{MENSAJE_RACHA}</div>}
        {deHoy && (<>
          <label htmlFor="cu-nota" style={{ fontWeight: 900 }}>¿Querés anotar algo de hoy? (opcional)</label>
          <textarea id="cu-nota" className="cu-input" rows={2} maxLength={TOPES.duda} value={nota} placeholder="Dudo del precio…" onChange={e => setNota(e.target.value)}
            onBlur={() => { if (nota !== deHoy.nota) cambiar(registrarDuda(d, hoy, deHoy.humor, nota)) }} />
          <Contador n={nota.length} tope={TOPES.duda} />
        </>)}
      </div>
      <div className="cu-card cu-col">
        <div style={{ fontSize: 16, fontWeight: 900 }}>Cajón de lo descartado</div>
        <div className="cu-gris" style={{ fontSize: 14 }}>Nada se borra. Lo que hoy sobra, mañana puede servir.</div>
        {d.descartados.length === 0 && <div className="cu-gris" style={{ fontSize: 14 }}>Vacío por ahora.</div>}
        {[...d.descartados].reverse().map(x => (
          <div key={x.id} className="cu-descartado">
            <span style={{ textDecoration: 'line-through', minWidth: 0, overflowWrap: 'anywhere' }}>{x.tipo === 'modulo' ? `Módulo: ${x.t}` : x.tipo === 'clase' ? `Clase: ${x.t}` : x.t}</span>
            <button type="button" className="cu-mini" onClick={() => { cambiar(restaurar(d, x.id)); toast('Restaurado a su lugar ✓') }}><RotateCcw size={13} /> Restaurar</button>
          </div>
        ))}
        <div style={{ fontSize: 16, fontWeight: 900, marginTop: 8 }}>Diario de dudas</div>
        {d.dudas.length === 0 ? <div className="cu-gris" style={{ fontSize: 14 }}>Cada día que respondas queda anotado acá.</div> : (
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, fontWeight: 700, color: 'var(--al-texto2)', lineHeight: 1.6 }}>
            {[...d.dudas].sort((a, b) => b.dia.localeCompare(a.dia)).slice(0, 14).map(x => <li key={x.dia} style={{ overflowWrap: 'anywhere' }}>{diaCorto(x.dia)}: {HUMORES[x.humor].toLowerCase()}{x.nota ? ` · ${x.nota}` : ''}</li>)}
          </ul>
        )}
      </div>
    </div>
  )
}

const ESTILOS = `
.cu{color:var(--al-texto)}
.cu-eyebrow{font-size:13px;font-weight:900;letter-spacing:.12em;text-transform:uppercase;color:var(--al-acento)}
.cu-gris{font-weight:700;color:var(--al-texto2)}
.cu-nombre{display:block;width:100%;resize:none;field-sizing:content;min-height:1.2em;overflow-wrap:anywhere;font-family:Fraunces,Georgia,serif;margin:4px 0;font-size:clamp(28px,5vw,40px);line-height:1.1;border:none;background:transparent;color:var(--al-texto);padding:2px 0;border-bottom:2px dashed transparent;border-radius:0}
.cu-nombre:hover,.cu-nombre:focus{border-bottom-color:var(--al-borde);outline:none}
.cu-chip{display:inline-flex;align-items:center;font-weight:900;font-size:13px;padding:8px 14px;border-radius:999px;overflow-wrap:anywhere}
.cu-card{background:var(--al-tarjeta);border:1.5px solid var(--al-borde);border-radius:24px;padding:24px;box-shadow:0 14px 34px rgba(39,52,74,.07)}
.cu-col{display:flex;flex-direction:column;gap:14px}
.cu-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:18px}
.cu-orbe{width:46px;height:46px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#F3E2B6,var(--al-oro));flex:none;box-shadow:0 10px 24px rgba(201,165,92,.35);animation:cuFlota 5s ease-in-out infinite}
.cu-camino{height:3px;border-radius:2px;margin-bottom:12px;background-image:repeating-linear-gradient(90deg,var(--al-acento) 0 8px,transparent 8px 16px);opacity:.55;animation:cuTrazo 1.4s linear infinite}
.cu-estaciones{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}
.cu-estacion{min-height:72px;border-radius:18px;border:1.5px solid var(--al-borde);background:var(--al-tarjeta);color:var(--al-texto);padding:10px 14px;text-align:left;display:flex;flex-direction:column;gap:2px;cursor:pointer;font-family:inherit;transition:background .2s,color .2s,border-color .2s,transform .15s}
.cu-estacion:hover{border-color:var(--al-acento)}
.cu-estacion.act{background:#27344A;color:#F0E6D8;border-color:#27344A}
.cu-est-num{font-size:11.5px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;opacity:.8}
.cu-est-nom{font-size:16px;font-weight:900}
.cu-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 20px;border-radius:999px;border:none;background:var(--al-acento);color:var(--al-sobre-acento);font:900 15px Nunito,system-ui,sans-serif;cursor:pointer;text-decoration:none;transition:transform .15s,opacity .2s,background .2s}
.cu-btn-sec{background:var(--al-tarjeta);color:var(--al-texto);border:1.5px solid var(--al-borde);padding:0 14px}
.cu-btn-suave{background:var(--al-suave);color:var(--al-texto)}
.cu-btn-lav{background:#A99BB8;color:#1A2232;min-height:48px}
.cu-btn-borde{background:transparent;color:#F0E6D8;border:2px solid #A99BB8;min-height:48px}
.cu-btn-borde-claro{background:transparent;color:var(--al-texto);border:1.5px solid var(--al-borde)}
.cu-btn:disabled,.cu-mini:disabled,.cu-redondo:disabled,.cu-toggle:disabled{opacity:.45;cursor:default}
.cu-btn:active:not(:disabled),.cu-mini:active,.cu-toggle:active,.cu-humor:active,.cu-estacion:active,.cu-redondo:active:not(:disabled){transform:scale(.97)}
.cu-mini{display:inline-flex;align-items:center;gap:5px;min-height:38px;padding:0 12px;border-radius:12px;border:1px solid var(--al-borde);background:var(--al-tarjeta);color:var(--al-texto);font:800 13px Nunito,system-ui,sans-serif;cursor:pointer;white-space:nowrap;transition:transform .15s}
.cu-toggle{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 16px;border-radius:999px;border:1.5px solid var(--al-acento);background:var(--al-tarjeta);color:var(--al-texto);font:900 14px Nunito,system-ui,sans-serif;cursor:pointer;transition:background .2s,color .2s,transform .15s}
.cu-toggle.on{background:var(--al-acento);color:var(--al-sobre-acento)}
.cu-redondo{width:44px;height:44px;border-radius:50%;border:1.5px solid var(--al-borde);background:var(--al-tarjeta);color:var(--al-texto);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:transform .15s}
.cu-redondo.cu-chico{width:38px;height:38px}
.cu-input{width:100%;box-sizing:border-box;border:1.5px solid var(--al-borde);border-radius:14px;background:var(--al-bg);color:var(--al-texto);padding:12px 14px;font:700 15px Nunito,system-ui,sans-serif;resize:vertical}
.cu-input::placeholder,.cu-hueco::placeholder{color:var(--al-texto2);opacity:.7}
.cu-input:focus,.cu-hueco:focus,.cu-input-chip:focus{outline:2.5px solid var(--al-acento);outline-offset:1px}
.cu-idea{font-size:clamp(22px,4vw,30px);line-height:1.25;font-weight:900}
.cu-hueco{border:none;border-radius:10px;padding:2px 10px;color:#27344A;font-size:inherit;max-width:100%}
.cu-input-mod{font-weight:900;font-size:16px;padding:10px 12px}
.cu-contador{align-self:flex-end;font-size:12px;font-weight:800;color:var(--al-texto2)}
.cu-contador[data-lleno]{color:var(--al-peligro)}
.cu-version{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;border-radius:14px;padding:12px 14px;font-weight:700;color:#27344A;overflow-wrap:anywhere}
.cu-chips{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.cu-chip-idea{display:inline-flex;align-items:center;border-radius:999px;color:#27344A;max-width:100%}
.cu-chip-texto{border:none;background:none;color:inherit;font:700 14.5px Nunito,system-ui,sans-serif;padding:9px 4px 9px 14px;cursor:text;text-align:left;overflow-wrap:anywhere;min-height:40px}
.cu-chip-tachar{border:none;background:none;color:#6E7388;padding:0 12px 0 6px;min-height:40px;min-width:36px;cursor:pointer;display:inline-flex;align-items:center}
.cu-input-chip{border:none;border-radius:999px;padding:9px 14px;font:700 14.5px Nunito,system-ui,sans-serif;background:transparent;color:#27344A;min-width:160px}
.cu-modulo{display:flex;flex-wrap:wrap;gap:12px;align-items:center;border:1.5px solid var(--al-borde);border-radius:18px;padding:12px 14px;background:var(--al-bg)}
.cu-clases{list-style:none;margin:6px 0 0;padding:0 0 0 14px;border-left:2px dashed var(--al-borde);display:flex;flex-direction:column;gap:8px}
.cu-clase{display:flex;flex-direction:column;gap:8px;background:var(--al-tarjeta);border:1.5px solid var(--al-borde);border-radius:14px;padding:10px 12px;animation:cuSubir .25s ease both}
.cu-etiqueta{position:relative;display:inline-flex;align-items:center;gap:4px;border-radius:999px;padding:0 4px 0 10px;min-height:36px;font:900 13px Nunito,system-ui,sans-serif;flex-shrink:0}
.cu-etiqueta select{appearance:none;-webkit-appearance:none;border:none;background:transparent;font:inherit;padding:8px 18px 8px 0;cursor:pointer;background-image:linear-gradient(45deg,transparent 50%,currentColor 50%),linear-gradient(135deg,currentColor 50%,transparent 50%);background-position:calc(100% - 9px) 55%,calc(100% - 5px) 55%;background-size:4px 4px;background-repeat:no-repeat}
.cu-etiqueta select:focus-visible{outline:2.5px solid var(--al-acento);outline-offset:2px;border-radius:999px}
.cu-tachada{text-decoration:line-through;opacity:.6}
.cu-avance{display:flex;flex-direction:column;gap:8px;background:var(--al-bg);border:1.5px solid var(--al-borde);border-radius:16px;padding:12px 14px}
.cu-barra{height:10px;border-radius:99px;background:var(--al-suave);overflow:hidden}
.cu-barra span{display:block;height:100%;border-radius:99px;background:var(--al-acento);transition:width .4s ease}
.cu-barra span.cu-barra-llena{background:#8FB39A}
.cu-clase-num{font-weight:900;font-size:13px;color:var(--al-acento);min-width:30px}
.cu-input-clase{font-weight:800;font-size:15px;padding:8px 10px}
.cu-toggle-chico{min-height:40px;padding:0 12px;font-size:13px}
.cu-btn-oro{background:var(--al-oro);color:#27344A;min-height:48px}
.cu-num{width:38px;height:38px;border-radius:50%;background:var(--al-suave);color:var(--al-texto);font-weight:900;display:flex;align-items:center;justify-content:center;flex:none}
.cu-est-mod{font-size:12.5px;font-weight:900;color:var(--al-texto2);min-width:92px}
.cu-est-mod[data-est="papelera"]{color:var(--al-peligro)}
.cu-humor{color:#27344A;border:2px solid;border-radius:18px;padding:12px 18px;font:900 15px Nunito,system-ui,sans-serif;min-height:48px;cursor:pointer;transition:border-color .2s,transform .15s}
.cu-descartado{display:flex;gap:10px;align-items:center;justify-content:space-between;background:#F6E4E2;color:#6E7388;border-radius:14px;padding:10px 12px;font-weight:700}
.cu-aviso{background:#F6E4E2;color:#6E3433;border-radius:14px;padding:12px 14px;font-weight:800;font-size:14px;margin-bottom:12px}
.cu-aviso-suave{background:var(--al-suave);color:var(--al-texto);border-radius:14px;padding:12px 14px;font-weight:700;font-size:14px;line-height:1.5}
.cu-estado{display:inline-flex;align-items:center;gap:6px;border:none;background:none;font:800 12.5px Nunito,system-ui,sans-serif;color:var(--al-texto2);cursor:default;min-height:36px}
.cu-estado[data-estado="error"]{color:var(--al-peligro);cursor:pointer}
.cu-estado[data-estado="sinred"]{color:var(--al-oro);cursor:pointer}
.cu-estado[data-estado="guardado"]{color:#5E8F6B}
.cu-cierre{background:#27344A;color:#F0E6D8;border-radius:28px;padding:clamp(24px,5vw,44px);display:flex;flex-direction:column;gap:20px;align-items:flex-start}
.cu-pronto{font-size:14px;font-weight:700;color:#D8D0E0;border:1.5px dashed #A99BB8;border-radius:16px;padding:12px 14px;max-width:640px}
.cu-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.cu-entra{animation:cuSubir .28s ease both}
.cu-late{animation:cuLatido 2.4s ease-in-out infinite}
.cu-girar{animation:cuGirar 1s linear infinite}
@keyframes cuSubir{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes cuLatido{0%,100%{box-shadow:0 0 0 0 rgba(201,165,92,.55)}50%{box-shadow:0 0 0 10px rgba(201,165,92,0)}}
@keyframes cuTrazo{from{background-position:0 0}to{background-position:16px 0}}
@keyframes cuFlota{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes cuGirar{to{transform:rotate(360deg)}}
/* en celu Luma fuerza 16 px en los campos (para que iPhone no haga zoom); los campos grandes del cuaderno van más grandes, nunca más chicos */
@media (max-width:768px){.cu .cu-nombre{font-size:28px!important}.cu .cu-idea{font-size:22px!important}.cu .cu-hueco{font-size:inherit!important}}
@media (prefers-reduced-motion:reduce){.cu-entra,.cu-late,.cu-camino,.cu-orbe,.cu-girar{animation:none}.cu *{transition:none!important}}
`
