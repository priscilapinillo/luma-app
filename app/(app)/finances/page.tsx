'use client'

import { useEffect, useState, useMemo } from 'react'
import { TrendingUp, DollarSign, Clock, Users, Award, Target, AlertCircle, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, List, GraduationCap } from 'lucide-react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'

type Sesion = {
  id: string; fecha: string; hora: string
  servicio_nombre: string; precio: number
  estado_pago: string; sena: number; duracion: number
  patient_id: string
  moneda?: string | null; precio_usd?: number | null
}

type PagoCurso = {
  id: string; monto: number; fecha: string
  metodo: string; tipo: string; course_id: string | null
  monto_usd?: number | null
}

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

function formatPesos(n: number) {
  return '$' + Math.round(n).toLocaleString('es-AR')
}
function formatPesosCorto(n: number) {
  if (n >= 1000000) return '$' + (n/1000000).toFixed(1).replace('.0','') + 'M'
  if (n >= 1000) return '$' + (n/1000).toFixed(0) + 'k'
  return '$' + Math.round(n)
}

// 'YYYY-MM-DD' se lee como fecha local (si no, el día 1 cae en el mes anterior por la zona horaria)
function parseFecha(f: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(f) ? new Date(f + 'T00:00:00') : new Date(f)
}

// rango [inicio, fin] del período elegido, corrido `offset` semanas / meses / años
function rangoPeriodo(periodo: 'semana' | 'mes' | 'anio', offset: number) {
  const ahora = new Date()
  if (periodo === 'semana') {
    const inicio = new Date(ahora); inicio.setDate(ahora.getDate() - ahora.getDay() + offset * 7); inicio.setHours(0,0,0,0)
    const fin = new Date(inicio); fin.setDate(inicio.getDate() + 6); fin.setHours(23,59,59,999)
    return { inicio, fin }
  }
  if (periodo === 'mes') {
    return {
      inicio: new Date(ahora.getFullYear(), ahora.getMonth() + offset, 1),
      fin: new Date(ahora.getFullYear(), ahora.getMonth() + offset + 1, 0, 23, 59, 59, 999),
    }
  }
  return {
    inicio: new Date(ahora.getFullYear() + offset, 0, 1),
    fin: new Date(ahora.getFullYear() + offset, 11, 31, 23, 59, 59, 999),
  }
}

function pct(actual: number, anterior: number) {
  if (anterior === 0) return actual > 0 ? 100 : 0
  return Math.round(((actual - anterior) / anterior) * 100)
}

export default function FinanzasPage() {
  const hoy = new Date()
  const [sesiones, setSesiones] = useState<Sesion[]>([])
  // turnos cobrados en dólares: van aparte y NUNCA se suman a los pesos
  const [sesionesUSD, setSesionesUSD] = useState<Sesion[]>([])
  const [pacientes, setPacientes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [periodo, setPeriodo] = useState<'semana' | 'mes' | 'anio'>('mes')
  const [offset, setOffset] = useState(0)
  const [mpSinCompletar, setMpSinCompletar] = useState<any[]>([])
  const [detalleAbierto, setDetalleAbierto] = useState(false)
  const [pagosCursos, setPagosCursos] = useState<PagoCurso[]>([])
  const [cursosMap, setCursosMap] = useState<Record<string, string>>({})
  const [hayMembresias, setHayMembresias] = useState(false)
  const [meta, setMeta] = useState<number>(0)
  const [metaInput, setMetaInput] = useState<string>('')
  const [editandoMeta, setEditandoMeta] = useState(false)

  useEffect(() => { cargarDatos() }, [])

  async function cargarDatos() {
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || !user.email) {
        window.location.href = '/auth/login'
        return
      }

      const [{ data: sess }, { data: pacs }, { data: pagosC }, { data: misCursos }] = await Promise.all([
        supabase.from('sessions').select('*, public_bookings(estado)').eq('user_id', user.id).order('fecha', { ascending: true }),
        supabase.from('patients').select('id,nombre,apellido').eq('user_id', user.id),
        supabase.from('course_payments').select('*').eq('terapeuta_id', user.id),
        supabase.from('courses').select('id,titulo').eq('user_id', user.id),
      ])

      // MEMBRESÍAS: sus cobros se suman a los de cursos con su propio nombre ("Membresía · …").
      // No se cuentan dos veces: dar acceso a los cursos de una membresía no anota nada en course_payments.
      // Si la tabla todavía no existe o falla, Finanzas sigue igual sin ellas (nunca se rompe la página).
      let pagosM: PagoCurso[] = []
      const mapM: Record<string, string> = {}
      try {
        const [{ data: pm, error: epm }, { data: mm }] = await Promise.all([
          supabase.from('membresia_pagos').select('id, membresia_id, monto, monto_usd, fecha, metodo').eq('user_id', user.id),
          supabase.from('membresias').select('id, nombre').eq('user_id', user.id),
        ])
        if (!epm && pm) {
          ;(mm || []).forEach((m: { id: string; nombre: string }) => { mapM['memb:' + m.id] = 'Membresía · ' + (m.nombre || 'sin nombre') })
          pagosM = pm.map((p: any) => ({ ...p, course_id: 'memb:' + p.membresia_id, membresia: true }))
        }
      } catch {}
      setPagosCursos([...(pagosC || []), ...pagosM])
      setHayMembresias(pagosM.length > 0)
      if (misCursos || pagosM.length) {
        const mapC: Record<string, string> = { ...mapM }
        ;(misCursos || []).forEach((c: { id: string; titulo: string }) => { mapC[c.id] = c.titulo })
        setCursosMap(mapC)
      }

      // las sesiones canceladas no cuentan (igual que en el Dashboard)
      if (sess) {
        // los pagos con Mercado Pago que la clienta no terminó no son plata pendiente: se muestran aparte y no suman
        const esMPSinCompletar = (s: any) => s.metodo_pago === 'mercadopago' && s.estado_pago === 'pendiente' && (s.public_bookings?.length || 0) > 0
        const todas = sess.filter((s: any) => s.estado_sesion !== 'cancelada')
        setSesionesUSD(todas.filter((s: any) => s.moneda === 'USD'))
        const validas = todas.filter((s: any) => s.moneda !== 'USD')
        setSesiones(validas.filter((s: any) => !esMPSinCompletar(s)))
        setMpSinCompletar(validas.filter(esMPSinCompletar))
      }
      if (pacs) {
        const map: Record<string, string> = {}
        pacs.forEach(p => { map[p.id] = `${p.nombre} ${p.apellido}`.trim() })
        setPacientes(map)
      }

      const metaGuardada = localStorage.getItem('luma_meta_mensual')
      if (metaGuardada) setMeta(Number(metaGuardada))

    } catch (err) {
      console.error('Error cargando:', err)
    } finally {
      setLoading(false)
    }
  }

  function guardarMeta() {
    const valor = Number(metaInput)
    if (!valor || valor <= 0) return
    setMeta(valor)
    localStorage.setItem('luma_meta_mensual', String(valor))
    setEditandoMeta(false)
    setMetaInput('')
  }

  function cambiarPeriodo(p: 'semana' | 'mes' | 'anio') {
    setPeriodo(p)
    setOffset(0)
    setDetalleAbierto(false)
  }

  // desde la vista Año: tocar una barra abre ese mes completo
  function abrirMes(anio: number, mes: number) {
    const ahora = new Date()
    setPeriodo('mes')
    setOffset((anio - ahora.getFullYear()) * 12 + (mes - ahora.getMonth()))
    setDetalleAbierto(false)
  }

  const rangoActual = useMemo(() => rangoPeriodo(periodo, offset), [periodo, offset])

  const { sesionesActual, sesionesAnterior } = useMemo(() => {
    const actual = rangoPeriodo(periodo, offset)
    const anterior = rangoPeriodo(periodo, offset - 1)
    const filtrar = (ini: Date, fin: Date) =>
      sesiones.filter(s => { const f = parseFecha(s.fecha); return f >= ini && f <= fin })
    return { sesionesActual: filtrar(actual.inicio, actual.fin), sesionesAnterior: filtrar(anterior.inicio, anterior.fin) }
  }, [sesiones, periodo, offset])

  // pagos de cursos del período (solo lo cobrado de verdad: lo pendiente no está en esta tabla)
  const { pagosActual, pagosAnterior } = useMemo(() => {
    const actual = rangoPeriodo(periodo, offset)
    const anterior = rangoPeriodo(periodo, offset - 1)
    const filtrar = (ini: Date, fin: Date) =>
      pagosCursos.filter(p => { const f = new Date(p.fecha); return f >= ini && f <= fin })
    return { pagosActual: filtrar(actual.inicio, actual.fin), pagosAnterior: filtrar(anterior.inicio, anterior.fin) }
  }, [pagosCursos, periodo, offset])
  const cursosCobrado = pagosActual.reduce((a, p) => a + (Number(p.monto) || 0), 0)
  // dólares del período (turnos confirmados + pagos de cursos en USD), siempre aparte de los pesos
  const usdDelPeriodo = useMemo(() => {
    const { inicio, fin } = rangoPeriodo(periodo, offset)
    const enRango = (f: Date) => f >= inicio && f <= fin
    const ses = sesionesUSD.filter(s => enRango(parseFecha(s.fecha)))
    const cobradoSes = ses.filter(s => s.estado_pago === 'pagado').reduce((a, s) => a + (Number(s.precio_usd) || 0), 0)
    const pendienteSes = ses.filter(s => s.estado_pago !== 'pagado').reduce((a, s) => a + (Number(s.precio_usd) || 0), 0)
    const cursos = pagosCursos.filter(p => Number(p.monto_usd) > 0 && enRango(new Date(p.fecha))).reduce((a, p) => a + (Number(p.monto_usd) || 0), 0)
    return { cobrado: cobradoSes + cursos, pendiente: pendienteSes, sesiones: ses.length, cursos }
  }, [sesionesUSD, pagosCursos, periodo, offset])
  const hayUSD = sesionesUSD.length > 0 || pagosCursos.some(p => Number(p.monto_usd) > 0)
  const formatUSD = (n: number) => 'USD ' + (Math.round(n * 100) / 100).toLocaleString('es-AR')
  const cursosCobradoAnterior = pagosAnterior.reduce((a, p) => a + (Number(p.monto) || 0), 0)

  const cobradoSesiones = sesionesActual.filter(s => s.estado_pago === 'pagado').reduce((a, s) => a + (s.precio || 0), 0)
  const cobrado = cobradoSesiones + cursosCobrado
  const pendiente = sesionesActual.filter(s => s.estado_pago === 'pendiente').reduce((a, s) => a + (s.precio || 0), 0)
  const senas = sesionesActual.filter(s => s.estado_pago === 'señado').reduce((a, s) => a + (s.sena || 0), 0)
  const senasRestantes = sesionesActual.filter(s => s.estado_pago === 'señado').reduce((a, s) => a + ((s.precio || 0) - (s.sena || 0)), 0)
  const facturado = sesionesActual.reduce((a, s) => a + (s.precio || 0), 0)
  const ticketPromedio = sesionesActual.length > 0 ? facturado / sesionesActual.length : 0
  const horasTrabajadas = sesionesActual.reduce((a, s) => a + ((s.duracion || 60) / 60), 0)
  const ingresoPorHora = horasTrabajadas > 0 ? cobradoSesiones / horasTrabajadas : 0
  const cobradoAnterior = sesionesAnterior.filter(s => s.estado_pago === 'pagado').reduce((a, s) => a + (s.precio || 0), 0) + cursosCobradoAnterior
  const facturadoTotal = facturado + cursosCobrado
  const hayCursos = Object.keys(cursosMap).length > 0 || pagosCursos.length > 0

  const evolucion = useMemo(() => {
    const resultado: { label: string; cobrado: number; total: number; cursos: number; anio?: number; mes?: number }[] = []
    if (periodo === 'anio') {
      // los 12 meses del año elegido
      const anio = rangoActual.inicio.getFullYear()
      for (let mes = 0; mes < 12; mes++) {
        const sessMes = sesiones.filter(s => { const f = parseFecha(s.fecha); return f.getFullYear() === anio && f.getMonth() === mes })
        const cursosMes = pagosCursos.filter(p => { const f = new Date(p.fecha); return f.getFullYear() === anio && f.getMonth() === mes })
          .reduce((a, p) => a + (Number(p.monto) || 0), 0)
        resultado.push({
          label: MESES[mes].slice(0,3),
          cobrado: sessMes.filter(s => s.estado_pago === 'pagado').reduce((a, s) => a + (s.precio||0), 0) + cursosMes,
          total: sessMes.length,
          cursos: cursosMes,
          anio, mes,
        })
      }
      return resultado
    }
    // cada día de la semana o del mes elegido
    const dia = new Date(rangoActual.inicio)
    while (dia <= rangoActual.fin) {
      const fecha = new Date(dia); fecha.setHours(0,0,0,0)
      const fechaFin = new Date(fecha); fechaFin.setHours(23,59,59,999)
      const sessDia = sesiones.filter(s => { const f = parseFecha(s.fecha); return f >= fecha && f <= fechaFin })
      const cursosDia = pagosCursos.filter(p => { const f = new Date(p.fecha); return f >= fecha && f <= fechaFin })
        .reduce((a, p) => a + (Number(p.monto) || 0), 0)
      resultado.push({
        label: periodo === 'semana' ? ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'][fecha.getDay()] : String(fecha.getDate()),
        cobrado: sessDia.filter(s => s.estado_pago === 'pagado').reduce((a, s) => a + (s.precio||0), 0) + cursosDia,
        total: sessDia.length,
        cursos: cursosDia,
      })
      dia.setDate(dia.getDate() + 1)
    }
    return resultado
  }, [sesiones, pagosCursos, periodo, rangoActual])

  const maxEvolucion = Math.max(...evolucion.map(e => e.cobrado), 1)

  const porServicio = useMemo(() => {
    const mapa: Record<string, { sesiones: number; cobrado: number; pendiente: number }> = {}
    sesionesActual.forEach(s => {
      const nombre = s.servicio_nombre || 'Sin servicio'
      if (!mapa[nombre]) mapa[nombre] = { sesiones: 0, cobrado: 0, pendiente: 0 }
      mapa[nombre].sesiones++
      if (s.estado_pago === 'pagado') mapa[nombre].cobrado += (s.precio || 0)
      if (s.estado_pago === 'pendiente') mapa[nombre].pendiente += (s.precio || 0)
    })
    return Object.entries(mapa).map(([nombre, data]) => ({ nombre, ...data })).sort((a, b) => b.sesiones - a.sesiones)
  }, [sesionesActual])

  const maxServicio = Math.max(...porServicio.map(s => s.sesiones), 1)

  const porCurso = useMemo(() => {
    const mapa: Record<string, { pagos: number; cobrado: number }> = {}
    pagosActual.forEach(p => {
      const nombre = (p.course_id && cursosMap[p.course_id]) || (String(p.course_id || '').startsWith('memb:') ? 'Membresía eliminada' : 'Curso eliminado')
      if (!mapa[nombre]) mapa[nombre] = { pagos: 0, cobrado: 0 }
      mapa[nombre].pagos++
      mapa[nombre].cobrado += Number(p.monto) || 0
    })
    return Object.entries(mapa).map(([nombre, data]) => ({ nombre, ...data })).sort((a, b) => b.cobrado - a.cobrado)
  }, [pagosActual, cursosMap])


  const porCliente = useMemo(() => {
    const mapa: Record<string, { sesiones: number; cobrado: number; ultima: string }> = {}
    sesionesActual.forEach(s => {
      const nombre = pacientes[s.patient_id] || 'Desconocido'
      if (!mapa[nombre]) mapa[nombre] = { sesiones: 0, cobrado: 0, ultima: s.fecha }
      mapa[nombre].sesiones++
      if (s.estado_pago === 'pagado') mapa[nombre].cobrado += (s.precio || 0)
      if (parseFecha(s.fecha) > parseFecha(mapa[nombre].ultima)) mapa[nombre].ultima = s.fecha
    })
    return Object.entries(mapa).map(([nombre, data]) => ({ nombre, ...data })).sort((a, b) => b.cobrado - a.cobrado).slice(0, 6)
  }, [sesionesActual, pacientes])

  const agendaEconomica = useMemo(() => {
    const dias = []
    for (let i = 0; i < 7; i++) {
      const fecha = new Date(); fecha.setDate(fecha.getDate() + i); fecha.setHours(0,0,0,0)
      const fechaFin = new Date(fecha); fechaFin.setHours(23,59,59,999)
      const sessDia = sesiones.filter(s => { const f = parseFecha(s.fecha); return f >= fecha && f <= fechaFin })
      dias.push({
        label: i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'][fecha.getDay()],
        fecha: fecha.toLocaleDateString('es-AR', { day:'numeric', month:'short' }),
        proyectado: sessDia.reduce((a, s) => a + (s.precio || 0), 0),
        sesiones: sessDia.length,
        cobrado: sessDia.filter(s => s.estado_pago === 'pagado').reduce((a, s) => a + (s.precio||0), 0),
      })
    }
    return dias
  }, [sesiones])

  const maxAgenda = Math.max(...agendaEconomica.map(d => d.proyectado), 1)
  const pctMeta = meta > 0 ? Math.min(Math.round((cobrado / meta) * 100), 100) : 0
  const sesionesParaMeta = meta > 0 && ticketPromedio > 0 ? Math.ceil((meta - cobrado) / ticketPromedio) : 0
  const periodoLabel = (() => {
    const ini = rangoActual.inicio
    if (periodo === 'semana') {
      if (offset === 0) return 'Esta semana'
      if (offset === -1) return 'Semana pasada'
      return `Semana del ${ini.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}`
    }
    if (periodo === 'mes') return ini.getFullYear() === hoy.getFullYear() ? MESES[ini.getMonth()] : `${MESES[ini.getMonth()]} ${ini.getFullYear()}`
    return String(ini.getFullYear())
  })()
  const textoAnterior = periodo === 'semana' ? 'vs semana anterior' : periodo === 'mes' ? 'vs mes anterior' : 'vs año anterior'
  const sesionesDetalle = [...sesionesActual].sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')))
  const ESTADO_PAGO: Record<string, { txt: string; color: string }> = {
    pagado: { txt: 'Pagado', color: '#059669' },
    pendiente: { txt: 'Pendiente', color: '#D97706' },
    'señado': { txt: 'Señado', color: '#2563EB' },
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
        .fw{height:100vh;overflow-y:auto;font-family:'Inter',sans-serif;background:var(--bg);padding:20px 24px;overflow-x:hidden}
@media(max-width:768px){
  .fw{height:auto;min-height:100vh;padding:14px 12px 96px;overflow-x:hidden;width:100%}
  .f-header{flex-direction:column;gap:12px;align-items:stretch;margin-bottom:18px}
  .f-periodo{width:100%}
  .f-per-btn{flex:1;text-align:center;padding:8px;font-size:12px}
  .f-nav{justify-content:space-between}
  .f-nav-label{flex:1;min-width:0}

  .resumen-grid{grid-template-columns:1fr;gap:8px}
  .r-card{padding:14px 16px}
  .r-card-value{font-size:24px}

  .resumen-grid-2{grid-template-columns:1fr 1fr;gap:8px;margin-bottom:18px}
  .r2-card{padding:12px;min-width:0}
  .r2-icon{width:28px;height:28px;margin-bottom:8px}
  .r2-val{font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .r2-lbl{font-size:10px}

  .evol-section,.serv-section,.cli-section,.agenda-section,.meta-section,.det-section{padding:14px;border-radius:16px;margin-bottom:16px}
  .evol-bars{gap:2px;height:90px;overflow-x:auto;scrollbar-width:none;padding-top:24px}
  .evol-bars::-webkit-scrollbar{display:none}
  .evol-bar-wrap{min-width:18px;flex-shrink:0}
  .evol-label{font-size:8px}

  .serv-item{display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:4px 8px;align-items:center}
  .serv-pos{grid-row:1 / span 2}
  .serv-name{grid-column:2;grid-row:1;min-width:0;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .serv-money{grid-column:3;grid-row:1;min-width:0;font-size:12px}
  .serv-bar-wrap{grid-column:2;grid-row:2;min-width:0}
  .serv-count{grid-column:3;grid-row:2;min-width:0;font-size:10px;color:var(--text-muted)}

  .cli-grid{grid-template-columns:1fr 1fr !important;gap:8px}
  .cli-card{padding:10px;min-width:0}
  .cli-name{font-size:12px}
  .cli-stats{gap:12px}
  .cli-stat-val{font-size:13px}

  .agenda-grid{display:flex;overflow-x:auto;gap:6px;padding-bottom:6px;scrollbar-width:none}
  .agenda-grid::-webkit-scrollbar{display:none}
  .agenda-dia{min-width:78px;flex-shrink:0;padding:10px 6px}
  .agenda-dia-monto{font-size:12px}

  .meta-row{flex-direction:column;align-items:flex-start;gap:10px}
  .meta-amounts{flex-wrap:wrap;gap:4px}
  .meta-actual{font-size:22px}
  .meta-info{grid-template-columns:1fr;gap:6px}
  .meta-input-wrap{flex-wrap:wrap}
  .meta-input{min-width:100%}
  .z-label{font-size:10px}
}
        .f-header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:24px}
        .f-title{font-size:22px;font-weight:800;color:var(--text-primary);letter-spacing:-0.5px;font-family:'Manrope',sans-serif}
        .f-sub{font-size:12px;color:var(--text-muted);margin-top:3px}
        .f-periodo{display:flex;gap:4px;background:var(--bg-card);padding:4px;border-radius:12px;border:0.5px solid var(--border-light);box-shadow:0 2px 8px var(--shadow)}
        .f-per-btn{padding:7px 16px;border-radius:9px;font-size:12px;font-weight:600;cursor:pointer;border:none;background:transparent;color:var(--text-muted);font-family:inherit;transition:all 0.15s}
        .f-per-btn.active{background:linear-gradient(135deg,var(--accent),var(--accent-2));color:white;box-shadow:0 2px 8px rgba(var(--accent-rgb),0.25)}

        .z-label{font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:12px;display:flex;align-items:center;gap:6px}

        .resumen-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:16px}
        .r-card{background:var(--bg-card);border-radius:18px;padding:16px 18px;border:0.5px solid var(--border-light);box-shadow:0 2px 12px var(--shadow)}
        .r-card.accent{background:linear-gradient(135deg,var(--accent),var(--accent-2));border:none;box-shadow:0 6px 20px rgba(var(--accent-rgb),0.3)}
        .r-card-label{font-size:10px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px}
        .r-card.accent .r-card-label{color:rgba(255,255,255,0.7)}
        .r-card-value{font-size:22px;font-weight:800;color:var(--text-primary);letter-spacing:-0.5px;line-height:1;font-family:'Manrope',sans-serif}
        .r-card.accent .r-card-value{color:white}
        .r-card-delta{display:flex;align-items:center;gap:4px;font-size:11px;margin-top:6px}
        .delta-up{color:#059669}
        .delta-down{color:#EF4444}
        .delta-neutral{color:var(--text-muted)}
        .r-card-sub{font-size:11px;color:var(--text-muted);margin-top:4px}
        .r-card.accent .r-card-sub{color:rgba(255,255,255,0.6)}

        .resumen-grid-2{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:24px}
        .r2-card{background:var(--bg-card);border-radius:16px;padding:13px 15px;border:0.5px solid var(--border-light);box-shadow:0 2px 10px var(--shadow)}
        .r2-icon{width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;margin-bottom:10px}
        .r2-val{font-size:18px;font-weight:800;color:var(--text-primary);letter-spacing:-0.3px;line-height:1;font-family:'Manrope',sans-serif}
        .r2-lbl{font-size:10px;color:var(--text-muted);margin-top:3px}

        .evol-section{background:var(--bg-card);border-radius:20px;padding:20px 22px;box-shadow:0 4px 20px var(--shadow);border:0.5px solid var(--border-light);margin-bottom:24px}
        .evol-bars{display:flex;align-items:flex-end;gap:4px;height:100px;margin-top:16px}
        .evol-bar-wrap{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px}
        .evol-bar{width:100%;border-radius:6px 6px 0 0;background:linear-gradient(180deg,var(--accent),var(--accent-2));transition:height 0.5s ease;min-height:3px;cursor:pointer;position:relative}
        .evol-bar:hover{background:linear-gradient(180deg,var(--accent-strong),var(--accent))}
        .evol-bar.empty{background:var(--accent-light)}
        .evol-label{font-size:9px;color:var(--text-muted);text-align:center;white-space:nowrap}
        .evol-tooltip{position:absolute;bottom:calc(100% + 6px);left:50%;transform:translateX(-50%);background:var(--text-primary);color:var(--bg);font-size:10px;padding:4px 8px;border-radius:6px;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity 0.15s}
        .evol-bar:hover .evol-tooltip{opacity:1}

        .serv-section{background:var(--bg-card);border-radius:20px;padding:20px 22px;box-shadow:0 4px 20px var(--shadow);border:0.5px solid var(--border-light);margin-bottom:24px}
        .serv-list{display:flex;flex-direction:column;gap:10px;margin-top:14px}
        .serv-item{display:flex;align-items:center;gap:12px}
        .serv-pos{width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;flex-shrink:0}
        .serv-pos.top{background:linear-gradient(135deg,var(--accent),var(--accent-2));color:white}
        .serv-pos.rest{background:var(--accent-light);color:var(--text-secondary)}
        .serv-name{font-size:13px;font-weight:600;color:var(--text-primary);min-width:160px}
        .serv-bar-wrap{flex:1;height:8px;background:var(--accent-light);border-radius:20px;overflow:hidden}
        .serv-bar{height:100%;background:linear-gradient(90deg,var(--accent),var(--accent-2));border-radius:20px;transition:width 0.6s ease}
        .serv-count{font-size:12px;font-weight:600;color:var(--text-primary);min-width:60px;text-align:right}
        .serv-money{font-size:11px;color:#059669;font-weight:600;min-width:80px;text-align:right}

        .rk-list{margin-top:16px;display:flex;flex-direction:column}
        .rk-item{display:flex;gap:12px;position:relative;padding-bottom:18px}
        .rk-item:last-child{padding-bottom:0}
        .rk-item:not(:last-child)::before{content:'';position:absolute;left:15px;top:34px;bottom:2px;width:1.5px;background:var(--border-light)}
        .rk-num{width:32px;height:32px;border-radius:50%;border:1.5px solid var(--border);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;color:var(--text-secondary);background:var(--bg-card);flex-shrink:0;position:relative;z-index:1;font-family:'Manrope',sans-serif}
        .rk-num.top{background:linear-gradient(135deg,var(--accent),var(--accent-2));border:none;color:white;box-shadow:0 3px 10px rgba(var(--accent-rgb),0.3)}
        .rk-body{min-width:0;flex:1;padding-top:5px}
        .rk-nombre{font-size:14px;font-weight:700;color:var(--text-primary);line-height:1.3;overflow-wrap:anywhere}
        .rk-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:6px}
        .rk-pill{display:inline-block;font-size:11px;font-weight:600;padding:3px 10px;border-radius:20px;background:var(--accent-light);color:var(--accent)}
        .rk-total{font-size:12px;font-weight:700;color:#059669}
        .rk-pend{font-size:11px;color:#D97706;font-weight:600}
        html.dark .rk-total{color:#6EE7B7}

        .cli-section{background:var(--bg-card);border-radius:20px;padding:20px 22px;box-shadow:0 4px 20px var(--shadow);border:0.5px solid var(--border-light);margin-bottom:24px}
        .cli-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;margin-top:14px}
        .cli-card{background:var(--bg-input);border-radius:14px;padding:14px;border:0.5px solid var(--border-light);text-align:left}
        .cli-avatar{width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,var(--accent-light),var(--border));display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;color:var(--accent);margin-bottom:10px}
        .cli-name{font-size:13px;font-weight:600;color:var(--text-primary);margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .cli-stats{display:flex;justify-content:flex-start;align-items:flex-start;gap:18px;flex-wrap:wrap;text-align:left}
        .cli-stat-val{font-size:14px;font-weight:700;color:var(--text-primary)}
        .cli-stat-lbl{font-size:9px;color:var(--text-muted);margin-top:1px}
        .cli-ultima{font-size:10px;color:var(--text-muted);margin-top:8px}

        .agenda-section{background:var(--bg-card);border-radius:20px;padding:20px 22px;box-shadow:0 4px 20px var(--shadow);border:0.5px solid var(--border-light);margin-bottom:24px}
        .agenda-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:8px;margin-top:14px}
        .agenda-dia{border-radius:14px;padding:12px 10px;text-align:center;border:0.5px solid var(--border-light);background:var(--bg-input);transition:all 0.15s}
        .agenda-dia.hoy{border-color:var(--accent);background:var(--accent-light)}
        .agenda-dia.vacio{opacity:0.6}
        .agenda-dia-label{font-size:11px;font-weight:700;color:var(--text-primary);margin-bottom:2px}
        .agenda-dia-fecha{font-size:9px;color:var(--text-muted);margin-bottom:8px}
        .agenda-dia-monto{font-size:14px;font-weight:800;color:var(--text-primary);letter-spacing:-0.3px;font-family:'Manrope',sans-serif}
        .agenda-dia.hoy .agenda-dia-monto{color:var(--accent)}
        .agenda-dia-scount{font-size:10px;color:var(--text-muted);margin-top:2px}
        .agenda-dia-bar{height:3px;border-radius:3px;background:linear-gradient(90deg,var(--accent),var(--accent-2));margin-top:8px}

        .meta-section{background:var(--bg-card);border-radius:20px;padding:20px 22px;box-shadow:0 4px 20px var(--shadow);border:0.5px solid var(--border-light);margin-bottom:24px}
        .meta-row{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px}
        .meta-amounts{display:flex;gap:24px;align-items:baseline}
        .meta-actual{font-size:28px;font-weight:800;color:var(--text-primary);letter-spacing:-1px;font-family:'Manrope',sans-serif}
        .meta-de{font-size:14px;color:var(--text-muted);margin:0 4px}
        .meta-total{font-size:18px;font-weight:600;color:var(--text-muted);font-family:'Manrope',sans-serif}
        .meta-edit-btn{padding:7px 14px;border-radius:10px;background:var(--accent-light);color:var(--accent);border:none;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit}
        .meta-edit-btn:hover{background:var(--accent-hover)}
        .meta-bar-wrap{height:12px;background:var(--accent-light);border-radius:20px;overflow:hidden;margin-bottom:14px}
        .meta-bar{height:100%;background:linear-gradient(90deg,var(--accent),var(--accent-2));border-radius:20px;transition:width 0.8s ease}
        .meta-bar.goal{background:linear-gradient(90deg,#10B981,#34D399)}
        .meta-info{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
        .meta-info-item{background:var(--bg-input);border-radius:10px;padding:10px 12px;border:0.5px solid var(--border-light)}
        .meta-info-label{font-size:9px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px}
        .meta-info-val{font-size:14px;font-weight:700;color:var(--text-primary);font-family:'Manrope',sans-serif}
        .meta-input-wrap{display:flex;gap:8px;margin-bottom:16px}
        .meta-input{flex:1;padding:9px 12px;border-radius:10px;border:0.5px solid var(--border);font-size:13px;font-family:inherit;color:var(--text-primary);background:var(--bg-input);outline:none}
        .meta-input:focus{border-color:var(--accent)}
        .meta-save-btn{padding:9px 18px;border-radius:10px;background:linear-gradient(135deg,var(--accent),var(--accent-2));color:white;border:none;font-size:13px;font-weight:600;cursor:pointer;font-family:inherit}
        .meta-empty{text-align:center;padding:20px;color:var(--text-muted);font-size:12px}

        .f-nav{display:flex;align-items:center;gap:6px;margin-top:6px;flex-wrap:wrap}
        .f-nav-btn{width:26px;height:26px;border-radius:8px;border:0.5px solid var(--border-light);background:var(--bg-card);color:var(--text-primary);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
        .f-nav-btn:hover{border-color:var(--accent);color:var(--accent)}
        .f-nav-label{font-size:13px;font-weight:700;color:var(--text-primary);min-width:110px;text-align:center;font-family:'Manrope',sans-serif}
        .f-nav-hoy{font-size:11px;font-weight:600;color:var(--accent);background:var(--accent-light);border:none;border-radius:8px;padding:5px 10px;cursor:pointer;font-family:inherit}
        .evol-hint{font-size:10px;color:var(--text-muted);margin-top:4px}
        .det-section{background:var(--bg-card);border-radius:20px;padding:20px 22px;box-shadow:0 4px 20px var(--shadow);border:0.5px solid var(--border-light);margin-bottom:24px}
        .det-toggle{display:flex;justify-content:space-between;align-items:center;width:100%;background:none;border:none;padding:0;cursor:pointer;font-family:inherit}
        .det-list{margin-top:14px;display:flex;flex-direction:column;max-height:340px;overflow-y:auto;overscroll-behavior:contain;padding-right:4px}
        .lista-scroll{max-height:300px;overflow-y:auto;overscroll-behavior:contain;padding-right:4px}
        .det-row{display:grid;grid-template-columns:90px 1fr 1fr 90px 80px;gap:10px;align-items:center;padding:9px 0;border-bottom:0.5px solid var(--border-light);font-size:12px;color:var(--text-primary)}
        .det-row:last-child{border-bottom:none}
        .det-fecha{color:var(--text-muted);font-size:11px}
        .det-monto{text-align:right;font-weight:700;font-family:'Manrope',sans-serif}
        .det-estado{text-align:right;font-size:11px;font-weight:700}
        @media(max-width:768px){
          .det-list{max-height:480px}
          .det-row{grid-template-columns:1fr auto;gap:2px 10px;padding:10px 0}
          .det-row .det-serv{grid-column:1}
          .det-row .det-monto{grid-row:1;grid-column:2}
          .det-row .det-estado{grid-column:2}
        }
        html.dark .r2-icon-purple{background:var(--accent-light) !important}
        html.dark .r2-icon-green{background:#052015 !important}
        html.dark .r2-icon-yellow{background:#1A1200 !important}
        html.dark .serv-money{color:#6EE7B7}
      `}</style>

      <div className="fw">
        <div className="f-header">
          <div>
            <div className="f-title">Finanzas</div>
            <div className="f-sub">Análisis de rendimiento</div>
            <div className="f-nav">
              <button className="f-nav-btn" onClick={() => { setOffset(offset - 1); setDetalleAbierto(false) }} aria-label="Período anterior"><ChevronLeft size={14}/></button>
              <div className="f-nav-label">{periodoLabel}</div>
              <button className="f-nav-btn" onClick={() => { setOffset(offset + 1); setDetalleAbierto(false) }} aria-label="Período siguiente"><ChevronRight size={14}/></button>
              {offset !== 0 && (
                <button className="f-nav-hoy" onClick={() => { setOffset(0); setDetalleAbierto(false) }}>
                  {periodo === 'semana' ? 'Esta semana' : periodo === 'mes' ? 'Este mes' : 'Este año'}
                </button>
              )}
            </div>
          </div>
          <div className="f-periodo">
            {(['semana','mes','anio'] as const).map(p => (
              <button key={p} className={`f-per-btn${periodo===p?' active':''}`} onClick={() => cambiarPeriodo(p)}>
                {p === 'semana' ? 'Semana' : p === 'mes' ? 'Mes' : 'Año'}
              </button>
            ))}
          </div>
        </div>

        <div className="z-label"><DollarSign size={12}/>Resumen financiero</div>
        <div className="resumen-grid">
          <div className="r-card accent">
            <div className="r-card-label">Cobrado</div>
            <div className="r-card-value">{formatPesos(cobrado)}</div>
            <div className="r-card-delta">
              {pct(cobrado, cobradoAnterior) >= 0
                ? <><ChevronUp size={12} className="delta-up"/><span className="delta-up">+{pct(cobrado, cobradoAnterior)}%</span></>
                : <><ChevronDown size={12} className="delta-down"/><span className="delta-down">{pct(cobrado, cobradoAnterior)}%</span></>}
              <span className="delta-neutral">{textoAnterior}</span>
            </div>
            {cursosCobrado > 0 && <div className="r-card-sub">Sesiones {formatPesos(cobradoSesiones)} · {hayMembresias ? 'Cursos y membresías' : 'Cursos'} {formatPesos(cursosCobrado)}</div>}
          </div>
          <div className="r-card">
            <div className="r-card-label">Pendiente de cobro</div>
            <div className="r-card-value" style={{color:'#D97706'}}>{formatPesos(pendiente)}</div>
            <div className="r-card-sub">{sesionesActual.filter(s=>s.estado_pago==='pendiente').length} sesiones</div>
          </div>
          <div className="r-card">
            <div className="r-card-label">Señas tomadas</div>
            <div className="r-card-value" style={{color:'#2563EB'}}>{formatPesos(senas)}</div>
            <div className="r-card-sub">Resta cobrar {formatPesos(senasRestantes)}</div>
          </div>
          {hayUSD && (
            <div className="r-card">
              <div className="r-card-label">En dólares (aparte)</div>
              <div className="r-card-value" style={{color:'#059669'}}>{formatUSD(usdDelPeriodo.cobrado)}</div>
              <div className="r-card-sub">
                {usdDelPeriodo.pendiente > 0 ? `Por confirmar ${formatUSD(usdDelPeriodo.pendiente)} · ` : ''}{usdDelPeriodo.sesiones} sesión{usdDelPeriodo.sesiones === 1 ? '' : 'es'}{usdDelPeriodo.cursos > 0 ? ` · cursos ${formatUSD(usdDelPeriodo.cursos)}` : ''}. No se suma a los pesos.
              </div>
            </div>
          )}
        </div>

        <div className="resumen-grid-2">
  <div className="r2-card">
    <div className="r2-icon r2-icon-purple" style={{background:'var(--accent-light)'}}><TrendingUp size={14} color="var(--accent-strong)"/></div>
    <div className="r2-val">{formatPesosCorto(facturadoTotal)}</div>
    <div className="r2-lbl">Total facturado</div>
  </div>
  <div className="r2-card">
    <div className="r2-icon r2-icon-green" style={{background:'#DCFCE7'}}><DollarSign size={14} color="#059669"/></div>
    <div className="r2-val">{formatPesosCorto(ticketPromedio)}</div>
    <div className="r2-lbl">Ticket promedio</div>
  </div>
  <div className="r2-card">
    <div className="r2-icon r2-icon-yellow" style={{background:'#FEF9C3'}}><Clock size={14} color="#D97706"/></div>
    <div className="r2-val">{Math.round(horasTrabajadas)}h</div>
    <div className="r2-lbl">Horas trabajadas</div>
  </div>
  <div className="r2-card">
    <div className="r2-icon r2-icon-purple" style={{background:'var(--accent-light)'}}><Award size={14} color="var(--accent-strong)"/></div>
    <div className="r2-val">{formatPesosCorto(ingresoPorHora)}</div>
    <div className="r2-lbl">Ingreso por hora</div>
  </div>
</div>

        <div className="evol-section">
          <div className="z-label" style={{margin:0}}><TrendingUp size={12}/>Evolución de ingresos</div>
          {periodo === 'anio' && <div className="evol-hint">Tocá un mes para ver todo su detalle</div>}
          <div className="evol-bars">
            {evolucion.map((e, i) => (
              <div key={i} className="evol-bar-wrap"
                onClick={() => { if (periodo === 'anio' && e.anio != null && e.mes != null) abrirMes(e.anio, e.mes) }}
                style={periodo === 'anio' ? {cursor:'pointer'} : undefined}>
                <div className={`evol-bar${e.cobrado===0?' empty':''}`}
                  style={{height:`${Math.max((e.cobrado/maxEvolucion)*100, e.cobrado>0?8:3)}px`}}>
                  {e.cobrado > 0 && <div className="evol-tooltip">{formatPesos(e.cobrado)}<br/>{e.total} ses.{e.cursos > 0 ? ` · cursos ${formatPesos(e.cursos)}` : ''}</div>}
                </div>
                <div className="evol-label">{e.label}</div>
              </div>
            ))}
          </div>
        </div>

        {hayCursos && (
          <div className="serv-section">
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'10px',flexWrap:'wrap'}}>
              <div className="z-label" style={{margin:0}}><GraduationCap size={12}/>{hayMembresias ? 'Cursos y membresías' : 'Cursos'} · {formatPesos(cursosCobrado)}</div>
              <Link href="/finances/cursos" className="meta-edit-btn" style={{textDecoration:'none'}}>Ver historial →</Link>
            </div>
            {porCurso.length === 0 ? (
              <div style={{fontSize:'12px',color:'var(--text-muted)',textAlign:'center',padding:'20px 0'}}>Sin ventas de cursos{hayMembresias ? ' ni membresías' : ''} en este período</div>
            ) : (
              <div className="rk-list">
                {porCurso.slice(0, 5).map((c, i) => (
                  <div key={c.nombre} className="rk-item">
                    <div className={`rk-num${i===0?' top':''}`}>{i+1}</div>
                    <div className="rk-body">
                      <div className="rk-nombre">{c.nombre}</div>
                      <div className="rk-meta">
                        <span className="rk-pill">{c.pagos} venta{c.pagos !== 1 ? 's' : ''}</span>
                        <span className="rk-total">{formatPesos(c.cobrado)} cobrado</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(300px,1fr))',gap:'16px',marginBottom:'0'}}>  <div className="serv-section" style={{marginBottom:'24px'}}>
            <div className="z-label" style={{margin:0}}><Award size={12}/>Top 5 servicios</div>
            {porServicio.length === 0 ? (
              <div style={{fontSize:'12px',color:'var(--text-muted)',textAlign:'center',padding:'20px 0'}}>Sin sesiones en este período</div>
            ) : (
              <div className="rk-list">
                {porServicio.slice(0, 5).map((s,i) => (
                  <div key={s.nombre} className="rk-item">
                    <div className={`rk-num${i===0?' top':''}`}>{i+1}</div>
                    <div className="rk-body">
                      <div className="rk-nombre">{s.nombre}</div>
                      <div className="rk-meta">
                        <span className="rk-pill">{s.sesiones} sesi{s.sesiones !== 1 ? 'ones' : 'ón'}</span>
                        <span className="rk-total">{formatPesos(s.cobrado)} cobrado</span>
                        {s.pendiente > 0 && <span className="rk-pend">· {formatPesos(s.pendiente)} pendiente</span>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="cli-section" style={{marginBottom:'24px'}}>
            <div className="z-label" style={{margin:0}}><Users size={12}/>Clientes del período</div>
            {porCliente.length === 0 ? (
              <div style={{fontSize:'12px',color:'var(--text-muted)',textAlign:'center',padding:'20px 0'}}>Sin clientes en este período</div>
            ) : (
              <div className="cli-grid" style={{gridTemplateColumns:'repeat(2,1fr)'}}>
                {porCliente.map(c => (
                  <div key={c.nombre} className="cli-card">
                    <div className="cli-avatar">{c.nombre.split(' ').map((n:string)=>n[0]).join('').slice(0,2).toUpperCase()}</div>
                    <div className="cli-name">{c.nombre}</div>
                    <div className="cli-stats">
                      <div>
                        <div className="cli-stat-val">{c.sesiones}</div>
                        <div className="cli-stat-lbl">sesiones</div>
                      </div>
                      <div>
                        <div className="cli-stat-val" style={{color:'#059669',fontSize:'13px'}}>{formatPesos(c.cobrado)}</div>
                        <div className="cli-stat-lbl">cobrado</div>
                      </div>
                    </div>
                    <div className="cli-ultima">Última: {new Date(c.ultima).toLocaleDateString('es-AR',{day:'numeric',month:'short'})}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {(() => {
          const enPeriodo = mpSinCompletar.filter((s: any) => { const f = parseFecha(s.fecha); return f >= rangoActual.inicio && f <= rangoActual.fin })
          if (enPeriodo.length === 0) return null
          return (
            <div style={{background:'var(--bg-card)',border:'0.5px dashed var(--border)',borderRadius:'12px',padding:'11px 14px',fontSize:'12px',color:'var(--text-muted)',lineHeight:'1.6',marginBottom:'12px'}}>
              💳 <strong>{enPeriodo.length} {enPeriodo.length === 1 ? 'reserva' : 'reservas'} con Mercado Pago sin completar</strong> en este período: la clienta empezó a pagar pero no terminó, así que <strong>no se suma</strong> a tus finanzas. Si te paga por otro medio, marcala como pagada desde Inicio.
            </div>
          )
        })()}
        <div className="det-section">
          <button className="det-toggle" onClick={() => setDetalleAbierto(!detalleAbierto)}>
            <div className="z-label" style={{margin:0}}><List size={12}/>Detalle de sesiones · {periodoLabel} ({sesionesDetalle.length})</div>
            {detalleAbierto ? <ChevronUp size={14} color="var(--text-muted)"/> : <ChevronDown size={14} color="var(--text-muted)"/>}
          </button>
          {detalleAbierto && (
            sesionesDetalle.length === 0 ? (
              <div style={{fontSize:'12px',color:'var(--text-muted)',textAlign:'center',padding:'20px 0'}}>Sin sesiones en este período</div>
            ) : (
              <div className="det-list">
                {sesionesDetalle.map(s => {
                  const est = ESTADO_PAGO[s.estado_pago] || { txt: s.estado_pago || '—', color: 'var(--text-muted)' }
                  return (
                    <div key={s.id} className="det-row">
                      <div className="det-fecha">{parseFecha(s.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}{s.hora ? ` · ${s.hora.slice(0,5)}` : ''}</div>
                      <div style={{fontWeight:600,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{pacientes[s.patient_id] || 'Desconocido'}</div>
                      <div className="det-serv" style={{color:'var(--text-muted)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{s.servicio_nombre || 'Sin servicio'}{(s as any).cupon_codigo ? ` · cupón ${(s as any).cupon_codigo}` : ''}</div>
                      <div className="det-monto">{formatPesos(s.precio || 0)}</div>
                      <div className="det-estado" style={{color: est.color}}>{est.txt}</div>
                    </div>
                  )
                })}
              </div>
            )
          )}
        </div>

        {offset === 0 && (
        <div className="agenda-section">
          <div className="z-label" style={{margin:0}}><AlertCircle size={12}/>Agenda económica — próximos 7 días</div>
          <div className="agenda-grid">
            {agendaEconomica.map((d,i) => (
              <div key={i} className={`agenda-dia${i===0?' hoy':''}${d.sesiones===0?' vacio':''}`}>
                <div className="agenda-dia-label">{d.label}</div>
                <div className="agenda-dia-fecha">{d.fecha}</div>
                <div className="agenda-dia-monto">{d.proyectado > 0 ? formatPesos(d.proyectado) : '—'}</div>
                <div className="agenda-dia-scount">{d.sesiones > 0 ? `${d.sesiones} ses.` : 'libre'}</div>
                {d.proyectado > 0 && <div className="agenda-dia-bar" style={{width:`${(d.proyectado/maxAgenda)*100}%`}}/>}
              </div>
            ))}
          </div>
        </div>
        )}

        <div className="meta-section">
          <div className="z-label" style={{margin:'0 0 14px'}}><Target size={12}/>Meta mensual</div>
          {editandoMeta ? (
            <div className="meta-input-wrap">
              <input className="meta-input" type="number" placeholder="Ej: 250000"
                value={metaInput} onChange={e => setMetaInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') guardarMeta() }} autoFocus/>
              <button className="meta-save-btn" onClick={guardarMeta}>Guardar</button>
              <button onClick={() => setEditandoMeta(false)}
                style={{padding:'9px 14px',borderRadius:'10px',border:'0.5px solid var(--border)',background:'var(--bg-card)',cursor:'pointer',fontSize:'13px',color:'var(--text-muted)',fontFamily:'inherit'}}>
                Cancelar
              </button>
            </div>
          ) : meta === 0 ? (
            <div className="meta-empty">
              <div style={{fontSize:'28px',marginBottom:'8px'}}>🎯</div>
              <div style={{fontWeight:'600',color:'var(--text-secondary)',marginBottom:'6px'}}>No hay meta configurada</div>
              <div style={{marginBottom:'14px'}}>Definí tu meta mensual para medir tu progreso</div>
              <button className="meta-save-btn" onClick={() => setEditandoMeta(true)}>Configurar meta</button>
            </div>
          ) : (<>
            <div className="meta-row">
              <div className="meta-amounts">
                <span className="meta-actual">{formatPesos(cobrado)}</span>
                <span className="meta-de">de</span>
                <span className="meta-total">{formatPesos(meta)}</span>
              </div>
              <button className="meta-edit-btn" onClick={() => { setMetaInput(String(meta)); setEditandoMeta(true) }}>
                Editar meta
              </button>
            </div>
            <div className="meta-bar-wrap">
              <div className={`meta-bar${pctMeta >= 100 ? ' goal' : ''}`} style={{width:`${pctMeta}%`}}/>
            </div>
            <div className="meta-info">
              <div className="meta-info-item">
                <div className="meta-info-label">Completado</div>
                <div className="meta-info-val" style={{color: pctMeta >= 100 ? '#059669' : 'var(--accent)'}}>{pctMeta}%</div>
              </div>
              <div className="meta-info-item">
                <div className="meta-info-label">Falta cobrar</div>
                <div className="meta-info-val" style={{color:'#D97706'}}>{formatPesos(Math.max(0, meta - cobrado))}</div>
              </div>
              <div className="meta-info-item">
                <div className="meta-info-label">Sesiones para cumplir</div>
                <div className="meta-info-val">{pctMeta >= 100 ? '✓ Meta cumplida' : `${sesionesParaMeta} más`}</div>
              </div>
            </div>
          </>)}
        </div>
      </div>
    </>
  )
}