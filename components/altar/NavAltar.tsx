'use client'
// Navegación del Altar de ideas (estructura 12/12/2026), compartida por el Inicio, Contenido, Pizarras y documentos y Cursos.
//
// QUÉ HACE
// · SelectorAltar: tres páginas (Contenido · Pizarras y documentos · Cursos), estilo Ajustes. Son links: atrás/adelante del navegador andan.
// · MenuCrear: botón «Crear» con menú: curso, estrategia (cuando exista), contenido, pizarra, documento y artículo del blog.
// · useCrearAltar: las acciones de crear, con UN solo candado para todas (no se crean dos cosas por tocar dos veces).
//
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA
// · Doble toque / spam → `creando` bloquea todo el menú hasta que termina.     · Falla la base o no hay red → toast con el motivo (mensajeAltar).
// · Contenido ya existe → se abre el que hay (uno por cuenta), no se crea otro. · Básico con su pizarra ya usada → lo frena la base y se explica.
// · Plan Básico en algo Premium → ítem visible con candado y link a Premium (la base también lo bloquea).
// · Menú abierto y toca afuera / Escape → se cierra.                          · Pantalla chica → el menú se abre hacia adentro de la pantalla.
// · Teclado: botones reales, aria-expanded, Escape devuelve el foco al botón.  · Áreas táctiles de 44 px como mínimo.
import { useDentroDePantalla } from '@/components/useDentroDePantalla'
import { useContext, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, ChevronDown, Lock, LayoutGrid, CalendarDays, FileText, Newspaper, NotebookPen, Compass, type LucideIcon } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { toast } from '@/components/ToastProvider'
import { PlanAltar } from './PlanAltar'
import { datosIniciales, mensajeAltar, NOMBRES_PLANTILLA } from '@/lib/altar'
import { PLANTILLAS_DOC, mensajeDocumento } from '@/lib/documento'
import { mensajeArticulo } from '@/lib/articulo'
import { cuadernoNuevo, mensajeCuaderno } from '@/lib/cuaderno'

// La estrategia de contenido (Premium): una sola por cuenta; «Crear estrategia» abre la que ya existe.
export const ESTRATEGIA_LISTA = true

export type PaginaAltar = 'contenido' | 'pizarras' | 'cursos'

export function SelectorAltar({ activa, contenidoHref }: { activa?: PaginaAltar; contenidoHref?: string }) {
  const items: [PaginaAltar, string, string][] = [
    ['contenido', 'Contenido', contenidoHref || '/altar/contenido'],
    ['pizarras', 'Pizarras y documentos', '/altar/pizarras'],
    ['cursos', 'Cursos', '/altar/cursos'],
  ]
  return (
    <nav aria-label="Páginas del Altar" className="al-selector">
      {items.map(([id, nombre, href]) => (
        <Link key={id} href={href} aria-current={activa === id ? 'page' : undefined} className={'al-sel-item' + (activa === id ? ' al-sel-on' : '')}>{nombre}</Link>
      ))}
    </nav>
  )
}

// estilos compartidos de la estructura nueva (se cargan una vez con <EstilosAltar/>)
export function EstilosAltar() {
  return <style>{`
    .al-selector{display:flex;flex-wrap:wrap;gap:6px;background:var(--al-suave);border-radius:999px;padding:5px;align-self:flex-start;max-width:100%}
    .al-sel-item{display:flex;align-items:center;min-height:44px;padding:0 18px;border-radius:999px;font:900 14.5px Nunito,sans-serif;color:var(--al-texto);text-decoration:none}
    .al-sel-on{background:#27344A;color:#F0E6D8}
    html.dark .al-sel-on{background:#F0E6D8;color:#1A2232}
    .al-crear{display:flex;align-items:center;gap:8px;height:48px;padding:0 22px;border-radius:999px;border:none;background:var(--al-acento);color:var(--al-sobre-acento);font:900 16px Nunito,sans-serif;cursor:pointer;box-shadow:0 6px 16px rgba(39,52,74,.22)}
    .al-crear:disabled{opacity:.6;cursor:default}
    .al-menu-crear{right:0}
    @media(max-width:640px){.al-sel-item{padding:0 14px;font-size:13.5px}}
    .al-tarjeta-g{background:var(--al-tarjeta);border:1.5px solid var(--al-borde);border-radius:28px;padding:26px 30px;box-shadow:0 10px 30px rgba(39,52,74,.07)}
    @media(max-width:900px){.al-tarjeta-g{padding:20px 16px;border-radius:24px}}
    .al-pastilla{display:inline-flex;align-items:center;gap:6px;font:900 11.5px Nunito,sans-serif;padding:3px 9px;border-radius:999px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .al-tabs{display:flex;flex-wrap:wrap;gap:6px;background:var(--al-suave);border-radius:999px;padding:5px;align-self:flex-start;max-width:100%}
    .al-tab{min-height:44px;padding:0 18px;border-radius:999px;border:none;background:transparent;color:var(--al-texto);font:900 14.5px Nunito,sans-serif;cursor:pointer}
    .al-tab[aria-selected="true"],.al-tab[aria-pressed="true"]{background:var(--al-tarjeta);box-shadow:0 2px 8px rgba(39,52,74,.12)}
    @media(max-width:620px){
      .al-selector,.al-tabs{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;gap:2px;padding:4px}
      .al-selector::-webkit-scrollbar,.al-tabs::-webkit-scrollbar{display:none}
      .al-selector>*,.al-tab{white-space:nowrap;flex-shrink:0}
      .al-tab{padding:0 13px;font-size:13.5px}
      .al-crear{height:44px;padding:0 16px;font-size:15px}
    }
    .al-tab-oscuro[aria-pressed="true"]{background:#27344A;color:#F0E6D8;box-shadow:none}
    html.dark .al-tab-oscuro[aria-pressed="true"]{background:#F0E6D8;color:#1A2232}
    .al-boton{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:44px;padding:0 16px;border-radius:999px;border:1.5px solid var(--al-borde);background:transparent;color:var(--al-texto);font:900 13.5px Nunito,sans-serif;cursor:pointer}
    .al-boton:disabled{opacity:.45;cursor:default}
    .al-boton-lleno{background:var(--al-acento);color:var(--al-sobre-acento);border-color:transparent}
    .al-campo{min-height:44px;box-sizing:border-box;padding:0 14px;border-radius:14px;border:1.5px solid var(--al-borde);background:var(--al-bg);color:var(--al-texto);font:700 14px Nunito,sans-serif;min-width:0}
    .altar textarea:focus-visible,.altar select:focus-visible{outline:2.5px solid var(--al-acento);outline-offset:2px}
  `}</style>
}

export function useCrearAltar() {
  const router = useRouter()
  const { nivel } = useContext(PlanAltar)
  const premium = nivel === 'premium'
  const [creando, setCreando] = useState(false)
  const candado = useRef(false)

  async function conCandado(fn: () => Promise<void>) {
    if (candado.current) return
    candado.current = true; setCreando(true)
    try { await fn() } catch { toast('No se pudo crear. Probá de nuevo.', 'error') } finally { candado.current = false; setCreando(false) }
  }
  // Contenido: uno por cuenta. Si existe se abre; si no, se crea.
  const abrirContenido = () => conCandado(async () => {
    const s = createClient()
    const { data: ya, error: e1 } = await s.from('pizarras').select('id').eq('plantilla', 'planner').is('borrada_en', null).order('updated_at', { ascending: false }).limit(1).maybeSingle()
    if (e1) { toast(mensajeAltar(e1).texto, 'error'); return }
    if (ya) { router.push(`/altar/${ya.id}`); return }
    const { data, error } = await s.from('pizarras').insert({ nombre: NOMBRES_PLANTILLA.planner, plantilla: 'planner', datos: datosIniciales('planner') }).select('id').single()
    if (error || !data) { toast(mensajeAltar(error).texto, 'error'); return }
    router.push(`/altar/${data.id}`)
  })
  const crearPizarra = () => conCandado(async () => {
    const { data, error } = await createClient().from('pizarras').insert({ nombre: NOMBRES_PLANTILLA.libre, plantilla: 'libre', datos: datosIniciales('libre') }).select('id').single()
    if (error || !data) { toast(mensajeAltar(error).texto, 'error'); return }
    toast('Pizarra creada.')
    router.push(`/altar/${data.id}`)
  })
  const crearDocumento = () => conCandado(async () => {
    if (!premium) { toast('El Documento es de Premium.', 'info'); return }
    const { data, error } = await createClient().from('documentos').insert({ nombre: PLANTILLAS_DOC.blanco.nombre, datos: { html: PLANTILLAS_DOC.blanco.html } }).select('id').single()
    if (error || !data) { toast(mensajeDocumento(error).texto, 'error'); return }
    toast('Documento creado.')
    router.push(`/altar/documento/${data.id}`)
  })
  const crearArticulo = () => conCandado(async () => {
    if (!premium) { toast('El blog es de Premium.', 'info'); return }
    const { data, error } = await createClient().from('articulos').insert({ datos: { titulo: '', resumen: '', portada: '', html: '' } }).select('id').single()
    if (error || !data) { toast(mensajeArticulo(error).texto.replace('No se pudo guardar.', 'No se pudo crear.'), 'error'); return }
    router.push(`/altar/articulo/${data.id}`)
  })
  const crearCurso = () => conCandado(async () => {
    if (!premium) { toast('El cuaderno para crear un curso es de Premium.', 'info'); return }
    const { data, error } = await createClient().from('luma_cursos_cuaderno').insert({ nombre: 'Mi curso', datos: cuadernoNuevo() }).select('id').single()
    if (error || !data) { toast(mensajeCuaderno(error).texto, 'error'); return }
    try { localStorage.setItem('luma-novedad-cuaderno-curso', 'visto') } catch {}
    toast('Cuaderno creado.')
    router.push(`/altar/curso/${data.id}`)
  })
  const abrirEstrategia = () => { if (!premium) { toast('La estrategia de contenido es de Premium.', 'info'); return } router.push('/altar/estrategia') }
  return { creando, premium, abrirContenido, crearPizarra, crearDocumento, crearArticulo, crearCurso, abrirEstrategia }
}

export function MenuCrear() {
  const c = useCrearAltar()
  const [abierto, setAbierto] = useState(false)
  const caja = useRef<HTMLDivElement | null>(null)
  const boton = useRef<HTMLButtonElement | null>(null)
  const lista = useDentroDePantalla(abierto, caja) // se abre hacia el lado donde hay lugar
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAbierto(false); boton.current?.focus() } }
    document.addEventListener('pointerdown', fuera); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', esc) }
  }, [abierto])
  const elegir = (fn: () => void) => { setAbierto(false); fn() }

  const item = (Ico: LucideIcon, fondo: string, color: string, titulo: string, sub: string, fn: () => void, bloqueado = false) => (
    <button role="menuitem" disabled={c.creando || bloqueado} onClick={() => elegir(fn)}
      style={{ width: '100%', display: 'flex', gap: 12, alignItems: 'center', minHeight: 56, padding: '8px 10px', border: 'none', background: 'none', borderRadius: 14, cursor: bloqueado ? 'default' : 'pointer', textAlign: 'left', color: 'var(--al-texto)', opacity: bloqueado ? .5 : 1 }}>
      <span style={{ width: 40, height: 40, borderRadius: 13, background: fondo, color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Ico size={19}/></span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, font: '900 15px Nunito,sans-serif' }}>{titulo}{bloqueado && <Lock size={12} aria-label="Premium"/>}</span>
        <span style={{ display: 'block', font: '700 12.5px Nunito,sans-serif', color: 'var(--al-texto2)' }}>{sub}</span>
      </span>
    </button>
  )
  return (
    <div ref={caja} style={{ position: 'relative' }}>
      <button ref={boton} className="al-crear" onClick={() => setAbierto(a => !a)} aria-expanded={abierto} aria-haspopup="menu" disabled={c.creando}>
        <Plus size={18}/> {c.creando ? 'Creando…' : 'Crear'} <ChevronDown size={16} style={{ rotate: abierto ? '180deg' : '0deg', transition: 'rotate .15s' }}/>
      </button>
      {abierto && (
        <div ref={lista} className="luma-desplegable al-menu-crear" role="menu" style={{ position: 'absolute', top: 56, zIndex: 30, width: 'min(340px, calc(100vw - 36px))', background: 'var(--al-tarjeta)', border: '1px solid var(--al-borde)', borderRadius: 22, padding: 8, boxShadow: '0 18px 40px rgba(39,52,74,.22)' }}>
          {item(NotebookPen, '#E2EDE4', '#284633', 'Curso', 'Lo planificás de la idea a la ejecución', c.crearCurso, !c.premium)}
          {ESTRATEGIA_LISTA && item(Compass, '#DFE5F2', '#27344A', 'Estrategia', 'Tu camino guiado de contenido, en 7 pasos', c.abrirEstrategia, !c.premium)}
          {item(CalendarDays, 'var(--al-suave)', 'var(--al-acento)', 'Contenido', 'Calendario, banco de ideas y ganchos', c.abrirContenido)}
          {item(LayoutGrid, 'var(--al-suave)', 'var(--al-acento)', 'Pizarra', 'Notas, cartas, links y flechas, como en una mesa', c.crearPizarra)}
          {item(FileText, '#F7ECD3', '#8A6A22', 'Documento', 'Textos largos en hojas A4, con PDF', c.crearDocumento, !c.premium)}
          {item(Newspaper, '#F6D3D1', '#7A3436', 'Artículo', 'Para tu blog, con su propio link', c.crearArticulo, !c.premium)}
          {!c.premium && (
            <div style={{ padding: '8px 10px', margin: '4px 0 2px', borderRadius: 14, background: 'var(--al-suave)', font: '700 12.5px Nunito,sans-serif' }}>
              Curso, Estrategia, Documento y Artículo son de Premium. <Link href="/suscripcion" style={{ color: 'var(--al-acento)', fontWeight: 900 }}>Ver Premium</Link>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
