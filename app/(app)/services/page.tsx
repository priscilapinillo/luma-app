'use client'

import CuponesPanel from '@/components/CuponesPanel'
import RegalosPanel from '@/components/regalo/RegalosPanel'
import { useEffect, useState } from 'react'
import { Plus, Tag, Gift, Briefcase, X, Edit2, Trash2, TrendingUp, BarChart2, DollarSign, Award, Clock, Package, ChevronUp, ChevronDown } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { toast } from '@/components/ToastProvider'
import { ordenarServicios, moverServicio, cambiosDeOrden, ordenNuevo } from '@/lib/ordenServicios'
import CampoPlata from '@/components/CampoPlata'

// ORDEN DE LOS SERVICIOS (Subir / Bajar en cada tarjeta activa). El mismo orden se usa en la página pública y al agendar.
// QUÉ HACE: 1) carga ordenado (lib/ordenServicios); 2) Subir/Bajar cambia el lugar al instante; 3) guarda solo las filas
// que cambiaron; 4) si falla, vuelve al orden anterior y avisa.
// CÓMO SE ROMPE Y CÓMO SE EVITA:
// · Doble toque o spam en Subir/Bajar → mientras guarda, las flechas se deshabilitan (guardandoOrden).
// · Primero no sube, último no baja → flechas deshabilitadas (y la lógica devuelve null igual).
// · Falta correr el SQL (no existe la columna) → no aparecen las flechas; todo sigue como antes (orden de creación).
// · Sin red / sesión vencida / plan vencido → error de la base: se vuelve al orden anterior con un aviso claro.
// · Dos pestañas → la otra ve el orden nuevo al recargar; si las dos guardan, gana la última y el empate no rompe nada.
// · Servicio nuevo → va al final (ordenNuevo). Desactivado → sale de la lista de activos; al reactivarlo queda al final.
// · Nombres larguísimos → la tarjeta ya rompe línea; las flechas tienen 34 px y aria-label con el nombre.
// · Teclado y lector: son <button> reales con aria-label «Subir Tarot a la posición 1».
// ARREGLOS DE PASO: activar/desactivar y eliminar ahora revisan si la base guardó (antes cambiaban la pantalla aunque
// fallara) y no se pueden tocar dos veces; editar/eliminar son botones reales (antes eran div, sin teclado).
type Servicio = {
  id: string; nombre: string; descripcion: string
  duracion_estimada: number; precio_base: number
  color: string; activo: boolean; precio_usd?: number | null
  tipo_servicio: 'vivo' | 'entrega'
  plazo_horas: number
  orden?: number | null; created_at?: string | null
}
type EstadServicio = {
  id: string; nombre: string; color: string
  total_sesiones: number; ingresos_total: number
  precio_base: number
}

const COLORES = [
  '#8B5CF6','#A78BFA','#C084FC','#E879F9',
  '#F472B6','#FB7185','#F97316','#FBBF24',
  '#34D399','#22D3EE','#60A5FA','#818CF8',
]

const FONDOS_CARDS = [
  '#F3F0FF','#EEF0FF','#F0F7FF','#F0FFF8',
  '#FFF8F0','#FFF0F5','#F5F0FF','#EDF9FF',
]

const FONDOS_CARDS_DARK = [
  '#1A1628','#1A1A2E','#0F1728','#0F1A14',
  '#1A1400','#1A0F14','#1A1028','#0F1A1F',
]

export default function ServiciosPage() {
  const [servicios, setServicios] = useState<Servicio[]>([])
  const [estadisticas, setEstadisticas] = useState<EstadServicio[]>([])
  const [totalIngresos, setTotalIngresos] = useState(0)
  const [totalSesiones, setTotalSesiones] = useState(0)
  const [loading, setLoading] = useState(true)
  // si viene desde Página de reservas, mostramos el aviso fijo para volver
  const [desdePagina, setDesdePagina] = useState(false)
  useEffect(() => {
    try { setDesdePagina(new URLSearchParams(window.location.search).get('desde') === 'pagina') } catch {}
    // desde Cursos → "Cupones": baja directo a la sección
    try { if (new URLSearchParams(window.location.search).get('ver') === 'cupones') setTimeout(() => document.getElementById('cupones')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 600) } catch {}
  }, [])
  const [modalOpen, setModalOpen] = useState(false)
  // BOTÓN «NUEVO» (Servicio · Cupón · Gift card). QUÉ HACE: abre un menú chico; cada opción abre SU hoja sin cambiar de pantalla.
  // · Cupón y Gift card viven en sus paneles: se les manda un "pedido" (número que sube) y cada panel abre su hoja.
  // · Doble toque → el menú se cierra al elegir; un pedido repetido abre la misma hoja (no se duplica).
  // · Tocar afuera o Esc → cierra el menú. Teclado: es un botón real con aria-expanded y opciones como botones.
  // · Pantalla chica → el menú ocupa el ancho del botón (que en el celu ya es de ancho completo).
  const [menuNuevo, setMenuNuevo] = useState(false)
  const [pedidoCupon, setPedidoCupon] = useState(0)
  const [pedidoRegalo, setPedidoRegalo] = useState(0)
  useEffect(() => {
    if (!menuNuevo) return
    const cerrar = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as HTMLElement)?.closest?.('.s-nuevo')) setMenuNuevo(false) }
    document.addEventListener('pointerdown', cerrar); document.addEventListener('keydown', cerrar)
    return () => { document.removeEventListener('pointerdown', cerrar); document.removeEventListener('keydown', cerrar) }
  }, [menuNuevo])
  const [editando, setEditando] = useState<Servicio | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [confirmBorrar, setConfirmBorrar] = useState<Servicio | null>(null)
  const [borrando, setBorrando] = useState(false)
  const [cambiandoActivo, setCambiandoActivo] = useState<string | null>(null)
  // ordenOk = la base ya tiene la columna `orden` (SQL-orden-servicios.sql). Si no, no se muestran las flechas.
  const [ordenOk, setOrdenOk] = useState(false)
  const [guardandoOrden, setGuardandoOrden] = useState(false)
  const [isDark, setIsDark] = useState(false)
  const [configAgenda, setConfigAgenda] = useState({ pausa_entre_turnos: null as number | null, max_entregas_activas: null as number | null })
  // máximo de sesiones EN VIVO por día (null = sin límite). maxDiaOk = false si la base todavía no tiene la columna
  const [maxSesionesDia, setMaxSesionesDia] = useState<number | null>(null)
  const [maxDiaOk, setMaxDiaOk] = useState(false)
  const [guardandoConfig, setGuardandoConfig] = useState(false)
  const [msgConfig, setMsgConfig] = useState('')

  const [form, setForm] = useState({
    nombre: '', descripcion: '', duracion_estimada: 60,
    precio_base: 0, color: 'var(--accent)', activo: true,
    tipo_servicio: 'vivo' as 'vivo' | 'entrega',
    plazo_horas: 24,
    precio_usd: null as number | null,
  })

  useEffect(() => {
    cargarDatos()
    setIsDark(document.documentElement.classList.contains('dark'))
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'))
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (modalOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => { document.body.style.overflow = '' }
  }, [modalOpen])

  async function cargarDatos() {
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || !user.email) {
        window.location.href = '/auth/login'
        return
      }
      const [{ data: servs }, { data: sess }, { data: prof }] = await Promise.all([
        supabase.from('services').select('*').eq('user_id', user.id).order('created_at'),
        supabase.from('sessions').select('servicio_nombre,precio,estado_pago').eq('user_id', user.id),
        supabase.from('therapist_profiles').select('pausa_entre_turnos,max_entregas_activas').eq('user_id', user.id).maybeSingle(),
      ])
      if (prof) setConfigAgenda({
        pausa_entre_turnos: prof.pausa_entre_turnos || null,
        max_entregas_activas: prof.max_entregas_activas || null,
      })
      // aparte: si la columna todavía no existe, el resto carga igual y este control no aparece
      try {
        const { data: lim, error: errLim } = await supabase.from('therapist_profiles').select('max_sesiones_dia').eq('user_id', user.id).maybeSingle()
        if (!errLim) { setMaxSesionesDia((lim as any)?.max_sesiones_dia || null); setMaxDiaOk(true) }
      } catch {}
      try {
        const { error: errOrden } = await supabase.from('services').select('orden').eq('user_id', user.id).limit(1)
        setOrdenOk(!errOrden)
      } catch { setOrdenOk(false) }
      if (servs) setServicios(ordenarServicios(servs))
      if (servs && sess) {
        const stats: EstadServicio[] = servs.map(s => {
          const sesionesDelServicio = sess.filter(se => se.servicio_nombre === s.nombre)
          const ingresos = sesionesDelServicio.filter(se => se.estado_pago === 'pagado').reduce((acc, se) => acc + (se.precio || 0), 0)
          return { id: s.id, nombre: s.nombre, color: s.color, total_sesiones: sesionesDelServicio.length, ingresos_total: ingresos, precio_base: s.precio_base }
        }).sort((a, b) => b.total_sesiones - a.total_sesiones)
        setEstadisticas(stats)
        setTotalSesiones(sess.length)
        setTotalIngresos(sess.filter(s => s.estado_pago === 'pagado').reduce((acc, s) => acc + (s.precio || 0), 0))
      }
    } catch (err) {
      console.error('Error cargando:', err)
    } finally {
      setLoading(false)
    }
  }

  function abrirNuevo() {
    setForm({ nombre: '', descripcion: '', duracion_estimada: 60, precio_base: 0, color: 'var(--accent)', activo: true, tipo_servicio: 'vivo', plazo_horas: 24, precio_usd: null })
    setEditando(null)
    setModalOpen(true)
  }

  function abrirEditar(s: Servicio) {
    setForm({
      nombre: s.nombre, descripcion: s.descripcion || '',
      duracion_estimada: s.duracion_estimada || 60,
      precio_base: s.precio_base || 0, color: s.color || 'var(--accent)',
      activo: s.activo,
      tipo_servicio: s.tipo_servicio || 'vivo',
      plazo_horas: s.plazo_horas || 24,
      precio_usd: s.precio_usd || null,
    })
    setEditando(s)
    setModalOpen(true)
  }


  async function guardarConfigAgenda() {
    setGuardandoConfig(true)
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { error: errConfig } = await supabase.from('therapist_profiles').update({
        pausa_entre_turnos: configAgenda.pausa_entre_turnos,
        max_entregas_activas: configAgenda.max_entregas_activas,
      }).eq('user_id', user.id)
      if (errConfig) { console.error(errConfig); toast('No se pudo guardar la configuración. Revisá tu conexión e intentá de nuevo.', 'error'); return }
      // aparte: si fallara, lo de arriba ya quedó guardado
      if (maxDiaOk) {
        const valor = maxSesionesDia && maxSesionesDia >= 1 ? Math.min(Math.floor(maxSesionesDia), 50) : null
        const { error: errMax } = await supabase.from('therapist_profiles').update({ max_sesiones_dia: valor }).eq('user_id', user.id)
        if (errMax) { console.error(errMax); toast('Se guardó la pausa y las entregas, pero no el máximo de sesiones por día. Probá de nuevo.', 'error'); return }
      }
      setMsgConfig('Guardado')
      toast('Configuración de agenda guardada')
      setTimeout(() => setMsgConfig(''), 2000)
    } catch(err) {
      console.error(err)
      toast('No se pudo guardar la configuración. Revisá tu conexión e intentá de nuevo.', 'error')
    } finally {
      setGuardandoConfig(false)
    }
  }


  async function guardar() {
    if (!form.nombre) { toast('El nombre es obligatorio', 'error'); return }
    setGuardando(true)
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setGuardando(false); toast('Tu sesión expiró. Volvé a iniciar sesión.', 'error'); return }
      const datos = {
        nombre: form.nombre, descripcion: form.descripcion,
        duracion_estimada: form.tipo_servicio === 'vivo' ? form.duracion_estimada : null,
        precio_base: form.precio_base, color: form.color, activo: form.activo,
        tipo_servicio: form.tipo_servicio,
        plazo_horas: form.tipo_servicio === 'entrega' ? form.plazo_horas : null,
        precio_usd: form.precio_usd || null,
      }
      if (editando) {
        const { data } = await supabase.from('services').update(datos).eq('id', editando.id).select().single()
        if (!data) { toast('No se pudo guardar. Revisá tu conexión; si tu plan venció, renovalo para seguir.', 'error'); return } // el formulario queda abierto, no se pierde lo escrito
        setServicios(prev => prev.map(s => s.id === data.id ? data : s))
      } else {
        const { data } = await supabase.from('services').insert({ user_id: user.id, ...datos, ...(ordenOk ? { orden: ordenNuevo(servicios) } : {}) }).select().single()
        if (!data) { toast('No se pudo guardar. Revisá tu conexión; si tu plan venció, renovalo para seguir.', 'error'); return }
        setServicios(prev => [...prev, data])
      }
      setModalOpen(false)
      toast(editando ? 'Servicio actualizado' : 'Servicio creado')
      cargarDatos()
    } catch (err) {
      console.error('Error guardando:', err)
      toast('No se pudo guardar. Revisá tu conexión; si tu plan venció, renovalo para seguir.', 'error')
    } finally {
      setGuardando(false)
    }
  }

  

  async function toggleActivo(s: Servicio) {
    if (cambiandoActivo) return
    setCambiandoActivo(s.id)
    try {
      const supabase = createClient()
      const { data, error } = await supabase.from('services').update({ activo: !s.activo }).eq('id', s.id).select('id').maybeSingle()
      if (error || !data) { toast('No se pudo cambiar. Revisá tu conexión; si tu plan venció, renovalo para seguir.', 'error'); return }
      setServicios(prev => prev.map(sv => sv.id === s.id ? { ...sv, activo: !s.activo } : sv))
    } catch {
      toast('No se pudo cambiar. Revisá tu conexión e intentá de nuevo.', 'error')
    } finally { setCambiandoActivo(null) }
  }

  async function borrar(s: Servicio) {
    if (borrando) return
    setBorrando(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.from('services').delete().eq('id', s.id)
      if (error) { toast('No se pudo eliminar. Revisá tu conexión; si tu plan venció, renovalo para seguir.', 'error'); return }
      setServicios(prev => prev.filter(sv => sv.id !== s.id))
      setEstadisticas(prev => prev.filter(sv => sv.id !== s.id))
      setConfirmBorrar(null)
      toast('Servicio eliminado')
    } catch {
      toast('No se pudo eliminar. Revisá tu conexión e intentá de nuevo.', 'error')
    } finally { setBorrando(false) }
  }

  // Subir / Bajar (ver el comentario de arriba): cambia al instante y guarda solo lo que cambió
  async function mover(s: Servicio, dir: -1 | 1) {
    if (guardandoOrden || !ordenOk) return
    const antes = servicios
    const despues = moverServicio(antes, s.id, dir)
    if (!despues) return
    const cambios = cambiosDeOrden(antes, despues)
    setServicios(despues)
    if (!cambios.length) return
    setGuardandoOrden(true)
    try {
      const supabase = createClient()
      const res = await Promise.all(cambios.map(c => supabase.from('services').update({ orden: c.orden }).eq('id', c.id).select('id').maybeSingle()))
      if (res.some(r => r.error || !r.data)) throw new Error('no se guardó')
    } catch {
      setServicios(antes)
      toast('No se pudo guardar el orden. Revisá tu conexión e intentá de nuevo.', 'error')
    } finally { setGuardandoOrden(false) }
  }

  const activos = servicios.filter(s => s.activo)
  const inactivos = servicios.filter(s => !s.activo)
  const maxSesiones = estadisticas.length > 0 ? Math.max(...estadisticas.map(e => e.total_sesiones), 1) : 1
  const servicioTop = estadisticas[0]

  function fondoCard(s: Servicio, idx: number) {
    if (s.color) return s.color + (isDark ? '33' : '22')
    return isDark ? FONDOS_CARDS_DARK[idx % FONDOS_CARDS_DARK.length] : FONDOS_CARDS[idx % FONDOS_CARDS.length]
  }

  function badgeServicio(s: Servicio) {
    if (s.tipo_servicio === 'entrega') {
      return `⏳ Entrega en ${s.plazo_horas}hs`
    }
    return `🔴 En vivo · ${s.duracion_estimada || 60} min`
  }

  if (loading) return (
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',fontSize:'13px',color:'var(--text-muted)',background:'var(--bg)'}}>
      Cargando...
    </div>
  )

  return (
    <>
      <style>{`
        
        *{box-sizing:border-box}
        .sw{height:100vh;overflow-y:auto;font-family:'Inter',sans-serif;background:var(--bg);padding:20px 24px;overflow-x:hidden}
@media(max-width:768px){
  .sw{height:auto;min-height:100vh;padding:14px 12px 80px;overflow-x:hidden}
  .s-header{flex-direction:column;gap:10px;align-items:flex-start}
  .s-new-btn{width:100%;justify-content:center}
  .s-nuevo{width:100%}
  .s-nuevo-menu{left:0;right:0;min-width:0}
  .s-grid{grid-template-columns:1fr;gap:10px}
  .sc-name{font-size:14px}
  .sc-precio{font-size:18px}
  .stats-section{padding:14px}
  .stats-summary{grid-template-columns:1fr;gap:8px}
  .stat-card{padding:10px 12px}
  .stat-num{font-size:16px}
  .ranking-item{flex-wrap:wrap;gap:4px}
  .ranking-name{min-width:unset;width:100%;font-size:12px}
  .ranking-bar-wrap{width:100%;flex:unset}
  .ranking-count{min-width:unset;font-size:11px}
  .ranking-ingresos{min-width:unset;font-size:10px}
}
        .s-header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:24px}
        .s-title{font-size:22px;font-weight:800;color:var(--text-primary);letter-spacing:-0.5px;font-family:'Manrope',sans-serif}
        .s-sub{font-size:12px;color:var(--text-muted);margin-top:3px}
        .s-new-btn{display:flex;align-items:center;gap:6px;padding:10px 16px;background:linear-gradient(135deg,var(--accent),var(--accent-2));color:white;border:none;border-radius:12px;font-size:13px;font-weight:600;cursor:pointer;font-family:inherit;box-shadow:0 4px 12px rgba(var(--accent-rgb),0.3);transition:all 0.15s;white-space:nowrap}
        .s-nuevo{position:relative}
        .s-nuevo-menu{position:absolute;right:0;top:calc(100% + 6px);z-index:60;min-width:230px;background:var(--bg-card);border:0.5px solid var(--border);border-radius:14px;padding:6px;box-shadow:0 16px 40px rgba(var(--shadow-rgb),0.18);display:flex;flex-direction:column;animation:sNuevo .16s ease-out}
        .s-nuevo-menu button{display:flex;align-items:center;gap:11px;width:100%;min-height:48px;padding:8px 10px;border:none;background:none;border-radius:10px;cursor:pointer;font-family:inherit;text-align:left;color:var(--accent)}
        .s-nuevo-menu button:hover,.s-nuevo-menu button:focus-visible{background:var(--accent-light);outline:none}
        .s-nuevo-menu span{display:flex;flex-direction:column}
        .s-nuevo-menu b{font-size:13px;color:var(--text-primary)}
        .s-nuevo-menu small{font-size:11px;color:var(--text-muted);margin-top:1px}
        @keyframes sNuevo{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
        @media(prefers-reduced-motion:reduce){.s-nuevo-menu{animation:none}}
        .s-new-btn:hover{box-shadow:0 6px 18px rgba(var(--accent-rgb),0.4);transform:translateY(-1px)}
        .s-section-label{font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:12px}
        .s-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px;margin-bottom:28px}
        .sc{border-radius:20px;overflow:hidden;border:0.5px solid rgba(var(--accent-rgb),0.15);box-shadow:0 2px 12px var(--shadow);transition:all 0.15s;position:relative}
        .sc:hover{box-shadow:0 8px 24px var(--shadow);transform:translateY(-2px)}
        .sc.inactivo{opacity:0.55}
        .sc-inner{padding:20px}
        .sc-top-row{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:14px}
        .sc-badge{font-size:10px;font-weight:700;padding:4px 10px;border-radius:20px;background:rgba(255,255,255,0.2);color:var(--text-primary);border:0.5px solid rgba(var(--accent-rgb),0.2);backdrop-filter:blur(4px)}
        .sc-badge.entrega{background:rgba(251,191,36,0.15);color:#B45309;border-color:rgba(251,191,36,0.3)}
        html.dark .sc-badge.entrega{color:#FCD34D}
        .sc-actions-top{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end}
        .sc-top-row{gap:8px}
        .sc-btn{width:34px;height:34px;padding:0;font:inherit;border-radius:10px;background:rgba(255,255,255,0.2);border:0.5px solid rgba(var(--accent-rgb),0.15);display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--text-secondary);transition:all 0.15s;backdrop-filter:blur(4px)}
        .sc-btn:hover{background:var(--bg-card);color:var(--accent);border-color:var(--accent)}
        .sc-btn.danger:hover{background:var(--bg-card);color:#EF4444;border-color:#EF4444}
        .sc-btn:disabled{opacity:.35;cursor:default;pointer-events:none}
        .sc-btn:focus-visible,.sc-toggle:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
        .sc-toggle:disabled{opacity:.6;cursor:default}
        .sc-name{font-size:18px;font-weight:800;color:var(--text-primary);letter-spacing:-0.5px;margin-bottom:6px;line-height:1.2;font-family:'Manrope',sans-serif}
        .sc-desc{font-size:12px;color:var(--text-secondary);line-height:1.5;margin-bottom:14px;min-height:18px}
        .sc-tags{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px}
        .sc-tag{font-size:11px;padding:4px 10px;border-radius:20px;background:rgba(255,255,255,0.2);color:var(--text-secondary);border:0.5px solid rgba(var(--accent-rgb),0.2);font-weight:500;backdrop-filter:blur(4px)}
        .sc-footer{display:flex;justify-content:space-between;align-items:center;padding-top:14px;border-top:0.5px solid rgba(var(--accent-rgb),0.1)}
        .sc-precio{font-size:22px;font-weight:800;color:var(--text-primary);letter-spacing:-0.5px;font-family:'Manrope',sans-serif}
        .sc-precio-label{font-size:10px;color:var(--text-muted);margin-top:1px}
        .sc-toggle{padding:6px 14px;border-radius:20px;font-size:11px;font-weight:600;cursor:pointer;border:0.5px solid;font-family:inherit;transition:all 0.15s}
        .sc-toggle.on{background:rgba(220,252,231,0.8);color:#166534;border-color:#BBF7D0}
        .sc-toggle.off{background:rgba(243,244,246,0.5);color:var(--text-muted);border-color:var(--border)}
        html.dark .sc-toggle.on{background:rgba(5,32,21,0.8);color:#6EE7B7;border-color:#065F46}
        .s-empty{text-align:center;padding:40px 20px;color:var(--text-muted);font-size:13px;background:var(--bg-card);border-radius:16px;border:1.5px dashed var(--border);margin-bottom:28px}
        .stats-section{background:var(--bg-card);border-radius:20px;padding:22px 24px;box-shadow:0 4px 20px var(--shadow);border:0.5px solid var(--border-light);margin-bottom:24px}
        .stats-title{font-size:16px;font-weight:800;color:var(--text-primary);letter-spacing:-0.3px;margin-bottom:4px;display:flex;align-items:center;gap:8px;font-family:'Manrope',sans-serif}
        .stats-sub{font-size:12px;color:var(--text-muted);margin-bottom:20px}
        .stats-summary{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:24px}
        .stats-summary .stat-card{min-width:0;width:100%}
  .stat-card .stat-num{font-size:14px;letter-spacing:-0.3px}
        .stat-card{border-radius:14px;padding:14px 16px;display:flex;align-items:center;gap:12px}
        .stat-card.purple{background:var(--accent-light);border:0.5px solid var(--border)}
        .stat-card.green{background:#DCFCE7;border:0.5px solid #BBF7D0}
        .stat-card.yellow{background:#FEF9C3;border:0.5px solid #FDE68A}
        html.dark .stat-card.green{background:#052015;border-color:#065F46}
        html.dark .stat-card.yellow{background:#1A1200;border-color:#3D2E00}
        .stat-icon{width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
        .stat-icon.purple{background:rgba(var(--accent-rgb),0.15);color:var(--accent-strong)}
        .stat-icon.green{background:rgba(16,185,129,0.15);color:#059669}
        .stat-icon.yellow{background:rgba(245,158,11,0.15);color:#D97706}
        .stat-num{font-size:22px;font-weight:800;color:var(--text-primary);letter-spacing:-0.5px;line-height:1;font-family:'Manrope',sans-serif}
        .stat-lbl{font-size:11px;color:var(--text-secondary);margin-top:3px}
        .ranking-label{font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:12px}
        .ranking-list{display:flex;flex-direction:column;gap:10px}
        .ranking-item{display:flex;align-items:center;gap:12px}
        .ranking-pos{width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;flex-shrink:0}
        .ranking-pos.top{background:linear-gradient(135deg,var(--accent),var(--accent-2));color:white}
        .ranking-pos.rest{background:var(--accent-light);color:var(--text-secondary)}
        .ranking-name{font-size:13px;font-weight:600;color:var(--text-primary);min-width:140px}
        .ranking-bar-wrap{flex:1;height:8px;background:var(--accent-light);border-radius:20px;overflow:hidden}
        .ranking-bar{height:100%;border-radius:20px;transition:width 0.6s ease}
        .ranking-count{font-size:12px;font-weight:600;color:var(--text-primary);min-width:50px;text-align:right}
        .ranking-ingresos{font-size:11px;color:var(--text-muted);min-width:70px;text-align:right}
        .mo-overlay{position:fixed;inset:0;background:rgba(var(--ink-rgb),0.5);display:flex;align-items:center;justify-content:center;z-index:100;backdrop-filter:blur(4px)}
        .mo-box{background:var(--bg-card);border-radius:20px;padding:24px;width:460px;max-height:80vh;overflow-y:auto;box-shadow:0 32px 80px rgba(var(--shadow-rgb),0.25)}
        .mo-hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px}
        .mo-title{font-size:15px;font-weight:700;color:var(--text-primary);font-family:'Manrope',sans-serif}
        .mo-close{width:28px;height:28px;border-radius:8px;border:0.5px solid var(--border);background:var(--bg-card);cursor:pointer;display:flex;align-items:center;justify-content:center;color:var(--text-muted)}
        .field{display:flex;flex-direction:column;gap:5px;margin-bottom:14px}
        .field label{font-size:12px;font-weight:600;color:var(--text-primary)}
        .field input,.field textarea,.field select{padding:9px 11px;border-radius:10px;border:0.5px solid var(--border);font-size:13px;font-family:inherit;color:var(--text-primary);background:var(--bg-input);outline:none;width:100%}
        .field input:focus,.field textarea:focus,.field select:focus{border-color:var(--accent)}
        .field textarea{min-height:70px;resize:none}
        .field-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .color-grid{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px}
        .color-dot{width:28px;height:28px;border-radius:50%;cursor:pointer;transition:all 0.15s;border:2.5px solid transparent}
        .color-dot.sel{border-color:var(--text-primary);transform:scale(1.15)}
        .save-btn{width:100%;padding:11px;background:linear-gradient(135deg,var(--accent),var(--accent-2));color:white;border:none;border-radius:11px;font-size:14px;font-weight:600;cursor:pointer;font-family:inherit;box-shadow:0 4px 14px rgba(var(--accent-rgb),0.35);transition:all 0.15s;margin-top:4px}
        .save-btn:hover{box-shadow:0 6px 20px rgba(var(--accent-rgb),0.45);transform:translateY(-1px)}
        .save-btn:disabled{opacity:0.6;cursor:not-allowed;transform:none}
        .activo-row{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:var(--bg-input);border-radius:10px;border:0.5px solid var(--border-light);margin-bottom:14px}
        .activo-label{font-size:13px;font-weight:500;color:var(--text-primary)}
        .activo-sub{font-size:11px;color:var(--text-muted);margin-top:1px}
        .activo-switch{position:relative;width:40px;height:22px;cursor:pointer}
        .activo-switch input{opacity:0;width:0;height:0}
        .activo-slider{position:absolute;inset:0;background:var(--border);border-radius:22px;transition:all 0.2s}
        .activo-slider:before{content:'';position:absolute;width:16px;height:16px;left:3px;top:3px;background:white;border-radius:50%;transition:all 0.2s;box-shadow:0 1px 3px rgba(0,0,0,0.1)}
        .activo-switch input:checked + .activo-slider{background:var(--accent)}
        .activo-switch input:checked + .activo-slider:before{transform:translateX(18px)}
        .tipo-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:4px}
        .tipo-btn{padding:14px;border-radius:12px;border:0.5px solid var(--border);background:var(--bg-input);cursor:pointer;text-align:center;transition:all 0.15s;font-family:inherit}
        .tipo-btn.sel{border-color:var(--accent);background:var(--accent-light)}
        .tipo-btn-icon{font-size:24px;margin-bottom:6px}
        .tipo-btn-name{font-size:12px;font-weight:700;color:var(--text-primary)}
        .tipo-btn.sel .tipo-btn-name{color:var(--accent)}
        .tipo-btn-desc{font-size:10px;color:var(--text-muted);margin-top:2px;line-height:1.4}
        .plazo-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:4px}
        .plazo-btn{padding:10px 6px;border-radius:10px;border:0.5px solid var(--border);background:var(--bg-input);cursor:pointer;text-align:center;font-size:12px;font-weight:600;color:var(--text-secondary);transition:all 0.15s;font-family:inherit}
        .plazo-btn.sel{border-color:var(--accent);background:var(--accent-light);color:var(--accent)}
      `}</style>

      {desdePagina && (
        <a href="/settings?bloque=horarios" style={{position:'fixed',left:'50%',transform:'translateX(-50%)',bottom:'calc(90px + env(safe-area-inset-bottom))',zIndex:300,borderRadius:'50px',whiteSpace:'nowrap',display:'flex',alignItems:'center',justifyContent:'center',gap:'6px',padding:'12px 20px',background:'linear-gradient(135deg,var(--accent),var(--accent-2))',color:'white',fontSize:'13px',fontWeight:700,textDecoration:'none',fontFamily:'inherit',boxShadow:'0 8px 24px rgba(var(--accent-rgb),0.45)'}}>
          ← Volver a Página de reservas
        </a>
      )}
      <div className="sw">
        <div className="s-header">
          <div>
            <div className="s-title">Servicios</div>
            <div className="s-sub">{servicios.length} servicios · {activos.length} activos</div>
          </div>
          <div className="s-nuevo">
            <button className="s-new-btn" onClick={() => setMenuNuevo(v => !v)} aria-expanded={menuNuevo} aria-haspopup="menu">
              <Plus size={14}/> Nuevo <ChevronDown size={14} style={{ transition: 'transform .2s', transform: menuNuevo ? 'rotate(180deg)' : 'none' }}/>
            </button>
            {menuNuevo && (
              <div className="s-nuevo-menu" role="menu">
                <button role="menuitem" onClick={() => { setMenuNuevo(false); abrirNuevo() }}><Briefcase size={15}/><span><b>Servicio</b><small>Una sesión o una entrega</small></span></button>
                <button role="menuitem" onClick={() => { setMenuNuevo(false); setPedidoCupon(n => n + 1) }}><Tag size={15}/><span><b>Cupón</b><small>Un descuento con código</small></span></button>
                <button role="menuitem" onClick={() => { setMenuNuevo(false); setPedidoRegalo(n => n + 1) }}><Gift size={15}/><span><b>Gift card</b><small>Un regalo con tu diseño</small></span></button>
              </div>
            )}
          </div>
        </div>




      {/* CONFIGURACIÓN DE AGENDA */}
<div className="cfg-agenda">
  <style>{`
    .cfg-agenda{background:var(--bg-card);border-radius:16px;padding:20px 20px 16px;border:0.5px solid var(--border-light);margin-bottom:20px}
    .cfg-tit{font-size:15px;font-weight:800;color:var(--text-primary)}
    .cfg-sub{font-size:12px;color:var(--text-muted);line-height:1.5;margin-top:4px}
    .cfg-item{padding:16px 0;border-top:0.5px solid var(--border-light)}
    .cfg-item:first-of-type{margin-top:14px}
    .cfg-fila{display:flex;justify-content:space-between;align-items:baseline;gap:12px}
    .cfg-nombre{font-size:13.5px;font-weight:700;color:var(--text-primary)}
    .cfg-valor{font-size:13px;font-weight:700;color:var(--accent);white-space:nowrap}
    .cfg-desc{font-size:12px;color:var(--text-muted);line-height:1.5;margin:6px 0 10px}
    .cfg-rango{width:100%;accent-color:var(--accent)}
    .cfg-extremos{display:flex;justify-content:space-between;font-size:10.5px;color:var(--text-muted);margin-top:2px}
  `}</style>
  <div className="cfg-tit">Configuración de agenda</div>
  <div className="cfg-sub">Personalizá cómo se organizan tus turnos y servicios de entrega pendientes.</div>

  <div className="cfg-item">
    <div className="cfg-fila">
      <div className="cfg-nombre">Pausa entre turnos</div>
      <div className="cfg-valor">{configAgenda.pausa_entre_turnos ? `${configAgenda.pausa_entre_turnos} min` : 'Sin pausa'}</div>
    </div>
    <div className="cfg-desc">Agregá un tiempo libre entre sesiones en vivo para descansar, prepararte o evitar que los turnos queden demasiado juntos.</div>
    <input type="range" min="0" max="30" step="5" className="cfg-rango" aria-label="Pausa entre turnos"
      value={configAgenda.pausa_entre_turnos || 0}
      onChange={e => setConfigAgenda({...configAgenda, pausa_entre_turnos: Number(e.target.value) || null})}/>
    <div className="cfg-extremos"><span>Sin pausa</span><span>30 min</span></div>
  </div>

  {maxDiaOk && (
    <div className="cfg-item">
      <div className="cfg-fila">
        <div className="cfg-nombre">Sesiones en vivo por día</div>
        <div className="cfg-valor">{maxSesionesDia ? `${maxSesionesDia} por día` : 'Sin límite'}</div>
      </div>
      <div className="cfg-desc">Definí cuántas sesiones en vivo aceptás por día para organizar tu disponibilidad y evitar sobrecargarte de turnos.</div>
      <input type="range" min="0" max="24" step="1" className="cfg-rango" aria-label="Sesiones en vivo por día"
        value={maxSesionesDia || 0}
        onChange={e => setMaxSesionesDia(Number(e.target.value) || null)}/>
      <div className="cfg-extremos"><span>Sin límite</span><span>24 por día</span></div>
    </div>
  )}

  <div className="cfg-item">
    <div className="cfg-fila">
      <div className="cfg-nombre">Entregas pendientes</div>
      <div className="cfg-valor">{configAgenda.max_entregas_activas ? `${configAgenda.max_entregas_activas} pendientes` : 'Sin límite'}</div>
    </div>
    <div className="cfg-desc">Establecé cuántos servicios de entrega podés tener pendientes al mismo tiempo, para aceptar nuevas solicitudes sin acumular más trabajo del que podés gestionar.</div>
    <input type="range" min="0" max="30" step="1" className="cfg-rango" aria-label="Entregas pendientes"
      value={configAgenda.max_entregas_activas || 0}
      onChange={e => setConfigAgenda({...configAgenda, max_entregas_activas: Number(e.target.value) || null})}/>
    <div className="cfg-extremos"><span>Sin límite</span><span>30 pendientes</span></div>
  </div>

  <button onClick={guardarConfigAgenda} disabled={guardandoConfig}
    style={{marginTop:'6px',width:'100%',padding:'12px 16px',background:'var(--accent)',color:'white',border:'none',borderRadius:'12px',fontSize:'13px',fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>
    {guardandoConfig ? 'Guardando...' : 'Guardar configuración'}
  </button>
</div>  

        <CuponesPanel pedido={pedidoCupon}/>
        <RegalosPanel pedido={pedidoRegalo}/>

        {activos.length > 0 && (<>
          <div className="s-section-label">Activos{ordenOk && activos.length > 1 ? <span style={{textTransform:"none",letterSpacing:0,fontWeight:500,marginLeft:6}}>· en este orden aparecen en tu página. Usá las flechas para cambiarlo.</span> : null}</div>
          <div className="s-grid">
            {activos.map((s, idx) => (
              <div key={s.id} className="sc" style={{background: fondoCard(s, idx)}}>
                <div className="sc-inner">
                  <div className="sc-top-row">
                    <span className={`sc-badge${s.tipo_servicio==='entrega'?' entrega':''}`}>
                      {badgeServicio(s)}
                    </span>
                    <div className="sc-actions-top">
                      {ordenOk && activos.length > 1 && (<>
                        <button type="button" className="sc-btn" disabled={idx === 0 || guardandoOrden} onClick={() => mover(s, -1)}
                          aria-label={`Subir ${s.nombre} (está en el lugar ${idx + 1} de ${activos.length})`} title="Subir"><ChevronUp size={15}/></button>
                        <button type="button" className="sc-btn" disabled={idx === activos.length - 1 || guardandoOrden} onClick={() => mover(s, 1)}
                          aria-label={`Bajar ${s.nombre} (está en el lugar ${idx + 1} de ${activos.length})`} title="Bajar"><ChevronDown size={15}/></button>
                      </>)}
                      <button type="button" className="sc-btn" onClick={() => abrirEditar(s)} aria-label={`Editar ${s.nombre}`} title="Editar"><Edit2 size={13}/></button>
                      <button type="button" className="sc-btn danger" onClick={() => setConfirmBorrar(s)} aria-label={`Eliminar ${s.nombre}`} title="Eliminar"><Trash2 size={13}/></button>
                    </div>
                  </div>
                  <div className="sc-name">{s.nombre}</div>
                  <div className="sc-desc">{s.descripcion || 'Sin descripción'}</div>
                  <div className="sc-tags">
                    <span className="sc-tag" style={{color: s.color, borderColor: s.color+'44'}}>● Activo</span>
                    {s.tipo_servicio === 'entrega' ? (
                      <span className="sc-tag">📦 Con plazo de entrega</span>
                    ) : (
                      <span className="sc-tag">⏱ {s.duracion_estimada || 60} min</span>
                    )}
                  </div>
                  <div className="sc-footer">
                    <div>
                      <div className="sc-precio">${(s.precio_base || 0).toLocaleString()}</div>
                      <div className="sc-precio-label">ARS</div>
                      {s.precio_usd && (
                        <div style={{fontSize:'11px',color:'var(--text-muted)',marginTop:'2px',fontWeight:600}}>USD {s.precio_usd}</div>
                      )}
                    </div>
                    <button className="sc-toggle on" disabled={cambiandoActivo === s.id} onClick={() => toggleActivo(s)}>Activo</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>)}

        {inactivos.length > 0 && (<>
          <div className="s-section-label">Inactivos</div>
          <div className="s-grid">
            {inactivos.map((s, idx) => (
              <div key={s.id} className="sc inactivo" style={{background: fondoCard(s, idx)}}>
                <div className="sc-inner">
                  <div className="sc-top-row">
                    <span className="sc-badge">{badgeServicio(s)}</span>
                    <div className="sc-actions-top">
                      <button type="button" className="sc-btn" onClick={() => abrirEditar(s)} aria-label={`Editar ${s.nombre}`} title="Editar"><Edit2 size={13}/></button>
                      <button type="button" className="sc-btn danger" onClick={() => setConfirmBorrar(s)} aria-label={`Eliminar ${s.nombre}`} title="Eliminar"><Trash2 size={13}/></button>
                    </div>
                  </div>
                  <div className="sc-name">{s.nombre}</div>
                  <div className="sc-desc">{s.descripcion || 'Sin descripción'}</div>
                  <div className="sc-tags">
                    <span className="sc-tag">Inactivo</span>
                    <span className="sc-tag">{s.tipo_servicio === 'entrega' ? `📦 ${s.plazo_horas}hs` : `${s.duracion_estimada || 60} min`}</span>
                  </div>
                  <div className="sc-footer">
                    <div>
                    <div className="sc-precio">${(s.precio_base || 0).toLocaleString()}</div>
                      <div className="sc-precio-label">precio base</div>
                      {s.precio_usd && (
                        <div style={{fontSize:'10px',color:'var(--text-muted)',marginTop:'2px'}}>USD {s.precio_usd}</div>
                      )}
                    </div>
                    <button className="sc-toggle off" disabled={cambiandoActivo === s.id} onClick={() => toggleActivo(s)}>Inactivo</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>)}

        {servicios.length === 0 && (
          <div className="s-empty">
            <div style={{fontSize:'32px',marginBottom:'12px'}}>✦</div>
            <div style={{fontWeight:'600',color:'var(--text-secondary)',marginBottom:'6px'}}>Todavía no tenés servicios</div>
            <div>Creá tu primer servicio para poder agendarlo en los turnos</div>
          </div>
        )}

        {estadisticas.length > 0 && (
          <div className="stats-section">
            <div className="stats-title"><BarChart2 size={16} color="var(--accent)"/>Estadísticas de servicios</div>
            <div className="stats-sub">Basado en todas las sesiones registradas hasta hoy</div>
            <div className="stats-summary" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:'15px',marginBottom:'20px'}}>
              <div className="stat-card purple">
                <div className="stat-icon purple"><TrendingUp size={16}/></div>
                <div><div className="stat-num">{totalSesiones}</div><div className="stat-lbl">Sesiones totales</div></div>
              </div>
              <div className="stat-card green">
                <div className="stat-icon green"><DollarSign size={16}/></div>
                <div><div className="stat-num">${totalIngresos.toLocaleString()}</div><div className="stat-lbl">Ingresos cobrados</div></div>
              </div>
              <div className="stat-card yellow">
                <div className="stat-icon yellow"><Award size={16}/></div>
                <div><div className="stat-num">{servicioTop?.nombre?.split(' ')[0] || '—'}</div><div className="stat-lbl">Servicio más pedido</div></div>
              </div>
            </div>
            <div className="ranking-label">Ranking por sesiones</div>
            <div className="ranking-list">
              {estadisticas.map((e, i) => (
                <div key={e.id} className="ranking-item">
                  <div className={`ranking-pos ${i === 0 ? 'top' : 'rest'}`}>{i+1}</div>
                  <div className="ranking-name">{e.nombre}</div>
                  <div className="ranking-bar-wrap">
                    <div className="ranking-bar" style={{width:`${(e.total_sesiones/maxSesiones)*100}%`,background:e.color||'var(--accent)',opacity:0.7}}/>
                  </div>
                  <div className="ranking-count">{e.total_sesiones} ses.</div>
                  <div className="ranking-ingresos">${e.ingresos_total.toLocaleString()}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="mo-overlay" onClick={() => setModalOpen(false)}>
          <div className="mo-box" onClick={e => e.stopPropagation()}>
            <div className="mo-hdr">
              <span className="mo-title">{editando ? 'Editar servicio' : 'Nuevo servicio'}</span>
              <button className="mo-close" onClick={() => setModalOpen(false)}><X size={12}/></button>
            </div>

            <div className="field">
              <label>Nombre del servicio</label>
              <input placeholder="Ej: Lectura de Tarot" value={form.nombre}
                onChange={e => setForm({...form, nombre: e.target.value})}/>
            </div>

            <div className="field">
              <label>Tipo de servicio</label>
              <div className="tipo-grid">
                <button className={`tipo-btn${form.tipo_servicio==='vivo'?' sel':''}`}
                  onClick={() => setForm({...form, tipo_servicio: 'vivo'})}>
                  <div className="tipo-btn-icon">🔴</div>
                  <div className="tipo-btn-name">En vivo</div>
                  <div className="tipo-btn-desc">Sesión con fecha y hora específica</div>
                </button>
                <button className={`tipo-btn${form.tipo_servicio==='entrega'?' sel':''}`}
                  onClick={() => setForm({...form, tipo_servicio: 'entrega'})}>
                  <div className="tipo-btn-icon">📦</div>
                  <div className="tipo-btn-name">Con entrega</div>
                  <div className="tipo-btn-desc">Tarot escrito, carta astral, etc.</div>
                </button>
              </div>
            </div>

            {form.tipo_servicio === 'vivo' ? (
              <div className="field-row">
                <div className="field">
                  <label>Duración (minutos)</label>
                  <input type="number" min="15" step="15" value={form.duracion_estimada}
                    onChange={e => setForm({...form, duracion_estimada: Number(e.target.value)})}/>
                </div>
                <div className="field">
                  <label htmlFor="precio-ars-vivo">Precio en ARS</label>
                  <CampoPlata id="precio-ars-vivo" placeholder="Ej: 25.000" valor={form.precio_base}
                    onCambio={n => setForm({...form, precio_base: n ?? 0})}/>
                </div>
                <div className="field">
                  <label htmlFor="precio-usd-vivo">Precio en USD (opcional)</label>
                  <CampoPlata id="precio-usd-vivo" placeholder="Ej: 20" valor={form.precio_usd}
                    onCambio={n => setForm({...form, precio_usd: n})}/>
                  <div style={{fontSize:'10px',color:'var(--text-muted)',marginTop:'4px'}}>Si lo completás, aparece en tu página pública como referencia para pago en dólares.</div>
                </div>
              </div>
            ) : (
              <>
                <div className="field">
                  <label>Plazo de entrega</label>
                  <div className="plazo-grid">
                    {[24, 48, 72, 96].map(h => (
                      <button key={h} className={`plazo-btn${form.plazo_horas===h?' sel':''}`}
                        onClick={() => setForm({...form, plazo_horas: h})}>
                        {h}hs
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                <label htmlFor="precio-ars-entrega">Precio en ARS</label>
                <CampoPlata id="precio-ars-entrega" placeholder="Ej: 25.000" valor={form.precio_base}
                    onCambio={n => setForm({...form, precio_base: n ?? 0})}/>
                </div>
                <div className="field">
                  <label htmlFor="precio-usd-entrega">Precio en USD (opcional)</label>
                  <CampoPlata id="precio-usd-entrega" placeholder="Ej: 20" valor={form.precio_usd}
                    onCambio={n => setForm({...form, precio_usd: n})}/>
                  <div style={{fontSize:'10px',color:'var(--text-muted)',marginTop:'4px'}}>Si lo completás, aparece en tu página pública como referencia para pago en dólares.</div>
                </div>
              </>
            )}

            <div className="field">
              <label>Descripción</label>
              <textarea placeholder="Descripción breve del servicio..."
                value={form.descripcion} onChange={e => setForm({...form, descripcion: e.target.value})}/>
            </div>

            <div className="field">
              <label>Color</label>
              <div className="color-grid">
                {COLORES.map(c => (
                  <div key={c} className={`color-dot${form.color===c?' sel':''}`}
                    style={{background:c}} onClick={() => setForm({...form, color: c})}/>
                ))}
              </div>
            </div>

            <div className="activo-row">
              <div>
                <div className="activo-label">Servicio activo</div>
                <div className="activo-sub">Los servicios activos aparecen al agendar turnos</div>
              </div>
              <label className="activo-switch">
                <input type="checkbox" checked={form.activo}
                  onChange={e => setForm({...form, activo: e.target.checked})}/>
                <span className="activo-slider"/>
              </label>
            </div>

            <button className="save-btn" onClick={guardar} disabled={guardando}>
              {guardando ? 'Guardando...' : editando ? 'Guardar cambios' : 'Crear servicio'}
            </button>
          </div>
        </div>
      )}

      {confirmBorrar && (
        <div className="mo-overlay" onClick={() => setConfirmBorrar(null)}>
          <div className="mo-box" style={{width:'340px'}} onClick={e => e.stopPropagation()}>
            <div className="mo-hdr">
              <span className="mo-title">¿Eliminar servicio?</span>
              <button className="mo-close" onClick={() => setConfirmBorrar(null)}><X size={12}/></button>
            </div>
            <p style={{fontSize:'13px',color:'var(--text-secondary)',marginBottom:'20px',lineHeight:'1.6'}}>
              Se eliminará <strong>{confirmBorrar.nombre}</strong> permanentemente.
            </p>
            <div style={{display:'flex',gap:'8px'}}>
              <button onClick={() => setConfirmBorrar(null)}
                style={{flex:1,padding:'11px',borderRadius:'10px',border:'0.5px solid var(--border)',background:'var(--bg-card)',fontSize:'13px',cursor:'pointer',fontFamily:'inherit',color:'var(--text-secondary)'}}>
                Cancelar
              </button>
              <button onClick={() => borrar(confirmBorrar)} disabled={borrando}
                style={{flex:1,padding:'11px',borderRadius:'10px',border:'none',background:'#EF4444',color:'white',fontSize:'13px',fontWeight:'600',cursor:'pointer',fontFamily:'inherit'}}>
                {borrando ? "Eliminando..." : "Eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}