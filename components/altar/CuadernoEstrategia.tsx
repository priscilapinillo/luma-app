'use client'
// Cuaderno de estrategia de contenido (Altar, solo Premium). Una sola estrategia por cuenta que se va editando.
// Mismo espíritu que el Cuaderno para crear un curso: estaciones guiadas, autoguardado, preguntas con ejemplos.
//
// QUÉ DEBE HACER, PASO A PASO
// 1. Arriba: volver al Altar, estado del guardado y el camino de 8 estaciones (se desliza de costado en el celular).
// 2. Mientras la crea, todo se escribe libre y se guarda solo 2 s después de dejar de tocar.
// 3. En «Mi estrategia» la da por creada. Desde ahí queda bloqueada: para cambiarla se toca «Editar», se confirma
//    en una hoja desde abajo y se guarda la versión anterior (columna `anterior`). Puede volver a esa versión.
// 4. Estaciones que escriben en Contenido (una sola fuente de verdad):
//    · 3 Persona: «Pasar a Ganchos» copia sus frases a la pestaña Ganchos (sin duplicar).
//    · 4 Pilares: crea/edita los pilares de Contenido (nombre, color, descripción, subtemas, meta).
//    · 5 Mapa de ideas: cada idea nace como pieza en Ideas sin fecha, con pilar y embudo; muestra los huecos.
//    · 6 Canales: lo elegido va primero en los selectores de la ficha de cada pieza.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
//  1-2. Doble toque / spam: los botones que crean algo pasan por useAccionUnica; agregar ideas/frases no duplica.
//  3.   Cargando: la página muestra un esqueleto hasta tener las dos filas (estrategia y Contenido).
//  4.   Falla al guardar: el indicador lo dice y se toca para reintentar; los errores se explican (mensajeEstrategia).
//  5.   Sin internet: lo escrito queda en pantalla y se guarda al volver.
//  6.   Vacío: cada estación tiene su pregunta y un ejemplo en gris; «Mi estrategia» dice qué falta sin obligar.
//  7.   Muchos datos: topes por campo con contador; listas largas con scroll; el mapa se arma con los pilares activos.
//  8.   Datos raros o viejos: normalizarEstrategia / normalizarContenido.
//  9.   Textos larguísimos sin espacios: overflow-wrap:anywhere.
//  10.  Modo oscuro: colores de estructura por variables --al-*; los cuadrantes pastel llevan texto oscuro fijo.
//  11.  Celular: camino deslizable, una columna, botones de 44 px, sin arrastrar nada.
//  12.  Básico o plan vencido: lo frena la página (candado) y la base (RLS); nada se borra.
//  13.  Recarga / atrás: la estación actual se guarda en los datos; al volver abre donde estaba.
//  14.  Dos dispositivos: cada guardado lleva versión; si cambió en otro lado se pregunta con cuál quedarse.
//  15.  La fuente no carga: Fraunces → Georgia; Nunito → system-ui.
//  16.  Accesibilidad: etiquetas en cada campo, aria-current en el camino, foco visible, reducir movimiento sin animación.
//  17.  Editar sin querer: bloqueo + confirmación + versión anterior recuperable.
//  18.  Volver a la anterior: avisa que pilares e ideas viven en Contenido y no vuelven atrás (no se tocan).
//  19.  Límite de piezas del plan al sumar ideas en el mapa: se explica y no se suma nada.
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, CloudOff, Loader2, AlertCircle, Lock, Pencil, RotateCcw, Plus, X, Quote, ArrowRight, Sparkles, BookOpen, Download, Copy } from 'lucide-react'
import { toast } from '@/components/ToastProvider'
import HojaInferior from '@/components/HojaInferior'
import { useGuardado, type EstadoGuardado } from '@/components/altar/useGuardado'
import { useAccionUnica } from '@/lib/useAccionUnica'
import { fechaLocal } from '@/lib/altar'
import {
  normalizarContenido, pilaresActivos, agregarPilar, quitarPilar, piezasDePilar, colorPilar, COLORES_PILAR, CANALES, FORMATOS, EMBUDO, TOPES,
  type DatosContenido, type Embudo, type Canal, type Formato,
} from '@/lib/contenidoAltar'
import {
  ESTACIONES_ESTRATEGIA, ULTIMA, DAFO, EJEMPLO_OBJETIVO, CAMPOS_PERSONA, PREGUNTAS_PILARES, TOPES_E,
  normalizarEstrategia, puedeEscribir, fraseObjetivo, completas, avisoRitmo, celdasMapa, huecos, sumarIdeaAlMapa, frasesAGanchos,
  aplicarPreferidos, deEstaSemana, mensajeEstrategia, textoEstrategia, type DatosEstrategia,
} from '@/lib/estrategia'

export type FilaEstrategia = { id: string; nombre: string; datos: unknown; anterior: unknown; anterior_en: string | null; version: number }
export type FilaContenido = { id: string; nombre: string; datos: unknown; version: number }

const fechaLarga = (iso: string | null) => { const t = iso ? Date.parse(iso) : NaN; return Number.isFinite(t) ? new Date(t).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }) : '' }
const peor = (a: EstadoGuardado, b: EstadoGuardado): EstadoGuardado => {
  const orden: EstadoGuardado[] = ['guardado', 'pendiente', 'guardando', 'sinred', 'error']
  return orden.indexOf(a) > orden.indexOf(b) ? a : b
}

// local: solo la página de prueba en desarrollo (no guarda en la base)
export default function CuadernoEstrategia({ filaE, filaC, limitePiezas, local }: { filaE: FilaEstrategia; filaC: FilaContenido; limitePiezas: number; local?: boolean }) {
  const gE = useGuardado({ id: filaE.id, nombre: filaE.nombre, datos: normalizarEstrategia(filaE.datos), version: filaE.version }, { tabla: 'luma_estrategia', mensaje: mensajeEstrategia, local })
  const gC = useGuardado({ id: filaC.id, nombre: filaC.nombre, datos: filaC.datos, version: filaC.version }, { local })
  const d = useMemo(() => normalizarEstrategia(gE.datos), [gE.datos])
  const c = useMemo(() => normalizarContenido(gC.datos), [gC.datos])
  const setE = useCallback((n: DatosEstrategia, grupo?: string) => gE.cambiar(n, grupo), [gE])
  const setC = useCallback((n: DatosContenido, grupo?: string) => gC.cambiar(n, grupo), [gC])
  const { correr, ocupado } = useAccionUnica(500)
  const [anterior, setAnterior] = useState<{ datos: unknown; en: string | null } | null>(filaE.anterior ? { datos: filaE.anterior, en: filaE.anterior_en } : null)
  const [pregunta, setPregunta] = useState<null | 'editar' | 'volver'>(null)
  const escribir = puedeEscribir(d)
  const hechas = completas(d, c)
  const hoy = fechaLocal()

  const ir = (n: number) => { if (n !== d.paso) { setE({ ...d, paso: n }, 'paso'); window.scrollTo({ top: 0, behavior: 'smooth' }) } }

  // ── bloqueo, edición con confirmación y versión anterior
  const confirmarEditar = (cerrar: () => void) => correr(async () => {
    const hoyIso = new Date().toISOString()
    const copia = { ...d, editando: false, terminada: true }
    if (!(await gE.actualizar({ anterior: copia, anterior_en: hoyIso }))) { toast('No se pudo preparar la edición. Probá de nuevo.', 'error'); return }
    setAnterior({ datos: copia, en: hoyIso })
    setE({ ...d, editando: true })
    cerrar(); toast('Listo: podés editar. La versión de hoy quedó guardada.')
  })
  const terminarEdicion = () => { setE({ ...d, editando: false, terminada: true, paso: ULTIMA }); toast('Cambios guardados ✓') }
  const volverAnterior = (cerrar: () => void) => correr(async () => {
    if (!anterior) return
    const actual = { ...d, editando: false }
    const restaurada = { ...normalizarEstrategia(anterior.datos), editando: false, terminada: true, paso: ULTIMA }
    setE(restaurada)
    const hoyIso = new Date().toISOString()
    if (!(await gE.actualizar({ anterior: actual, anterior_en: hoyIso }))) { toast('No se pudo volver. Probá de nuevo.', 'error'); return }
    setAnterior({ datos: actual, en: hoyIso })
    cerrar(); toast('Volviste a la versión anterior. La que tenías quedó guardada por si te arrepentís.')
  })

  const estado = peor(gE.estado, gC.estado)
  const Ico = estado === 'guardado' ? Check : estado === 'guardando' || estado === 'pendiente' ? Loader2 : estado === 'sinred' ? CloudOff : AlertCircle
  const textoEstado = estado === 'guardado' ? 'Guardado' : estado === 'sinred' ? 'Sin conexión: se guarda cuando vuelva' : estado === 'error' ? 'No se guardó · tocá para reintentar' : 'Guardando…'
  const aviso = gE.aviso || gC.aviso
  const conflicto = gE.conflicto ? gE : gC.conflicto ? gC : null

  return (
    <div className="es">
      <style>{CSS}</style>

      {/* cabecera */}
      <div className="es-cabeza">
        <Link href="/altar/contenido" className="es-mini"><ArrowLeft size={15}/> Contenido</Link>
        <span style={{ flex: 1 }}/>
        <button type="button" className="es-estado" data-estado={estado} aria-live="polite"
          onClick={() => { if (estado === 'error' || estado === 'sinred') { gE.setAviso(null); gC.setAviso(null); gE.guardar(); gC.guardar() } }}>
          <Ico size={13} className={estado === 'guardando' || estado === 'pendiente' ? 'es-girar' : undefined}/> {textoEstado}
        </button>
      </div>
      {aviso && <div className="es-aviso" role="alert">{aviso.texto}</div>}

      <div className="es-eyebrow">Altar · Premium</div>
      <h1 className="al-f es-h1">Mi estrategia de contenido</h1>

      {/* bloqueo / edición */}
      {d.terminada && !d.editando && (
        <div className="es-banda">
          <Lock size={16}/><span style={{ flex: 1 }}>Tu estrategia está creada y protegida.</span>
          <button className="es-mini es-mini-lleno" onClick={() => setPregunta('editar')} disabled={ocupado}><Pencil size={13}/> Editar</button>
        </div>
      )}
      {d.editando && (
        <div className="es-banda es-banda-edit">
          <Pencil size={16}/><span style={{ flex: '1 1 200px' }}>Estás editando.{anterior?.en ? ` La versión del ${fechaLarga(anterior.en)} quedó guardada.` : ''}</span>
          {anterior && <button className="es-mini" onClick={() => setPregunta('volver')} disabled={ocupado}><RotateCcw size={13}/> Volver a la anterior</button>}
          <button className="es-mini es-mini-lleno" onClick={terminarEdicion}><Check size={13}/> Listo</button>
        </div>
      )}

      {/* camino de estaciones */}
      <nav aria-label="Estaciones de la estrategia" className="es-camino">
        {ESTACIONES_ESTRATEGIA.map((nombre, i) => {
          const n = i + 1, act = n === d.paso
          return (
            <button key={n} type="button" onClick={() => ir(n)} aria-current={act ? 'step' : undefined} className={'es-paso' + (act ? ' act' : '') + (hechas[i] ? ' hecho' : '')}>
              <span className="es-num">{hechas[i] && !act ? <Check size={12}/> : n === ULTIMA ? <Sparkles size={12}/> : n}</span>{nombre}
            </button>
          )
        })}
      </nav>

      <section key={d.paso} className="es-entra" aria-label={ESTACIONES_ESTRATEGIA[d.paso - 1]}>
        {d.paso === 1 && <Dafo d={d} setE={setE} escribir={escribir}/>}
        {d.paso === 2 && <Objetivos d={d} setE={setE} escribir={escribir}/>}
        {d.paso === 3 && <PersonaEst d={d} setE={setE} c={c} setC={setC} escribir={escribir}/>}
        {d.paso === 4 && <Pilares c={c} setC={setC} escribir={escribir}/>}
        {d.paso === 5 && <Mapa c={c} setC={setC} escribir={escribir} limite={limitePiezas}/>}
        {d.paso === 6 && <Canales d={d} setE={setE} c={c} setC={setC} escribir={escribir}/>}
        {d.paso === 7 && <Calendario d={d} c={c} hoy={hoy}/>}
        {d.paso === ULTIMA && <MiEstrategia d={d} c={c} hoy={hoy} hechas={hechas} ir={ir} darPorCreada={() => { setE({ ...d, terminada: true, editando: false }); toast('Tu estrategia quedó creada ✓') }}/>}
      </section>

      {d.paso < ULTIMA && (
        <div className="es-pie">
          {d.paso > 1 && <button className="es-mini" onClick={() => ir(d.paso - 1)}><ArrowLeft size={14}/> Anterior</button>}
          <span style={{ flex: 1 }}/>
          <button className="al-boton al-boton-lleno" onClick={() => ir(d.paso + 1)}>{d.paso + 1 === ULTIMA ? 'Ver mi estrategia' : 'Siguiente'} <ArrowRight size={15}/></button>
        </div>
      )}

      {pregunta === 'editar' && (
        <HojaInferior onCerrar={() => setPregunta(null)} titulo={<div className="al-f" style={{ fontSize: 20 }}>¿Editar tu estrategia?</div>}
          pie={cerrar => <><button className="es-mini" onClick={cerrar}>No, dejarla así</button><button className="al-boton al-boton-lleno" style={{ marginLeft: 'auto' }} disabled={ocupado} onClick={() => confirmarEditar(cerrar)}>Sí, editar</button></>}>
          <p className="es-gris" style={{ margin: 0 }}>Guardamos la versión de hoy antes de que cambies algo. Si no te gusta cómo queda, volvés a ella con un toque.</p>
        </HojaInferior>
      )}
      {pregunta === 'volver' && anterior && (
        <HojaInferior onCerrar={() => setPregunta(null)} titulo={<div className="al-f" style={{ fontSize: 20 }}>¿Volver a la versión anterior?</div>}
          pie={cerrar => <><button className="es-mini" onClick={cerrar}>Cancelar</button><button className="al-boton al-boton-lleno" style={{ marginLeft: 'auto' }} disabled={ocupado} onClick={() => volverAnterior(cerrar)}>Sí, volver</button></>}>
          <p className="es-gris" style={{ margin: 0 }}>Vuelve tu punto de partida, objetivos, persona, canales y ritmo{anterior.en ? ` como estaban el ${fechaLarga(anterior.en)}` : ''}. La versión de ahora queda guardada.</p>
          <p className="es-gris" style={{ margin: 0, fontSize: 13 }}>Tus pilares, ideas y ganchos viven en Contenido: esos no cambian.</p>
        </HojaInferior>
      )}
      {conflicto && (
        <HojaInferior onCerrar={() => {}} titulo={<div className="al-f" style={{ fontSize: 20 }}>Cambió en otro lado</div>}>
          <p className="es-gris" style={{ margin: 0 }}>Lo abriste en otro dispositivo (o en otra pestaña) y se guardó ahí. ¿Con cuál te quedás? La otra se pierde.</p>
          <button className="al-boton al-boton-lleno" onClick={() => { conflicto.resolverConflicto('mia'); toast('Te quedaste con la de acá.') }}>Quedarme con la de acá</button>
          <button className="al-boton" onClick={() => { conflicto.resolverConflicto('otra'); toast('Trajimos la del otro dispositivo.') }}>Traer la del otro dispositivo</button>
        </HojaInferior>
      )}
    </div>
  )
}

// ── piezas chicas ───────────────────────────────────────────────────────────────────────────────
type PE = { d: DatosEstrategia; setE: (n: DatosEstrategia, g?: string) => void; escribir: boolean }
type PC = { c: DatosContenido; setC: (n: DatosContenido, g?: string) => void; escribir: boolean }

function Cabeza({ n, titulo, texto }: { n: number; titulo: string; texto: string }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div className="es-eyebrow">Estación {n}</div>
      <h2 className="al-f es-h2">{titulo}</h2>
      <p className="es-gris" style={{ margin: '4px 0 0' }}>{texto}</p>
    </div>
  )
}
function Campo({ etiqueta, valor, ejemplo, tope, onCambiar, escribir, largo }: {
  etiqueta: string; valor: string; ejemplo: string; tope: number; onCambiar: (v: string) => void; escribir: boolean; largo?: boolean
}) {
  return (
    <label className="es-campo">
      <span className="es-etq">{etiqueta}</span>
      {largo
        ? <textarea value={valor} maxLength={tope} disabled={!escribir} placeholder={'Ej: ' + ejemplo} rows={3} onChange={e => onCambiar(e.target.value)}/>
        : <input value={valor} maxLength={tope} disabled={!escribir} placeholder={'Ej: ' + ejemplo} onChange={e => onCambiar(e.target.value)}/>}
      {valor.length > tope * 0.8 && <span className="es-cont">{valor.length}/{tope}</span>}
    </label>
  )
}

// MINI GUÍA (estación 1). QUÉ HACE: 1) tarjeta "Antes de empezar" con dos botones: Ver (abre el PDF en otra pestaña) y
// Descargar (lo baja); 2) se puede cerrar con la ✕ y queda como un link chiquito para volver a abrirla; 3) recuerda si la cerró.
// CÓMO SE ROMPE Y CÓMO SE EVITA: es un archivo fijo de la app (public/guias), así que no depende de la base ni del plan ·
// sin internet → el navegador muestra su aviso y la página no se rompe · celular → link común, sin visor incrustado (en iPhone
// los visores fallan) · sin localStorage o en modo privado → la tarjeta se ve siempre, pero se puede cerrar igual · se abre en
// pestaña nueva con noopener → no pierde lo que estaba escribiendo · teclado y lector → links con nombre y ✕ con aria-label ·
// pantalla chica → los botones bajan de renglón · tocar mil veces → son links, no guardan nada.
const GUIA = '/guias/mini-guia-estrategia.pdf'
const CLAVE_GUIA = 'luma-mini-guia-cerrada'
function MiniGuia() {
  const [cerrada, setCerrada] = useState(false)
  useEffect(() => { try { setCerrada(localStorage.getItem(CLAVE_GUIA) === '1') } catch {} }, [])
  const cerrar = (v: boolean) => { setCerrada(v); try { v ? localStorage.setItem(CLAVE_GUIA, '1') : localStorage.removeItem(CLAVE_GUIA) } catch {} }
  if (cerrada) return (
    <button type="button" className="es-texto-link" style={{ alignSelf: 'flex-start', display: 'inline-flex', gap: 5, alignItems: 'center' }} onClick={() => cerrar(false)}>
      <BookOpen size={13}/> Mini guía: para qué sirve cada paso
    </button>
  )
  return (
    <div className="es-tarjeta es-guia">
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="es-eyebrow">Antes de empezar</div>
          <div className="al-f" style={{ fontSize: 19, lineHeight: 1.2, marginTop: 2 }}>Mini guía: para qué sirve cada paso</div>
          <p className="es-gris" style={{ margin: '4px 0 0', fontSize: 13.5 }}>En 4 páginas: para qué completás cada estación, cómo hacerlo y qué hacer cuando termines.</p>
        </div>
        <button type="button" className="es-x" aria-label="Cerrar la mini guía" onClick={() => cerrar(true)}><X size={16}/></button>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <a className="es-mini es-mini-lleno" href={GUIA} target="_blank" rel="noopener noreferrer"><BookOpen size={14}/> Ver la mini guía</a>
        <a className="es-mini" href={GUIA} download="Mini guía - Estrategia de contenidos (Luma).pdf"><Download size={14}/> Descargar PDF</a>
      </div>
    </div>
  )
}

// 1 · DAFO: una pregunta guiada por cuadrante
function Dafo({ d, setE, escribir }: PE) {
  return (
    <>
      <Cabeza n={1} titulo="Tu punto de partida" texto="Cuatro preguntas para ver dónde estás hoy. No hace falta que sea perfecto: con dos o tres ideas por cuadro alcanza."/>
      <MiniGuia/>
      <div className="es-dafo">
        {DAFO.map(q => (
          <label key={q.id} className="es-cuadro" style={{ background: q.color }}>
            <span className="al-f" style={{ fontSize: 18 }}>{q.titulo}</span>
            <span style={{ fontSize: 13.5, fontWeight: 800, lineHeight: 1.4 }}>{q.pregunta}</span>
            <textarea value={d.dafo[q.id]} maxLength={TOPES_E.dafo} disabled={!escribir} rows={4} placeholder={'Ej: ' + q.ejemplo}
              onChange={e => setE({ ...d, dafo: { ...d.dafo, [q.id]: e.target.value } }, 'dafo:' + q.id)}/>
          </label>
        ))}
      </div>
    </>
  )
}

// 2 · Objetivos: una ficha por etapa del embudo; la frase se arma sola
function Objetivos({ d, setE, escribir }: PE) {
  return (
    <>
      <Cabeza n={2} titulo="Tus objetivos" texto="Uno por etapa del embudo. Completá las partes y la frase se arma sola. Podés dejar alguna etapa vacía."/>
      <div className="es-col">
        {EMBUDO.map(e => {
          const o = d.objetivos[e.id], ej = EJEMPLO_OBJETIVO[e.id], frase = fraseObjetivo(o)
          const set = (k: keyof typeof o, v: string) => setE({ ...d, objetivos: { ...d.objetivos, [e.id]: { ...o, [k]: v } } }, `obj:${e.id}:${k}`)
          return (
            <div key={e.id} className="es-tarjeta">
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                <span className="al-f" style={{ fontSize: 20 }}>{e.nombre}</span><span className="es-gris" style={{ fontSize: 13 }}>{e.ayuda}</span>
              </div>
              <div className="es-grilla">
                <Campo etiqueta="Verbo" valor={o.verbo} ejemplo={ej.verbo} tope={TOPES_E.campo} escribir={escribir} onCambiar={v => set('verbo', v)}/>
                <Campo etiqueta="Qué" valor={o.que} ejemplo={ej.que} tope={TOPES_E.campo} escribir={escribir} onCambiar={v => set('que', v)}/>
                <label className="es-campo"><span className="es-etq">Canal</span>
                  <select value={o.canal} disabled={!escribir} onChange={ev => set('canal', ev.target.value)}>
                    <option value="">Elegí…</option>{CANALES.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
                <Campo etiqueta="Cómo lo medís" valor={o.medida} ejemplo={ej.medida} tope={TOPES_E.campo} escribir={escribir} onCambiar={v => set('medida', v)}/>
                <Campo etiqueta="Para cuándo" valor={o.plazo} ejemplo={ej.plazo} tope={TOPES_E.campo} escribir={escribir} onCambiar={v => set('plazo', v)}/>
              </div>
              <div className={'es-frase' + (frase ? '' : ' vacia')}>{frase || 'Acá va a aparecer tu objetivo armado.'}</div>
            </div>
          )
        })}
      </div>
    </>
  )
}

// 3 · Persona: ficha guiada; sus frases pasan a Ganchos
function PersonaEst({ d, setE, c, setC, escribir }: PE & PC) {
  const [frase, setFrase] = useState('')
  const p = d.persona
  const set = (k: keyof typeof p, v: string) => setE({ ...d, persona: { ...p, [k]: v } }, 'per:' + k)
  const sumar = () => {
    const f = frase.trim().slice(0, TOPES_E.frase)
    if (!f) return
    if (p.frases.length >= TOPES_E.frases) { toast(`Hasta ${TOPES_E.frases} frases.`, 'info'); return }
    if (p.frases.some(x => x.toLowerCase() === f.toLowerCase())) { toast('Esa frase ya está.', 'info'); return }
    setE({ ...d, persona: { ...p, frases: [...p.frases, f] } }); setFrase('')
  }
  const aGanchos = () => {
    const r = frasesAGanchos(c, p.frases)
    if (!r.sumadas) { toast('Esas frases ya estaban en Ganchos.', 'info'); return }
    setC(r.datos); toast(`${r.sumadas} ${r.sumadas === 1 ? 'frase pasó' : 'frases pasaron'} a Ganchos ✓`)
  }
  return (
    <>
      <Cabeza n={3} titulo="Tu persona" texto="Pensá en una sola persona real que te gustaría atender. Escribí como si la conocieras."/>
      <div className="es-tarjeta">
        <div className="es-grilla">
          {CAMPOS_PERSONA.map(f => <Campo key={f.id} etiqueta={f.titulo} valor={p[f.id]} ejemplo={f.ejemplo} tope={f.id === 'nombre' ? 60 : f.largo ? TOPES_E.largo : TOPES_E.campo} largo={f.largo} escribir={escribir} onCambiar={v => set(f.id, v)}/>)}
        </div>
      </div>
      <div className="es-tarjeta">
        <span className="al-f" style={{ fontSize: 18 }}>Frases que diría</span>
        <span className="es-gris" style={{ fontSize: 13.5 }}>Tal cual las diría ella. Son ganchos listos para tus publicaciones.</span>
        {escribir && (
          <form onSubmit={e => { e.preventDefault(); sumar() }} style={{ display: 'flex', gap: 8 }}>
            <input className="al-campo" style={{ flex: 1, minWidth: 0 }} value={frase} maxLength={TOPES_E.frase} onChange={e => setFrase(e.target.value)} placeholder="Ej: «Siempre termino eligiendo lo mismo»" aria-label="Nueva frase"/>
            <button className="al-boton al-boton-lleno" disabled={!frase.trim()} aria-label="Sumar frase"><Plus size={16}/></button>
          </form>
        )}
        {p.frases.length > 0 && (
          <ul className="es-frases">
            {p.frases.map((f, i) => (
              <li key={i}><Quote size={13} style={{ flexShrink: 0, opacity: .6 }}/><span style={{ flex: 1, overflowWrap: 'anywhere' }}>{f}</span>
                {escribir && <button className="es-x" aria-label={`Quitar «${f}»`} onClick={() => setE({ ...d, persona: { ...p, frases: p.frases.filter((_, k) => k !== i) } })}><X size={14}/></button>}</li>
            ))}
          </ul>
        )}
        {p.frases.length > 0 && <button className="es-mini" style={{ alignSelf: 'flex-start' }} onClick={aGanchos}><Quote size={13}/> Pasar a Ganchos</button>}
      </div>
    </>
  )
}

// 4 · Pilares: se escriben directo en Contenido
function Pilares({ c, setC, escribir }: PC) {
  const [nuevo, setNuevo] = useState('')
  const activos = pilaresActivos(c)
  const editarP = (id: string, cambio: Partial<DatosContenido['pilares'][number]>, g?: string) => setC({ ...c, pilares: c.pilares.map(p => p.id === id ? { ...p, ...cambio } : p) }, g)
  const sumar = () => {
    const n = agregarPilar(c, nuevo)
    if (!n) { toast(activos.length >= TOPES.pilares ? `Hasta ${TOPES.pilares} pilares.` : nuevo.trim() ? 'Ya tenés un pilar con ese nombre.' : 'Escribí el nombre.', 'info'); return }
    setC(n); setNuevo('')
  }
  return (
    <>
      <Cabeza n={4} titulo="Tus pilares" texto="Los 3 a 5 temas de los que vas a hablar siempre. Se ven en las tarjetas de Contenido con su color."/>
      <div className="es-preguntas">{PREGUNTAS_PILARES.map(q => <span key={q}>{q}</span>)}</div>
      <div className="es-col">
        {activos.map(p => {
          const col = colorPilar(p.color), n = piezasDePilar(c, p.id)
          return (
            <div key={p.id} className="es-tarjeta" style={{ borderLeft: `6px solid ${col.solid}` }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input className="al-f es-nombre-pilar" value={p.nombre} disabled={!escribir} maxLength={TOPES.nombrePilar} aria-label="Nombre del pilar"
                  onChange={e => editarP(p.id, { nombre: e.target.value }, 'pn:' + p.id)} onBlur={e => { const v = e.target.value.trim() || 'Sin nombre'; if (v !== e.target.value) editarP(p.id, { nombre: v }) }}/>
                <div role="radiogroup" aria-label={`Color de ${p.nombre}`} style={{ display: 'flex', gap: 3 }}>
                  {COLORES_PILAR.map(k => <button key={k.id} role="radio" aria-checked={p.color === k.id} aria-label={k.id} disabled={!escribir} onClick={() => editarP(p.id, { color: k.id })}
                    className="es-color" style={{ background: k.solid, outline: p.color === k.id ? '2.5px solid var(--al-texto)' : 'none' }}/>)}
                </div>
              </div>
              <Campo etiqueta="De qué se trata" valor={p.descripcion || ''} ejemplo="Desarmo los miedos que hay alrededor del tarot" tope={TOPES.descPilar} largo escribir={escribir}
                onCambiar={v => editarP(p.id, { descripcion: v || undefined }, 'pd:' + p.id)}/>
              <Subtemas lista={p.subtemas || []} escribir={escribir} onCambiar={l => editarP(p.id, { subtemas: l })}/>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <label className="es-etq" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>Meta por mes
                  <input type="number" min={0} max={TOPES.meta} inputMode="numeric" className="es-num-input" disabled={!escribir} value={p.meta ?? ''}
                    onChange={e => { const v = Math.max(0, Math.min(TOPES.meta, Math.round(Number(e.target.value) || 0))); editarP(p.id, { meta: v || undefined }, 'pm:' + p.id) }}/></label>
                <span className="es-gris" style={{ fontSize: 12.5 }}>{n} {n === 1 ? 'pieza' : 'piezas'} en Contenido</span>
                {escribir && <button className="es-texto-link" style={{ marginLeft: 'auto' }} onClick={() => { const r = quitarPilar(c, p.id); setC(r.datos); toast(r.archivado ? 'Archivado: sus piezas lo siguen mostrando.' : 'Pilar borrado.', 'info') }}>{n > 0 ? 'archivar' : 'borrar'}</button>}
              </div>
            </div>
          )
        })}
        {escribir && activos.length < TOPES.pilares && (
          <form onSubmit={e => { e.preventDefault(); sumar() }} style={{ display: 'flex', gap: 8 }}>
            <input className="al-campo" style={{ flex: 1, minWidth: 0 }} value={nuevo} maxLength={TOPES.nombrePilar} onChange={e => setNuevo(e.target.value)} placeholder="Ej: Rituales y ciclos lunares" aria-label="Nuevo pilar"/>
            <button className="al-boton al-boton-lleno" disabled={!nuevo.trim()}><Plus size={15}/> Sumar</button>
          </form>
        )}
        {activos.length === 0 && !escribir && <p className="es-gris">Todavía no hay pilares.</p>}
      </div>
    </>
  )
}
function Subtemas({ lista, escribir, onCambiar }: { lista: string[]; escribir: boolean; onCambiar: (l: string[]) => void }) {
  const [t, setT] = useState('')
  const sumar = () => { const v = t.trim().slice(0, TOPES.subtema); if (!v || lista.length >= TOPES.subtemas || lista.includes(v)) return; onCambiar([...lista, v]); setT('') }
  return (
    <div className="es-campo">
      <span className="es-etq">Subtemas</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
        {lista.map(s => <span key={s} className="es-chip">{s}{escribir && <button aria-label={`Quitar ${s}`} onClick={() => onCambiar(lista.filter(x => x !== s))}><X size={12}/></button>}</span>)}
        {escribir && lista.length < TOPES.subtemas && (
          <input className="es-chip-input" value={t} maxLength={TOPES.subtema} placeholder="+ subtema" aria-label="Nuevo subtema"
            onChange={e => setT(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); sumar() } }} onBlur={sumar}/>
        )}
      </div>
    </div>
  )
}

// 5 · Mapa de ideas: pilares × embudo; cada idea nace como pieza en Contenido
function Mapa({ c, setC, escribir, limite }: PC & { limite: number }) {
  const [abierta, setAbierta] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const activos = pilaresActivos(c)
  const celdas = celdasMapa(c), faltan = huecos(c)
  const sumar = (pilar: string, embudo: Embudo) => {
    const n = sumarIdeaAlMapa(c, texto, pilar, embudo, limite)
    if (!n) { toast(c.items.length >= limite ? 'Llegaste al máximo de piezas de tu plan.' : 'Escribí la idea.', 'info'); return }
    setC(n); setTexto(''); toast('Idea sumada a Contenido, en Ideas sin fecha ✓')
  }
  if (!activos.length) return (
    <>
      <Cabeza n={5} titulo="Mapa de ideas" texto="Cruzá tus pilares con el embudo para ver qué te falta."/>
      <div className="es-tarjeta" style={{ alignItems: 'flex-start' }}><span className="es-gris">Primero creá tus pilares en la estación 4.</span></div>
    </>
  )
  return (
    <>
      <Cabeza n={5} titulo="Mapa de ideas" texto="Cada idea que anotes acá aparece en Contenido, en Ideas sin fecha, con su pilar y su etapa del embudo."/>
      <div className="es-mapa" role="table" aria-label="Mapa de ideas">
        <div className="es-mapa-fila es-mapa-cab" role="row"><span role="columnheader"/>{EMBUDO.map(e => <span key={e.id} role="columnheader">{e.nombre}</span>)}</div>
        {activos.map(p => {
          const col = colorPilar(p.color)
          return (
            <div key={p.id} className="es-mapa-fila" role="row">
              <span role="rowheader" className="es-mapa-pilar"><i style={{ background: col.solid }}/>{p.nombre}</span>
              {EMBUDO.map(e => {
                const cel = celdas.find(x => x.pilar === p.id && x.embudo === e.id)!, clave = p.id + e.id
                return (
                  <div key={e.id} role="cell" className={'es-celda' + (cel.piezas.length ? '' : ' vacia')} style={{ background: cel.piezas.length ? col.bg : undefined }}>
                    <span className="es-celda-etq">{e.nombre}</span>
                    {cel.piezas.slice(0, 3).map(x => <span key={x.id} className="es-idea" style={{ color: col.tx }}>{x.titulo || 'Sin título'}</span>)}
                    {cel.piezas.length > 3 && <span className="es-gris" style={{ fontSize: 11.5 }}>+{cel.piezas.length - 3} más</span>}
                    {escribir && (abierta === clave
                      ? <form onSubmit={ev => { ev.preventDefault(); sumar(p.id, e.id) }} style={{ display: 'flex', gap: 4 }}>
                          <input autoFocus className="es-idea-input" value={texto} maxLength={140} onChange={ev => setTexto(ev.target.value)} placeholder="Tu idea…" aria-label={`Idea para ${p.nombre}, ${e.nombre}`}
                            onKeyDown={ev => { if (ev.key === 'Escape') { setAbierta(null); setTexto('') } }}/>
                          <button className="es-x" aria-label="Sumar idea" disabled={!texto.trim()}><Check size={14}/></button>
                        </form>
                      : <button className="es-mas" onClick={() => { setAbierta(clave); setTexto('') }}><Plus size={13}/> idea</button>)}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
      {faltan.length > 0
        ? <div className="es-huecos"><span className="es-etq">Huecos</span>{faltan.slice(0, 6).map(h => <span key={h}>{h}</span>)}{faltan.length > 6 && <span>…y {faltan.length - 6} más.</span>}</div>
        : <div className="es-huecos ok">Cada pilar tiene ideas para las tres etapas. Muy bien.</div>}
    </>
  )
}

// 6 · Canales, formatos y ritmo (el ritmo lo pone cada una: no hay recomendación)
function Canales({ d, setE, c, setC, escribir }: PE & PC) {
  const alternar = <T extends string>(lista: T[], x: T) => lista.includes(x) ? lista.filter(y => y !== x) : [...lista, x]
  const guardar = (nd: DatosEstrategia) => { setE(nd); setC(aplicarPreferidos(c, nd)) }
  const r = d.ritmo, aviso = avisoRitmo(r)
  const setRitmo = (cambio: Partial<typeof r>) => setE({ ...d, ritmo: { ...r, ...cambio } }, 'ritmo')
  return (
    <>
      <Cabeza n={6} titulo="Canales y ritmo" texto="Elegí dónde vas a publicar y cuánto podés hacer de verdad por semana. Lo que elijas aparece primero en cada pieza."/>
      <div className="es-tarjeta">
        <span className="es-etq">Canales</span>
        <div className="es-opciones">{CANALES.map(x => (
          <button key={x.id} aria-pressed={d.canales.includes(x.id)} disabled={!escribir} className="es-op" onClick={() => guardar({ ...d, canales: alternar<Canal>(d.canales, x.id) })}>{d.canales.includes(x.id) && <Check size={12}/>}{x.nombre}</button>
        ))}</div>
        {d.canales.map(k => (
          <Campo key={k} etiqueta={`Nota para ${CANALES.find(x => x.id === k)?.nombre}`} valor={d.notasCanal[k] || ''} ejemplo="Reels los martes, historias todos los días" tope={TOPES_E.nota} escribir={escribir}
            onCambiar={v => setE({ ...d, notasCanal: { ...d.notasCanal, [k]: v } }, 'nc:' + k)}/>
        ))}
      </div>
      <div className="es-tarjeta">
        <span className="es-etq">Formatos</span>
        <div className="es-opciones">{FORMATOS.map(x => (
          <button key={x.id} aria-pressed={d.formatos.includes(x.id)} disabled={!escribir} className="es-op" onClick={() => guardar({ ...d, formatos: alternar<Formato>(d.formatos, x.id) })}>{d.formatos.includes(x.id) && <Check size={12}/>}{x.nombre}</button>
        ))}</div>
      </div>
      <div className="es-tarjeta">
        <span className="es-etq">Tu ritmo</span>
        <label className="es-ritmo"><span>Piezas por semana que podés hacer de verdad</span>
          <Contador valor={r.porSemana} escribir={escribir} onCambiar={v => setRitmo({ porSemana: v })} etiqueta="Piezas por semana"/></label>
        <span className="es-gris" style={{ fontSize: 13 }}>¿Cómo las repartís?</span>
        {EMBUDO.map(e => (
          <label key={e.id} className="es-ritmo"><span>{e.nombre}</span>
            <Contador valor={r.reparto[e.id]} escribir={escribir} onCambiar={v => setRitmo({ reparto: { ...r.reparto, [e.id]: v } })} etiqueta={`Piezas de ${e.nombre}`}/></label>
        ))}
        {aviso && <span className="es-aviso-suave">{aviso}</span>}
      </div>
    </>
  )
}
function Contador({ valor, onCambiar, escribir, etiqueta }: { valor: number; onCambiar: (n: number) => void; escribir: boolean; etiqueta: string }) {
  const c = (n: number) => onCambiar(Math.max(0, Math.min(TOPES_E.porSemana, n)))
  return (
    <span className="es-contador" role="group" aria-label={etiqueta}>
      <button disabled={!escribir || valor <= 0} onClick={() => c(valor - 1)} aria-label="Uno menos">−</button>
      <output aria-live="polite">{valor}</output>
      <button disabled={!escribir || valor >= TOPES_E.porSemana} onClick={() => c(valor + 1)} aria-label="Uno más">+</button>
    </span>
  )
}

// 7 · Calendario: vive en Contenido (no en la Agenda)
function Calendario({ d, c, hoy }: { d: DatosEstrategia; c: DatosContenido; hoy: string }) {
  const semana = deEstaSemana(c, hoy), meta = d.ritmo.porSemana
  return (
    <>
      <Cabeza n={7} titulo="Tu calendario" texto="Tu calendario vive en Contenido, con vista Semana y Mes. La Agenda queda solo para tus turnos."/>
      <div className="es-tarjeta">
        <span className="al-f" style={{ fontSize: 26 }}>{semana.length}{meta ? <span className="es-gris" style={{ fontSize: 18 }}> / {meta}</span> : ''}</span>
        <span className="es-gris">{meta ? 'piezas agendadas esta semana, de las que te propusiste.' : 'piezas agendadas esta semana. Poné tu ritmo en la estación 6 para compararlo.'}</span>
        <Link href="/altar/contenido" className="al-boton al-boton-lleno" style={{ alignSelf: 'flex-start', textDecoration: 'none' }}>Abrir mi calendario <ArrowRight size={15}/></Link>
      </div>
    </>
  )
}

// 8 · Mi estrategia: todo en una vista
function MiEstrategia({ d, c, hoy, hechas, ir, darPorCreada }: { d: DatosEstrategia; c: DatosContenido; hoy: string; hechas: boolean[]; ir: (n: number) => void; darPorCreada: () => void }) {
  const semana = deEstaSemana(c, hoy), activos = pilaresActivos(c), objetivos = EMBUDO.map(e => ({ e, f: fraseObjetivo(d.objetivos[e.id]) })).filter(x => x.f)
  const faltan = hechas.slice(0, ULTIMA - 1).map((h, i) => h ? null : i + 1).filter((x): x is number => x !== null)
  const pilar = (id?: string) => activos.find(p => p.id === id)
  return (
    <div className="es-col">
      <div className="es-cierre">
        <div className="es-eyebrow" style={{ color: 'var(--al-oro)' }}>Mi estrategia</div>
        <h2 className="al-f" style={{ margin: 0, fontSize: 28, lineHeight: 1.2 }}>{d.persona.nombre ? `Para ${d.persona.nombre}` : 'Tu estrategia en una vista'}</h2>
        {d.persona.situacion && <p style={{ margin: 0, opacity: .85, fontWeight: 700 }}>{d.persona.situacion}</p>}
        {!d.terminada && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button className="es-mini es-mini-claro" onClick={darPorCreada}><Check size={13}/> Dar por creada</button>
            {faltan.length > 0 && <span style={{ fontSize: 12.5, opacity: .8 }}>Podés completar después: {faltan.map(n => ESTACIONES_ESTRATEGIA[n - 1].toLowerCase()).join(', ')}.</span>}
          </div>
        )}
      </div>
      <EnPalabras parrafos={textoEstrategia(d, c)} titulo={d.persona.nombre ? `Mi estrategia · para ${d.persona.nombre.trim()}` : 'Mi estrategia de contenido'}/>
      <Bloque titulo="Objetivos" ir={() => ir(2)}>
        {objetivos.length ? objetivos.map(({ e, f }) => <p key={e.id} style={{ margin: 0 }}><b>{e.nombre}:</b> {f}</p>) : <span className="es-gris">Sin objetivos todavía.</span>}
      </Bloque>
      <Bloque titulo="Pilares" ir={() => ir(4)}>
        {activos.length ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{activos.map(p => { const k = colorPilar(p.color); return <span key={p.id} className="es-chip" style={{ background: k.bg, color: k.tx }}>{p.nombre}</span> })}</div> : <span className="es-gris">Sin pilares todavía.</span>}
      </Bloque>
      <Bloque titulo="Canales y ritmo" ir={() => ir(6)}>
        <span>{d.canales.length ? d.canales.map(k => CANALES.find(x => x.id === k)?.nombre).join(' · ') : <span className="es-gris">Sin canales elegidos.</span>}</span>
        {d.ritmo.porSemana > 0 && <span><b>{d.ritmo.porSemana}</b> por semana · {EMBUDO.map(e => `${d.ritmo.reparto[e.id]} ${e.nombre.toLowerCase()}`).join(' · ')}</span>}
      </Bloque>
      <Bloque titulo="Lo que toca esta semana" ir={() => ir(7)}>
        {semana.length ? semana.slice(0, 8).map(x => { const p = pilar(x.pilar); return (
          <span key={x.id} className="es-semana"><i style={{ background: p ? colorPilar(p.color).solid : 'var(--al-texto2)' }}/>{new Date(x.fecha + 'T12:00:00').toLocaleDateString('es-AR', { weekday: 'short' })} · {x.titulo || 'Sin título'}</span>
        ) }) : <span className="es-gris">Nada agendado esta semana.</span>}
      </Bloque>
    </div>
  )
}
// TU ESTRATEGIA EN PALABRAS. QUÉ HACE: 1) muestra el texto corrido armado con lo que completó (lib/estrategia: textoEstrategia);
// 2) Copiar texto lo pone en el portapapeles; 3) Descargar mi estrategia abre una hoja con la estética de Luma (fondo puntillado,
// Fraunces + Nunito) y el diálogo de imprimir, donde se elige "Guardar como PDF".
// CÓMO SE ROMPE Y CÓMO SE EVITA: nada completado → aviso "Completá algunas estaciones" y sin botones · falta un dato → esa frase
// no aparece · portapapeles bloqueado (navegador viejo, http, permiso) → se copia con el método viejo y, si tampoco, se avisa ·
// doble toque o 100 toques → cada acción es instantánea y no guarda nada · ventanas emergentes bloqueadas → se imprime con un
// marco oculto en la misma página · textos con < o & → se escapan antes de armar la hoja (no se rompe ni se inyecta nada) ·
// las fuentes no cargan → Georgia y sans-serif de respaldo · tema oscuro → la hoja impresa siempre es clara · lector → región con título.
const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
function hojaImprimible(titulo: string, parrafos: string[]): string {
  const hoy = new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(titulo)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT@9..144,400..900,100&family=Nunito:wght@500;700;800;900&display=swap">
<style>@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Nunito,system-ui,sans-serif;color:#27344A;background:#F4F1EC;background-image:radial-gradient(rgba(98,107,145,.22) 1px,transparent 1.2px);background-size:16px 16px;min-height:100vh;padding:18mm 16mm}
.mini{font:900 8pt Nunito,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#6E7388}
h1{font-family:Fraunces,Georgia,serif;font-variation-settings:'SOFT' 100;font-weight:850;letter-spacing:-.01em;font-size:28pt;line-height:1.05;margin:3mm 0 7mm}
.t{background:#FFFCF7;border:1px solid #E6DCCE;border-radius:18px;padding:7mm 8mm}
p{margin:0 0 4mm;font-size:12pt;line-height:1.6}p:last-child{margin:0}
.pie{margin-top:6mm;font-size:8.5pt;color:#6E7388;display:flex;justify-content:space-between}</style></head><body>
<div class="mini">Luma · Estrategia de contenido</div><h1>${esc(titulo)}</h1>
<div class="t">${parrafos.map(x => `<p>${esc(x)}</p>`).join('')}</div>
<div class="pie"><span>Creada con Luma</span><span>${esc(hoy)}</span></div>
<script>window.onload=function(){(document.fonts&&document.fonts.ready||Promise.resolve()).then(function(){setTimeout(function(){window.print()},150)})}<\/script>
</body></html>`
}
function EnPalabras({ parrafos, titulo }: { parrafos: string[]; titulo: string }) {
  const texto = parrafos.join('\n\n')
  async function copiar() {
    try { await navigator.clipboard.writeText(texto); toast('Copiaste tu estrategia.', 'success'); return } catch {}
    try {
      const t = document.createElement('textarea'); t.value = texto; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'
      document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove()
      if (ok) { toast('Copiaste tu estrategia.', 'success'); return }
    } catch {}
    toast('No se pudo copiar. Mantené apretado el texto para copiarlo a mano.', 'error')
  }
  function descargar() {
    const html = hojaImprimible(titulo, parrafos)
    const w = window.open('', '_blank')
    if (w) { w.document.open(); w.document.write(html); w.document.close(); return }
    // ventanas emergentes bloqueadas: se imprime desde un marco oculto en esta misma página
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
    document.body.appendChild(f)
    const doc = f.contentDocument
    if (!doc) { f.remove(); toast('No se pudo preparar el PDF. Probá de nuevo.', 'error'); return }
    doc.open(); doc.write(html.replace(/<script>[\s\S]*?<\/script>/, '')); doc.close()
    setTimeout(() => { try { f.contentWindow?.focus(); f.contentWindow?.print() } catch {} setTimeout(() => f.remove(), 60000) }, 600)
  }
  return (
    <section className="es-tarjeta es-palabras" aria-labelledby="es-palabras-t">
      <span id="es-palabras-t" className="es-etq">Tu estrategia en palabras</span>
      {parrafos.length
        ? <>
            <div className="es-palabras-txt">{parrafos.map((x, i) => <p key={i}>{x}</p>)}</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="es-mini" onClick={copiar}><Copy size={14}/> Copiar texto</button>
              <button type="button" className="es-mini es-mini-lleno" onClick={descargar}><Download size={14}/> Descargar mi estrategia (PDF)</button>
            </div>
            <span className="es-gris" style={{ fontSize: 12 }}>Al descargar se abre para imprimir: elegí «Guardar como PDF».</span>
          </>
        : <span className="es-gris">Completá algunas estaciones y acá se arma tu estrategia en un texto.</span>}
    </section>
  )
}
function Bloque({ titulo, ir, children }: { titulo: string; ir: () => void; children: React.ReactNode }) {
  return (
    <div className="es-tarjeta">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span className="es-etq" style={{ flex: 1 }}>{titulo}</span><button className="es-texto-link" onClick={ir}>ver</button></div>
      {children}
    </div>
  )
}

const CSS = `
.es{max-width:960px;margin:0 auto;padding:18px 16px 90px;display:flex;flex-direction:column;gap:12px;color:var(--al-texto)}
.es *{box-sizing:border-box}
.es-cabeza{display:flex;align-items:center;gap:8px}
.es-eyebrow{font:900 11px Nunito,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:var(--al-texto2)}
.es-h1{margin:-6px 0 0;font-size:clamp(26px,5vw,36px);line-height:1.1}
.es-h2{margin:2px 0 0;font-size:24px;line-height:1.15}
.es-gris{color:var(--al-texto2);font-weight:700;font-size:14.5px;line-height:1.5}
.es-mini{display:inline-flex;align-items:center;gap:5px;min-height:36px;padding:0 13px;border-radius:999px;border:1px solid var(--al-borde);background:var(--al-tarjeta);color:var(--al-texto);font:800 12.5px Nunito,sans-serif;cursor:pointer;text-decoration:none;white-space:nowrap}
.es-mini:disabled{opacity:.55;cursor:default}
.es-mini-lleno{background:var(--al-acento);color:var(--al-sobre-acento);border-color:transparent}
.es-mini-claro{background:#F0E6D8;color:#27344A;border-color:transparent}
.es-texto-link{border:none;background:none;padding:4px 0;font:800 12px Nunito,sans-serif;color:var(--al-texto2);text-decoration:underline;cursor:pointer}
.es-estado{display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 11px;border-radius:999px;border:none;background:var(--al-suave);color:var(--al-texto2);font:800 12px Nunito,sans-serif;cursor:default}
.es-estado[data-estado=error],.es-estado[data-estado=sinred]{background:#F6E4E2;color:#8A3B37;cursor:pointer}
.es-girar{animation:esGira 1s linear infinite}@keyframes esGira{to{transform:rotate(360deg)}}
.es-aviso{background:#F6E4E2;color:#8A3B37;border-radius:16px;padding:10px 14px;font-weight:800;font-size:13.5px}
.es-banda{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--al-suave);border-radius:18px;padding:8px 8px 8px 14px;font-weight:800;font-size:13.5px}
.es-banda-edit{background:#F7ECD3;color:#5A4416}
.es-camino{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;background:var(--al-suave);border-radius:999px;padding:4px;margin:2px 0 4px}
.es-camino::-webkit-scrollbar{display:none}
.es-paso{flex-shrink:0;display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 12px 0 5px;border-radius:999px;border:none;background:transparent;color:var(--al-texto);font:800 12.5px Nunito,sans-serif;cursor:pointer;white-space:nowrap;transition:background .2s}
.es-num{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:var(--al-tarjeta);font-size:11.5px;font-weight:900}
.es-paso.hecho .es-num{background:#E2EDE4;color:#2F5B3B}
.es-paso.act{background:var(--al-tarjeta);box-shadow:0 2px 8px rgba(39,52,74,.12)}
.es-paso.act .es-num{background:var(--al-acento);color:var(--al-sobre-acento)}
.es-paso:focus-visible,.es-mini:focus-visible,.es-op:focus-visible{outline:2.5px solid var(--al-acento);outline-offset:2px}
.es-entra{animation:esEntra .28s cubic-bezier(.2,.9,.25,1) both}
@keyframes esEntra{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.es-tarjeta{background:var(--al-tarjeta);border:1.5px solid var(--al-borde);border-radius:22px;padding:14px;display:flex;flex-direction:column;gap:10px;min-width:0}
.es-col{display:flex;flex-direction:column;gap:10px}
.es-grilla{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px}
.es-campo{display:flex;flex-direction:column;gap:4px;min-width:0;position:relative}
.es-etq{font:900 11px Nunito,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--al-texto2)}
.es-campo input,.es-campo textarea,.es-campo select,.es-cuadro textarea{width:100%;border:1.5px solid var(--al-borde);border-radius:14px;background:var(--al-bg);color:var(--al-texto);font:700 14.5px Nunito,sans-serif;padding:9px 12px;min-height:42px;resize:vertical;outline:none}
.es-campo input:focus,.es-campo textarea:focus,.es-campo select:focus,.es-cuadro textarea:focus{border-color:var(--al-acento)}
.es-campo :disabled,.es-cuadro textarea:disabled{opacity:.75}
.es-cont{position:absolute;right:8px;bottom:6px;font-size:11px;font-weight:800;color:var(--al-texto2)}
.es-dafo{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.es-cuadro{border-radius:22px;padding:14px;display:flex;flex-direction:column;gap:6px;color:#27344A}
.es-cuadro textarea{background:rgba(255,255,255,.65);border-color:transparent;color:#27344A}
.es-frase{background:var(--al-suave);border-radius:16px;padding:10px 14px;font-weight:800;font-size:14.5px;line-height:1.45;overflow-wrap:anywhere}
.es-frase.vacia{color:var(--al-texto2);font-weight:700}
.es-frases{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.es-frases li{display:flex;align-items:center;gap:8px;background:var(--al-bg);border-radius:14px;padding:6px 6px 6px 12px;font-weight:800;font-size:14px}
.es-x{width:32px;height:32px;flex-shrink:0;border-radius:50%;border:none;background:transparent;color:var(--al-texto2);display:grid;place-items:center;cursor:pointer}
.es-preguntas{display:flex;flex-wrap:wrap;gap:6px}
.es-guia{background:var(--al-suave);border-color:transparent}
.es-guia a.es-mini{text-decoration:none}
.es-palabras-txt p{margin:0 0 8px;font-weight:700;font-size:15px;line-height:1.6;overflow-wrap:anywhere}
.es-palabras-txt p:last-child{margin:0}
.es-preguntas span{background:var(--al-suave);border-radius:999px;padding:6px 12px;font-size:12.5px;font-weight:800}
.es-nombre-pilar{flex:1;min-width:0;font-size:19px;border:none;border-bottom:1.5px solid var(--al-borde);background:transparent;color:var(--al-texto);padding:4px 0;outline:none}
.es-color{width:24px;height:24px;border-radius:50%;border:none;padding:0;cursor:pointer;outline-offset:2px}
.es-num-input{width:64px;height:36px;border:1.5px solid var(--al-borde);border-radius:12px;background:var(--al-bg);color:var(--al-texto);font:800 14px Nunito,sans-serif;padding:0 8px}
.es-chip{display:inline-flex;align-items:center;gap:4px;background:var(--al-suave);border-radius:999px;padding:4px 10px;font-size:12.5px;font-weight:800;overflow-wrap:anywhere}
.es-chip button{border:none;background:none;padding:0;color:inherit;cursor:pointer;display:grid;place-items:center}
.es-chip-input{border:1px dashed var(--al-borde);border-radius:999px;background:transparent;color:var(--al-texto);font:700 12.5px Nunito,sans-serif;padding:4px 10px;width:120px;outline:none}
.es-mapa{display:flex;flex-direction:column;gap:6px}
.es-mapa-fila{display:grid;grid-template-columns:160px repeat(3,minmax(0,1fr));gap:6px}
.es-mapa-cab span{font:900 11px Nunito,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--al-texto2);padding:0 6px}
.es-mapa-pilar{display:flex;align-items:center;gap:8px;font-weight:900;font-size:13.5px;overflow-wrap:anywhere}
.es-mapa-pilar i{width:10px;height:10px;border-radius:50%;flex-shrink:0}
.es-celda{border-radius:16px;padding:8px;display:flex;flex-direction:column;gap:4px;min-height:74px;background:var(--al-tarjeta);border:1.5px solid var(--al-borde)}
.es-celda.vacia{border-style:dashed}
.es-celda-etq{display:none;font:900 10px Nunito,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--al-texto2)}
.es-idea{font-size:12.5px;font-weight:800;line-height:1.3;overflow-wrap:anywhere}
.es-mas{align-self:flex-start;display:inline-flex;align-items:center;gap:3px;border:none;background:transparent;color:var(--al-texto2);font:800 12px Nunito,sans-serif;padding:4px 2px;cursor:pointer;min-height:30px}
.es-idea-input{flex:1;min-width:0;border:1.5px solid var(--al-acento);border-radius:10px;background:var(--al-tarjeta);color:var(--al-texto);font:700 13px Nunito,sans-serif;padding:6px 8px;outline:none}
.es-huecos{display:flex;flex-direction:column;gap:4px;background:#F7ECD3;color:#5A4416;border-radius:18px;padding:12px 14px;font-weight:800;font-size:13.5px}
.es-huecos.ok{background:#E2EDE4;color:#2F5B3B}
.es-opciones{display:flex;flex-wrap:wrap;gap:6px}
.es-op{display:inline-flex;align-items:center;gap:4px;min-height:36px;padding:0 13px;border-radius:999px;border:1.5px solid var(--al-borde);background:transparent;color:var(--al-texto);font:800 13px Nunito,sans-serif;cursor:pointer;transition:background .15s}
.es-op[aria-pressed=true]{background:var(--al-acento);border-color:transparent;color:var(--al-sobre-acento)}
.es-op:disabled{cursor:default;opacity:.75}
.es-ritmo{display:flex;align-items:center;justify-content:space-between;gap:10px;font-weight:800;font-size:14px}
.es-contador{display:inline-flex;align-items:center;gap:2px;background:var(--al-bg);border-radius:999px;padding:3px}
.es-contador button{width:36px;height:36px;border-radius:50%;border:none;background:var(--al-tarjeta);color:var(--al-texto);font:900 18px Nunito,sans-serif;cursor:pointer}
.es-contador button:disabled{opacity:.4;cursor:default}
.es-contador output{min-width:32px;text-align:center;font-weight:900}
.es-aviso-suave{background:#F7ECD3;color:#5A4416;border-radius:14px;padding:8px 12px;font-weight:800;font-size:13px}
.es-cierre{background:linear-gradient(135deg,#27344A,#626B91);color:#F0E6D8;border-radius:26px;padding:18px;display:flex;flex-direction:column;gap:8px}
.es-semana{display:flex;align-items:center;gap:8px;font-weight:800;font-size:13.5px;overflow-wrap:anywhere}
.es-semana i{width:8px;height:8px;border-radius:50%;flex-shrink:0}
.es-pie{display:flex;align-items:center;gap:8px;margin-top:6px}
@media(max-width:620px){
  .es{padding:12px 12px 90px;gap:10px}
  .es-dafo{grid-template-columns:1fr}
  .es-tarjeta{padding:12px;border-radius:20px}
  .es-mapa-cab{display:none !important}
  .es-mapa-fila{grid-template-columns:1fr;gap:4px;background:var(--al-tarjeta);border-radius:18px;padding:10px;border:1.5px solid var(--al-borde)}
  .es-celda{min-height:0}
  .es-celda-etq{display:block}
}
@media(prefers-reduced-motion:reduce){.es-entra,.es-girar{animation:none}}
`
