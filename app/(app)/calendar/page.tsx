'use client'

import React, { useEffect, useState, useMemo, useRef } from 'react'
import { ChevronLeft, ChevronRight, X, Move, Lock, XCircle, Settings, Info } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import {
  horaAMin,
  localDateTimeToStorageIso,
  utcTimestampToLocalDate,
  utcTimestampToLocalTime,
} from '@/lib/datetime'
import { toast } from '@/components/ToastProvider'

const HORAS = Array.from({length: 17}, (_, i) => i + 7)
const ALTO = 76 // alto de cada hora en la grilla de semana (px); tiene que coincidir con --alto del CSS
const DIAS_SEMANA = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb']
const DIAS_COMPLETO = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado']
const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

type Turno = {
  id: string; patient_id: string; paciente_nombre: string
  fecha: string; hora: string; duracion: number
  servicio_nombre: string; precio: number
  estado_pago: string; estado_sesion: string
  color?: string
}
type Bloqueo = {
  id: string; titulo: string
  fecha_inicio: string; fecha_fin: string
  hora_inicio_solo: string; hora_fin_solo: string
  tipo: string; color: string
}
type Disponibilidad = {
  id?: string; dia_semana: number
  hora_inicio: string; hora_fin: string; activo: boolean; esNueva?: boolean
}
type Vista = 'semana' | 'mes'

const DISPONIBILIDAD_DEFAULT: Disponibilidad[] = [
  { dia_semana: 1, hora_inicio: '09:00', hora_fin: '18:00', activo: true },
  { dia_semana: 2, hora_inicio: '09:00', hora_fin: '18:00', activo: true },
  { dia_semana: 3, hora_inicio: '09:00', hora_fin: '18:00', activo: true },
  { dia_semana: 4, hora_inicio: '09:00', hora_fin: '18:00', activo: true },
  { dia_semana: 5, hora_inicio: '09:00', hora_fin: '18:00', activo: true },
  { dia_semana: 6, hora_inicio: '09:00', hora_fin: '13:00', activo: false },
  { dia_semana: 0, hora_inicio: '09:00', hora_fin: '13:00', activo: false },
]

const COLORES_TIPO: Record<string, { bg: string; border: string; text: string }> = {
  bloqueo:    { bg: '#F1F5F9', border: '#CBD5E1', text: '#475569' },
  descanso:   { bg: '#FEF9C3', border: '#FDE68A', text: '#92400E' },
  vacaciones: { bg: '#DCFCE7', border: '#86EFAC', text: '#166534' },
  personal:   { bg: '#FCE7F3', border: '#F9A8D4', text: '#9D174D' },
}

const COLORES_SERVICIO: Record<string, { bg: string; text: string }> = {
  'Lectura general':    { bg: '#EDE8FF', text: '#4C1D95' },
  'Lectura vincular':   { bg: '#FEF3C7', text: '#92400E' },
  'Armonización':       { bg: '#DCFCE7', text: '#065F46' },
  'Limpieza energética':{ bg: '#DBEAFE', text: '#1E40AF' },
  'Sesión una hora':    { bg: '#FCE7F3', text: '#9D174D' },
}

function formatDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
export default function AgendaPage() {
  const hoy = new Date()
  const [vista, setVista] = useState<Vista>('semana')
  const [fechaBase, setFechaBase] = useState(new Date())
  const [turnos, setTurnos] = useState<Turno[]>([])
  const [bloqueos, setBloqueos] = useState<Bloqueo[]>([])
  const [disponibilidad, setDisponibilidad] = useState<Disponibilidad[]>(DISPONIBILIDAD_DEFAULT)
  const [loading, setLoading] = useState(true)
  // si viene desde Página de reservas, mostramos el aviso fijo para volver
  const [desdePagina, setDesdePagina] = useState(false)
  useEffect(() => {
    try { setDesdePagina(new URLSearchParams(window.location.search).get('desde') === 'pagina') } catch {}
  }, [])
  // los avisos usan el toast común de toda la app (antes tenía uno propio, verde)
  const [turnoSeleccionado, setTurnoSeleccionado] = useState<Turno | null>(null)
  const [vistaTab, setVistaTab] = useState<'calendario'|'carga'|'cancelados'>('calendario')
  const [modalBloqueo, setModalBloqueo] = useState(false)
  const [modalDisponibilidad, setModalDisponibilidad] = useState(false)
  const [guardandoBloqueo, setGuardandoBloqueo] = useState(false)
  const [guardandoDisp, setGuardandoDisp] = useState(false)
  const [dispLocal, setDispLocal] = useState<Disponibilidad[]>(DISPONIBILIDAD_DEFAULT)
  const [arrastrando, setArrastrando] = useState<string | null>(null)

  const [formBloqueo, setFormBloqueo] = useState({
    titulo: '', fecha_inicio: '', hora_inicio: '09:00',
    fecha_fin: '', hora_fin: '10:00', tipo: 'bloqueo',
  })

  useEffect(() => { cargarDatos() }, [])


  async function cargarDatos() {
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || !user.email) {
        window.location.href = '/auth/login'
        return
      }

      const [{ data: sess }, { data: pacs }, { data: blocks }, { data: avail }] = await Promise.all([
        supabase.from('sessions').select('*, services(color)').eq('user_id', user.id),
        supabase.from('patients').select('id,nombre,apellido').eq('user_id', user.id),
        supabase.from('calendar_blocks').select('*').eq('user_id', user.id),
        supabase.from('availability').select('*').eq('user_id', user.id),
      ])

      if (pacs && sess) {
        const map: Record<string, string> = {}
        pacs.forEach(p => { map[p.id] = `${p.nombre} ${p.apellido}`.trim() })
        setTurnos(sess.map(s => ({
          id: s.id, patient_id: s.patient_id, color: s.color || 'var(--accent)',
          paciente_nombre: map[s.patient_id] || 'Paciente',
          fecha: s.fecha?.split('T')[0] || '',
          hora: s.hora || '09:00',
          duracion: s.duracion || 60,
          servicio_nombre: s.servicio_nombre || '',
          precio: s.precio || 0,
          estado_pago: s.estado_pago || 'pendiente',
          estado_sesion: s.estado_sesion || 'confirmada',
        })))
      }

      if (blocks) {
        setBloqueos(blocks.map(b => ({
          ...b,
          fecha_inicio: utcTimestampToLocalDate(b.fecha_inicio),
          fecha_fin: utcTimestampToLocalDate(b.fecha_fin),
          hora_inicio_solo: utcTimestampToLocalTime(b.fecha_inicio),
          hora_fin_solo: utcTimestampToLocalTime(b.fecha_fin),
        })))
      }

      if (avail && avail.length > 0) {
        // Verificar que todos los días tengan al menos una franja
        const diasConFranja = new Set(avail.map((a: any) => a.dia_semana))
        const franjasDefault = DISPONIBILIDAD_DEFAULT.filter(def => !diasConFranja.has(def.dia_semana))
        const dispCompleta = [...avail, ...franjasDefault]
        setDisponibilidad(dispCompleta)
        setDispLocal(dispCompleta)
      } else {
        setDispLocal(DISPONIBILIDAD_DEFAULT)
      }
      try {
        const params = new URLSearchParams(window.location.search)
        if (params.get('abrir') === 'disponibilidad') setModalDisponibilidad(true)
      } catch {}
    } catch (err) {
      console.error('Error en agenda:', err)
    } finally {
      setLoading(false)
    }
  }

  const diasSemana = useMemo(() => {
    const inicio = new Date(fechaBase)
    const dia = inicio.getDay()
    const diff = dia === 0 ? -6 : 1 - dia
    inicio.setDate(inicio.getDate() + diff)
    return Array.from({length: 7}, (_, i) => {
      const d = new Date(inicio)
      d.setDate(inicio.getDate() + i)
      return d
    })
  }, [fechaBase])

  const diasMes = useMemo(() => {
    const año = fechaBase.getFullYear()
    const mes = fechaBase.getMonth()
    const primerDia = new Date(año, mes, 1)
    const ultimoDia = new Date(año, mes + 1, 0)
    const offset = primerDia.getDay() === 0 ? 6 : primerDia.getDay() - 1
    const dias: (Date | null)[] = []
    for (let i = 0; i < offset; i++) dias.push(null)
    for (let i = 1; i <= ultimoDia.getDate(); i++) dias.push(new Date(año, mes, i))
    return dias
  }, [fechaBase])

  function navAnterior() {
    const d = new Date(fechaBase)
    if (vista === 'semana') d.setDate(d.getDate() - 7)
    else d.setMonth(d.getMonth() - 1)
    setFechaBase(d)
  }
  function navSiguiente() {
    const d = new Date(fechaBase)
    if (vista === 'semana') d.setDate(d.getDate() + 7)
    else d.setMonth(d.getMonth() + 1)
    setFechaBase(d)
  }

  function turnosDelDia(fecha: Date) {
    const f = formatDate(fecha)
    return turnos.filter(t => t.fecha === f && t.estado_sesion !== 'cancelada')
  }

  function turnosEnHora(fecha: Date, hora: number) {
    return turnosDelDia(fecha).filter(t => {
      const hTurno = parseInt(t.hora.split(':')[0])
      return hTurno === hora
    })
  }

  function bloqueosEnCelda(fecha: Date, hora: number): Bloqueo[] {
    const f = formatDate(fecha)
    const horaMin = hora * 60
    return bloqueos.filter(b => {
      const fechaIni = b.fecha_inicio.split('T')[0]
      const fechaFin = b.fecha_fin.split('T')[0]
      if (f < fechaIni || f > fechaFin) return false
      const bIni = horaAMin(b.hora_inicio_solo)
      const bFin = horaAMin(b.hora_fin_solo)
      if (bIni === 0 && bFin >= 23 * 60) return true
      return horaMin >= bIni && horaMin < bFin
    })
  }

  // Un día puede tener horario cortado (más de una franja, por ejemplo 10 a 13 y 16 a 20): se miran todas, no solo la primera
  function esFueraDeHorario(fecha: Date, hora: number): boolean {
    const franjas = disponibilidad.filter(d => d.dia_semana === fecha.getDay() && d.activo)
    if (franjas.length === 0) return true
    const horaMin = hora * 60
    return !franjas.some(f => horaMin >= horaAMin(f.hora_inicio) && horaMin < horaAMin(f.hora_fin))
  }

  async function moverTurno(turnoId: string, nuevaFecha: string, nuevaHora: string) {
    const supabase = createClient()
    await supabase.from('sessions').update({
      fecha: nuevaFecha + 'T' + nuevaHora + ':00', hora: nuevaHora,
    }).eq('id', turnoId)
    setTurnos(prev => prev.map(t => t.id === turnoId ? {...t, fecha: nuevaFecha, hora: nuevaHora} : t))
    setArrastrando(null)
  }

  async function cancelarTurno(id: string) {
    const supabase = createClient()
    await supabase.from('sessions').update({ estado_sesion: 'cancelada' }).eq('id', id)
    setTurnos(prev => prev.map(t => t.id === id ? {...t, estado_sesion: 'cancelada'} : t))
    setTurnoSeleccionado(null)
  }

  async function guardarBloqueo() {
    if (!formBloqueo.titulo || !formBloqueo.fecha_inicio) return
    setGuardandoBloqueo(true)
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data } = await supabase.from('calendar_blocks').insert({
        user_id: user.id, titulo: formBloqueo.titulo,
        fecha_inicio: localDateTimeToStorageIso(formBloqueo.fecha_inicio, formBloqueo.hora_inicio),
        fecha_fin: localDateTimeToStorageIso(
          formBloqueo.fecha_fin || formBloqueo.fecha_inicio,
          formBloqueo.hora_fin
        ),
        tipo: formBloqueo.tipo,
        color: COLORES_TIPO[formBloqueo.tipo]?.bg || '#F1F5F9',
      }).select().single()
      if (data) {
        setBloqueos(prev => [...prev, {
          ...data,
          fecha_inicio: utcTimestampToLocalDate(data.fecha_inicio),
          fecha_fin: utcTimestampToLocalDate(data.fecha_fin),
          hora_inicio_solo: utcTimestampToLocalTime(data.fecha_inicio),
          hora_fin_solo: utcTimestampToLocalTime(data.fecha_fin),
        }])
      }
      setModalBloqueo(false)
      setFormBloqueo({ titulo: '', fecha_inicio: '', hora_inicio: '09:00', fecha_fin: '', hora_fin: '10:00', tipo: 'bloqueo' })
      toast('Bloqueo guardado')
    } catch (err) {
      console.error('Error guardando bloqueo:', err)
    } finally {
      setGuardandoBloqueo(false)
    }
  }

  async function borrarBloqueo(id: string) {
    const supabase = createClient()
    await supabase.from('calendar_blocks').delete().eq('id', id)
    setBloqueos(prev => prev.filter(b => b.id !== id))
  }

  async function guardarDisponibilidad() {
    if (guardandoDisp) return
    setGuardandoDisp(true)
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { toast('Tu sesión expiró. Volvé a iniciar sesión para guardar tus horarios.', 'error'); return }
      // se guarda exactamente lo que se ve en la ventana
      // (antes, los horarios que venían cargados por defecto no se guardaban y la página quedaba sin horarios)
      const filas = dispLocal
        .filter(d => d.hora_inicio && d.hora_fin)
        .map(d => ({ user_id: user.id, dia_semana: d.dia_semana, hora_inicio: d.hora_inicio, hora_fin: d.hora_fin, activo: d.activo }))
      const { data: anteriores, error: errLeer } = await supabase.from('availability').select('dia_semana,hora_inicio,hora_fin,activo').eq('user_id', user.id)
      if (errLeer) throw errLeer
      const { error: errBorrar } = await supabase.from('availability').delete().eq('user_id', user.id)
      if (errBorrar) throw errBorrar
      if (filas.length > 0) {
        const { error: errInsertar } = await supabase.from('availability').insert(filas)
        if (errInsertar) {
          // si no se pudo guardar lo nuevo, devolvemos lo que había para no dejarla sin horarios
          if (anteriores && anteriores.length > 0) {
            await supabase.from('availability').insert(anteriores.map((a: any) => ({ ...a, user_id: user.id })))
          }
          throw errInsertar
        }
      }
      setDisponibilidad(dispLocal)
      setModalDisponibilidad(false)
      toast(desdePagina ? 'Horarios guardados. Tocá «Volver a Página de reservas» para seguir.' : 'Horarios guardados')
    } catch (err) {
      console.error('Error guardando disponibilidad:', err)
      toast('No se pudieron guardar tus horarios. Revisá tu conexión e intentá de nuevo.', 'error')
    } finally {
      setGuardandoDisp(false)
    }
  }

  const cargaSemanal = useMemo(() => {
    return diasSemana.map(d => ({
      dia: DIAS_SEMANA[d.getDay()],
      count: turnosDelDia(d).length,
      horas: turnosDelDia(d).reduce((a, t) => a + (t.duracion||60)/60, 0),
      esHoy: formatDate(d) === formatDate(hoy),
      fecha: d.toLocaleDateString('es-AR', {day:'numeric', month:'short'}),
    }))
  }, [diasSemana, turnos])

  const maxCarga = Math.max(...cargaSemanal.map(d => d.count), 1)
  const cancelados = turnos.filter(t => t.estado_sesion === 'cancelada')
  // Al abrir la semana (o cambiar de semana): baja hasta el primer turno o el inicio del horario, y en el celu se ubica en hoy.
  const semRef = useRef<HTMLDivElement>(null)
  const claveSemana = diasSemana.length ? formatDate(diasSemana[0]) : ''
  useEffect(() => {
    const el = semRef.current
    if (!el || loading || vista !== 'semana' || vistaTab !== 'calendario') return
    const horasTurnos = diasSemana.flatMap(d => turnosDelDia(d)).map(t => parseInt(t.hora) || 24)
    const horasDisp = disponibilidad.filter(d => d.activo).map(d => parseInt(d.hora_inicio) || 24)
    const primera = Math.min(9, ...horasTurnos, ...horasDisp)
    el.scrollTop = Math.max(0, (primera - HORAS[0]) * ALTO - 8)
    const idxHoy = diasSemana.findIndex(d => formatDate(d) === formatDate(new Date()))
    const cab = el.querySelector<HTMLElement>('.ag-dh')
    el.scrollLeft = idxHoy > 0 && cab ? idxHoy * cab.offsetWidth : 0
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar de semana, de vista o al terminar de cargar
  }, [claveSemana, loading, vista, vistaTab])

  const periodoLabel = vista === 'semana'
    ? `${diasSemana[0].getDate()} ${MESES[diasSemana[0].getMonth()].slice(0,3)} — ${diasSemana[6].getDate()} ${MESES[diasSemana[6].getMonth()].slice(0,3)} ${diasSemana[6].getFullYear()}`
    : `${MESES[fechaBase.getMonth()]} ${fechaBase.getFullYear()}`

  if (loading) return (
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',fontSize:'13px',color:'var(--text-muted)',background:'var(--bg)'}}>
      Cargando...
    </div>
  )

  return (
    <>
      <style>{`
        
        *{box-sizing:border-box}
       .aw{height:100vh;display:flex;flex-direction:column;font-family:'Inter',sans-serif;background:var(--bg);padding:18px 18px 14px;gap:12px;overflow:hidden}
@media(max-width:768px){
  .aw{height:auto;min-height:100vh;overflow:visible;padding:14px 10px 90px}
  .mo-box{width:95vw !important}
  .disp-box{width:95vw !important}
  .det-panel{width:95vw !important}
  .carga-grid{grid-template-columns:repeat(4,1fr)}
}
        /* ── Encabezado (rediseño 12/2026): título grande, pestañas en una píldora, acciones abajo */
        .ag-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-shrink:0}
        .ag-tit h1{margin:0;font-size:28px;font-weight:800;letter-spacing:-0.6px;color:var(--text-primary);font-family:'Manrope',sans-serif;line-height:1.1}
        .ag-per{font-size:14px;color:var(--text-secondary);margin-top:4px}
        .ag-nav{display:flex;gap:6px;flex-shrink:0}
        .ag-nav button{min-width:44px;height:44px;border-radius:12px;border:1px solid var(--border-light);background:var(--bg-card);color:var(--text-primary);display:flex;align-items:center;justify-content:center;cursor:pointer;font:600 13px inherit;font-family:inherit;padding:0 12px;box-shadow:var(--shadow-card)}
        .ag-fila{display:flex;align-items:center;gap:10px;flex-shrink:0;overflow-x:auto;scrollbar-width:none;margin:0 -2px;padding:2px}
        .ag-fila::-webkit-scrollbar{display:none}
        .ag-seg{display:flex;gap:2px;background:var(--bg-card);padding:4px;border-radius:14px;border:1px solid var(--border-light);flex-shrink:0}
        .ag-seg button{min-height:40px;padding:0 16px;border-radius:10px;border:none;background:transparent;color:var(--text-muted);font:600 14px inherit;font-family:inherit;cursor:pointer;white-space:nowrap}
        .ag-seg button.on{background:var(--accent-light);color:var(--text-primary)}
        .ag-vista{display:flex;gap:2px;background:var(--bg-card);padding:4px;border-radius:14px;border:1px solid var(--border-light);flex-shrink:0}
        .ag-vista button{min-height:40px;padding:0 16px;border-radius:10px;border:none;background:transparent;color:var(--text-muted);font:700 14px inherit;font-family:inherit;cursor:pointer}
        .ag-vista button.on{background:var(--accent);color:var(--bg-card)}
        .ag-acciones{display:flex;gap:10px;flex-wrap:wrap;flex-shrink:0}
        .ag-acc{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:12px;font:700 14px inherit;font-family:inherit;cursor:pointer;color:var(--text-primary)}
        .ag-acc.lleno{background:var(--accent-light);border:1px solid var(--accent-light)}
        .ag-acc.borde{background:var(--bg-card);border:1px solid var(--border-light)}
        .ag-nav button:focus-visible,.ag-seg button:focus-visible,.ag-vista button:focus-visible,.ag-acc:focus-visible,.ag-ev:focus-visible{outline:2px solid var(--accent-2);outline-offset:2px}
        .ag-info{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-secondary);flex-shrink:0;line-height:1.4}
        .ag-info a{color:var(--text-primary);font-weight:700}

        /* ── Grilla de semana: una sola para compu y celu (en el celu se ven 3 días y se desliza de costado) */
        .ag-sem{flex:1;min-height:0;background:var(--bg-card);border-radius:22px;border:1px solid var(--border-light);box-shadow:var(--shadow-card);overflow:auto;overscroll-behavior:contain;--col:0px;--alto:76px}
        .ag-grid{display:grid;grid-template-columns:52px repeat(7,minmax(var(--col),1fr));width:100%}
        /* en el celu la grilla mide lo que sus 7 días: así la columna de horas puede quedarse fija al deslizar */
        @media(max-width:768px){.ag-sem{flex:none;height:calc(100dvh - 250px);min-height:420px;--col:calc((100vw - 20px - 52px) / 3);scroll-snap-type:x mandatory;scroll-padding-left:52px}.ag-grid{width:calc(52px + 7 * var(--col))}}
        .ag-esq{position:sticky;top:0;left:0;z-index:6;background:var(--bg-card);border-bottom:1px solid var(--border-light);border-right:1px solid var(--border-light)}
        .ag-dh{position:sticky;top:0;z-index:5;background:var(--bg-card);text-align:center;padding:12px 4px 10px;border-bottom:1px solid var(--border-light);border-right:1px solid var(--border-light);scroll-snap-align:start}
        .ag-dh small{display:block;font-size:12px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em}
        .ag-dh b{display:flex;align-items:center;justify-content:center;width:38px;height:38px;margin:4px auto 0;border-radius:50%;font:800 22px 'Manrope',sans-serif;color:var(--text-primary)}
        .ag-dh.hoy b{background:var(--accent);color:var(--bg-card);font-size:17px}
        .ag-hora{position:sticky;left:0;z-index:4;background:var(--bg-card);height:var(--alto);border-right:1px solid var(--border-light);border-bottom:1px solid var(--border-light);font-size:12px;font-weight:500;color:var(--text-muted);text-align:right;padding:6px 7px 0 0;font-variant-numeric:tabular-nums}
        .celda{height:var(--alto);border-right:1px solid var(--border-light);border-bottom:1px solid var(--border-light);position:relative;transition:background .1s}
        .celda.fuera{background:color-mix(in srgb,var(--bg) 45%,var(--bg-card))}
        .celda.hoy-col{background:color-mix(in srgb,var(--accent-light) 35%,var(--bg-card))}
        .celda.fuera.hoy-col{background:color-mix(in srgb,var(--bg) 45%,var(--bg-card))}
        @media(hover:hover){.celda:not(.fuera):not(.bloqueada):hover{background:var(--accent-hover);cursor:pointer}}
        .ag-blo{position:absolute;inset:4px 5px;border-radius:10px;padding:6px 8px;z-index:2;display:flex;flex-wrap:wrap;align-items:center;align-content:flex-start;gap:2px 5px;overflow:hidden;border:1.5px dashed}
        .ag-blo span{order:3;flex-basis:100%;font-size:12px;font-weight:700;line-height:1.3;overflow:hidden;overflow-wrap:break-word;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;min-width:0}
        .ag-blo button{margin-left:auto;width:24px;height:24px;margin-top:-4px;margin-right:-4px;border-radius:50%;border:none;background:transparent;color:inherit;cursor:pointer;font-size:15px;line-height:1;flex-shrink:0}
        .ag-ev{position:absolute;left:5px;right:5px;border-radius:9px;border:0;border-left:3px solid;padding:6px 7px 5px 8px;cursor:pointer;z-index:3;overflow:hidden;text-align:left;font-family:inherit;transition:box-shadow .15s}
        @media(hover:hover){.ag-ev:hover{box-shadow:0 4px 14px rgba(var(--shadow-rgb),.14)}}
        .ag-ev.dragging{opacity:.4}
        .ag-ev b{display:block;font-size:13px;font-weight:700;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .ag-ev span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:12px;line-height:1.3;opacity:.85;overflow-wrap:break-word;hyphens:auto}
        .ag-ev i{display:block;font-style:normal;font-size:11.5px;opacity:.75;margin-top:1px}
        @media(prefers-reduced-motion:reduce){.celda,.ag-ev{transition:none}}

        .mes-outer{flex:1;min-height:0;display:flex;flex-direction:column;background:var(--bg-card);border-radius:18px;box-shadow:0 4px 20px var(--shadow);border:0.5px solid var(--border-light);overflow:hidden}
        .mes-hdr-row{display:grid;grid-template-columns:repeat(7,1fr);border-bottom:0.5px solid var(--border-light);background:var(--bg-input);flex-shrink:0}
        .mes-hdr-dia{padding:8px;text-align:center;font-size:10px;font-weight:700;color:var(--text-muted);text-transform:uppercase}
        .mes-grid{flex:1;display:grid;grid-template-columns:repeat(7,1fr);grid-auto-rows:1fr;overflow:hidden}
        .mes-celda{border-right:0.5px solid var(--border-light);border-bottom:0.5px solid var(--border-light);padding:5px;cursor:pointer;overflow:hidden;transition:background 0.1s}
        .mes-celda:hover{background:var(--accent-hover)}
        .mes-celda.hoy-c{background:rgba(var(--accent-rgb),0.04)}
        .mes-celda.vacio{background:var(--bg-input);cursor:default}
        .mes-celda.fuera-rango{background:var(--bg-input);opacity:0.5}
        .mes-num{font-size:11px;font-weight:700;color:var(--text-secondary);width:20px;height:20px;display:flex;align-items:center;justify-content:center;border-radius:50%;margin-bottom:3px}
        .mes-num.hoy{background:linear-gradient(135deg,var(--accent),var(--accent-2));color:white;font-size:10px}
        .mes-chip{font-size:9px;padding:2px 5px;border-radius:4px;margin-bottom:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500;cursor:pointer}
        .mes-mas{font-size:9px;color:var(--text-muted);padding-left:3px}

        .carga-outer{flex:1;background:var(--bg-card);border-radius:18px;padding:18px;box-shadow:0 4px 20px var(--shadow);border:0.5px solid var(--border-light);overflow-y:auto}
        .carga-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:10px;margin-top:14px}
        .carga-dia{border-radius:14px;padding:14px 10px;text-align:center;border:0.5px solid var(--border-light);background:var(--bg-input)}
        .carga-dia.hoy{border-color:var(--accent);background:var(--accent-light)}
        .carga-dia-lbl{font-size:11px;font-weight:700;color:var(--text-primary);margin-bottom:2px;font-family:'Manrope',sans-serif}
        .carga-dia-fecha{font-size:9px;color:var(--text-muted);margin-bottom:10px}
        .carga-bar-bg{height:70px;background:var(--accent-light);border-radius:8px;display:flex;align-items:flex-end;overflow:hidden;margin-bottom:8px}
        .carga-bar-fill{width:100%;background:linear-gradient(180deg,var(--accent),var(--accent-2));border-radius:8px;transition:height 0.5s}
        .carga-count{font-size:16px;font-weight:800;color:var(--text-primary);font-family:'Manrope',sans-serif}
        .carga-lbl{font-size:9px;color:var(--text-muted)}
        .carga-h{font-size:10px;color:var(--text-secondary);margin-top:3px;font-weight:500}

        .canc-outer{flex:1;background:var(--bg-card);border-radius:18px;padding:18px;box-shadow:0 4px 20px var(--shadow);border:0.5px solid var(--border-light);overflow-y:auto}
        .canc-list{display:flex;flex-direction:column;gap:7px;margin-top:12px}
        .canc-item{background:#FEF2F2;border-radius:12px;padding:11px 13px;border:0.5px solid #FECACA;display:flex;align-items:center;gap:10px}
        html.dark .canc-item{background:#200808;border-color:#7F1D1D}
        .canc-dot{width:7px;height:7px;border-radius:50%;background:#EF4444;flex-shrink:0}
        .canc-body{flex:1}
        .canc-nombre{font-size:12px;font-weight:600;color:var(--text-primary)}
        .canc-info{font-size:10px;color:var(--text-muted);margin-top:1px}
        .canc-restore{padding:5px 10px;border-radius:7px;background:var(--bg-card);border:0.5px solid var(--border);color:var(--accent);font-size:10px;font-weight:600;cursor:pointer;font-family:inherit}
        .canc-restore:hover{background:var(--accent-light)}

        .det-overlay{position:fixed;inset:0;background:rgba(var(--ink-rgb),0.35);display:flex;align-items:center;justify-content:center;z-index:100;backdrop-filter:blur(3px)}
        .det-panel{background:var(--bg-card);border-radius:20px;padding:22px;width:340px;box-shadow:0 24px 60px rgba(var(--shadow-rgb),0.2)}
        .det-hdr{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:14px}
        .det-nombre{font-size:15px;font-weight:800;color:var(--text-primary);letter-spacing:-0.3px;font-family:'Manrope',sans-serif}
        .det-serv{font-size:11px;color:var(--text-muted);margin-top:2px}
        .det-close{width:26px;height:26px;border-radius:7px;border:0.5px solid var(--border);background:var(--bg-input);display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--text-muted)}
        .det-info{background:var(--bg-input);border-radius:12px;padding:12px;margin-bottom:12px;display:grid;grid-template-columns:1fr 1fr;gap:8px}
        .det-info-lbl{font-size:9px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:2px}
        .det-info-val{font-size:12px;font-weight:600;color:var(--text-primary)}
        .det-badge{font-size:10px;padding:3px 8px;border-radius:20px;border:0.5px solid;font-weight:500;display:inline-block}
        .det-p{background:#FEF9C3;color:#854D0E;border-color:#FDE68A}
        .det-ok{background:#DCFCE7;color:#166534;border-color:#BBF7D0}
        .det-d{background:#DBEAFE;color:#1E40AF;border-color:#BFDBFE}
        .det-move-hint{font-size:10px;color:var(--text-muted);display:flex;align-items:center;gap:5px;margin-bottom:10px;padding:7px 10px;background:var(--bg-input);border-radius:8px}
        .det-btn{width:100%;padding:9px;border-radius:10px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit;border:none;display:flex;align-items:center;justify-content:center;gap:6px;transition:all 0.15s;margin-bottom:6px}
        .det-btn.danger{background:#FEF2F2;color:#EF4444;border:0.5px solid #FECACA}
        .det-btn.sec{background:var(--accent-light);color:var(--accent)}

        .mo-overlay{position:fixed;inset:0;background:rgba(var(--ink-rgb),0.5);display:flex;align-items:center;justify-content:center;z-index:200;backdrop-filter:blur(4px)}
        .mo-box{background:var(--bg-card);border-radius:20px;padding:22px;width:420px;max-height:90vh;overflow-y:auto;box-shadow:0 32px 80px rgba(var(--shadow-rgb),0.25)}
        .mo-hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px}
        .mo-title{font-size:14px;font-weight:700;color:var(--text-primary);font-family:'Manrope',sans-serif}
        .mo-close{width:26px;height:26px;border-radius:7px;border:0.5px solid var(--border);background:var(--bg-card);cursor:pointer;display:flex;align-items:center;justify-content:center;color:var(--text-muted)}
        .field{display:flex;flex-direction:column;gap:4px;margin-bottom:12px}
        .field label{font-size:11px;font-weight:600;color:var(--text-primary)}
        .field input,.field select{padding:8px 10px;border-radius:9px;border:0.5px solid var(--border);font-size:12px;font-family:inherit;color:var(--text-primary);background:var(--bg-input);outline:none;width:100%}
        .field input:focus,.field select:focus{border-color:var(--accent)}
        .field-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .save-btn{width:100%;padding:10px;background:linear-gradient(135deg,var(--accent),var(--accent-2));color:white;border:none;border-radius:10px;font-size:13px;font-weight:600;cursor:pointer;font-family:inherit;box-shadow:0 4px 12px rgba(var(--accent-rgb),0.3)}
        .save-btn:disabled{opacity:0.6;cursor:not-allowed}
        .tipo-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:7px;margin-top:4px}
        .tipo-btn{padding:9px;border-radius:9px;border:0.5px solid var(--border);background:var(--bg-input);cursor:pointer;text-align:center;font-size:11px;font-weight:600;color:var(--text-secondary);transition:all 0.15s;font-family:inherit}
        .tipo-btn.sel{border-color:var(--accent);background:var(--accent-light);color:var(--accent)}
        .disp-box{background:var(--bg-card);border-radius:20px;padding:22px;width:480px;max-height:90vh;overflow-y:auto;box-shadow:0 32px 80px rgba(var(--shadow-rgb),0.25)}
        .disp-dia-row{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;border:0.5px solid var(--border-light);background:var(--bg-input);margin-bottom:8px}
        .disp-dia-nombre{font-size:12px;font-weight:700;color:var(--text-primary);min-width:80px}
        .disp-switch{position:relative;width:36px;height:20px;cursor:pointer;flex-shrink:0}
        .disp-switch input{opacity:0;width:0;height:0}
        .disp-slider{position:absolute;inset:0;background:var(--border);border-radius:20px;transition:all 0.2s}
        .disp-slider:before{content:'';position:absolute;width:14px;height:14px;left:3px;top:3px;background:white;border-radius:50%;transition:all 0.2s;box-shadow:0 1px 2px rgba(0,0,0,0.1)}
        .disp-switch input:checked + .disp-slider{background:var(--accent)}
        .disp-switch input:checked + .disp-slider:before{transform:translateX(16px)}
        .disp-hora{padding:5px 8px;border-radius:7px;border:0.5px solid var(--border);font-size:11px;font-family:inherit;color:var(--text-primary);background:var(--bg-card);outline:none;width:80px}
        .disp-hora:focus{border-color:var(--accent)}
        .disp-hora:disabled{opacity:0.4;cursor:not-allowed}
        .disp-sep{font-size:11px;color:var(--text-muted)}
      `}</style>

      {desdePagina && (
        <a href="/settings?bloque=diseno" style={{position:'fixed',left:'50%',transform:'translateX(-50%)',bottom:'calc(90px + env(safe-area-inset-bottom))',zIndex:300,borderRadius:'50px',whiteSpace:'nowrap',display:'flex',alignItems:'center',justifyContent:'center',gap:'6px',padding:'12px 20px',background:'linear-gradient(135deg,var(--accent),var(--accent-2))',color:'white',fontSize:'13px',fontWeight:700,textDecoration:'none',fontFamily:'inherit',boxShadow:'0 8px 24px rgba(var(--accent-rgb),0.45)'}}>
          ← Volver a Página de reservas
        </a>
      )}
      <div className="aw">
        {/* Encabezado: título y semana, flechas; abajo pestañas (Calendario/Carga/Cancelados) y Semana/Mes; abajo Bloquear y Disponibilidad */}
        <div className="ag-top">
          <div className="ag-tit">
            <h1>Agenda</h1>
            <div className="ag-per" aria-live="polite">{periodoLabel}</div>
          </div>
          <div className="ag-nav">
            <button type="button" onClick={navAnterior} aria-label={vista === 'semana' ? 'Semana anterior' : 'Mes anterior'}><ChevronLeft size={18}/></button>
            <button type="button" onClick={() => setFechaBase(new Date())}>Hoy</button>
            <button type="button" onClick={navSiguiente} aria-label={vista === 'semana' ? 'Semana siguiente' : 'Mes siguiente'}><ChevronRight size={18}/></button>
          </div>
        </div>

        <div className="ag-fila">
          <div className="ag-seg" role="tablist" aria-label="Qué ver">
            {([['calendario', 'Calendario'], ['carga', 'Carga'], ['cancelados', 'Cancelados']] as const).map(([id, txt]) => (
              <button key={id} type="button" role="tab" aria-selected={vistaTab === id} className={vistaTab === id ? 'on' : ''} onClick={() => setVistaTab(id)}>{txt}</button>
            ))}
          </div>
          {vistaTab === 'calendario' && (
            <div className="ag-vista" role="group" aria-label="Semana o mes">
              <button type="button" aria-pressed={vista === 'semana'} className={vista === 'semana' ? 'on' : ''} onClick={() => setVista('semana')}>Semana</button>
              <button type="button" aria-pressed={vista === 'mes'} className={vista === 'mes' ? 'on' : ''} onClick={() => setVista('mes')}>Mes</button>
            </div>
          )}
        </div>

        <div className="ag-acciones">
          <button type="button" className="ag-acc lleno" onClick={() => setModalBloqueo(true)}><Lock size={16}/>Bloquear</button>
          <button type="button" className="ag-acc borde" onClick={() => { setDispLocal([...disponibilidad]); setModalDisponibilidad(true) }}><Settings size={16}/>Disponibilidad</button>
        </div>

        {vistaTab === 'calendario' && (
          <div className="ag-info"><Info size={14} style={{flexShrink:0}}/><span>Las entregas no aparecen acá: las ves en el <a href="/dashboard">inicio</a>.</span></div>
        )}

        {/* GRILLA DE SEMANA (rediseño 12/2026). Una sola para compu y celu.
            QUÉ HACE: encabezado de días fijo arriba, horas fijas a la izquierda; cada turno es una tarjeta pastel del color
            de su servicio con borde a la izquierda, nombre, servicio y hora; los bloqueos, una caja punteada con candado.
            CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
             1 celu angosto → se ven 3 días y se desliza de costado (con imán por día); al abrir, se ubica en hoy.
             2 compu → entran los 7 días; pantallas enormes → las columnas se reparten el ancho.
             3 la hora de arriba en blanco → al abrir baja sola hasta el primer turno o el inicio del horario.
             4 nombres y servicios larguísimos → nombre en 1 renglón con "…", servicio en 2.
             5 turno de 15 min → la tarjeta tiene un alto mínimo para que se lea el nombre.
             6 dos turnos a la misma hora → se reparten el ancho de la columna (ninguno tapa al otro).
             7 servicio sin color → el azul de Luma.  8 modo oscuro → los fondos pastel (turnos y bloqueos) se mezclan con el fondo de la tarjeta, el texto con el del tema (contraste).
             9 tocar dos veces un turno → abre el mismo detalle (es un estado, no se duplica).
            10 arrastrar en el celu → no existe en pantallas táctiles: se toca y se mueve desde el detalle (como antes).
            11 arrastrar sobre un bloqueo o fuera de horario → no deja soltar.  12 borrar bloqueo → mismo botón de antes, con nombre accesible.
            13 teclado → tarjetas y botones enfocables; lector de pantalla → cada tarjeta dice nombre, servicio y hora.
            14 la barra del navegador del celu que sube y baja → alto en dvh.  15 reducir movimiento → sin transiciones.
            16 semana sin turnos → la grilla vacía con las horas (sigue sirviendo para bloquear).  17 cargando → igual que antes. */}
        {vistaTab === 'calendario' && vista === 'semana' && (
          <div className="ag-sem" ref={semRef}>
            <div className="ag-grid">
              <div className="ag-esq"/>
              {diasSemana.map((dia, i) => (
                <div key={i} className={`ag-dh${formatDate(dia)===formatDate(hoy)?' hoy':''}`}>
                  <small>{['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'][i]}</small>
                  <b>{dia.getDate()}</b>
                </div>
              ))}
              {HORAS.map(hora => (
                <React.Fragment key={hora}>
                  <div className="ag-hora">{hora}:00</div>
                  {diasSemana.map((dia, di) => {
                    const bsCelda = bloqueosEnCelda(dia, hora)
                    const esBloqueada = bsCelda.length > 0
                    const esFuera = esFueraDeHorario(dia, hora)
                    const esHoy = formatDate(dia) === formatDate(hoy)
                    const turnosHora = turnosEnHora(dia, hora)
                    return (
                      <div key={`${hora}-${di}`}
                        className={`celda${esBloqueada?' bloqueada':esFuera?' fuera':''}${esHoy?' hoy-col':''}`}
                        onDragOver={e => { if (!esBloqueada && !esFuera) e.preventDefault() }}
                        onDrop={e => {
                          e.preventDefault()
                          const id = e.dataTransfer.getData('turnoId')
                          if (id && !esBloqueada && !esFuera) moverTurno(id, formatDate(dia), `${String(hora).padStart(2,'0')}:00`)
                        }}>
                        {esBloqueada && bsCelda.map(b => {
                          // un bloqueo se dibuja UNA vez, en su primera hora del día, con el alto de todas las horas que ocupa
                          if (hora > HORAS[0] && bloqueosEnCelda(dia, hora - 1).some(x => x.id === b.id)) return null
                          let horasB = 1
                          while (hora + horasB <= HORAS[HORAS.length - 1] && bloqueosEnCelda(dia, hora + horasB).some(x => x.id === b.id)) horasB++
                          const c = COLORES_TIPO[b.tipo] || COLORES_TIPO.bloqueo
                          return (
                            <div key={b.id} className="ag-blo" style={{bottom:'auto',height:horasB * ALTO - 8,background:`color-mix(in srgb,${c.border} 22%,var(--bg-card))`,borderColor:c.border,color:`color-mix(in srgb,${c.text} 65%,var(--text-primary))`}}>
                              <Lock size={13} style={{flexShrink:0,marginTop:1}}/>
                              <span>{b.titulo}</span>
                              <button type="button" onClick={() => borrarBloqueo(b.id)} aria-label={`Quitar el bloqueo ${b.titulo}`}>×</button>
                            </div>
                          )
                        })}
                        {turnosHora.map((t, ti) => {
                          const color = t.color || '#626B91'
                          const h = Math.max(((t.duracion||60)/60)*ALTO-6, 30)
                          const minutos = parseInt(t.hora.split(':')[1] || '0')
                          const offsetTop = (minutos / 60) * ALTO + 3
                          return (
                            <button type="button" key={t.id}
                              className={`ag-ev${arrastrando===t.id?' dragging':''}`}
                              style={{background:`color-mix(in srgb,${color} 16%,var(--bg-card))`,borderLeftColor:color,color:`color-mix(in srgb,${color} 72%,var(--text-primary))`,top:offsetTop,height:`${h}px`,...(turnosHora.length > 1 ? {left:`calc(5px + ${ti} * (100% - 10px) / ${turnosHora.length})`,right:'auto',width:`calc((100% - 10px) / ${turnosHora.length} - 2px)`} : {})}}
                              aria-label={`${t.paciente_nombre}, ${t.servicio_nombre}, ${t.hora}`}
                              draggable
                              onDragStart={e => { e.dataTransfer.setData('turnoId',t.id); setArrastrando(t.id) }}
                              onDragEnd={() => setArrastrando(null)}
                              onClick={() => setTurnoSeleccionado(t)}>
                              <b>{t.paciente_nombre}</b>
                              {h >= 44 && <span>{t.servicio_nombre}</span>}
                              {h >= 64 && <i>{t.hora}</i>}
                            </button>
                          )
                        })}
                      </div>
                    )
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>
        )}
        {vistaTab === 'calendario' && vista === 'mes' && (
          <div className="mes-outer">
            <div className="mes-hdr-row">
              {['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(d => (
                <div key={d} className="mes-hdr-dia">{d}</div>
              ))}
            </div>
            <div className="mes-grid">
              {diasMes.map((dia, i) => {
                if (!dia) return <div key={`v${i}`} className="mes-celda vacio"/>
                const ts = turnosDelDia(dia)
                const esHoy = formatDate(dia) === formatDate(hoy)
                const esFuera = !disponibilidad.some(d => d.dia_semana === dia.getDay() && d.activo)
                return (
                  <div key={i} className={`mes-celda${esHoy?' hoy-c':''}${esFuera?' fuera-rango':''}`}>
                    <div className={`mes-num${esHoy?' hoy':''}`}>{dia.getDate()}</div>
                    {ts.slice(0,3).map((t,ti) => {
                      const colorBase = t.color || '#626B91'
                      const cs = { bg: colorBase + '22', text: colorBase }
                      return (
                        <div key={ti} className="mes-chip" style={{background:cs.bg,color:cs.text}}
                          onClick={() => setTurnoSeleccionado(t)}>
                          {t.hora} {t.paciente_nombre.split(' ')[0]}
                        </div>
                      )
                    })}
                    {ts.length > 3 && <div className="mes-mas">+{ts.length-3} más</div>}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {vistaTab === 'carga' && (
          <div className="carga-outer">
            <div style={{fontSize:'14px',fontWeight:'700',color:'var(--text-primary)',fontFamily:"'Manrope',sans-serif"}}>Carga semanal</div>
            <div style={{fontSize:'11px',color:'var(--text-muted)',marginTop:'2px'}}>Distribución de turnos esta semana</div>
            <div className="carga-grid">
              {cargaSemanal.map((d,i) => (
                <div key={i} className={`carga-dia${d.esHoy?' hoy':''}`}>
                  <div className="carga-dia-lbl">{d.dia}</div>
                  <div className="carga-dia-fecha">{d.fecha}</div>
                  <div className="carga-bar-bg">
                    <div className="carga-bar-fill" style={{height:`${(d.count/maxCarga)*100}%`}}/>
                  </div>
                  <div className="carga-count">{d.count}</div>
                  <div className="carga-lbl">turnos</div>
                  <div className="carga-h">{Math.round(d.horas*10)/10}h</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {vistaTab === 'cancelados' && (
          <div className="canc-outer">
            <div style={{fontSize:'14px',fontWeight:'700',color:'var(--text-primary)',fontFamily:"'Manrope',sans-serif"}}>Turnos cancelados</div>
            <div style={{fontSize:'11px',color:'var(--text-muted)',marginTop:'2px'}}>{cancelados.length} en total</div>
            {cancelados.length === 0 ? (
              <div style={{textAlign:'center',padding:'40px',color:'var(--text-muted)',fontSize:'12px'}}>
                <div style={{fontSize:'28px',marginBottom:'10px'}}>✓</div>No hay turnos cancelados
              </div>
            ) : (
              <div className="canc-list">
                {cancelados.map(t => (
                  <div key={t.id} className="canc-item">
                    <div className="canc-dot"/>
                    <div className="canc-body">
                      <div className="canc-nombre">{t.paciente_nombre}</div>
                      <div className="canc-info">
                        {new Date(t.fecha+'T12:00:00').toLocaleDateString('es-AR',{day:'numeric',month:'long'})} · {t.hora} · {t.servicio_nombre}
                      </div>
                    </div>
                    <button className="canc-restore" onClick={async () => {
                      const supabase = createClient()
                      await supabase.from('sessions').update({estado_sesion:'confirmada'}).eq('id',t.id)
                      setTurnos(prev => prev.map(s => s.id===t.id ? {...s,estado_sesion:'confirmada'} : s))
                    }}>Restaurar</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {turnoSeleccionado && (
        <div className="det-overlay" onClick={() => setTurnoSeleccionado(null)}>
          <div className="det-panel" onClick={e => e.stopPropagation()}>
            <div className="det-hdr">
              <div>
                <div className="det-nombre">{turnoSeleccionado.paciente_nombre}</div>
                <div className="det-serv">{turnoSeleccionado.servicio_nombre}</div>
              </div>
              <div className="det-close" onClick={() => setTurnoSeleccionado(null)}><X size={11}/></div>
            </div>
            <div className="det-info">
              <div><div className="det-info-lbl">Fecha</div><div className="det-info-val">{new Date(turnoSeleccionado.fecha+'T12:00:00').toLocaleDateString('es-AR',{day:'numeric',month:'long'})}</div></div>
              <div><div className="det-info-lbl">Hora</div><div className="det-info-val">{turnoSeleccionado.hora}</div></div>
              <div><div className="det-info-lbl">Duración</div><div className="det-info-val">{turnoSeleccionado.duracion} min</div></div>
              <div>
                <div className="det-info-lbl">Pago</div>
                <span className={`det-badge ${turnoSeleccionado.estado_pago==='pagado'?'det-ok':turnoSeleccionado.estado_pago==='señado'?'det-d':'det-p'}`}>
                  {turnoSeleccionado.estado_pago==='pagado'?'✓ Pagado':turnoSeleccionado.estado_pago==='señado'?'💛 Señado':'⚡ Pendiente'}
                </span>
              </div>
            </div>
            <div className="det-move-hint"><Move size={10}/>edita la fecha desde el inicio para mover el turno</div>
            <button className="det-btn danger" onClick={() => cancelarTurno(turnoSeleccionado.id)}><XCircle size={12}/>Cancelar turno</button>
            <button className="det-btn sec" onClick={() => setTurnoSeleccionado(null)}>Cerrar</button>
          </div>
        </div>
      )}

      {modalBloqueo && (
        <div className="mo-overlay" onClick={() => setModalBloqueo(false)}>
          <div className="mo-box" onClick={e => e.stopPropagation()}>
            <div className="mo-hdr">
              <span className="mo-title">Bloquear horario</span>
              <button className="mo-close" onClick={() => setModalBloqueo(false)}><X size={11}/></button>
            </div>
            <div className="field">
              <label>Título</label>
              <input placeholder="Ej: Vacaciones, Descanso..." value={formBloqueo.titulo}
                onChange={e => setFormBloqueo({...formBloqueo, titulo: e.target.value})}/>
            </div>
            <div className="field">
              <label>Tipo</label>
              <div className="tipo-grid">
                {(['bloqueo','descanso','vacaciones','personal'] as const).map(t => (
                  <button key={t} className={`tipo-btn${formBloqueo.tipo===t?' sel':''}`}
                    onClick={() => setFormBloqueo({...formBloqueo, tipo: t})}>
                    {t==='bloqueo'?'🔒 Bloqueo':t==='descanso'?'☕ Descanso':t==='vacaciones'?'🌴 Vacaciones':'💜 Personal'}
                  </button>
                ))}
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Fecha inicio</label>
                <input type="date" value={formBloqueo.fecha_inicio} onChange={e => setFormBloqueo({...formBloqueo, fecha_inicio: e.target.value})}/>
              </div>
              <div className="field">
                <label>Hora inicio</label>
                <input type="time" value={formBloqueo.hora_inicio} onChange={e => setFormBloqueo({...formBloqueo, hora_inicio: e.target.value})}/>
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Fecha fin</label>
                <input type="date" value={formBloqueo.fecha_fin} onChange={e => setFormBloqueo({...formBloqueo, fecha_fin: e.target.value})}/>
              </div>
              <div className="field">
                <label>Hora fin</label>
                <input type="time" value={formBloqueo.hora_fin} onChange={e => setFormBloqueo({...formBloqueo, hora_fin: e.target.value})}/>
              </div>
            </div>
            <button className="save-btn" onClick={guardarBloqueo} disabled={guardandoBloqueo}>
              {guardandoBloqueo ? 'Guardando...' : 'Guardar bloqueo'}
            </button>
          </div>
        </div>
      )}

      {modalDisponibilidad && (
        <div className="mo-overlay" onClick={() => setModalDisponibilidad(false)}>
          <div className="disp-box" onClick={e => e.stopPropagation()}>
            <div className="mo-hdr">
              <span className="mo-title">Configurar disponibilidad</span>
              <button className="mo-close" onClick={() => setModalDisponibilidad(false)}><X size={11}/></button>
            </div>
            <p style={{fontSize:'12px',color:'var(--text-muted)',marginBottom:'14px',lineHeight:'1.5'}}>
              Definí tus días y horarios laborales. Las horas fuera de tu disponibilidad aparecen sombreadas en el calendario.
            </p>
            {[1,2,3,4,5,6,0].map(dia => {
              const franjasDia = dispLocal.filter(x => x.dia_semana === dia)
              const estaActivo = franjasDia.some(x => x.activo)
              const primeraFranja = franjasDia[0] || DISPONIBILIDAD_DEFAULT.find(x => x.dia_semana === dia)!
              return (
                <div key={dia} style={{marginBottom:'12px',borderBottom:'0.5px solid var(--border-light)',paddingBottom:'12px'}}>
                  <div style={{display:'flex',alignItems:'center',gap:'8px',marginBottom:'8px'}}>
                    <div className="disp-dia-nombre">{DIAS_COMPLETO[dia]}</div>
                    <label className="disp-switch">
                      <input type="checkbox" checked={estaActivo}
                        onChange={e => {
                          if (franjasDia.length === 0) {
                            setDispLocal(prev => [...prev, {...primeraFranja, activo: e.target.checked}])
                          } else {
                            setDispLocal(prev => prev.map(x => x.dia_semana===dia ? {...x, activo: e.target.checked} : x))
                          }
                        }}/>
                      <span className="disp-slider"/>
                    </label>
                  </div>
                  {franjasDia.map((franja, fi) => (
                    <div key={fi} className="disp-dia-row" style={{marginBottom:'6px'}}>
                      <input type="time" className="disp-hora" value={franja.hora_inicio} disabled={!estaActivo}
                        onChange={e => {
                          const franjasDiaActual = dispLocal.filter(p => p.dia_semana===dia)
                          const franjaTarget = franjasDiaActual[fi]
                          setDispLocal(prev => prev.map(x => x === franjaTarget ? {...x, hora_inicio: e.target.value} : x))
                        }}/>
                      <span className="disp-sep">a</span>
                      <input type="time" className="disp-hora" value={franja.hora_fin} disabled={!estaActivo}
                        onChange={e => {
                          const franjasDiaActual = dispLocal.filter(p => p.dia_semana===dia)
                          const franjaTarget = franjasDiaActual[fi]
                          setDispLocal(prev => prev.map(x => x === franjaTarget ? {...x, hora_fin: e.target.value} : x))
                        }}/>
                      {franjasDia.length > 1 && (
                        <button onClick={() => setDispLocal(prev => {
                          const franjasDiaActual = prev.filter(p => p.dia_semana===dia)
                          const franjaABorrar = franjasDiaActual[fi]
                          return prev.filter(x => x !== franjaABorrar)
                        })}
                          style={{width:'20px',height:'20px',borderRadius:'50%',border:'none',background:'#FEE2E2',color:'#EF4444',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'12px',flexShrink:0}}>
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                  {estaActivo && (
                    <button onClick={() => setDispLocal(prev => [...prev, {
                      dia_semana: dia, hora_inicio: '09:00', hora_fin: '18:00', activo: true, esNueva: true
                    }])}
                      style={{fontSize:'11px',color:'var(--accent)',background:'transparent',border:'0.5px solid var(--accent)',borderRadius:'8px',padding:'4px 10px',cursor:'pointer',fontFamily:'inherit',marginTop:'4px'}}>
                      + Agregar franja
                    </button>
                  )}
                </div>
              )
            })}
            <button className="save-btn" style={{marginTop:'8px'}} onClick={guardarDisponibilidad} disabled={guardandoDisp}>
              {guardandoDisp ? 'Guardando...' : 'Guardar disponibilidad'}
            </button>
          </div>
        </div>
      )}
    </>
  )
}