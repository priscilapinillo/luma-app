'use client'

import React, { useEffect, useState, useMemo } from 'react'
import { ChevronLeft, ChevronRight, X, Move, Lock, BarChart2, XCircle, Settings } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import {
  horaAMin,
  localDateTimeToStorageIso,
  utcTimestampToLocalDate,
  utcTimestampToLocalTime,
} from '@/lib/datetime'
import { toast } from '@/components/ToastProvider'
import { problemasHorario, opcionesHora, dentroDeHorario, enPalabras, finDe, minDe, aHora } from '@/lib/horarios'

const HORAS = Array.from({length: 17}, (_, i) => i + 7)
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
// listas de horas (24 h, con la hora en palabras). Si había guardada una hora fuera de la grilla (ej. 09:15), se suma para no perderla.
const OPC_INICIO = opcionesHora()
const OPC_FIN = opcionesHora(true)
function conActual(opc: { valor: string; texto: string }[], actual: string) {
  if (!actual || opc.some(o => o.valor === actual) || minDe(actual) === null) return opc
  return [...opc, { valor: actual, texto: `${actual} · ${enPalabras(actual)}` }].sort((a, b) => (minDe(a.valor) ?? 0) - (minDe(b.valor) ?? 0))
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
  const [isMobile, setIsMobile] = useState(false)

  const [formBloqueo, setFormBloqueo] = useState({
    titulo: '', fecha_inicio: '', hora_inicio: '09:00',
    fecha_fin: '', hora_fin: '10:00', tipo: 'bloqueo',
  })

  useEffect(() => { cargarDatos() }, [])

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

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
    return !dentroDeHorario(disponibilidad, fecha.getDay(), hora * 60)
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
    const probs = problemasHorario(dispLocal)
    if (probs.some(x => x.bloquea)) { toast('Revisá los horarios marcados en rojo antes de guardar.', 'error'); return }
    const madrugada = probs.filter(x => x.tipo === 'madrugada')
    if (madrugada.length && !confirm(`Vas a ofrecer turnos de madrugada (${madrugada.map(x => DIAS_COMPLETO[x.dia]).join(', ')}). En tu página se van a poder reservar a esa hora. ¿Es así?`)) return
    setGuardandoDisp(true)
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { toast('Tu sesión expiró. Volvé a iniciar sesión para guardar tus horarios.', 'error'); return }
      // se guarda exactamente lo que se ve en la ventana
      // (antes, los horarios que venían cargados por defecto no se guardaban y la página quedaba sin horarios)
      const filas = dispLocal
        .filter(d => d.hora_inicio && d.hora_fin)
        .map(d => ({ user_id: user.id, dia_semana: d.dia_semana, hora_inicio: d.hora_inicio, hora_fin: d.hora_fin === '24:00' ? '00:00' : d.hora_fin, activo: d.activo }))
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
       .aw{height:100vh;display:flex;flex-direction:column;font-family:'Inter',sans-serif;background:var(--bg);padding:14px;gap:10px;overflow:hidden}
@media(max-width:768px){
  .aw{height:auto;min-height:100vh;overflow:visible;padding:10px 10px 80px}
  .semana-outer{flex:none;min-height:unset;overflow:visible}
  .semana-scroll{overflow:visible;flex:none}
  .semana-grid{grid-template-columns:44px repeat(7,minmax(80px,1fr));overflow-x:auto;display:flex;flex-direction:column}
  .semana-headers{grid-template-columns:44px repeat(7,minmax(80px,1fr));overflow-x:auto}
  .a-header{flex-wrap:wrap;gap:6px}
  .a-right{flex-wrap:wrap;gap:4px}
  .a-tabs{overflow-x:auto}
  .mo-box{width:95vw !important}
  .disp-box{width:95vw !important}
  .det-panel{width:95vw !important}
  .carga-grid{grid-template-columns:repeat(4,1fr)}
}
    .a-header{display:flex;align-items:center;justify-content:space-between;flex-shrink:0;gap:8px}
        .a-title{font-size:17px;font-weight:800;color:var(--text-primary);letter-spacing:-0.5px;font-family:'Manrope',sans-serif}
        .a-periodo{font-size:11px;color:var(--text-secondary);margin-top:1px}
        .a-right{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
        .a-tabs{display:flex;gap:2px;background:var(--bg-card);padding:3px;border-radius:10px;border:0.5px solid var(--border-light)}
        .a-tab{padding:5px 11px;border-radius:7px;font-size:11px;font-weight:600;cursor:pointer;border:none;background:transparent;color:var(--text-muted);font-family:inherit;transition:all 0.15s;display:flex;align-items:center;gap:4px;white-space:nowrap}
        .a-tab.active{background:var(--accent-light);color:var(--accent)}
        .a-vista{display:flex;gap:2px;background:var(--bg-card);padding:3px;border-radius:10px;border:0.5px solid var(--border-light)}
        .a-vista-btn{padding:5px 11px;border-radius:7px;font-size:11px;font-weight:600;cursor:pointer;border:none;background:transparent;color:var(--text-muted);font-family:inherit;transition:all 0.15s}
        .a-vista-btn.active{background:linear-gradient(135deg,var(--accent),var(--accent-2));color:white;box-shadow:0 2px 6px rgba(var(--accent-rgb),0.25)}
        .a-nav{display:flex;align-items:center;gap:4px}
        .a-nav-btn{width:28px;height:28px;border-radius:7px;border:0.5px solid var(--border);background:var(--bg-card);display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--text-secondary)}
        .a-nav-btn:hover{border-color:var(--accent);color:var(--accent)}
        .a-hoy-btn{padding:5px 12px;border-radius:7px;border:0.5px solid var(--border);background:var(--bg-card);font-size:11px;font-weight:600;color:var(--accent);cursor:pointer;font-family:inherit}
        .a-bloqueo-btn{display:flex;align-items:center;gap:4px;padding:6px 11px;background:var(--accent-light);color:var(--accent);border:none;border-radius:8px;font-size:11px;font-weight:600;cursor:pointer;font-family:inherit}
        .a-bloqueo-btn:hover{background:var(--accent-hover)}
        .a-disp-btn{display:flex;align-items:center;gap:4px;padding:6px 11px;background:var(--bg-card);color:var(--text-secondary);border:0.5px solid var(--border);border-radius:8px;font-size:11px;font-weight:600;cursor:pointer;font-family:inherit}
        .a-disp-btn:hover{border-color:var(--accent);color:var(--accent)}

        .semana-outer{flex:1;min-height:0;display:flex;flex-direction:column;background:var(--bg-card);border-radius:18px;box-shadow:0 4px 20px var(--shadow);border:0.5px solid var(--border-light);overflow:hidden}
        .semana-headers{display:grid;grid-template-columns:44px repeat(7,1fr);flex-shrink:0;border-bottom:0.5px solid var(--border-light);background:var(--bg-input)}
        .semana-corner{border-right:0.5px solid var(--border-light)}
        .sdh{padding:8px 4px;text-align:center;border-right:0.5px solid var(--border-light)}
        .sdh-dia{font-size:10px;font-weight:600;color:var(--text-muted);text-transform:uppercase}
        .sdh-num{font-size:15px;font-weight:800;color:var(--text-primary);line-height:1;margin-top:2px;font-family:'Manrope',sans-serif}
        .sdh-num.hoy{width:26px;height:26px;background:linear-gradient(135deg,var(--accent),var(--accent-2));border-radius:50%;display:flex;align-items:center;justify-content:center;color:white;font-size:12px;margin:2px auto 0}
        .semana-scroll{flex:1;overflow-y:auto;min-height:0}
        .semana-grid{display:grid;grid-template-columns:44px repeat(7,1fr)}
        .hora-lbl{border-right:0.5px solid var(--border-light);border-bottom:0.5px solid var(--border-light);height:56px;display:flex;align-items:flex-start;justify-content:flex-end;padding:4px 5px 0;font-size:10px;color:var(--text-muted);font-weight:500;background:var(--bg-input)}
        .celda{border-right:0.5px solid var(--border-light);border-bottom:0.5px solid var(--border-light);height:56px;position:relative;transition:background 0.1s}
        .celda.fuera{background:rgba(235, 172, 172, 0.14);opacity:1}
        .celda.bloqueada{background:repeating-linear-gradient(45deg,#FEF9C3,#FEF9C3 4px,#FFFBEB 4px,#FFFBEB 12px)}
html.dark .celda.bloqueada{background:repeating-linear-gradient(45deg,#3D2E00,#3D2E00 4px,#1A1200 4px,#1A1200 12px)}
        .celda.hoy-col{background:rgba(158, 115, 245, 0.14)}
        .celda:not(.fuera):not(.bloqueada):hover{background:var(--accent-hover);cursor:pointer}
        .bloqueo-chip{position:absolute;inset:2px 3px;border-radius:6px;padding:3px 6px;z-index:2;display:flex;align-items:center;gap:4px;overflow:hidden}
        .bloqueo-chip-label{font-size:9px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .bloqueo-x{width:14px;height:14px;border-radius:50%;background:rgba(0,0,0,0.1);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;font-size:9px;margin-left:auto}
        .turno-chip{position:absolute;left:3px;right:3px;border-radius:8px;padding:4px 7px;cursor:pointer;z-index:3;overflow:hidden;transition:all 0.15s;box-shadow:0 1px 4px rgba(0,0,0,0.1)}
        .turno-chip:hover{box-shadow:0 3px 10px rgba(0,0,0,0.15);transform:scale(1.01)}
        .turno-chip.dragging{opacity:0.4}
        .tc-nombre{font-size:10px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .tc-serv{font-size:9px;opacity:0.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .tc-hora{font-size:9px;opacity:0.55;margin-top:1px}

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
        .disp-hora{padding:8px 8px;border-radius:9px;border:0.5px solid var(--border);font-size:13px;font-family:inherit;color:var(--text-primary);background:var(--bg-card);outline:none;width:100%;min-width:0;min-height:40px}
        .disp-campo{flex:1 1 150px;min-width:0;display:flex;flex-direction:column;gap:3px}
        .disp-campo span{font-size:10.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--text-muted)}
        .disp-dia-row{flex-wrap:wrap;align-items:flex-end !important}
        .disp-quitar{width:32px;height:32px;border-radius:50%;border:none;background:var(--pink-light);color:var(--vencido,#A24B47);cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0}
        .disp-aviso{font-size:12px;line-height:1.45;font-weight:600;padding:8px 11px;border-radius:10px;margin:2px 0 6px;background:#FEF3C7;color:#8A5A00}
        .disp-aviso.mal{background:var(--pink-light);color:var(--vencido,#A24B47)}
        .a-aviso-horario{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 12px;padding:12px 14px;border-radius:14px;background:var(--pink-light);color:var(--vencido,#A24B47);font-size:13px;font-weight:600;line-height:1.45}
        .a-aviso-horario button{border:none;background:var(--accent);color:#fff;border-radius:999px;padding:8px 14px;font:700 12.5px inherit;cursor:pointer;font-family:inherit}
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
        <div className="a-header">
          <div>
            <div className="a-title">Agenda</div>
            <div className="a-periodo">{periodoLabel}</div>
          </div>
          <div className="a-right">
            <div className="a-tabs">
              <button className={`a-tab${vistaTab==='calendario'?' active':''}`} onClick={() => setVistaTab('calendario')}>Calendario</button>
              <button className={`a-tab${vistaTab==='carga'?' active':''}`} onClick={() => setVistaTab('carga')}><BarChart2 size={10}/>Carga</button>
              <button className={`a-tab${vistaTab==='cancelados'?' active':''}`} onClick={() => setVistaTab('cancelados')}><XCircle size={10}/>Cancelados</button>
            </div>

            {
            vistaTab === 'calendario' && (
              <div className="a-vista">
                <button className={`a-vista-btn${vista==='semana'?' active':''}`} onClick={() => setVista('semana')}>Semana</button>
                <button className={`a-vista-btn${vista==='mes'?' active':''}`} onClick={() => setVista('mes')}>Mes</button>
              </div>
            )}
            <div className="a-nav">
              <button className="a-nav-btn" onClick={navAnterior}><ChevronLeft size={12}/></button>
              <button className="a-hoy-btn" onClick={() => setFechaBase(new Date())}>Hoy</button>
              <button className="a-nav-btn" onClick={navSiguiente}><ChevronRight size={12}/></button>
            </div>
            <button className="a-bloqueo-btn" onClick={() => setModalBloqueo(true)}><Lock size={11}/>Bloquear</button>
            <button className="a-disp-btn" onClick={() => { setDispLocal([...disponibilidad]); setModalDisponibilidad(true) }}><Settings size={11}/>Disponibilidad</button>
          </div>
        </div>
        
        {problemasHorario(disponibilidad).some(x => x.bloquea) && (
          <div className="a-aviso-horario" role="alert">
            <span style={{flex:'1 1 220px'}}>Tus horarios de atención tienen algo raro (franjas que se pisan o que terminan antes de empezar). Tu página puede estar mostrando turnos que no querés.</span>
            <button onClick={() => { setDispLocal([...disponibilidad]); setModalDisponibilidad(true) }}>Revisar horarios</button>
          </div>
        )}
        {vistaTab === 'calendario' && (
          <div style={{
            background:'#EFF6FF', border:'0.5px solid #BFDBFE',
            borderRadius:'12px', padding:'9px 14px',
            fontSize:'11px', color:'#1D4ED8',
            display:'flex', alignItems:'center', gap:'8px',
            flexShrink: 0,
          }}>
            <span>📦</span>
            <span>Los servicios de tipo <strong>entrega</strong> no aparecen en esta vista. Podés verlos y gestionarlos desde el <a href="/dashboard" style={{color:'#2563EB',fontWeight:600,textDecoration:'none'}}>inicio →</a></span>
          </div>
        )}

        {vistaTab === 'calendario' && vista === 'semana' && !isMobile && (
          <div className="semana-outer">
            <div className="semana-headers">
              <div className="semana-corner"/>
              {diasSemana.map((dia, i) => (
                <div key={i} className="sdh">
                  <div className="sdh-dia">{['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'][i]}</div>
                  <div className={`sdh-num${formatDate(dia)===formatDate(hoy)?' hoy':''}`}>{dia.getDate()}</div>
                </div>
              ))}
            </div>
            <div className="semana-scroll">
              <div className="semana-grid">
                {HORAS.map(hora => (
                  <React.Fragment key={hora}>
                    <div className="hora-lbl">{hora}:00</div>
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
                            const c = COLORES_TIPO[b.tipo] || COLORES_TIPO.bloqueo
                            return (
                              <div key={b.id} className="bloqueo-chip" style={{background:c.bg,border:`1px dashed ${c.border}`}}>
                                <span className="bloqueo-chip-label" style={{color:c.text}}>🔒 {b.titulo}</span>
                                <span className="bloqueo-x" onClick={() => borrarBloqueo(b.id)}>×</span>
                              </div>
                            )
                          })}
                          {turnosHora.map((t, ti) => {
                            const colorBase = t.color || '#626B91'
                            const cs = { bg: colorBase + '22', text: colorBase }
                            const h = Math.max(((t.duracion||60)/60)*56-4, 22)
                            const minutos = parseInt(t.hora.split(':')[1] || '0')
                            const offsetTop = (minutos / 60) * 56
                            return (
                              <div key={t.id}
                                className={`turno-chip${arrastrando===t.id?' dragging':''}`}
                                style={{background:cs.bg,top:offsetTop+ti*2,height:`${h}px`,left:ti>0?`${3+ti*8}px`:'3px'}}
                                draggable
                                onDragStart={e => { e.dataTransfer.setData('turnoId',t.id); setArrastrando(t.id) }}
                                onDragEnd={() => setArrastrando(null)}
                                onClick={() => setTurnoSeleccionado(t)}>
                                <div className="tc-nombre" style={{color:cs.text}}>{t.paciente_nombre}</div>
                                <div className="tc-serv" style={{color:cs.text}}>{t.servicio_nombre}</div>
                                <div className="tc-hora" style={{color:cs.text}}>{t.hora}</div>
                              </div>
                            )
                          })}
                        </div>
                      )
                    })}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        )}
        {vistaTab === 'calendario' && isMobile && (
          <div style={{display:'flex',flexDirection:'column',gap:'8px',flex:1,overflowY:'auto'}}>
            {diasSemana.map((dia, di) => {
              const turnosDia = turnosDelDia(dia)
              const esHoy = formatDate(dia) === formatDate(hoy)
              return (
                <div key={di} style={{background:'var(--bg-card)',borderRadius:'16px',padding:'12px 14px',border:`0.5px solid ${esHoy?'var(--accent)':'var(--border-light)'}`,boxShadow:'0 2px 10px var(--shadow)'}}>
                  <div style={{display:'flex',alignItems:'center',gap:'8px',marginBottom:turnosDia.length>0?'10px':'0'}}>
                    <div style={{width:'32px',height:'32px',borderRadius:'50%',background:esHoy?'linear-gradient(135deg,var(--accent),var(--accent-2))':'var(--bg-input)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'13px',fontWeight:700,color:esHoy?'white':'var(--text-primary)',fontFamily:"'Manrope',sans-serif",flexShrink:0}}>{dia.getDate()}</div>
                    <div>
                      <div style={{fontSize:'12px',fontWeight:700,color:esHoy?'var(--accent)':'var(--text-primary)'}}>{DIAS_COMPLETO[dia.getDay()]}</div>
                      <div style={{fontSize:'10px',color:'var(--text-muted)'}}>{turnosDia.length === 0 ? 'Sin turnos' : `${turnosDia.length} turno${turnosDia.length>1?'s':''}`}</div>
                    </div>
                  </div>
                  {turnosDia.map((t, ti) => {
                    const colorBase = t.color || '#626B91'
                    return (
                      <div key={ti} style={{display:'flex',alignItems:'center',gap:'10px',background:colorBase+'15',borderRadius:'10px',padding:'8px 10px',marginBottom:'6px',border:`0.5px solid ${colorBase}33`,cursor:'pointer'}} onClick={() => setTurnoSeleccionado(t)}>
                        <div style={{width:'3px',height:'36px',borderRadius:'2px',background:colorBase,flexShrink:0}}/>
                        <div style={{flex:1,minWidth:0}}>
                          <div style={{fontSize:'12px',fontWeight:600,color:'var(--text-primary)',fontFamily:"'Manrope',sans-serif"}}>{t.paciente_nombre}</div>
                          <div style={{fontSize:'10px',color:'var(--text-muted)',marginTop:'1px'}}>{t.hora} · {t.duracion}min · {t.servicio_nombre}</div>
                        </div>
                        <div style={{fontSize:'10px',fontWeight:600,color:t.estado_pago==='pagado'?'#166534':t.estado_pago==='señado'?'#1E40AF':'#854D0E',padding:'3px 7px',borderRadius:'20px',background:t.estado_pago==='pagado'?'#DCFCE7':t.estado_pago==='señado'?'#DBEAFE':'#FEF9C3',flexShrink:0}}>
                          {t.estado_pago==='pagado'?'✓':t.estado_pago==='señado'?'💛':'⚡'}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })}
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
                  {franjasDia.map((franja, fi) => {
                    const cambiar = (campo: 'hora_inicio' | 'hora_fin', valor: string) => {
                      const franjaTarget = dispLocal.filter(p => p.dia_semana === dia)[fi]
                      setDispLocal(prev => prev.map(x => x === franjaTarget ? { ...x, [campo]: valor } : x))
                    }
                    const fin = franja.hora_fin === '00:00' ? '24:00' : franja.hora_fin
                    return (
                    <div key={fi} className="disp-dia-row" style={{marginBottom:'6px'}}>
                      <label className="disp-campo"><span>Desde</span><select className="disp-hora" aria-label={`${DIAS_COMPLETO[dia]}: desde`} value={franja.hora_inicio} disabled={!estaActivo} onChange={e => cambiar('hora_inicio', e.target.value)}>
                        {conActual(OPC_INICIO, franja.hora_inicio).map(o => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
                      </select></label>
                      <label className="disp-campo"><span>Hasta</span><select className="disp-hora" aria-label={`${DIAS_COMPLETO[dia]}: hasta`} value={fin} disabled={!estaActivo} onChange={e => cambiar('hora_fin', e.target.value)}>
                        {conActual(OPC_FIN, fin).map(o => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
                      </select></label>
                      {franjasDia.length > 1 && (
                        <button aria-label="Quitar esta franja" onClick={() => setDispLocal(prev => {
                          const franjasDiaActual = prev.filter(p => p.dia_semana===dia)
                          const franjaABorrar = franjasDiaActual[fi]
                          return prev.filter(x => x !== franjaABorrar)
                        })}
                          className="disp-quitar">
                          ×
                        </button>
                      )}
                    </div>
                    )
                  })}
                  {estaActivo && problemasHorario(dispLocal).filter(x => x.dia === dia).map((x, k) => (
                    <div key={k} role={x.bloquea ? 'alert' : undefined} className={'disp-aviso' + (x.bloquea ? ' mal' : '')}>{x.texto}</div>
                  ))}
                  {estaActivo && (
                    <button onClick={() => setDispLocal(prev => {
                      // la franja nueva arranca donde termina la última del día (así no se pisan); si no entra, 18 a 20
                      const fines = prev.filter(x => x.dia_semana === dia).map(x => finDe(x.hora_fin)).filter((m): m is number => m !== null)
                      const desde = fines.length ? Math.max(...fines) : 540
                      const ini = desde <= 1380 ? desde : 1080, hasta = Math.min(ini + 180, 1440)
                      return [...prev, { dia_semana: dia, hora_inicio: aHora(ini), hora_fin: hasta === 1440 ? '24:00' : aHora(hasta), activo: true, esNueva: true }]
                    })}
                      style={{fontSize:'11px',color:'var(--accent)',background:'transparent',border:'0.5px solid var(--accent)',borderRadius:'8px',padding:'4px 10px',cursor:'pointer',fontFamily:'inherit',marginTop:'4px'}}>
                      + Agregar franja
                    </button>
                  )}
                </div>
              )
            })}
            <button className="save-btn" style={{marginTop:'8px'}} onClick={guardarDisponibilidad} disabled={guardandoDisp || problemasHorario(dispLocal).some(x => x.bloquea)}>
              {guardandoDisp ? 'Guardando...' : 'Guardar disponibilidad'}
            </button>
          </div>
        </div>
      )}
    </>
  )
}