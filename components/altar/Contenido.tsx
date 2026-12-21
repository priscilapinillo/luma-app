'use client'
// Contenido del Altar (estructura nueva, 12/12/2026). Es la casa de todo lo de contenido, con pestañas:
// Calendario (Semana / Mes + Ideas sin fecha + Pilares este mes) · Banco de ideas · Ganchos.
// Arriba: selector de páginas del Altar, «Crear», y la franja de pilares (filtran todo).
// Los datos son los MISMOS de siempre (pizarras.plantilla = 'planner'): lo que las terapeutas tienen guardado se ve igual.
//
// QUÉ HACE, PASO A PASO
// 1. Normaliza los datos (lib/contenidoAltar) y guarda con el autoguardado del Altar (useGuardado: 2 s, versión, deshacer).
// 2. Calendario Semana: 7 columnas en compu; hasta ~900 px los días se apilan. En compu se arrastra con el mouse.
//    En celular NO se arrastra: se toca «Elegir día» en una idea y después el día, o se cambia la fecha en la ficha.
// 3. Calendario Mes: hasta 2 piezas por día y «+N más»; en celular solo puntitos; tocar un día abre su lista abajo.
// 4. Ideas sin fecha (4/2/1 columnas), con Duplicar. Pilares este mes: tarjeta fija (no plegable).
// 5. La ficha de una pieza se abre en una hoja aparte, así las tarjetas del calendario no cambian de tamaño.
//
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
// · Doble toque en Agregar/Duplicar/Usar gancho → acciones idempotentes o con el texto vaciado al instante.
// · Datos viejos o rotos → normalizarContenido.                    · Sin datos → estados vacíos con qué hacer.
// · Muchas piezas en un día → la semana crece; el mes muestra 2 y «+N más».   · Títulos larguísimos → overflow-wrap y recorte.
// · Solo lectura (Básico con otra pizarra / plan vencido) → todo deshabilitado, se puede mirar.
// · Límite de piezas del plan → onLimite (cartel con Premium) antes de agregar o duplicar.
// · Sin red / otro dispositivo guardó → lo maneja useGuardado (aviso y elegir versión).
// · Tema oscuro → todo con las variables --al-* del Altar.         · Reducir movimiento → sin animaciones propias.
// · Teclado y lector: botones reales, aria-pressed/selected, la hoja se cierra con Escape y devuelve el foco.
// · Cambio de mes o medianoche con la pantalla abierta → «hoy» se recalcula cada minuto.
// · Pilar archivado → sus piezas lo siguen mostrando; no aparece para elegir en piezas nuevas.
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, Plus, Copy, Trash2, Check, X, FileText, Star, Search, Settings2, CalendarPlus, Quote, Archive, RotateCcw, Compass, Clock, Shuffle } from 'lucide-react'
import { acomodarMes, repartoSemana, ORDENES, type Propuesta, type RitmoMes } from '@/lib/acomodarMes'
import { normalizarEstrategia } from '@/lib/estrategia'
import { createClient } from '@/lib/supabase'
import { toast } from '@/components/ToastProvider'
import ListaArticulos from '@/components/altar/ListaArticulos'
import { PlanAltar } from './PlanAltar'
import HojaInferior from '@/components/HojaInferior'
import Link from 'next/link'
import Pista from './Pista'
import { BotonFiltrar, GrupoFiltro, OpcionFiltro } from '@/components/BotonFiltrar'
import { useArrastreTactil } from './useArrastreTactil'
type Tactil = ReturnType<typeof useArrastreTactil>
import { SelectorAltar, MenuCrear, EstilosAltar } from './NavAltar'
import { ESTADOS, COLOR_VENCIDA, nuevoId, fechaLocal, lunesDe, sumarDias, vencida, type EstadoPieza, type ItemPlanner } from '@/lib/altar'
import {
  normalizarContenido, colorPilar, COLORES_PILAR, EMBUDO, pilaresActivos, agregarPilar, quitarPilar, piezasDePilar, duplicarPieza, filtrarPiezas,
  primeroLosPreferidos, celdasDelMes, ordenarDelDia, pilaresDelMes, avisoPilares, agregarGancho, usarGancho, filtrarGanchos, TOPES,
  FORMATOS, formatoDe, TIPOS, CANALES,
  type DatosContenido, type PiezaContenido, type Embudo, type Gancho, type FiltroGancho, type Formato, type TipoContenido, type Canal, type Filtro,
} from '@/lib/contenidoAltar'

// preferencias de vista guardadas en esta compu/celu (el Altar se dibuja solo del lado del navegador, no hay desfase con el servidor)
const leer = (clave: string) => { try { return typeof window === 'undefined' ? null : localStorage.getItem(clave) } catch { return null } }
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const deFecha = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const nombreDia = (s: string) => `${DIAS[(deFecha(s).getDay() + 6) % 7]} ${deFecha(s).getDate()} de ${MESES[deFecha(s).getMonth()]}`
type Pestana = 'calendario' | 'banco' | 'ganchos' | 'articulos'

// local: sin base (páginas de prueba). El ritmo de «Acomodar el mes» vive solo en memoria.
export default function Contenido({ datos, cambiar, soloLectura, limitePiezas, onLimite, local = false }: {
  datos: unknown; cambiar: (d: DatosContenido, grupo?: string) => void; soloLectura: boolean; limitePiezas: number; onLimite: () => void; local?: boolean
}) {
  const ritmoLocal = useRef<RitmoMes>({ porSemana: 0, reparto: { atraer: 0, cultivar: 0, convertir: 0 } })
  const dGuardado = useMemo(() => normalizarContenido(datos), [datos])
  // ── ACOMODAR EL MES (botón aleatorio, solo Premium porque usa el ritmo de la estrategia)
  // QUÉ HACE: 1) lee el ritmo de la estrategia; si no hay, pide uno en una hoja (3, 4, 5…) y lo guarda en la estrategia;
  // 2) arma una propuesta con lib/acomodarMes (ideas sin fecha primero, el resto «lugares para llenar»);
  // 3) la muestra en el calendario SIN guardar, con «Otro orden» (siempre distinto al anterior), «Guardar» y «Descartar»;
  // 4) Guardar la aplica de una vez (un solo paso de deshacer del autoguardado).
  // CÓMO SE ROMPE Y CÓMO SE EVITA:
  // · Doble toque o spam en Acomodar → ref `leyendo` + botón deshabilitado mientras lee el ritmo.
  // · Spam en «Otro orden» → es cálculo puro e instantáneo; cada toque reemplaza la propuesta, no la suma.
  // · Spam en Guardar → la propuesta se borra en el mismo toque; el segundo no encuentra nada que guardar.
  // · Sin red / error al leer el ritmo → aviso con «intentá de nuevo», no se arma nada a medias.
  // · No se pudo guardar el ritmo en la estrategia → acomoda igual y avisa.
  // · Recarga, «atrás» o cambiar de pestaña con una propuesta abierta → se pierde la propuesta (nunca se guardó): no hay duplicados.
  // · Otro dispositivo cambia el calendario → la propuesta se descarta si los datos guardados cambian (no pisa lo nuevo).
  // · Mes que ya pasó, mes ya completo, sin ritmo → aviso claro, nada cambia.     · Límite del plan → lo dice la propuesta.
  // · Mientras se mira la propuesta: no se arrastra, no se agrega, no se abre la ficha y no se cambia de mes (todo bloqueado).
  // · Escape descarta la propuesta (teclado).     · Solo lectura (plan vencido) → no aparece el botón.
  const [prop, setProp] = useState<(Propuesta & { anio: number; mes0: number; ritmo: RitmoMes; base: DatosContenido }) | null>(null)
  const [leyendoRitmo, setLeyendoRitmo] = useState(false)
  const leyendo = useRef(false)
  const [pedirRitmo, setPedirRitmo] = useState<{ anio: number; mes0: number } | null>(null)
  // si lo guardado cambia por otro lado (otro dispositivo, deshacer), la propuesta ya no sirve
  useEffect(() => { if (prop && prop.base !== dGuardado) setProp(null) }, [dGuardado, prop])
  const d = prop ? prop.datos : dGuardado
  const set = (nd: DatosContenido, grupo?: string) => { if (!prop) cambiar(nd, grupo) }
  // al escribir el título de un «lugar para llenar» deja de ser lugar (pasa a ser una pieza común)
  const editar = (id: string, c: Partial<PiezaContenido>, grupo?: string) => set({ ...d, items: d.items.map(i => {
    if (i.id !== id) return i
    const n = { ...i, ...c } as PiezaContenido & { lugar?: boolean }
    if ('titulo' in c) delete n.lugar
    return n
  }) }, grupo)
  // Arrastre con el dedo (celu y tablet): mantener apretada una tarjeta o idea y soltarla en un día (data-soltar=fecha)
  // o en «Ideas sin fecha» (data-soltar=banco, le saca la fecha). Lo comparten el calendario y las ideas.
  const contenedor = useRef<HTMLDivElement | null>(null)
  const tactil = useArrastreTactil((id, destino) => { if (!bloq && d.items.some(i => i.id === id)) ponerEnDia(id, destino === 'banco' ? null : destino) }, contenedor)

  const [pestanaE, setPestanaE] = useState<Pestana>(() => { const p = leer('luma-contenido-pestana'); return p === 'banco' || p === 'ganchos' || p === 'articulos' ? p : 'calendario' })
  const setPestana = (p: Pestana) => { setPestanaE(p); try { localStorage.setItem('luma-contenido-pestana', p) } catch {} }
  // Pilares = parte de la estrategia, solo Premium (plan maestro 3.5). En Básico no se muestran ni se eligen;
  // si una cuenta bajó de Premium, los pilares guardados NO se borran: quedan en los datos y vuelven si sube.
  const { nivel } = useContext(PlanAltar)
  const premium = nivel === 'premium'
  const pestana: Pestana = pestanaE === 'articulos' && !premium ? 'calendario' : pestanaE // el blog es Premium
  const [pilarFiltroE, setPilarFiltro] = useState<string | null>(null)
  const pilarFiltro = premium ? pilarFiltroE : null
  const [extra, setExtra] = useState<Pick<Filtro, 'embudo' | 'tipo' | 'canal'>>({})
  const [procesoBanco, setProcesoBanco] = useState<EstadoPieza | null>(null) // filtro de Banco de ideas
  const [fG, setFG] = useState<Pick<FiltroGancho, 'uso' | 'fav' | 'formato'>>({}) // filtros de Ganchos
  const [abierta, setAbierta] = useState<string | null>(null)
  const [eligiendo, setEligiendo] = useState<string | null>(null) // pieza elegida para poner en un día (celular y teclado)
  const [verPilares, setVerPilares] = useState(false)
  const [hoy, setHoy] = useState(fechaLocal())
  useEffect(() => { const t = setInterval(() => setHoy(fechaLocal()), 60000); return () => clearInterval(t) }, [])

  const activos = pilaresActivos(d)
  const quitarFiltros = () => { setPilarFiltro(null); setExtra({}); setProcesoBanco(null); setFG({}) }
  const visibles = filtrarPiezas(d.items, { pilar: pilarFiltro, ...extra })
  // cuántos filtros hay activos y cuántos resultados quedan, según la pestaña (para el botón Filtrar y su hoja)
  const ganchosVisibles = filtrarGanchos(d.ganchos, { ...fG, pilar: pilarFiltro })
  const cantFiltros = (pilarFiltro ? 1 : 0) + (pestana === 'ganchos'
    ? (fG.uso ? 1 : 0) + (fG.fav ? 1 : 0) + (fG.formato ? 1 : 0)
    : (extra.embudo ? 1 : 0) + (extra.tipo ? 1 : 0) + (extra.canal ? 1 : 0) + (pestana === 'banco' && procesoBanco ? 1 : 0))
  const nVer = pestana === 'ganchos' ? ganchosVisibles.length : pestana === 'banco' ? filtrarPiezas(visibles, { estado: procesoBanco }).length : visibles.length
  const textoVer = `Ver ${nVer} ${pestana === 'ganchos' ? (nVer === 1 ? 'gancho' : 'ganchos') : pestana === 'banco' ? (nVer === 1 ? 'idea' : 'ideas') : (nVer === 1 ? 'pieza' : 'piezas')}`
  const sinFecha = visibles.filter(i => !i.fecha && i.estado !== 'publicado')

  function nuevaPieza(titulo: string, fecha: string | null): string | null {
    const t = titulo.trim().slice(0, TOPES.titulo)
    if (!t || soloLectura) return null
    if (d.items.length >= limitePiezas) { onLimite(); return null }
    const id = nuevoId()
    set({ ...d, items: [...d.items, { id, titulo: t, fecha, formato: 'reel', estado: 'idea', ...(pilarFiltro ? { pilar: pilarFiltro } : {}) }] })
    return id
  }
  function ponerEnDia(id: string, fecha: string | null) {
    if (soloLectura) return
    const it = d.items.find(i => i.id === id)
    setEligiendo(null)
    if (!it || it.fecha === fecha) return
    editar(id, { fecha })
    toast(fecha ? `Pasó al ${nombreDia(fecha)}.` : 'Volvió a Ideas sin fecha.')
  }
  function duplicar(id: string) {
    if (soloLectura) return
    if (d.items.length >= limitePiezas) { onLimite(); return }
    const r = duplicarPieza(d, id)
    if (!r) return
    set(r.datos)
    toast('Duplicada en Ideas sin fecha.')
  }

  // ── Acomodar el mes: ver el comentario de arriba (estado `prop`)
  function generar(anio: number, mes0: number, ritmo: RitmoMes, anterior?: number) {
    // siempre un orden distinto al que se está mirando
    const orden = anterior === undefined ? Math.floor(Math.random() * ORDENES) : (anterior + 1 + Math.floor(Math.random() * (ORDENES - 1))) % ORDENES
    const p = acomodarMes(dGuardado, { anio, mes0, ritmo, hoy, orden, limite: limitePiezas })
    if (p.agendadas.length + p.nuevas.length === 0) { setProp(null); toast(p.aviso || 'No hay nada para acomodar este mes.', 'info'); return }
    setProp({ ...p, anio, mes0, ritmo, base: dGuardado })
  }
  async function leerRitmo(): Promise<RitmoMes | null> {
    if (local) return ritmoLocal.current
    try {
      const { data, error } = await createClient().from('luma_estrategia').select('datos').maybeSingle()
      if (error) return null
      return normalizarEstrategia(data?.datos).ritmo
    } catch { return null }
  }
  async function acomodar(anio: number, mes0: number) {
    if (soloLectura || leyendo.current) return
    leyendo.current = true; setLeyendoRitmo(true)
    const r = await leerRitmo()
    leyendo.current = false; setLeyendoRitmo(false)
    if (!r) { toast('No pude leer tu ritmo. Revisá la conexión e intentá de nuevo.', 'error'); return }
    if (!r.porSemana) { setPedirRitmo({ anio, mes0 }); return }
    generar(anio, mes0, r)
  }
  // el ritmo elegido en la hoja se guarda en la estrategia (reparto parejo; lo puede cambiar en la estación 6)
  async function usarRitmo(porSemana: number) {
    if (!pedirRitmo || leyendo.current) return
    leyendo.current = true; setLeyendoRitmo(true)
    const ritmo: RitmoMes = { porSemana, reparto: repartoSemana(porSemana, { atraer: 0, cultivar: 0, convertir: 0 }) }
    let guardado = false
    if (local) { ritmoLocal.current = ritmo; guardado = true } else try {
      const s = createClient()
      const { data, error } = await s.from('luma_estrategia').select('id, datos, version').maybeSingle()
      if (!error && data) {
        const datosE = data.datos && typeof data.datos === 'object' ? data.datos : {}
        const r = await s.from('luma_estrategia').update({ datos: { ...datosE, ritmo } }).eq('id', data.id).eq('version', data.version).select('id').maybeSingle()
        guardado = !r.error && !!r.data
      } else if (!error) {
        const r = await s.from('luma_estrategia').insert({ datos: { ritmo } }).select('id').maybeSingle()
        guardado = !r.error && !!r.data
      }
    } catch { /* sin red: acomoda igual */ }
    leyendo.current = false; setLeyendoRitmo(false)
    const { anio, mes0 } = pedirRitmo
    setPedirRitmo(null)
    if (!guardado) toast('Acomodé igual, pero no pude guardar el ritmo en tu estrategia.', 'info')
    generar(anio, mes0, ritmo)
  }
  function guardarPropuesta() {
    if (!prop) return
    const p = prop
    setProp(null)
    cambiar(p.datos)
    const n = p.agendadas.length + p.nuevas.length
    toast(`Listo: ${n} ${n === 1 ? 'pieza' : 'piezas'} en ${MESES[p.mes0]}. Si no te gusta, podés deshacerlo.`)
  }
  useEffect(() => {
    if (!prop) return
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setProp(null) }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  }, [prop])
  const bloq = soloLectura || !!prop

  return (
    <div ref={contenedor} style={{ position: 'absolute', inset: 0, overflowY: 'auto' }}>
      <EstilosAltar/>
      <style>{CSS}</style>
      {tactil.fantasma}
      <div className="co-pagina">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
          <SelectorAltar activa="contenido"/>
          <MenuCrear/>
        </div>

        <div role="tablist" aria-label="Partes de Contenido" className="al-tabs">
          {([['calendario', 'Calendario', d.items.filter(i => i.fecha).length], ['banco', 'Banco de ideas', d.items.length], ['ganchos', 'Ganchos', d.ganchos.length]] as const).map(([id, n, c]) => (
            <button key={id} role="tab" aria-selected={pestana === id} className="al-tab" onClick={() => setPestana(id)}>{n} <span style={{ color: 'var(--al-acento)' }}>{c}</span></button>
          ))}
          {premium && <button role="tab" aria-selected={pestana === 'articulos'} className="al-tab" onClick={() => setPestana('articulos')}>Artículos</button>}
        </div>

        {/* FILTRAR: un solo botón chico por pestaña (BotonFiltrar). Lo de cada pestaña:
            Calendario → pilares, embudo, tipo, canal · Banco → lo mismo + proceso · Ganchos → pilares, uso, formato, favoritos. */}
        {pestana !== 'articulos' && (
          <div><BotonFiltrar cantidad={cantFiltros} onQuitar={quitarFiltros} textoListo={textoVer}>
            {premium && <>
              <GrupoFiltro titulo="Mis pilares">
                {activos.length === 0
                  ? <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--al-texto2)' }}>Todavía no tenés pilares: son los 3 a 5 temas de los que hablás siempre.</span>
                  : activos.map(p => {
                    const c = colorPilar(p.color), on = pilarFiltro === p.id
                    return <button key={p.id} type="button" aria-pressed={on} onClick={() => setPilarFiltro(on ? null : p.id)} className="co-chip-pilar" style={{ background: on ? c.solid : c.bg, color: on ? '#FFFFFF' : c.tx }}>
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: on ? '#FFFFFF' : c.solid, flexShrink: 0 }}/>{p.nombre}</button>
                  })}
              </GrupoFiltro>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: -2 }}>
                <button className="al-boton" onClick={() => setVerPilares(true)} disabled={soloLectura}><Settings2 size={15}/> {activos.length ? 'Editar pilares' : 'Crear mis pilares'}</button>
                <Link href="/altar/estrategia" className="al-boton" style={{ textDecoration: 'none' }}><Compass size={15}/> Ver mi estrategia</Link>
              </div>
            </>}
            {pestana === 'banco' && <GrupoFiltro titulo="Proceso">
              {ESTADOS.map(e => <OpcionFiltro key={e.id} activa={procesoBanco === e.id} onClick={() => setProcesoBanco(procesoBanco === e.id ? null : e.id)}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: e.color }}/>{e.nombre}</OpcionFiltro>)}
            </GrupoFiltro>}
            {pestana !== 'ganchos' && <>
              <GrupoFiltro titulo="Embudo">{EMBUDO.map(x => <OpcionFiltro key={x.id} activa={extra.embudo === x.id} onClick={() => setExtra({ ...extra, embudo: extra.embudo === x.id ? null : x.id })}>{x.nombre}</OpcionFiltro>)}</GrupoFiltro>
              <GrupoFiltro titulo="Tipo">{TIPOS.map(x => <OpcionFiltro key={x.id} activa={extra.tipo === x.id} onClick={() => setExtra({ ...extra, tipo: extra.tipo === x.id ? null : x.id })}>{x.nombre}</OpcionFiltro>)}</GrupoFiltro>
              <GrupoFiltro titulo="Canal">{CANALES.map(x => <OpcionFiltro key={x.id} activa={extra.canal === x.id} onClick={() => setExtra({ ...extra, canal: extra.canal === x.id ? null : x.id })}>{x.nombre}</OpcionFiltro>)}</GrupoFiltro>
            </>}
            {pestana === 'ganchos' && <>
              <GrupoFiltro titulo="Uso">
                <OpcionFiltro activa={fG.uso === 'sin_usar'} onClick={() => setFG({ ...fG, uso: fG.uso === 'sin_usar' ? null : 'sin_usar' })}>Sin usar</OpcionFiltro>
                <OpcionFiltro activa={fG.uso === 'usados'} onClick={() => setFG({ ...fG, uso: fG.uso === 'usados' ? null : 'usados' })}>Usados</OpcionFiltro>
                <OpcionFiltro activa={!!fG.fav} onClick={() => setFG({ ...fG, fav: !fG.fav })}><Star size={14} fill={fG.fav ? 'currentColor' : 'none'}/> Favoritos</OpcionFiltro>
              </GrupoFiltro>
              <GrupoFiltro titulo="Formato">{FORMATOS.map(x => <OpcionFiltro key={x.id} activa={fG.formato === x.id} onClick={() => setFG({ ...fG, formato: fG.formato === x.id ? null : x.id })}>{x.nombre}</OpcionFiltro>)}</GrupoFiltro>
            </>}
          </BotonFiltrar></div>
        )}

        {pestana === 'calendario' && <>
          <Pista clave="contenido3">En la compu arrastrás las tarjetas a otro día. En el celular mantené apretada una tarjeta o una idea y soltala en un día de arriba (también podés tocar «Elegir día»).</Pista>
          <Calendario d={d} visibles={visibles} hoy={hoy} soloLectura={bloq} eligiendo={eligiendo} setEligiendo={setEligiendo}
            abrir={id => { if (!prop) setAbierta(id) }} ponerEnDia={ponerEnDia} nuevaPieza={nuevaPieza} tactil={tactil}
            acomodo={premium && !soloLectura ? {
              prop: prop ? { anio: prop.anio, mes0: prop.mes0, orden: prop.orden, agendadas: prop.agendadas.length, nuevas: prop.nuevas.length, aviso: prop.aviso, marcadas: new Set([...prop.agendadas, ...prop.nuevas]) } : null,
              leyendo: leyendoRitmo, acomodar,
              otro: () => { if (prop) generar(prop.anio, prop.mes0, prop.ritmo, prop.orden) },
              guardar: guardarPropuesta, descartar: () => setProp(null),
            } : null}
            debajo={<IdeasSinFecha piezas={sinFecha} d={d} soloLectura={bloq} eligiendo={eligiendo} setEligiendo={setEligiendo} abrir={setAbierta} duplicar={duplicar} nuevaPieza={nuevaPieza} ponerEnDia={ponerEnDia} tactil={tactil}/>}/>
          {premium && <PilaresDelMes d={d} hoy={hoy} onEditar={() => setVerPilares(true)} soloLectura={soloLectura}/>}
        </>}
        {pestana === 'banco' && <Banco estado={procesoBanco} visibles={visibles} d={d} soloLectura={soloLectura} abrir={setAbierta} duplicar={duplicar} nuevaPieza={nuevaPieza}/>}
        {pestana === 'ganchos' && <Ganchos d={d} set={set} soloLectura={soloLectura} pilarFiltro={pilarFiltro} premium={premium} filtro={fG}/>}
        {pestana === 'articulos' && <ListaArticulos/>}
      </div>

      {abierta && !prop && d.items.some(i => i.id === abierta) && (
        <Ficha key={abierta} pieza={d.items.find(i => i.id === abierta)!} d={d} set={set} editar={editar} soloLectura={soloLectura} hoy={hoy}
          cerrar={() => setAbierta(null)} duplicar={() => { duplicar(abierta); setAbierta(null) }}/>
      )}
      {premium && verPilares && <EditorPilares d={d} set={set} cerrar={() => setVerPilares(false)}/>}
      {pedirRitmo && <PedirRitmo ocupado={leyendoRitmo} elegir={usarRitmo} cerrar={() => { if (!leyendo.current) setPedirRitmo(null) }}/>}
    </div>
  )
}

// «Lugar para llenar» (lo crea Acomodar el mes) = borde punteado; lo nuevo de una propuesta sin guardar = borde lleno de acento.
// Se marca con borde y no solo con color, así se distingue también en tema oscuro y para quien no ve bien los colores.
const esLugar = (p: PiezaContenido) => !!(p as PiezaContenido & { lugar?: boolean }).lugar
function marcaPieza(p: PiezaContenido, marcada: boolean): React.CSSProperties {
  if (marcada) return { outline: '2px solid var(--al-acento)', outlineOffset: 1, ...(esLugar(p) ? { border: '1.5px dashed var(--al-acento)' } : {}) }
  return esLugar(p) ? { border: '1.5px dashed var(--al-texto2)' } : {}
}

// ───────────────────────── hoja: ¿cuántas por semana? (cuando la estrategia no tiene ritmo)
// Cómo se rompe y cómo se evita: doble toque → `ocupado` deshabilita las opciones mientras guarda; cerrar mientras guarda
// → no se cierra (lo maneja `cerrar` en Contenido); teclado → botones reales con aria-pressed; textos cortos y fijos.
function PedirRitmo({ ocupado, elegir, cerrar }: { ocupado: boolean; elegir: (n: number) => void; cerrar: () => void }) {
  const [n, setN] = useState(3)
  return (
    <HojaInferior onCerrar={cerrar} titulo={<h2 className="al-f" style={{ margin: 0, fontSize: 22 }}>¿Cuántas piezas por semana?</h2>}
      pie={() => <button className="al-boton al-boton-lleno" style={{ marginLeft: 'auto' }} disabled={ocupado} aria-busy={ocupado} onClick={() => elegir(n)}>
        <Shuffle size={15}/> {ocupado ? 'Acomodando…' : 'Acomodar el mes'}</button>}>
      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--al-texto2)', lineHeight: 1.5 }}>
        Elegí lo que podés hacer de verdad. Se reparte parejo entre Atraer, Cultivar y Convertir, y queda guardado en tu estrategia (lo cambiás en «Canales y ritmo»).
      </div>
      <div role="group" aria-label="Piezas por semana" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {[2, 3, 4, 5, 6, 7].map(x => (
          <button key={x} type="button" className="al-tab" aria-pressed={n === x} disabled={ocupado} onClick={() => setN(x)} style={{ minWidth: 52, minHeight: 44 }}>{x}</button>
        ))}
      </div>
    </HojaInferior>
  )
}

// ───────────────────────── tarjeta chica (calendario)
function Tarjeta({ p, d, abrir, arrastrable, onArrastre, hoy, tactil, marcada = false }: { p: PiezaContenido; d: DatosContenido; abrir: () => void; arrastrable: boolean; onArrastre: (id: string | null) => void; hoy: string; tactil?: Tactil; marcada?: boolean }) {
  const pil = d.pilares.find(x => x.id === p.pilar)
  const c = pil ? colorPilar(pil.color) : null
  const e = ESTADOS.find(x => x.id === p.estado) || ESTADOS[0]
  const f = formatoDe(p.formato)
  const emb = EMBUDO.find(x => x.id === p.embudo)
  const venc = vencida(p as unknown as ItemPlanner, hoy)
  return (
    <button className="co-tarjeta" onClick={() => { if (tactil?.recienSolto()) return; abrir() }} draggable={arrastrable}
      {...(tactil ? tactil.props(p.id, p.titulo) : {})}
      onDragStart={ev => { onArrastre(p.id); ev.dataTransfer.effectAllowed = 'move'; try { ev.dataTransfer.setData('text/plain', p.id) } catch {} }}
      onDragEnd={() => onArrastre(null)}
      style={{ borderColor: venc ? COLOR_VENCIDA : 'transparent', opacity: p.estado === 'publicado' ? .72 : 1, ...marcaPieza(p, marcada) }}
      aria-label={`${p.titulo || 'Sin título'}. ${f.nombre}, ${e.nombre}${pil ? ', ' + pil.nombre : ''}${esLugar(p) ? '. Lugar para llenar' : ''}${marcada ? '. Nueva en la propuesta' : ''}. Abrir ficha`}>
      <span className="co-t-titulo" style={{ textDecoration: p.estado === 'publicado' ? 'line-through' : undefined }}>{p.titulo || 'Sin título'}</span>
      {(pil || emb) && <span style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {pil && c && <span className="al-pastilla" style={{ background: c.bg, color: c.tx }}>{pil.nombre}</span>}
        {emb && <span className="al-pastilla" style={{ border: '1.5px solid var(--al-borde)', color: 'var(--al-texto2)', padding: '2px 8px' }}>{emb.nombre}</span>}
      </span>}
      <span className="co-t-pie"><span>{f.nombre}{p.hora ? ' · ' + p.hora : ''}</span><span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 9, height: 9, borderRadius: '50%', background: e.color }}/>{venc ? 'Se pasó' : e.nombre}</span></span>
    </button>
  )
}

// ───────────────────────── calendario
type Acomodo = {
  prop: { anio: number; mes0: number; orden: number; agendadas: number; nuevas: number; aviso: string | null; marcadas: Set<string> } | null
  leyendo: boolean; acomodar: (anio: number, mes0: number) => void; otro: () => void; guardar: () => void; descartar: () => void
}
function Calendario({ d, visibles, hoy, soloLectura, eligiendo, setEligiendo, abrir, ponerEnDia, nuevaPieza, tactil, debajo, acomodo }: {
  d: DatosContenido; visibles: PiezaContenido[]; hoy: string; soloLectura: boolean; eligiendo: string | null; setEligiendo: (s: string | null) => void
  abrir: (id: string) => void; ponerEnDia: (id: string, f: string | null) => void; nuevaPieza: (t: string, f: string | null) => string | null
  tactil: Tactil; debajo: React.ReactNode; acomodo: Acomodo | null
}) {
  const prop = acomodo?.prop ?? null
  const marcada = (id: string) => !!prop?.marcadas.has(id)
  // SEMANA EN EL CELU (como el diseño anterior): fila de 7 días arriba (fija al scrollear) y abajo solo el día elegido.
  // Los días de la fila reciben lo que se arrastra con el dedo; «Ideas sin fecha» va dentro de la misma tarjeta para que
  // la fila siga visible mientras se arrastra una idea desde abajo.
  // Cómo se rompe y cómo se evita: semana cambiada → el día elegido mantiene el día de la semana; «volver a hoy» elige hoy;
  // día sin piezas → texto vacío + Agregar; muchas piezas → puntitos con tope de 4; nombres largos → la tarjeta rompe línea;
  // girar el celu o agrandar la ventana → matchMedia cambia a las 7 columnas sin perder nada; reducir movimiento → sin escala.
  const [celu, setCelu] = useState(false)
  useEffect(() => { const m = window.matchMedia('(max-width: 767px)'); const f = () => setCelu(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  const [diaSel, setDiaSel] = useState(() => (new Date().getDay() + 6) % 7)
  const [vista, setVistaE] = useState<'semana' | 'mes'>(() => leer('luma-contenido-cal') === 'mes' ? 'mes' : 'semana')
  const setVista = (v: 'semana' | 'mes') => { setVistaE(v); try { localStorage.setItem('luma-contenido-cal', v) } catch {} }
  const [lunes, setLunes] = useState(() => lunesDe(new Date()))
  const [mes, setMes] = useState(() => { const x = new Date(); return { a: x.getFullYear(), m: x.getMonth() } })
  const [diaAbierto, setDiaAbierto] = useState<string | null>(null)
  const [arrastrando, setArrastrando] = useState<string | null>(null)
  const [sobre, setSobre] = useState<string | null>(null)
  const [nuevoEn, setNuevoEn] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const [pantallaTactil, setPantallaTactil] = useState(false)
  useEffect(() => { const m = window.matchMedia('(pointer: coarse)'); const f = () => setPantallaTactil(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  const arrastrable = !soloLectura && !pantallaTactil

  const delDia = (f: string) => visibles.filter(i => i.fecha === f).sort(ordenarDelDia)
  const dias = Array.from({ length: 7 }, (_, k) => fechaLocal(sumarDias(lunes, k)))
  const elegida = eligiendo ? d.items.find(i => i.id === eligiendo) : null

  // Un día del calendario acepta: una pieza del mismo calendario (arrastrando) o una idea que viene de «Ideas sin fecha»
  // (otra parte de la pantalla: trae su id en el arrastre). Solo se mueve si el id existe en Contenido.
  const traeIdea = (e: React.DragEvent) => Array.from(e.dataTransfer.types || []).includes('text/plain')
  const zonaSoltar = (f: string) => ({
    onDragOver: (e: React.DragEvent) => { if (arrastrando || traeIdea(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setSobre(f) } },
    onDragLeave: () => setSobre(s => s === f ? null : s),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      let id = arrastrando
      if (!id) { try { id = e.dataTransfer.getData('text/plain') } catch {} }
      if (id && d.items.some(i => i.id === id)) ponerEnDia(id, f)
      setArrastrando(null); setSobre(null)
    },
  })
  function agregar(f: string) {
    if (nuevaPieza(texto, f)) toast('Agregada al día.')
    setTexto(''); setNuevoEn(null)
  }
  const agregarEn = (f: string) => soloLectura ? null : nuevoEn === f ? (
    <form onSubmit={e => { e.preventDefault(); agregar(f) }} style={{ display: 'flex', gap: 6 }}>
      <input autoFocus value={texto} maxLength={TOPES.titulo} onChange={e => setTexto(e.target.value)} placeholder="¿Qué vas a publicar?" aria-label={`Nueva pieza para el ${nombreDia(f)}`}
        onKeyDown={e => { if (e.key === 'Escape') { setNuevoEn(null); setTexto('') } }} onBlur={() => { if (texto.trim()) agregar(f); else setNuevoEn(null) }} className="al-campo" style={{ flex: 1, width: '100%' }}/>
    </form>
  ) : null

  const titulo = vista === 'semana'
    ? (() => { const a = deFecha(dias[0]), b = deFecha(dias[6]); return a.getMonth() === b.getMonth() ? `${a.getDate()} al ${b.getDate()} de ${MESES[b.getMonth()]}` : `${a.getDate()} de ${MESES[a.getMonth()]} al ${b.getDate()} de ${MESES[b.getMonth()]}` })()
    : `${MESES[mes.m][0].toUpperCase() + MESES[mes.m].slice(1)} ${mes.a}`
  // versión corta para celular: "7–13 dic" / "29 dic–4 ene" / "Dic 2026"
  const tituloCorto = vista === 'semana'
    ? (() => { const a = deFecha(dias[0]), b = deFecha(dias[6]), c = (m: number) => MESES[m].slice(0, 3); return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${c(b.getMonth())}` : `${a.getDate()} ${c(a.getMonth())}–${b.getDate()} ${c(b.getMonth())}` })()
    : titulo
  const mover = (n: number) => {
    setDiaAbierto(null)
    if (vista === 'semana') setLunes(l => sumarDias(l, 7 * n))
    else setMes(x => { const y = new Date(x.a, x.m + n, 1); return { a: y.getFullYear(), m: y.getMonth() } })
  }
  const esActual = vista === 'semana' ? dias.includes(hoy) : (() => { const x = new Date(); return x.getFullYear() === mes.a && x.getMonth() === mes.m })()
  const volverHoy = () => { setLunes(lunesDe(new Date())); const x = new Date(); setMes({ a: x.getFullYear(), m: x.getMonth() }); setDiaAbierto(null); setDiaSel((x.getDay() + 6) % 7) }
  const semanaCelu = vista === 'semana' && celu
  const fSel = dias[diaSel]
  // la propuesta de «Acomodar el mes» se mira en la vista Mes, en el mes que se acomodó (sin tocar la vista guardada)
  const hayProp = !!prop, propA = prop?.anio, propM = prop?.mes0
  useEffect(() => {
    if (!hayProp || propA === undefined || propM === undefined) return
    setVistaE('mes'); setMes({ a: propA, m: propM }); setDiaAbierto(null); setNuevoEn(null)
  }, [hayProp, propA, propM])
  // en Semana se acomoda el mes de esa semana (el del jueves: el que tiene más días de la semana)
  const mesParaAcomodar = () => { if (vista === 'mes') return mes; const j = sumarDias(lunes, 3); return { a: j.getFullYear(), m: j.getMonth() } }

  return (<>
    <section className="al-tarjeta-g co-cal" aria-label="Calendario de contenido" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="co-cal-cabeza">
        <div className="co-cal-nav">
          <button className="co-redondo" onClick={() => mover(-1)} disabled={!!prop} aria-label={vista === 'semana' ? 'Semana anterior' : 'Mes anterior'}><ChevronLeft size={20}/></button>
          <h2 className="al-f co-cal-titulo" aria-label={titulo}><span className="co-largo" aria-hidden="true">{titulo}</span><span className="co-corto" aria-hidden="true">{tituloCorto}</span></h2>
          <button className="co-redondo" onClick={() => mover(1)} disabled={!!prop} aria-label={vista === 'semana' ? 'Semana siguiente' : 'Mes siguiente'}><ChevronRight size={20}/></button>
          {!esActual && !prop && <button className="co-texto-link" onClick={volverHoy}>volver a hoy</button>}
        </div>
        {/* en compu va al lado de Semana/Mes; en celu baja a su propia fila de ancho completo (ver .co-acomodar en el CSS) */}
        {acomodo && !prop && (
          <button className="al-boton co-acomodar" disabled={acomodo.leyendo} aria-busy={acomodo.leyendo}
            onClick={() => { const m = mesParaAcomodar(); acomodo.acomodar(m.a, m.m) }}>
            <Shuffle size={15}/> {acomodo.leyendo ? 'Acomodando…' : 'Acomodar el mes'}
          </button>
        )}
        <div className="al-tabs" role="group" aria-label="Vista del calendario">
          <button className="al-tab al-tab-oscuro" aria-pressed={vista === 'semana'} disabled={!!prop} onClick={() => setVista('semana')}>Semana</button>
          <button className="al-tab al-tab-oscuro" aria-pressed={vista === 'mes'} disabled={!!prop} onClick={() => setVista('mes')}>Mes</button>
        </div>
      </div>

      {acomodo && prop && (
        <div className="co-acomodo" role="status" aria-live="polite">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: '1 1 240px', minWidth: 0 }}>
            <b>Orden {prop.orden + 1} de {ORDENES}</b>
            <span>
              {[prop.agendadas ? `${prop.agendadas} ${prop.agendadas === 1 ? 'idea tuya' : 'ideas tuyas'}` : '', prop.nuevas ? `${prop.nuevas} ${prop.nuevas === 1 ? 'lugar para llenar' : 'lugares para llenar'}` : ''].filter(Boolean).join(' y ')}
              {' '}en {MESES[prop.mes0]}. Lo marcado con borde es lo nuevo. No se guarda hasta que toques Guardar.
            </span>
            {prop.aviso && <span style={{ color: 'var(--al-texto2)' }}>{prop.aviso}</span>}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button className="al-boton" onClick={acomodo.otro}><Shuffle size={15}/> Otro orden</button>
            <button className="al-boton" onClick={acomodo.descartar}><X size={15}/> Descartar</button>
            <button className="al-boton al-boton-lleno" onClick={acomodo.guardar}><Check size={15}/> Guardar</button>
          </div>
        </div>
      )}

      {elegida && (
        <div className="co-eligiendo" role="status">
          <span style={{ flex: 1, minWidth: 180 }}>Elegí el día para <b>«{elegida.titulo}»</b>{vista === 'mes' ? ' (tocá el día en el mes)' : ''}.</span>
          <button className="al-boton" onClick={() => setEligiendo(null)}><X size={14}/> Cancelar</button>
        </div>
      )}

      {semanaCelu ? (
        <div className="co-celu">
          <div className="co-chips" role="group" aria-label="Días de la semana">
            {dias.map((f, n) => {
              const cant = delDia(f).length
              return (
                <button key={f} data-soltar={f} className={'co-chip' + (f === hoy ? ' hoy' : '') + (tactil.sobre === f ? ' sobre' : '')} aria-pressed={n === diaSel}
                  aria-label={`${nombreDia(f)}: ${cant} ${cant === 1 ? 'pieza' : 'piezas'}${eligiendo ? '. Poner acá' : ''}`}
                  onClick={() => { if (eligiendo) ponerEnDia(eligiendo, f); setDiaSel(n) }}>
                  <span>{f === hoy ? 'HOY' : DIAS[n]}</span><span className="co-chip-n">{deFecha(f).getDate()}</span>
                  <span className="co-chip-p" aria-hidden="true">{Array.from({ length: Math.min(cant, 4) }, (_, k) => <i key={k}/>)}</span>
                </button>
              )
            })}
          </div>
          <div className="co-dia-celu" data-soltar={fSel} style={{ background: tactil.sobre === fSel ? 'var(--al-suave)' : undefined }}>
            <div className="co-dia-cab"><span>{DIAS[diaSel].toUpperCase()}</span><b className="al-f">{deFecha(fSel).getDate()}</b></div>
            {delDia(fSel).length === 0 && <div style={{ textAlign: 'center', fontWeight: 700, color: 'var(--al-texto2)', fontSize: 14 }}>Nada para este día todavía.</div>}
            {delDia(fSel).map(p => <Tarjeta key={p.id} p={p} d={d} abrir={() => abrir(p.id)} arrastrable={false} onArrastre={() => {}} hoy={hoy} tactil={soloLectura ? undefined : tactil} marcada={marcada(p.id)}/>)}
            {agregarEn(fSel)}
            {!soloLectura && nuevoEn !== fSel && (eligiendo
              ? <button className="co-soltar co-soltar-on" onClick={() => ponerEnDia(eligiendo, fSel)}>Poner acá</button>
              : <button className="co-soltar" onClick={() => { setNuevoEn(fSel); setTexto('') }} aria-label={`Agregar pieza el ${nombreDia(fSel)}`}><Plus size={14}/> Agregar</button>)}
          </div>
          {debajo}
        </div>
      ) : vista === 'semana' ? (
        <div className="co-semana">
          {dias.map((f, n) => {
            const piezas = delDia(f), esHoy = f === hoy
            return (
              <div key={f} className="co-dia" data-soltar={f} {...zonaSoltar(f)} style={{ background: sobre === f || tactil.sobre === f ? 'var(--al-suave)' : esHoy ? 'rgba(98,107,145,.10)' : 'var(--al-bg)', borderColor: esHoy ? 'var(--al-acento)' : 'transparent' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '2px 4px' }}>
                  <span className="co-mini-titulo" style={{ color: esHoy ? 'var(--al-acento)' : undefined }}>{esHoy ? 'Hoy' : DIAS[n]}</span>
                  <span className="al-f" style={{ fontSize: 22 }}>{deFecha(f).getDate()}</span>
                </div>
                {piezas.map(p => <Tarjeta key={p.id} p={p} d={d} abrir={() => abrir(p.id)} arrastrable={arrastrable} onArrastre={setArrastrando} hoy={hoy} tactil={soloLectura ? undefined : tactil} marcada={marcada(p.id)}/>)}
                {agregarEn(f)}
                {!soloLectura && nuevoEn !== f && (eligiendo
                  ? <button className="co-soltar co-soltar-on" onClick={() => ponerEnDia(eligiendo, f)}>Poner acá</button>
                  : <button className="co-soltar" onClick={() => { setNuevoEn(f); setTexto('') }} aria-label={`Agregar pieza el ${nombreDia(f)}`}>{arrastrando ? 'Soltá acá' : <><Plus size={14}/> Agregar</>}</button>)}
              </div>
            )
          })}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="co-mes" aria-hidden="true">{DIAS.map(n => <div key={n} className="co-mini-titulo" style={{ textAlign: 'center' }}>{n}</div>)}</div>
          <div className="co-mes">
            {celdasDelMes(mes.a, mes.m).map(c => {
              const piezas = delDia(c.fecha), esHoy = c.fecha === hoy, abiertoEste = diaAbierto === c.fecha
              return (
                <div key={c.fecha} className="co-celda" {...zonaSoltar(c.fecha)}
                  style={{ background: sobre === c.fecha ? 'var(--al-suave)' : c.delMes ? 'var(--al-tarjeta)' : 'var(--al-bg)', borderColor: abiertoEste || esHoy ? 'var(--al-acento)' : 'var(--al-borde)' }}>
                  <button className="co-celda-num" onClick={() => { if (eligiendo) ponerEnDia(eligiendo, c.fecha); else setDiaAbierto(abiertoEste ? null : c.fecha) }}
                    aria-label={`${nombreDia(c.fecha)}: ${piezas.length} ${piezas.length === 1 ? 'pieza' : 'piezas'}${eligiendo ? '. Poner acá' : '. Ver el día'}`} aria-expanded={eligiendo ? undefined : abiertoEste}>
                    <span style={{ minWidth: 28, height: 28, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 14, background: esHoy ? '#27344A' : 'transparent', color: esHoy ? '#F0E6D8' : c.delMes ? 'var(--al-texto)' : 'var(--al-texto2)' }}>{c.dia}</span>
                    <span className="co-puntos">{piezas.slice(0, 6).map(p => { const pil = d.pilares.find(x => x.id === p.pilar); return <span key={p.id} style={{ width: 8, height: 8, borderRadius: '50%', background: pil ? colorPilar(pil.color).solid : 'var(--al-texto2)', ...(marcada(p.id) ? { boxShadow: '0 0 0 2px var(--al-tarjeta), 0 0 0 3.5px var(--al-acento)' } : {}) }}/> })}</span>
                  </button>
                  {piezas.slice(0, 2).map(p => {
                    const pil = d.pilares.find(x => x.id === p.pilar), col = pil ? colorPilar(pil.color) : null
                    return <button key={p.id} className="co-celda-pieza" draggable={arrastrable} onDragStart={ev => { setArrastrando(p.id); try { ev.dataTransfer.setData('text/plain', p.id) } catch {} }} onDragEnd={() => { setArrastrando(null); setSobre(null) }}
                      onClick={() => abrir(p.id)} style={{ background: col ? col.bg : 'var(--al-suave)', color: col ? col.tx : 'var(--al-texto)', textDecoration: p.estado === 'publicado' ? 'line-through' : undefined, ...marcaPieza(p, marcada(p.id)) }}>{p.titulo || 'Sin título'}</button>
                  })}
                  {piezas.length > 2 && <button className="co-celda-mas" onClick={() => setDiaAbierto(c.fecha)}>+{piezas.length - 2} más</button>}
                </div>
              )
            })}
          </div>
          {diaAbierto && (
            <div className="co-dia-abierto luma-desplegable luma-desplegable-izq">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <h3 className="al-f" style={{ margin: 0, fontSize: 21 }}>{nombreDia(diaAbierto)}</h3>
                <button className="co-redondo" onClick={() => setDiaAbierto(null)} aria-label="Cerrar el día"><X size={18}/></button>
              </div>
              {delDia(diaAbierto).length === 0 && <div style={{ fontWeight: 700, color: 'var(--al-texto2)', fontSize: 14 }}>Nada agendado este día.</div>}
              <div className="co-lista-dia">{delDia(diaAbierto).map(p => <Tarjeta key={p.id} p={p} d={d} abrir={() => abrir(p.id)} arrastrable={false} onArrastre={() => {}} hoy={hoy} marcada={marcada(p.id)}/>)}</div>
              {agregarEn(diaAbierto)}
              {!soloLectura && nuevoEn !== diaAbierto && <button className="al-boton" onClick={() => { setNuevoEn(diaAbierto); setTexto('') }}><Plus size={15}/> Agregar a este día</button>}
            </div>
          )}
        </div>
      )}
    </section>
    {!semanaCelu && debajo}
  </>)
}

// ───────────────────────── Ideas sin fecha
function IdeasSinFecha({ piezas, d, soloLectura, eligiendo, setEligiendo, abrir, duplicar, nuevaPieza, ponerEnDia, tactil }: {
  piezas: PiezaContenido[]; d: DatosContenido; soloLectura: boolean; eligiendo: string | null; setEligiendo: (s: string | null) => void
  abrir: (id: string) => void; duplicar: (id: string) => void; nuevaPieza: (t: string, f: string | null) => string | null; ponerEnDia: (id: string, f: string | null) => void
  tactil: Tactil
}) {
  const [sobre, setSobre0] = useState(false)
  const [dedo, setDedo] = useState(false) // pantalla táctil: cambia el texto de ayuda
  useEffect(() => { const m = window.matchMedia('(pointer: coarse)'); const f = () => setDedo(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  const sobreAca = sobre || tactil.sobre === 'banco'
  const setSobre = setSobre0
  return (
    <section className="al-tarjeta-g co-ideas-sec" aria-label="Ideas sin fecha" data-soltar="banco" style={{ display: 'flex', flexDirection: 'column', gap: 14, background: tactil.sobre === 'banco' ? 'var(--al-suave)' : undefined }}
      onDragOver={e => { e.preventDefault(); setSobre(true) }} onDragLeave={() => setSobre(false)}
      onDrop={e => { e.preventDefault(); setSobre(false); const id = e.dataTransfer.getData('text/plain'); if (id && d.items.some(i => i.id === id)) ponerEnDia(id, null) }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'baseline', justifyContent: 'space-between' }}>
        <h2 className="al-f" style={{ margin: 0, fontSize: 26 }}>Ideas sin fecha <span style={{ color: 'var(--al-acento)' }}>{piezas.length}</span></h2>
        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--al-texto2)' }}>{sobreAca ? 'Soltala acá para sacarle la fecha.' : dedo ? 'Sin fecha todavía · mantené una apretada y arrastrala a un día' : 'Sin fecha todavía · arrastralas a un día'}</div>
      </div>
      {!soloLectura && <AgregarIdea onGuardar={t => nuevaPieza(t, null)}/>}
      {piezas.length === 0
        ? <div style={{ fontWeight: 700, color: 'var(--al-texto2)', fontSize: 14 }}>No tenés ideas sueltas. Cuando se te ocurra algo sin fecha, anotalo acá.</div>
        : <div className="co-ideas">
          {piezas.map(p => {
            // Tarjeta de idea (como el diseño anterior): tarjeta propia, redondeada y con sombra; arriba el formato (y la hora),
            // el título, y abajo el proceso (estado). Elegir día y Duplicar quedan como íconos chicos para no recargarla.
            // En pantallas táctiles NO es draggable nativo: en el iPhone el arrastre del sistema le gana al nuestro y lo corta.
            const on = eligiendo === p.id, f = formatoDe(p.formato), e = ESTADOS.find(x => x.id === p.estado) || ESTADOS[0]
            return (
              <div key={p.id} className="co-idea" style={{ borderColor: on ? 'var(--al-acento)' : undefined }} draggable={!soloLectura && !dedo}
                onDragStart={ev => { ev.dataTransfer.effectAllowed = 'move'; try { ev.dataTransfer.setData('text/plain', p.id) } catch {} }}
                {...tactil.props(p.id, p.titulo, !soloLectura)}>
                <div className="co-idea-cab">
                  <span className="al-pastilla" style={{ background: f.fondo, color: f.texto }}>{f.nombre}</span>
                  {p.hora && <span className="co-idea-hora"><Clock size={13} aria-hidden="true"/>{p.hora}</span>}
                </div>
                <button className="co-idea-t" onClick={() => { if (tactil.recienSolto()) return; abrir(p.id) }} aria-label={`${p.titulo || 'Sin título'}. ${f.nombre}, ${e.nombre}. Abrir ficha`}>
                  {p.titulo || 'Sin título'}
                </button>
                <div className="co-idea-pie">
                  <span className="co-idea-estado"><span style={{ width: 9, height: 9, borderRadius: '50%', background: e.color }}/>{e.nombre}</span>
                  {!soloLectura && <>
                    <button className={'co-idea-ico' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setEligiendo(on ? null : p.id)} aria-label={on ? 'Cancelar elegir día' : `Elegir día para «${p.titulo}»`} title={on ? 'Elegí el día arriba' : 'Elegir día'}><CalendarPlus size={17}/></button>
                    <button className="co-idea-ico" onClick={() => duplicar(p.id)} aria-label={`Duplicar «${p.titulo}»`} title="Duplicar"><Copy size={16}/></button>
                  </>}
                </div>
              </div>
            )
          })}
        </div>}
    </section>
  )
}

// ───────────────────────── «+ Agregar idea»: botón que se convierte en caja de texto (como el «+ Agregar» de cada día)
// QUÉ HACE: tocar → aparece la caja con el cursor adentro; Enter guarda y vuelve a ser botón; Esc o tocar afuera sin texto
// la cierra; tocar afuera con texto, la guarda. CÓMO SE ROMPE: Enter + salir de la caja a la vez guardarían dos veces → la
// referencia «guardando» deja guardar una sola vez por apertura; texto vacío o solo espacios → no guarda; texto larguísimo →
// tope de caracteres; límite de piezas → nuevaPieza avisa y no se cierra la caja (no se pierde lo escrito).
function AgregarIdea({ onGuardar, etiqueta = 'Agregar idea', ayuda = 'Escribí tu idea y tocá Enter', tope = TOPES.titulo, aviso = 'Idea guardada.' }: {
  onGuardar: (t: string) => string | boolean | null; etiqueta?: string; ayuda?: string; tope?: number; aviso?: string
}) {
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')
  const guardando = useRef(false)
  const guardar = () => {
    if (guardando.current) return
    const t = texto.trim()
    if (!t) { setAbierto(false); return }
    guardando.current = true
    const ok = onGuardar(t)
    guardando.current = false
    if (ok) { if (aviso) toast(aviso); setTexto(''); setAbierto(false) }
  }
  if (!abierto) return <button className="co-soltar co-agregar-idea" onClick={() => setAbierto(true)}><Plus size={15}/> {etiqueta}</button>
  return (
    <form onSubmit={e => { e.preventDefault(); guardar() }}>
      <input autoFocus value={texto} maxLength={tope} onChange={e => setTexto(e.target.value)} placeholder={ayuda} aria-label={etiqueta}
        enterKeyHint="done" onKeyDown={e => { if (e.key === 'Escape') { setTexto(''); setAbierto(false) } }} onBlur={guardar} className="al-campo" style={{ width: '100%' }}/>
    </form>
  )
}

// ───────────────────────── Pilares este mes (tarjeta fija, no plegable)
function PilaresDelMes({ d, hoy, onEditar, soloLectura }: { d: DatosContenido; hoy: string; onEditar: () => void; soloLectura: boolean }) {
  const x = deFecha(hoy)
  const filas = pilaresDelMes(d, x.getFullYear(), x.getMonth())
  return (
    <section className="al-tarjeta-g" aria-label="Pilares este mes" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 680 }}>
        <h2 className="al-f" style={{ margin: 0, fontSize: 26 }}>Pilares este mes</h2>
        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--al-texto2)', lineHeight: 1.5 }}>Antes de que termine {MESES[x.getMonth()]}, te muestra qué tema se quedó sin publicar: cuánto salió, cuánto está agendado y cuánto te propusiste.</div>
      </div>
      {filas.length === 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <span style={{ fontWeight: 700, color: 'var(--al-texto2)', fontSize: 14 }}>Creá tus pilares y ponele uno a cada pieza: acá vas a ver cómo se reparten.</span>
          {!soloLectura && <button className="al-boton al-boton-lleno" onClick={onEditar}><Plus size={15}/> Crear mis pilares</button>}
        </div>
      ) : <>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 24px', fontSize: 13.5, fontWeight: 800 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ width: 30, height: 12, borderRadius: 999, background: 'var(--al-acento)' }}/>Publicadas</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ width: 30, height: 12, borderRadius: 999, background: 'var(--al-acento)', opacity: .35 }}/>Agendadas</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ width: 5, height: 20, borderRadius: 3, background: 'var(--al-texto)' }}/>Tu meta</span>
        </div>
        <div>
          {filas.map(f => {
            const c = colorPilar(f.pilar.color)
            const estado = f.estado === 'sin_piezas' ? ['Sin piezas este mes', 'var(--al-peligro)'] : f.estado === 'cumplida' ? ['Meta cumplida', '#3F7A52'] : f.estado === 'sin_meta' ? ['Sin meta (la ponés en Editar pilares)', 'var(--al-texto2)'] : [`Faltan ${f.falta} para tu meta`, 'var(--al-oro)']
            return (
              <div key={f.pilar.id} className="co-fila-pilar">
                <div style={{ flex: '0 0 220px', display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}><span style={{ width: 14, height: 14, borderRadius: '50%', background: c.solid, flexShrink: 0 }}/><span className="al-f" style={{ fontSize: 18, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{f.pilar.nombre}</span></div>
                <div role="img" aria-label={`${f.publicadas} publicadas, ${f.agendadas} agendadas${f.meta ? ', meta ' + f.meta : ''}`} style={{ flex: '1 1 260px', minWidth: 0, position: 'relative', height: 22, background: 'var(--al-suave)', borderRadius: 999, overflow: 'hidden' }}>
                  <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: f.pctPub + '%', background: c.solid }}/>
                  <div style={{ position: 'absolute', top: 0, bottom: 0, left: f.pctPub + '%', width: f.pctAg + '%', background: c.solid, opacity: .38 }}/>
                  {f.meta > 0 && <div style={{ position: 'absolute', top: 0, bottom: 0, left: `min(${f.pctMeta}%, calc(100% - 5px))`, width: 5, borderRadius: 3, background: 'var(--al-texto)' }}/>}
                </div>
                <div style={{ flex: '0 0 240px', display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontWeight: 900, fontSize: 14.5 }}>{f.publicadas} publicadas · {f.agendadas} agendadas{f.meta ? ` · meta ${f.meta}` : ''}</span>
                  <span style={{ fontWeight: 900, fontSize: 13.5, color: estado[1] }}>{estado[0]}</span>
                </div>
              </div>
            )
          })}
        </div>
        <div style={{ background: 'var(--al-bg)', borderRadius: 18, padding: '14px 18px', fontSize: 14.5, fontWeight: 800, lineHeight: 1.5 }}>{avisoPilares(filas)}</div>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--al-texto2)' }}>Se calcula con las piezas de tu calendario de este mes. Las metas las elegís vos en «Editar pilares».</div>
      </>}
    </section>
  )
}

// ───────────────────────── Banco de ideas (todas las piezas, filtrable por proceso)
function Banco({ estado, visibles, d, soloLectura, abrir, duplicar, nuevaPieza }: {
  estado: EstadoPieza | null; visibles: PiezaContenido[]; d: DatosContenido; soloLectura: boolean; abrir: (id: string) => void; duplicar: (id: string) => void; nuevaPieza: (t: string, f: string | null) => string | null
}) {
  const [q, setQ] = useState('')
  const lista = filtrarPiezas(visibles, { estado, texto: q })
  return (
    <section className="al-tarjeta-g" aria-label="Banco de ideas" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h2 className="al-f" style={{ margin: 0, fontSize: 26 }}>Banco de ideas <span style={{ color: 'var(--al-acento)' }}>{lista.length}</span></h2>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <label style={{ position: 'relative', flex: '1 1 200px', display: 'flex' }}>
          <Search size={16} style={{ position: 'absolute', left: 12, top: 14, color: 'var(--al-texto2)' }} aria-hidden="true"/>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar" aria-label="Buscar en el banco" className="al-campo" style={{ flex: 1, paddingLeft: 36 }}/>
        </label>
      </div>
      {!soloLectura && <AgregarIdea onGuardar={t => nuevaPieza(t, null)}/>}
      {lista.length === 0
        ? <div style={{ fontWeight: 700, color: 'var(--al-texto2)', fontSize: 14 }}>{visibles.length ? 'Nada con ese filtro.' : 'Tu banco está vacío. Anotá la primera idea arriba.'}</div>
        : <div className="co-ideas">
          {lista.map(p => {
            const pil = d.pilares.find(x => x.id === p.pilar), c = pil ? colorPilar(pil.color) : null
            const e = ESTADOS.find(x => x.id === p.estado) || ESTADOS[0]
            return (
              <div key={p.id} className="co-idea">
                <button onClick={() => abrir(p.id)} style={{ border: 'none', background: 'transparent', padding: 0, textAlign: 'left', color: 'var(--al-texto)', minHeight: 44, cursor: 'pointer', font: '900 14px/1.35 Nunito,sans-serif', overflowWrap: 'anywhere', textDecoration: p.estado === 'publicado' ? 'line-through' : undefined }}>{p.titulo || 'Sin título'}</button>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 12.5, fontWeight: 800, color: 'var(--al-texto2)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 9, height: 9, borderRadius: '50%', background: e.color }}/>{e.nombre}</span>
                  <span>· {p.fecha ? nombreDia(p.fecha) : 'Sin fecha'}</span>
                  {pil && c && <span className="al-pastilla" style={{ background: c.bg, color: c.tx }}>{pil.nombre}</span>}
                </div>
                {!soloLectura && <button className="al-boton" style={{ alignSelf: 'flex-start' }} onClick={() => duplicar(p.id)}><Copy size={15}/> Duplicar</button>}
              </div>
            )
          })}
        </div>}
    </section>
  )
}

// ───────────────────────── Ganchos
function Ganchos({ d, set, soloLectura, pilarFiltro, premium, filtro }: { d: DatosContenido; set: (nd: DatosContenido, g?: string) => void; soloLectura: boolean; pilarFiltro: string | null; premium: boolean; filtro: Pick<FiltroGancho, 'uso' | 'fav' | 'formato'> }) {
  const [f, setF] = useState<FiltroGancho>({})
  const [usando, setUsando] = useState<string | null>(null)
  const [pieza, setPieza] = useState('')
  const [notaAbierta, setNotaAbierta] = useState<string | null>(null)
  const lista = filtrarGanchos(d.ganchos, { ...filtro, texto: f.texto, pilar: premium ? pilarFiltro : null })
  const activos = premium ? pilaresActivos(d) : []
  const editarG = (id: string, c: Partial<Gancho>, grupo?: string) => set({ ...d, ganchos: d.ganchos.map(g => g.id === id ? { ...g, ...c } : g) }, grupo)
  const candidatas = d.items.filter(i => i.estado !== 'publicado')

  // devuelve true si lo guardó (así «+ Agregar gancho» se cierra); si no, avisa por qué y deja la caja abierta con el texto
  function agregar(t: string) {
    const nd = agregarGancho(d, t, pilarFiltro ? { pilar: pilarFiltro } : {})
    if (!nd) { toast(d.ganchos.length >= TOPES.ganchos ? `Llegaste a ${TOPES.ganchos} ganchos. Borrá alguno para sumar más.` : t.trim() ? 'Ese gancho ya lo tenés.' : 'Escribí el gancho.', 'info'); return false }
    set(nd); return true
  }
  function usar(gid: string) {
    if (!pieza) return
    const nd = usarGancho(d, gid, pieza)
    setUsando(null); setPieza('')
    if (!nd) { toast('Ese gancho ya está en esa pieza.', 'info'); return }
    set(nd); toast('Listo: el gancho quedó al principio del guion corto.')
  }
  return (
    <section className="al-tarjeta-g" aria-label="Ganchos" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h2 className="al-f" style={{ margin: 0, fontSize: 26 }}>Ganchos <span style={{ color: 'var(--al-acento)' }}>{d.ganchos.length}</span></h2>
        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--al-texto2)' }}>La primera frase que hace que alguien se quede. Guardalas acá y usalas en tus piezas.</div>
      </div>
      {!soloLectura && <AgregarIdea etiqueta="Agregar gancho" ayuda="Ej: Nadie te cuenta esto del tarot…" tope={TOPES.textoGancho} aviso="Gancho guardado." onGuardar={agregar}/>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <label style={{ position: 'relative', flex: '1 1 180px', display: 'flex' }}>
          <Search size={16} style={{ position: 'absolute', left: 12, top: 14, color: 'var(--al-texto2)' }} aria-hidden="true"/>
          <input value={f.texto || ''} onChange={e => setF({ ...f, texto: e.target.value })} placeholder="Buscar" aria-label="Buscar ganchos" className="al-campo" style={{ flex: 1, paddingLeft: 36 }}/>
        </label>
      </div>
      {lista.length === 0
        ? <div style={{ fontWeight: 700, color: 'var(--al-texto2)', fontSize: 14 }}>{d.ganchos.length ? 'Ningún gancho con ese filtro.' : 'Todavía no guardaste ganchos. Escribí el primero arriba, o guardalo desde la ficha de una pieza.'}</div>
        : <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {lista.map(g => (
            <div key={g.id} className="co-gancho">
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <button className="co-redondo" aria-pressed={!!g.fav} aria-label={g.fav ? 'Quitar de favoritos' : 'Marcar como favorito'} disabled={soloLectura} onClick={() => editarG(g.id, { fav: !g.fav })} style={{ color: g.fav ? 'var(--al-oro)' : 'var(--al-texto2)' }}><Star size={18} fill={g.fav ? 'currentColor' : 'none'}/></button>
                <textarea value={g.texto} disabled={soloLectura} maxLength={TOPES.textoGancho} rows={2} aria-label="Texto del gancho"
                  onChange={e => editarG(g.id, { texto: e.target.value }, 'gt:' + g.id)} onBlur={e => { if (!e.target.value.trim()) set({ ...d, ganchos: d.ganchos.filter(x => x.id !== g.id) }) }}
                  className="co-gancho-texto"/>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                {premium && <select className="al-campo co-chico" value={g.pilar || ''} disabled={soloLectura} onChange={e => editarG(g.id, { pilar: e.target.value || undefined })} aria-label="Pilar del gancho">
                  <option value="">Sin pilar</option>{activos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>}
                <select className="al-campo co-chico" value={g.formato || ''} disabled={soloLectura} onChange={e => editarG(g.id, { formato: (e.target.value || undefined) as Formato | undefined })} aria-label="Formato del gancho">
                  <option value="">Cualquier formato</option>{FORMATOS.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                </select>
                <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--al-texto2)' }}>{g.usos === 0 ? 'Sin usar' : g.usos === 1 ? 'Usado 1 vez' : `Usado ${g.usos} veces`}</span>
                <span style={{ flex: 1 }}/>
                <button className="al-boton" onClick={() => setNotaAbierta(notaAbierta === g.id ? null : g.id)} aria-expanded={notaAbierta === g.id}>{g.nota ? 'Ver nota' : 'Nota'}</button>
                {!soloLectura && <button className="al-boton" onClick={() => { setUsando(usando === g.id ? null : g.id); setPieza('') }} aria-expanded={usando === g.id}><Quote size={15}/> Usar en una pieza</button>}
                {!soloLectura && <button className="co-redondo" aria-label="Borrar gancho" onClick={() => { set({ ...d, ganchos: d.ganchos.filter(x => x.id !== g.id) }); toast('Gancho borrado. Si fue sin querer, tocá deshacer arriba.', 'info') }} style={{ color: 'var(--al-peligro)' }}><Trash2 size={17}/></button>}
              </div>
              {notaAbierta === g.id && <textarea value={g.nota || ''} disabled={soloLectura} maxLength={TOPES.notaGancho} rows={3} placeholder="Dónde lo viste, cómo te funcionó…" aria-label="Nota del gancho"
                onChange={e => editarG(g.id, { nota: e.target.value || undefined }, 'gn:' + g.id)} className="co-gancho-texto" style={{ background: 'var(--al-bg)', borderRadius: 14, padding: 10 }}/>}
              {usando === g.id && (
                <div className="luma-desplegable luma-desplegable-izq" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  {candidatas.length === 0 ? <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--al-texto2)' }}>No tenés piezas sin publicar. Creá una en el Calendario.</span> : <>
                    <select className="al-campo" value={pieza} onChange={e => setPieza(e.target.value)} aria-label="Pieza donde usar el gancho" style={{ flex: '1 1 240px' }}>
                      <option value="">Elegí la pieza…</option>{candidatas.map(i => <option key={i.id} value={i.id}>{i.titulo || 'Sin título'}{i.fecha ? ` · ${nombreDia(i.fecha)}` : ''}</option>)}
                    </select>
                    <button className="al-boton al-boton-lleno" disabled={!pieza} onClick={() => usar(g.id)}><Check size={15}/> Usar</button>
                  </>}
                  <button className="al-boton" onClick={() => setUsando(null)}>Cancelar</button>
                </div>
              )}
            </div>
          ))}
        </div>}
    </section>
  )
}

// ───────────────────────── Ficha de una pieza (hoja aparte: las tarjetas mantienen su tamaño)
function Ficha({ pieza: p, d, set, editar, soloLectura, hoy, cerrar, duplicar }: {
  pieza: PiezaContenido; d: DatosContenido; set: (nd: DatosContenido, g?: string) => void; editar: (id: string, c: Partial<PiezaContenido>, g?: string) => void
  soloLectura: boolean; hoy: string; cerrar: () => void; duplicar: () => void
}) {
  const router = useRouter()
  const { nivel } = useContext(PlanAltar)
  const [creandoDoc, setCreandoDoc] = useState(false)
  const [borrar, setBorrar] = useState(false)
  const [elegirGancho, setElegirGancho] = useState(false)
  const area = useRef<HTMLTextAreaElement | null>(null)
  // la caja de texto crece sola mientras se escribe (mínimo 8 renglones)
  useEffect(() => { const a = area.current; if (!a) return; a.style.height = 'auto'; a.style.height = Math.min(a.scrollHeight + 2, 560) + 'px' }, [p.nota])

  const activos = pilaresActivos(d)
  const archivadoActual = p.pilar && !activos.some(x => x.id === p.pilar) ? d.pilares.find(x => x.id === p.pilar) : null

  async function abrirDoc() {
    if (creandoDoc) return
    const s = createClient()
    if (p.doc) {
      const { data } = await s.from('documentos').select('id, borrada_en').eq('id', p.doc).maybeSingle()
      if (data && !data.borrada_en) { router.push(`/altar/documento/${p.doc}`); return }
      toast(data ? 'Ese Documento está en la papelera. Recuperalo desde el Altar o creá otro.' : 'Ese Documento ya no está. Podés crear otro.', 'info')
      editar(p.id, { doc: undefined }); return
    }
    if (soloLectura) return
    if (nivel !== 'premium') { toast('El Documento es de Premium. Acá podés escribir el guion corto.', 'info'); return }
    setCreandoDoc(true)
    const html = p.nota ? `<p>${p.nota.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!)).split(/\r?\n/).join('</p><p>')}</p>` : '<p><br></p>'
    const { data, error } = await s.from('documentos').insert({ nombre: (p.titulo || 'Guion').slice(0, 80), datos: { html } }).select('id').single()
    setCreandoDoc(false)
    if (error || !data) { toast('No se pudo crear el Documento. Probá de nuevo.', 'error'); return }
    editar(p.id, { doc: data.id })
    toast('Documento creado y vinculado a la pieza.')
    setTimeout(() => router.push(`/altar/documento/${data.id}`), 150)
  }
  function guardarComoGancho() {
    const primera = (p.nota || '').split(/\r?\n/).find(l => l.trim()) || p.titulo
    const nd = agregarGancho(d, primera, { ...(p.pilar ? { pilar: p.pilar } : {}), formato: p.formato })
    if (!nd) { toast(primera.trim() ? 'Ese gancho ya lo tenés guardado.' : 'Escribí algo primero.', 'info'); return }
    set(nd); toast('Guardado en Ganchos: la primera línea del guion (o el título).')
  }

  return (
    <HojaInferior onCerrar={cerrar} titulo={
        <input value={p.titulo} disabled={soloLectura} maxLength={TOPES.titulo} onChange={e => editar(p.id, { titulo: e.target.value }, 'pt:' + p.id)} aria-label="Título" placeholder="Título"
          className="al-f co-titulo-ficha"/>
      }
      pie={cerrarH => <>
        {!soloLectura ? (borrar
          ? <span style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}><span style={{ fontWeight: 800, fontSize: 13 }}>¿Borrar?</span>
              <button className="co-mini-boton" style={{ background: 'var(--al-peligro)', color: '#fff', borderColor: 'transparent' }} onClick={() => { set({ ...d, items: d.items.filter(x => x.id !== p.id) }); cerrarH(); toast('Borrada. Si fue sin querer, tocá deshacer arriba.', 'info') }}>Sí, borrar</button>
              <button className="co-mini-boton" onClick={() => setBorrar(false)}>No</button></span>
          : <button className="co-mini-boton" style={{ color: 'var(--al-peligro)' }} onClick={() => setBorrar(true)}><Trash2 size={14}/> Borrar</button>) : <span/>}
        <button className="al-boton al-boton-lleno" style={{ marginLeft: 'auto' }} onClick={cerrarH}><Check size={15}/> Listo</button>
      </>}>
        {/* etiquetas: una fila de píldoras chiquitas (fecha, hora y 6 selectores). Vacías se ven punteadas y con el nombre del campo. */}
        <div className="co-pildoras">
          <input type="date" value={p.fecha || ''} disabled={soloLectura} aria-label="Fecha" title="Fecha" onChange={e => { editar(p.id, { fecha: e.target.value || null }); if (!e.target.value) toast('Volvió a Ideas sin fecha.') }} className={'co-pildora' + (p.fecha ? '' : ' co-vacia')}/>
          {p.fecha && <input type="time" value={p.hora || ''} disabled={soloLectura} aria-label="Hora" title="Hora" onChange={e => editar(p.id, { hora: e.target.value || undefined })} className={'co-pildora' + (p.hora ? '' : ' co-vacia')}/>}
          <select className={'co-pildora' + (true ? '' : ' co-vacia')} title="Formato" aria-label="Formato" value={p.formato} disabled={soloLectura} onChange={e => editar(p.id, { formato: e.target.value as Formato })}>{primeroLosPreferidos(FORMATOS, d.preferidos?.formatos).map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>
          <select className={'co-pildora' + (p.canal ? '' : ' co-vacia')} title="Canal" aria-label="Canal" value={p.canal || ''} disabled={soloLectura} onChange={e => editar(p.id, { canal: (e.target.value || undefined) as Canal | undefined })}>
            <option value="">Canal</option>{primeroLosPreferidos(CANALES, d.preferidos?.canales).map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>
          <select className={'co-pildora' + (p.tipo ? '' : ' co-vacia')} title="Tipo de contenido" aria-label="Tipo de contenido" value={p.tipo || ''} disabled={soloLectura} onChange={e => editar(p.id, { tipo: (e.target.value || undefined) as TipoContenido | undefined })}>
            <option value="">Tipo</option>{TIPOS.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>
          {nivel === 'premium' && <select className={'co-pildora' + (p.pilar ? '' : ' co-vacia')} title="Pilar" aria-label="Pilar" value={p.pilar || ''} disabled={soloLectura} onChange={e => editar(p.id, { pilar: e.target.value || undefined })}>
            <option value="">Pilar</option>{archivadoActual && <option value={archivadoActual.id}>{archivadoActual.nombre} (archivado)</option>}{activos.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>}
          <select className={'co-pildora' + (p.embudo ? '' : ' co-vacia')} title="Embudo" aria-label="Embudo" value={p.embudo || ''} disabled={soloLectura} onChange={e => editar(p.id, { embudo: (e.target.value || undefined) as Embudo | undefined })}>
            <option value="">Embudo</option>{EMBUDO.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>
          <select className={'co-pildora' + (true ? '' : ' co-vacia')} title="Etapa" aria-label="Etapa" value={p.estado} disabled={soloLectura} onChange={e => { editar(p.id, { estado: e.target.value as EstadoPieza }); if (e.target.value === 'publicado') toast('Publicada. Bien ahí.') }}>{ESTADOS.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>
        </div>
        {(p.fecha && !soloLectura) || vencida(p as unknown as ItemPlanner, hoy) ? (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: -6 }}>
            {p.fecha && !soloLectura && <button className="co-texto-link" onClick={() => { editar(p.id, { fecha: null, hora: undefined }); toast('Volvió a Ideas sin fecha.') }}>sacar la fecha</button>}
            {vencida(p as unknown as ItemPlanner, hoy) && <span style={{ fontSize: 11.5, fontWeight: 800, color: COLOR_VENCIDA }}>se pasó la fecha</span>}
          </div>
        ) : null}

        <textarea ref={area} value={p.nota || ''} disabled={soloLectura} maxLength={TOPES.nota} rows={8} placeholder="Guion corto, gancho, lo que se te ocurra…" aria-label="Guion corto"
          onChange={e => editar(p.id, { nota: e.target.value }, 'pn:' + p.id)} className="co-guion"/>


        {/* acciones secundarias: píldoras chicas en una sola fila */}
        <div className="co-pildoras">
          {!soloLectura && d.ganchos.length > 0 && <button className="co-mini-boton" onClick={() => setElegirGancho(v => !v)} aria-expanded={elegirGancho}><Quote size={13}/> Usar gancho</button>}
          {!soloLectura && <button className="co-mini-boton" onClick={guardarComoGancho}><Star size={13}/> Guardar como gancho</button>}
          {!soloLectura && <button className="co-mini-boton" onClick={duplicar}><Copy size={13}/> Duplicar</button>}
          {(p.doc || !soloLectura) && <button className="co-mini-boton" onClick={abrirDoc} disabled={creandoDoc}><FileText size={13}/> {p.doc ? 'Abrir guion completo' : 'Guion completo'}</button>}
        </div>
        {elegirGancho && (
          <div className="luma-desplegable luma-desplegable-izq" style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto', background: 'var(--al-bg)', borderRadius: 16, padding: 8 }}>
            {filtrarGanchos(d.ganchos, {}).sort((a, b) => Number(!!b.fav) - Number(!!a.fav) || a.usos - b.usos).map(g => (
              <button key={g.id} onClick={() => { const nd = usarGancho(d, g.id, p.id); setElegirGancho(false); if (!nd) { toast('Ese gancho ya está en esta pieza.', 'info'); return } set(nd); toast('Gancho pegado al principio del guion.') }}
                style={{ textAlign: 'left', border: 'none', background: 'var(--al-tarjeta)', borderRadius: 12, padding: '10px 12px', minHeight: 44, font: '800 13.5px Nunito,sans-serif', color: 'var(--al-texto)', cursor: 'pointer', overflowWrap: 'anywhere' }}>
                {g.fav ? '★ ' : ''}{g.texto}
              </button>
            ))}
          </div>
        )}
    </HojaInferior>
  )
}

// ───────────────────────── Editar pilares (nombre, color, meta del mes; archivar en vez de borrar si tiene piezas)
function EditorPilares({ d, set, cerrar }: { d: DatosContenido; set: (nd: DatosContenido, g?: string) => void; cerrar: () => void }) {
  const [nuevo, setNuevo] = useState('')
  const activos = pilaresActivos(d), archivados = d.pilares.filter(p => p.archivado)
  const editarP = (id: string, c: Partial<DatosContenido['pilares'][number]>, g?: string) => set({ ...d, pilares: d.pilares.map(p => p.id === id ? { ...p, ...c } : p) }, g)
  function sumar() {
    const nd = agregarPilar(d, nuevo)
    if (!nd) { toast(activos.length >= TOPES.pilares ? `Podés tener hasta ${TOPES.pilares} pilares.` : nuevo.trim() ? 'Ya tenés un pilar con ese nombre.' : 'Escribí el nombre del pilar.', 'info'); return }
    set(nd); setNuevo('')
  }
  return (
    <HojaInferior onCerrar={cerrar} alto="alta" titulo={<h2 className="al-f" style={{ margin: 0, fontSize: 22 }}>Tus pilares</h2>}
      pie={cerrarH => <button className="al-boton al-boton-lleno" style={{ marginLeft: 'auto' }} onClick={cerrarH}><Check size={15}/> Listo</button>}>
        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--al-texto2)', lineHeight: 1.5 }}>Los temas de los que hablás siempre (3 a 5 está bien). La meta es cuántas piezas querés de ese pilar por mes.</div>
        {activos.map(p => {
          const n = piezasDePilar(d, p.id)
          return (
            <div key={p.id} className="co-pilar-edit">
              <input value={p.nombre} maxLength={TOPES.nombrePilar} onChange={e => editarP(p.id, { nombre: e.target.value }, 'pn:' + p.id)} onBlur={e => { const v = e.target.value.trim() || 'Sin nombre'; if (v !== e.target.value) editarP(p.id, { nombre: v }) }} aria-label="Nombre del pilar" className="al-campo" style={{ flex: '1 1 180px' }}/>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, fontSize: 13 }}>Meta
                <input type="number" min={0} max={TOPES.meta} inputMode="numeric" value={p.meta ?? ''} onChange={e => { const v = Math.max(0, Math.min(TOPES.meta, Math.round(Number(e.target.value) || 0))); editarP(p.id, { meta: v || undefined }, 'pm:' + p.id) }} className="al-campo" style={{ width: 76 }} aria-label={`Meta mensual de ${p.nombre}`}/>
              </label>
              <div role="radiogroup" aria-label={`Color de ${p.nombre}`} style={{ display: 'flex', gap: 4 }}>
                {COLORES_PILAR.map(c => <button key={c.id} role="radio" aria-checked={p.color === c.id} aria-label={c.id} onClick={() => editarP(p.id, { color: c.id })}
                  style={{ width: 30, height: 30, borderRadius: '50%', border: p.color === c.id ? '3px solid var(--al-texto)' : '2px solid var(--al-borde)', background: c.solid, cursor: 'pointer', padding: 0 }}/>)}
              </div>
              <button className="al-boton" onClick={() => { const r = quitarPilar(d, p.id); set(r.datos); toast(r.archivado ? `Archivado: sus ${n || ''} piezas lo siguen mostrando. Lo recuperás abajo.` : 'Pilar borrado.', 'info') }}>
                {n > 0 || d.ganchos.some(g => g.pilar === p.id) ? <><Archive size={15}/> Archivar</> : <><Trash2 size={15}/> Borrar</>}
              </button>
            </div>
          )
        })}
        {activos.length < TOPES.pilares && (
          <form onSubmit={e => { e.preventDefault(); sumar() }} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input value={nuevo} maxLength={TOPES.nombrePilar} onChange={e => setNuevo(e.target.value)} placeholder="Ej: Rituales y ciclos lunares" aria-label="Nuevo pilar" className="al-campo" style={{ flex: '1 1 220px' }}/>
            <button className="al-boton al-boton-lleno" disabled={!nuevo.trim()}><Plus size={15}/> Sumar pilar</button>
          </form>
        )}
        {archivados.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="co-mini-titulo">Archivados</span>
            {archivados.map(p => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ flex: 1, fontWeight: 800, overflowWrap: 'anywhere' }}>{p.nombre} <span style={{ color: 'var(--al-texto2)', fontWeight: 700 }}>· {piezasDePilar(d, p.id)} piezas</span></span>
                <button className="al-boton" disabled={activos.length >= TOPES.pilares} onClick={() => editarP(p.id, { archivado: undefined })}><RotateCcw size={15}/> Recuperar</button>
              </div>
            ))}
          </div>
        )}
    </HojaInferior>
  )
}

const CSS = `
.co-pagina{box-sizing:border-box;max-width:1280px;margin:0 auto;padding:28px 40px 120px;display:flex;flex-direction:column;gap:20px}
@media(max-width:900px){.co-pagina{padding:18px 14px 120px;gap:16px}}
.co-mini-titulo{font:900 12.5px Nunito,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:var(--al-texto2)}
.co-filtrar-fila{display:flex;align-items:center;gap:12px;margin-top:-4px}
.co-filtrar{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 13px;border-radius:999px;border:1.5px solid var(--al-borde);background:var(--al-tarjeta);color:var(--al-texto);font:800 13px Nunito,sans-serif;cursor:pointer}
.co-filtrar.on{border-color:var(--al-acento);background:var(--al-suave)}
.co-filtrar-n{min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:99px;background:var(--al-acento);color:var(--al-sobre-acento);font:900 11.5px Nunito,sans-serif;display:inline-grid;place-items:center}
.co-fgrupo{display:flex;flex-direction:column;gap:8px;padding:4px 0 8px}
.co-fgrupo h3{margin:0;font:900 11.5px Nunito,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:var(--al-texto2)}
.co-fops{display:flex;flex-wrap:wrap;gap:6px}
.co-op{min-height:40px;padding:0 15px;border-radius:999px;border:1.5px solid var(--al-borde);background:transparent;color:var(--al-texto);font:800 13.5px Nunito,sans-serif;cursor:pointer}
.co-op[aria-pressed="true"]{background:var(--al-acento);color:var(--al-sobre-acento);border-color:var(--al-acento)}
.co-franja{display:flex;flex-wrap:wrap;gap:10px 10px;align-items:center;background:var(--al-tarjeta);border:1.5px solid var(--al-borde);border-radius:22px;padding:12px 16px}
.co-chip-pilar{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:999px;border:none;font:900 14px Nunito,sans-serif;cursor:pointer;max-width:100%;overflow-wrap:anywhere;text-align:left}
.co-redondo{width:44px;height:44px;flex-shrink:0;border-radius:50%;border:1.5px solid var(--al-borde);background:var(--al-tarjeta);color:var(--al-texto);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.co-redondo:disabled{opacity:.4;cursor:default}
.co-eligiendo{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:10px 14px;border-radius:18px;background:var(--al-suave);font:700 14px Nunito,sans-serif}
.co-acomodo{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:12px 16px;border-radius:18px;background:var(--al-suave);border:1.5px solid var(--al-acento);font:700 14px Nunito,sans-serif;line-height:1.45;overflow-wrap:anywhere}
.co-acomodar{border-color:var(--al-acento);color:var(--al-acento);margin-left:auto}
.co-acomodar:disabled,.co-redondo:disabled,.al-tab:disabled{opacity:.5;cursor:default}
.co-semana{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:10px}
/* semana en el celu (diseño anterior): fila de días fija arriba + el día elegido */
.co-celu{display:flex;flex-direction:column;gap:14px}
.co-chips{position:sticky;top:0;z-index:6;display:flex;gap:5px;margin:0 -6px;padding:8px 6px;background:var(--al-tarjeta)}
.co-chip{flex:1 1 0;min-width:0;min-height:62px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:6px 0;border-radius:15px;border:1.5px solid var(--al-borde);background:var(--al-bg);color:var(--al-texto);font:800 12px Nunito,sans-serif;cursor:pointer;transition:scale .12s ease,background .12s ease;-webkit-touch-callout:none}
.co-chip-n{font:900 17px/1.1 Nunito,sans-serif}
.co-chip-p{display:flex;gap:3px;height:5px}
.co-chip-p i{width:5px;height:5px;border-radius:50%;background:currentColor;opacity:.7}
.co-chip.hoy{border:2px solid var(--al-acento)}
.co-chip[aria-pressed="true"]{background:var(--al-acento);color:var(--al-sobre-acento);border-color:var(--al-acento)}
.co-chip.sobre{outline:3px dashed var(--al-acento);outline-offset:2px;scale:1.08}
.co-dia-celu{display:flex;flex-direction:column;gap:10px;border-radius:20px;padding:4px 2px;transition:background .15s}
.co-dia-cab{display:flex;flex-direction:column;align-items:center;padding:4px 0 2px}
.co-dia-cab span{font:900 12px Nunito,sans-serif;letter-spacing:.16em;color:var(--al-texto2)}
.co-dia-cab b{font-size:38px;line-height:1.05}
/* en el celu, Ideas sin fecha va dentro de la tarjeta del calendario: llega hasta sus bordes (sin doble margen) para que las ideas no se achiquen */
.co-celu .co-ideas-sec{margin:6px -16px -20px;padding:20px 12px 16px;border:none;border-top:1.5px dashed var(--al-borde);border-radius:0 0 24px 24px;box-shadow:none;background:rgba(169,155,184,.12);gap:12px}
.co-celu .co-ideas-sec .co-idea{padding:16px 16px 12px}
.co-celu .co-ideas-sec .co-idea-t{font-size:16px}
.co-tarjeta,.co-idea{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
@media(prefers-reduced-motion:reduce){.co-chip{transition:none}.co-chip.sobre{scale:none}}
.co-dia{border:2px solid transparent;border-radius:22px;padding:10px;min-height:240px;display:flex;flex-direction:column;gap:8px;transition:background .15s}
@media(max-width:900px){.co-semana{grid-template-columns:1fr}.co-dia{min-height:0}}
.co-tarjeta{display:flex;flex-direction:column;gap:8px;width:100%;text-align:left;background:var(--al-tarjeta);border:1.5px solid transparent;border-radius:16px;padding:10px 11px;box-shadow:0 2px 8px rgba(39,52,74,.12);color:var(--al-texto);cursor:pointer;font-family:Nunito,sans-serif}
.co-tarjeta[draggable="true"]{cursor:grab}
.co-t-titulo{font-weight:900;font-size:13.5px;line-height:1.3;overflow-wrap:anywhere}
.co-t-pie{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px;font-size:12px;font-weight:800;color:var(--al-texto2)}
.co-soltar.co-agregar-idea{flex:none;width:100%;font-size:13.5px;min-height:48px}
.co-soltar{flex:1;min-height:44px;display:flex;align-items:center;justify-content:center;gap:6px;border:2px dashed var(--al-borde);background:transparent;border-radius:14px;font:800 12.5px Nunito,sans-serif;color:var(--al-texto2);cursor:pointer}
.co-soltar-on{border-color:var(--al-acento);background:var(--al-suave);color:var(--al-texto)}
.co-mes{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px}
.co-celda{position:relative;border:2px solid var(--al-borde);border-radius:18px;padding:6px;min-height:104px;display:flex;flex-direction:column;gap:4px;min-width:0}
.co-celda-num{display:flex;align-items:center;justify-content:space-between;gap:4px;border:none;background:transparent;padding:0;min-height:30px;cursor:pointer;color:inherit;text-align:left}
.co-puntos{display:none;flex-wrap:wrap;gap:3px}
.co-celda-pieza{border:none;border-radius:9px;padding:3px 7px;font:900 11.5px Nunito,sans-serif;text-align:left;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;cursor:pointer;min-height:24px}
.co-celda-mas{border:none;background:transparent;font:900 11.5px Nunito,sans-serif;color:var(--al-texto2);text-align:left;padding:2px 4px;cursor:pointer}
@media(max-width:620px){
  .co-mes{gap:4px}.co-celda{min-height:60px;padding:4px;border-radius:14px}
  .co-celda-pieza,.co-celda-mas{display:none}
  .co-celda-num{position:absolute;inset:0;padding:5px;flex-direction:column;align-items:flex-start;justify-content:flex-start;border-radius:12px}
  .co-puntos{display:flex}
}
.co-dia-abierto{display:flex;flex-direction:column;gap:10px;padding:16px;border-radius:22px;background:var(--al-bg);border:1.5px solid var(--al-borde)}
.co-lista-dia{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px}
.co-ideas{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
@media(max-width:900px){.co-ideas{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:620px){.co-ideas{grid-template-columns:1fr}}
.co-idea{background:var(--al-tarjeta);border:1.5px solid var(--al-borde);border-radius:20px;padding:14px 14px 10px;display:flex;flex-direction:column;gap:8px;min-width:0;box-shadow:0 6px 18px rgba(39,52,74,.09)}
.co-idea-cab{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.co-idea-hora{display:inline-flex;align-items:center;gap:4px;font:800 12.5px Nunito,sans-serif;color:var(--al-texto2)}
.co-idea-t{border:none;background:transparent;padding:0;text-align:left;color:var(--al-texto);font:900 15px/1.35 Nunito,sans-serif;overflow-wrap:anywhere;cursor:pointer;min-height:24px}
.co-idea-pie{display:flex;align-items:center;gap:6px}
.co-idea-estado{flex:1;min-width:0;display:inline-flex;align-items:center;gap:7px;font:800 13px Nunito,sans-serif;color:var(--al-texto2)}
.co-idea-ico{width:40px;height:40px;flex-shrink:0;border-radius:50%;border:1.5px solid var(--al-borde);background:transparent;color:var(--al-texto2);display:grid;place-items:center;cursor:pointer}
.co-idea-ico.on{background:var(--al-acento);color:var(--al-sobre-acento);border-color:var(--al-acento)}
.co-fila-pilar{display:flex;flex-wrap:wrap;gap:10px 22px;align-items:center;padding:14px 0;border-top:1.5px solid var(--al-borde)}
@media(max-width:900px){.co-fila-pilar>*{flex:1 1 100% !important}}
.co-gancho{display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:18px;background:var(--al-bg)}
.co-gancho-texto{flex:1;min-width:0;border:none;background:transparent;color:var(--al-texto);font:800 15px/1.45 Nunito,sans-serif;resize:vertical;padding:8px 2px}
.co-chico{min-height:40px;font-size:13px;padding:0 10px;border-radius:12px}
.co-titulo-ficha{width:100%;font-size:20px;border:none;border-bottom:1.5px solid var(--al-borde);background:transparent;color:var(--al-texto);padding:4px 0;outline:none;min-width:0}
.co-titulo-ficha:focus{border-bottom-color:var(--al-acento)}
.co-mini-boton{display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 11px;border-radius:999px;border:1px solid var(--al-borde);background:transparent;color:var(--al-texto);font:800 12px Nunito,sans-serif;cursor:pointer;white-space:nowrap}
.co-mini-boton:disabled{opacity:.6;cursor:default}
.co-mini-boton:focus-visible{outline:2.5px solid var(--al-acento);outline-offset:2px}
.co-pildoras{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
.co-pildora{height:26px;box-sizing:border-box;padding:0 9px;border-radius:999px;border:1px solid var(--al-borde);background:var(--al-bg);color:var(--al-texto);font:800 11.5px Nunito,sans-serif;max-width:150px;min-width:0;text-overflow:ellipsis;cursor:pointer;field-sizing:content}
select.co-pildora{appearance:none;-webkit-appearance:none;padding-right:20px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='5'%3E%3Cpath d='M0 0l4 5 4-5z' fill='%236E7388'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 8px center}
.co-pildora.co-vacia{border-style:dashed;color:var(--al-texto2);background-color:transparent}
.co-pildora:disabled{cursor:default;opacity:.7}
input.co-pildora[type=date]{min-width:118px}input.co-pildora[type=time]{min-width:78px}
.co-texto-link{border:none;background:none;padding:2px 0;font:700 11.5px Nunito,sans-serif;color:var(--al-texto2);text-decoration:underline;cursor:pointer}
.co-guion{width:100%;box-sizing:border-box;min-height:190px;padding:12px 14px;border-radius:16px;border:1.5px solid var(--al-borde);background:var(--al-bg);color:var(--al-texto);font:600 14.5px/1.55 Nunito,sans-serif;resize:vertical}
.co-pilar-edit{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px;border-radius:16px;background:var(--al-bg)}
/* celular: todo más junto, filas que se deslizan de costado en vez de apilarse */
@media(max-width:620px){.co-pagina{padding:12px 12px 110px;gap:12px}
  .co-franja{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding:8px 10px;gap:6px;border-radius:18px}
  .co-franja::-webkit-scrollbar{display:none}
  .co-franja>*{flex-shrink:0;white-space:nowrap}
  .co-chip-pilar{min-height:38px;padding:0 12px;font-size:13px}}
@media(max-width:620px){
  .co-filtros{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
  .co-filtros::-webkit-scrollbar{display:none}
  .co-filtros>*{flex-shrink:0}
  .co-filtros .al-campo{height:34px;font-size:12.5px;padding:0 10px}
}
.co-filtros{display:flex;gap:8px;align-items:center}@media(min-width:621px){.co-filtros{flex-wrap:wrap}}
.co-cal-cabeza{display:flex;flex-wrap:wrap;gap:10px 12px;align-items:center;justify-content:space-between}
.co-cal-nav{display:flex;align-items:center;gap:8px;min-width:0}
.co-cal-titulo{margin:0;font-size:26px;line-height:1.15;min-width:0}
@media(max-width:620px){
  .co-cal{padding:14px !important;border-radius:22px !important;gap:12px !important}
  .co-cal-cabeza{flex-wrap:wrap}
  .co-cal-nav{flex:1 1 0;gap:2px;flex-wrap:nowrap}
  .co-cal-cabeza .co-acomodar{order:3;flex:1 1 100%;margin-left:0}
  .co-cal-nav .co-redondo{width:36px;height:36px;min-width:36px}
  .co-cal-titulo{font-size:16.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .co-cal-cabeza .al-tabs{flex-shrink:0}
  .co-cal-cabeza .al-tab{min-height:36px;padding:0 10px;font-size:12.5px}
}
.co-corto{display:none}
@media(max-width:620px){.co-largo{display:none}.co-corto{display:inline}}
`
