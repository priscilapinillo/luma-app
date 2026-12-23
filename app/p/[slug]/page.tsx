'use client'

import { useEffect, useState, useRef, useMemo } from 'react'
import { iniciosDelDia } from '@/lib/horarios'
import { createClient } from '@/lib/supabase'
import { horaAMin, slotConflictsWithBlock } from '@/lib/datetime'
import { ChevronLeft, ChevronRight, Check, Clock, Shield, ChevronDown, Music2, Camera, Mic, PlayCircle, FileDown, Link as LinkIcon, ArrowRight } from 'lucide-react'
import { toast } from '@/components/ToastProvider'
import { revisarCelular } from '@/lib/telefono'
import FondoPortada from '@/components/publica/FondoPortada'
import { temaPublico, temaPagina, degradePie, degradeLateral, idYouTube, comoFuncionaValido, alfa } from '@/lib/plantillas'
import { fotosValidas, medioValido, urlImagen } from '@/lib/galeria'
import GaleriaFotos from '@/components/publica/GaleriaFotos'
import LogoBarra from '@/components/publica/LogoBarra'
import { ordenValido, type IdOrdenable } from '@/lib/seccionesPagina'
import MiniMembresia, { type MiniDatos } from '@/components/publica/MiniMembresia'
import AudioTestimonio, { type TestimonioAudio } from '@/components/AudioTestimonio'
import TarjetasBlog from '@/components/publica/TarjetasBlog'
import type { TarjetaArticulo } from '@/lib/articulosServidor'
import CarruselDeslizable from '@/components/CarruselDeslizable'
import ModalServicio from '@/components/publica/ModalServicio'
import { colorServicio, colorLegible, lineaTipo, precioAR, cuantosVer, hexValido, PASO_SERVICIOS } from '@/lib/servicioTarjeta'
import { ordenarServicios } from '@/lib/ordenServicios'


type Terapeuta = {
  user_id: string; nombre_profesional: string; especialidad: string
  bio: string; avatar_url: string; mensaje_bienvenida: string
  tipo_pago: string; pagina_activa: boolean
  template?: string; slug?: string
  template_modo?: string | null; fondo_estilo?: string | null
  como_funciona?: { mostrar: boolean; pasos: string[] } | null
  video_presentacion?: string | null
  logo_url?: string | null; sobre_mi_medio?: string | null; sobre_mi_fotos?: unknown
  orden_secciones?: unknown
  secciones?: { sobre_mi: boolean; testimonios: boolean; faq: boolean; disponibilidad: boolean; blog?: boolean }
  faq?: { pregunta: string; respuesta: string }[]
  valores?: { icon: string; name: string; desc: string }[]
  testimonios?: { texto: string; nombre: string }[]
  links?: { tipo: string; titulo: string; url: string; descripcion?: string }[]
  whatsapp?: string
  alias_pago?: string; cbu?: string; titular_cuenta?: string; banco?: string
  instrucciones_pago?: string; acepta_transferencia?: boolean
  mp_activo?: boolean
  max_entregas_activas?: number | null
  destacado?: { imagen_url?: string; activa: boolean; etiqueta: string; titulo: string; descripcion: string; texto_boton: string; accion: 'whatsapp' | 'link' | 'curso' | 'servicio'; url: string; curso_slug: string; servicio_id?: string; mensaje_whatsapp: string } | null
  anuncio?: { activa: boolean; etiqueta: string; titulo: string; descripcion: string; fecha: string; texto_boton: string; accion: 'ninguno' | 'whatsapp' | 'link' | 'curso'; url: string; curso_slug: string; mensaje_whatsapp: string } | null
  pausa_entre_turnos?: number | null
  moneda?: string
  zona_horaria?: string
  usd_link?: string | null; usd_cuenta?: string | null; usd_usdt?: string | null; usd_usdt_red?: string | null
}

type Servicio = {
  id: string; nombre: string; descripcion: string
  duracion_estimada: number; precio_base: number; color: string
  tipo_servicio?: string; plazo_horas?: number; precio_usd?: number | null
}
type Curso = {
  id: string; titulo: string; slug: string
  descripcion_corta: string; imagen_url: string
  precio: number; nivel: string
  tipo?: string
}

const SIMBOLOS_MONEDA: Record<string, string> = {
  ARS: '$', MXN: 'MX$', COP: 'COL$', CLP: 'CL$',
  PEN: 'S/', UYU: '$U', BOB: 'Bs.', PYG: '₲',
  VES: 'Bs.S', BRL: 'R$', USD: 'USD',
}
type Disponibilidad = { dia_semana: number; hora_inicio: string; hora_fin: string; activo: boolean }

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']
const DIAS_CORTO = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb']

function formatDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

function sinTildes(str: string) {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

// plantillas: lib/plantillas.ts (6 plantillas, en claro y oscuro)
const TEMA_CARGA = temaPublico('luna', 'oscuro')

const TESTIMONIOS_DEFAULT = [
  { texto: 'La sesión fue increíble. Llegué confundida y me fui con total claridad.', nombre: 'Camila R.' },
  { texto: 'Su energía y presencia me hicieron sentir contenida desde el primer momento.', nombre: 'Florencia M.' },
  { texto: 'Las lecturas escritas son increíbles, siempre súper detalladas y amorosas.', nombre: 'Julieta A.' },
]

const DESTELLOS_HERO = [
  { simbolo: '✦', top: '20%', left: '8%', size: '12px', delay: '0s' },
  { simbolo: '✧', top: '58%', left: '15%', size: '9px', delay: '0.9s' },
  { simbolo: '✦', top: '10%', left: '82%', size: '10px', delay: '1.6s' },
  { simbolo: '✧', top: '60%', left: '90%', size: '8px', delay: '0.4s' },
  { simbolo: '✦', top: '48%', left: '3%', size: '8px', delay: '2.1s' },
  { simbolo: '✧', top: '35%', left: '96%', size: '7px', delay: '1.2s' },
]

// ─── helpers ────────────────────────────────────────────────────────────────

// El paciente y el turno los crea el servidor (/api/reservas/crear). Así la base no tiene que dejar
// que cualquiera lea o escriba pacientes y turnos. Esta función queda solo para no cambiar el resto de la página.
async function buscarOCrearPaciente(
  _supabase: ReturnType<typeof createClient>,
  _terapeutaId: string,
  _nombre: string,
  _whatsapp: string,
) {
  return 'servidor'
}

// cupón que la consultante aplicó (lo revisa y lo calcula siempre el servidor)
let cuponDeReserva = ''
// último motivo por el que el servidor no guardó la reserva, ya en palabras (lo muestra el formulario en vez de "Hubo un error")
let errorDeReserva = ''
function ponerCuponDeReserva(c: string) { cuponDeReserva = c }

async function crearSesionYBooking(
  _supabase: ReturnType<typeof createClient>,
  opts: {
    terapeutaId: string
    pacienteId: string | null
    servicio: Servicio
    fecha: string
    hora: string
    mensaje: string
    nombre: string
    whatsapp: string
    metodoPago: string
    id?: string
  }
) {
  try {
    const res = await fetch('/api/reservas/crear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        therapistId: opts.terapeutaId, serviceId: opts.servicio.id, fecha: opts.fecha, hora: opts.hora,
        mensaje: opts.mensaje, nombre: opts.nombre, whatsapp: opts.whatsapp, metodoPago: opts.metodoPago,
        ...(opts.id ? { id: opts.id } : {}),
        ...(cuponDeReserva ? { cupon: cuponDeReserva } : {}),
      }),
    })
    errorDeReserva = ''
    const r = await res.json().catch(() => ({ ok: false }))
    if (!r.ok || !r.sesion) {
      console.error('No se pudo crear la reserva:', r.motivo)
      errorDeReserva = mensajeReserva(r.motivo, r.mensaje)
      if (r.motivo === 'whatsapp' || r.motivo === 'nombre') { try { window.dispatchEvent(new CustomEvent('luma-dato-mal', { detail: r.motivo })) } catch {} }
      if (r.motivo === 'ocupado') {
        toast('Ese horario se acaba de ocupar. Elegí otro, por favor.', 'error')
        try { window.dispatchEvent(new CustomEvent('luma-dia-completo', { detail: '' })) } catch {} // refresca los horarios
      }
      else if (r.motivo === 'fuera_de_horario') {
        toast('Ese horario ya no está disponible: la terapeuta cambió sus horarios. Elegí otro, por favor.', 'error')
        // la página vuelve a leer los horarios (sin recargar ni perder lo escrito) y vuelve a la lista de horarios
        try { window.dispatchEvent(new CustomEvent('luma-horario-cambio')); window.dispatchEvent(new CustomEvent('luma-dia-completo', { detail: '' })) } catch {}
      }
      else if (r.motivo === 'cupon') toast(r.mensaje || 'Este cupón ya no está disponible.', 'error')
      else if (r.motivo === 'demasiadas') toast('Hiciste muchas reservas seguidas. Esperá un rato e intentá de nuevo.', 'error')
      else if (r.motivo === 'servicio_invalido') toast('Este servicio ya no está disponible. Actualizá la página, por favor.', 'error')
      else if (r.motivo === 'dia_completo') {
        toast('Ese día se acaba de completar. Elegí otro día, por favor.', 'error')
        // la página deja de ofrecer horarios ese día sin tener que recargar
        try { window.dispatchEvent(new CustomEvent('luma-dia-completo', { detail: opts.fecha })) } catch {}
      }
      return null
    }
    return r.sesion as { id: string }
  } catch (e) {
    console.error('Error creando la reserva:', e)
    errorDeReserva = 'No hay conexión. Revisá tu internet e intentá de nuevo: tus datos siguen acá.'
    return null
  }
}
// Motivo del servidor → frase clara para la consultante. Los que no conoce quedan en el mensaje general.
function mensajeReserva(motivo?: string, mensaje?: string): string {
  switch (motivo) {
    case 'whatsapp': return mensaje || 'Revisá tu WhatsApp: tiene que llevar el código de país. Ej: 5492236789012.'
    case 'nombre': return 'Escribí tu nombre completo.'
    case 'ocupado': return 'Ese horario se acaba de ocupar. Elegí otro, por favor.'
    case 'fuera_de_horario': return 'Ese horario ya no está disponible. Elegí otro, por favor.'
    case 'dia_completo': return 'Ese día se acaba de completar. Elegí otro día, por favor.'
    case 'fecha_pasada': return 'Ese día ya pasó. Elegí otra fecha, por favor.'
    case 'cupon': return mensaje || 'Este cupón ya no está disponible.'
    case 'demasiadas': return 'Hiciste muchas reservas seguidas. Esperá un rato e intentá de nuevo.'
    case 'servicio_invalido': return 'Este servicio ya no está disponible. Actualizá la página, por favor.'
    case 'no_disponible': return 'Esta página no está tomando reservas en este momento.'
    case 'datos_invalidos': return 'Falta algún dato de la reserva. Revisá el servicio, el día y el horario.'
    default: return ''
  }
}
// ─── reserva con Mercado Pago ───────────────────────────────────────────────
// Se guarda en este navegador para poder reintentar el pago sin crear otro turno
// (aunque Mercado Pago la devuelva en otra pestaña).
type ReservaMP = { clave: string; id: string; creada: number; servicioId: string; servicioNombre: string; fecha: string; hora: string }
const CLAVE_RESERVA_MP = 'luma-reserva-mp'
const MINUTOS_PARA_PAGAR = 25

function nuevoId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  } catch {}
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20)
}
function leerReservaMP(): ReservaMP | null {
  try { const r = localStorage.getItem(CLAVE_RESERVA_MP); return r ? JSON.parse(r) as ReservaMP : null } catch { return null }
}
function guardarReservaMP(r: ReservaMP) {
  try { localStorage.setItem(CLAVE_RESERVA_MP, JSON.stringify(r)) } catch {}
}
function borrarReservaMP() {
  try { localStorage.removeItem(CLAVE_RESERVA_MP) } catch {}
}
function reservaMPVigente(r: ReservaMP | null) {
  return !!r && Date.now() - r.creada < MINUTOS_PARA_PAGAR * 60000
}

// ─── componente principal ───────────────────────────────────────────────────

function ContadorAnuncio({ fecha }: { fecha: string }) {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const ms = Math.max(0, new Date(fecha).getTime() - ahora)
  const dias = Math.floor(ms / 86400000)
  const horas = Math.floor(ms / 3600000) % 24
  const min = Math.floor(ms / 60000) % 60
  const seg = Math.floor(ms / 1000) % 60
  if (ms === 0) return <div className="anuncio-fecha" style={{marginBottom:'24px'}}>✦ ¡Ya empezó! ✦</div>
  return (
    <div className="anuncio-contador">
      <div className="anuncio-num"><b>{dias}</b><span>{dias === 1 ? 'día' : 'días'}</span></div>
      <div className="anuncio-num"><b>{String(horas).padStart(2,'0')}</b><span>horas</span></div>
      <div className="anuncio-num"><b>{String(min).padStart(2,'0')}</b><span>min</span></div>
      <div className="anuncio-num"><b>{String(seg).padStart(2,'0')}</b><span>seg</span></div>
    </div>
  )
}

export default function PaginaPublica({ params }: { params: Promise<{ slug: string }> }) {
  const [terapeuta, setTerapeuta] = useState<Terapeuta | null>(null)
  const [esDuena, setEsDuena] = useState(false) // la terapeuta mirando su propia página (ve la vista previa aunque esté apagada)
  const [disponible, setDisponible] = useState(true) // false si se le venció la prueba o el plan (lo decide el servidor)
  const [servicios, setServicios] = useState<Servicio[]>([])
  const [disponibilidad, setDisponibilidad] = useState<Disponibilidad[]>([])
  const [sesionesOcupadas, setSesionesOcupadas] = useState<{fecha:string;hora:string;duracion:number}[]>([])
  // días que ya llegaron al máximo de sesiones (los dice el servidor, con las mismas reglas que usa al reservar)
  const [diasLlenos, setDiasLlenos] = useState<string[]>([])
  // turnos ocupados según el servidor: se SUMAN a los que ya traía la página (nunca se ofrece un horario tomado)
  const [ocupadosServidor, setOcupadosServidor] = useState<{fecha:string;hora:string;duracion:number}[]>([])
  const refrescarAgendaRef = useRef<() => void>(() => {})
  async function refrescarAgenda(terapeutaId?: string) {
    const id = terapeutaId || terapeuta?.user_id
    if (!id) return
    try {
      const r = await fetch(`/api/reservas/agenda-publica?t=${encodeURIComponent(id)}`, { cache: 'no-store' })
      if (!r.ok) return
      const j = await r.json()
      if (Array.isArray(j.ocupados)) setOcupadosServidor(j.ocupados)
      if (Array.isArray(j.diasCompletos)) setDiasLlenos(prev => [...new Set([...prev, ...j.diasCompletos])])
    } catch {}
  }
  refrescarAgendaRef.current = () => { refrescarAgenda() }

  useEffect(() => {
    const alLlenarse = (e: Event) => {
      const f = String((e as CustomEvent).detail || '')
      if (f) setDiasLlenos(prev => prev.includes(f) ? prev : [...prev, f])
      refrescarAgendaRef.current()
      // vuelve a los horarios para elegir otro (lo que ya escribió en el formulario queda guardado)
      setHoraSel(''); setPaso(prev => Math.min(prev, 2))
      setTimeout(() => horariosRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 200)
    }
    window.addEventListener('luma-dia-completo', alLlenarse)
    return () => window.removeEventListener('luma-dia-completo', alLlenarse)
  }, [])
  // si el servidor avisó que la terapeuta cambió sus horarios, se vuelven a leer
  useEffect(() => {
    const recargar = async () => {
      const uid = (terapeuta as any)?.user_id
      if (!uid) return
      try {
        const { data } = await createClient().from('availability').select('*').eq('user_id', uid)
        if (data) setDisponibilidad(data)
      } catch {}
    }
    window.addEventListener('luma-horario-cambio', recargar)
    return () => window.removeEventListener('luma-horario-cambio', recargar)
  }, [terapeuta])
  const [bloqueos, setBloqueos] = useState<{fecha_inicio:string;fecha_fin:string}[]>([])
  const [entregasLlenas, setEntregasLlenas] = useState(false)
  const [loading, setLoading] = useState(true)
  const [cursos, setCursos] = useState<Curso[]>([])
  const [tabActiva, setTabActiva] = useState<'servicios' | 'cursos' | 'links'>('servicios')
  const [cursoPageIdx, setCursoPageIdx] = useState(0)
  const [busqueda, setBusqueda] = useState('')

  // flujo de reserva
  const [paso, setPaso] = useState(0) // 0=inicial 2=horarios 3=form
  const [servicioSel, setServicioSel] = useState<Servicio | null>(null)
  const [fechaSel, setFechaSel] = useState('')
  const [horaSel, setHoraSel] = useState('')
  const [form, setForm] = useState({ nombre: '', whatsapp: '', mensaje: '' })
  const [metodoPago, setMetodoPago] = useState<'mp' | 'transferencia' | null>(null)

  // estado de envío
  const [enviando, setEnviando] = useState(false)   // pago libre
  const [enviandoTransferencia, setEnviandoTransferencia] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  // MP
  const [mpInitPoint, setMpInitPoint] = useState<string | null>(null)
  const [preparandoMP, setPreparandoMP] = useState(false)
  const [mpError, setMpError] = useState('')
  const [pagoFallido, setPagoFallido] = useState<{ sessionId: string; reserva: ReservaMP | null; error?: string } | null>(null)
  const [reintentandoMP, setReintentandoMP] = useState(false)

  // UI
  const [diasSel, setDiasSel] = useState<Date[]>([])
  const [diaActivoIdx, setDiaActivoIdx] = useState(0)
  const [mesBase, setMesBase] = useState(new Date())
  const [mostrarCalFull, setMostrarCalFull] = useState(false)
  const [faqAbierto, setFaqAbierto] = useState<number | null>(null)
  const [testiIdx, setTestiIdx] = useState(0)
  const [servicioModal, setServicioModal] = useState<Servicio | null>(null)
  // Tarjetas de servicios (16/12): de a 10 con "Ver más servicios"; anillo desde el dedo antes de abrir (como "Sobre mí").
  // Doble toque o toque durante la espera → esperaServ bloquea · tarjeta que se va de la lista → el modal se cierra con fundido.
  const [mostrados, setMostrados] = useState(PASO_SERVICIOS)
  const [anilloServ, setAnilloServ] = useState<{ id: string; x: number; y: number } | null>(null)
  const tarjetasServ = useRef<Record<string, HTMLDivElement | null>>({})
  // si el modal se abrió desde la tarjeta del servicio destacado, crece desde ahí (y no desde la tarjeta de la lista,
  // que puede estar fuera de la pantalla o escondida detrás de «Ver más servicios»)
  const origenDestacado = useRef<HTMLElement | null>(null)
  const esperaServ = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [monedaSel, setMonedaSel] = useState<'ars'|'usd'>('ars')
  // reserva elegida en dólares (con las formas de pago en dólares que configuró la terapeuta)
  const [enUSD, setEnUSD] = useState(false)
  // cupón (por código o por link ?cupon=)
  const [cuponTexto, setCuponTexto] = useState('')
  const [cuponLink, setCuponLink] = useState('')
  const [cupon, setCupon] = useState<null | { codigo: string; porcentaje: number; precioFinal: number; precioFinalUsd: number; servicioId: string }>(null)
  const [cuponError, setCuponError] = useState('')
  const [validandoCupon, setValidandoCupon] = useState(false)
  const [ventasAbiertas, setVentasAbiertas] = useState(true)
  // ¿Mercado Pago listo? (prendido y con token). null = todavía no se sabe
  const [mpListo, setMpListo] = useState<boolean | null>(null)
  const [audiosTesti, setAudiosTesti] = useState<TestimonioAudio[]>([])
  const [enviandoUSD, setEnviandoUSD] = useState(false)
  const [blog, setBlog] = useState<{ articulos: TarjetaArticulo[]; total: number }>({ articulos: [], total: 0 })
  // la membresía marcada para esta página (la decide el servidor: publicada, Premium y página prendida)
  const [memb, setMemb] = useState<{ d: MiniDatos & { href: string }; ahora: number } | null>(null)

  const reservaRef = useRef<HTMLDivElement>(null)
  const horariosRef = useRef<HTMLDivElement>(null)
  const formularioRef = useRef<HTMLDivElement>(null)
  // AVISO DEL WHATSAPP. QUÉ HACE: revisa el número con la misma regla del servidor (lib/telefono) y, si está mal,
  // dice exactamente qué falta debajo del campo. Aparece al salir del campo o al tocar reservar, nunca mientras escribe
  // por primera vez; cuando ya apareció, se actualiza al escribir y se va apenas el número queda bien.
  // CÓMO SE ROMPE Y CÓMO SE EVITA: número sin código de país, con 0 o con 15 → mensaje con el ejemplo · letras → "solo
  // números" · tocar reservar con el número mal (1 o 100 veces) → no se llama al servidor, el foco va al campo y el
  // lector de pantalla lee el aviso (role=alert) · el servidor lo rechaza igual (otra versión de la página abierta) →
  // el mismo aviso vuelve por el evento luma-dato-mal · sin internet → mensaje de conexión, los datos no se borran ·
  // tema claro u oscuro → el aviso usa el rojo suave de los errores de la página · número largo pegado → se corta solo.
  const celularRef = useRef<HTMLInputElement>(null)
  const nombreRef = useRef<HTMLInputElement>(null)
  const [verAvisoCel, setVerAvisoCel] = useState(false)
  const [verAvisoNombre, setVerAvisoNombre] = useState(false)
  const revCel = revisarCelular(form.whatsapp)
  const avisoCel = verAvisoCel && !revCel.ok ? revCel.mensaje : ''
  const avisoNombre = verAvisoNombre && form.nombre.trim().length < 2 ? 'Escribí tu nombre completo.' : ''
  // lleva el campo al centro de la pantalla (la barra fija de arriba lo tapaba) y le pone el foco
  function mostrarCampo(el: HTMLInputElement | null) {
    if (!el) return
    const suave = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ block: 'center', behavior: suave ? 'smooth' : 'auto' })
    el.focus({ preventScroll: true })
  }
  function datosBien(): boolean {
    if (form.nombre.trim().length < 2) { setVerAvisoNombre(true); mostrarCampo(nombreRef.current); return false }
    if (!revCel.ok) { setVerAvisoCel(true); mostrarCampo(celularRef.current); return false }
    return true
  }
  useEffect(() => {
    const f = (e: Event) => { const d = (e as CustomEvent).detail; if (d === 'whatsapp') { setVerAvisoCel(true); mostrarCampo(celularRef.current) } else if (d === 'nombre') { setVerAvisoNombre(true); mostrarCampo(nombreRef.current) } }
    window.addEventListener('luma-dato-mal', f)
    return () => window.removeEventListener('luma-dato-mal', f)
  }, [])

  // ── efectos ──────────────────────────────────────────────────────────────

  function abrirModal(s: Servicio) { setServicioModal(s); setMonedaSel('ars') }
  function cerrarModal() { setServicioModal(null); setAnilloServ(null); origenDestacado.current = null }
  // toque en la tarjeta: anillo desde el dedo (con teclado, desde el centro) y a los 130 ms abre
  function tocarServicio(e: React.MouseEvent | React.KeyboardEvent, sv: Servicio) {
    if (esperaServ.current || servicioModal) return
    const el = tarjetasServ.current[sv.id]
    if (!el) return
    const r = el.getBoundingClientRect()
    const raton = 'clientX' in e && (e as React.MouseEvent).detail > 0
    setAnilloServ({ id: sv.id, x: raton ? (e as React.MouseEvent).clientX - r.left : r.width / 2, y: raton ? (e as React.MouseEvent).clientY - r.top : r.height / 2 })
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    esperaServ.current = setTimeout(() => { esperaServ.current = null; abrirModal(sv) }, reducido ? 0 : 130)
  }
  useEffect(() => () => { if (esperaServ.current) clearTimeout(esperaServ.current) }, [])
  // al buscar o cambiar lo que se busca, se vuelve a los primeros 10
  useEffect(() => { setMostrados(PASO_SERVICIOS) }, [busqueda])

  useEffect(() => { cargarDatos() }, [])

  // quitar dark mode en página pública
  useEffect(() => {
    const teniaDark = document.documentElement.classList.contains('dark')
    document.documentElement.classList.remove('dark')
    return () => { if (teniaDark) document.documentElement.classList.add('dark') }
  }, [])

  // vuelta de Mercado Pago: si se aprobó se confirma; si no, se ofrece reintentar sin crear otro turno
  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    const status = p.get('status')
    const sessionId = p.get('session_id')
    if (!status || !sessionId) return
    const paymentId = p.get('payment_id') || p.get('collection_id')
    const previa = leerReservaMP()
    window.history.replaceState(null, '', window.location.pathname)
    const avisoNoConfirmado = 'No pudimos confirmar tu pago todavía. Si ya pagaste, quedate tranquila: se confirma solo en unos minutos. Si no, escribile a la terapeuta.'
    if (status === 'approved') {
      if (!paymentId) { alert(avisoNoConfirmado); return }
      setMetodoPago('mp')
      // si la base o Mercado Pago no respondieron (503 o sin conexión) se reintenta 2 veces antes de avisar;
      // si igual no se pudo, el aviso de Mercado Pago y la revisión de cada hora lo confirman solos
      const confirmar = (intento: number): void => {
        fetch('/api/mp/confirmar-pago-reserva', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, paymentId }),
        })
          .then(async r => ({ status: r.status, j: await r.json().catch(() => ({})) }))
          .then(({ status, j }) => {
            if (j.ok) { borrarReservaMP(); setEnviado(true) }
            else if (status >= 500 && intento < 2) setTimeout(() => confirmar(intento + 1), 2500)
            else alert(avisoNoConfirmado)
          })
          .catch(() => { if (intento < 2) setTimeout(() => confirmar(intento + 1), 2500); else alert(avisoNoConfirmado) })
      }
      confirmar(0)
    } else {
      setPagoFallido({ sessionId, reserva: previa && previa.id === sessionId ? previa : null })
    }
  }, [])

  // calcular próximos días disponibles
  useEffect(() => {
    const proximos: Date[] = []
    const hoy = new Date()
    let d = new Date(hoy)
    let count = 0
    while (proximos.length < 14 && count < 60) {
      const disp = disponibilidad.find(x => x.dia_semana === d.getDay())
      if (disp?.activo) proximos.push(new Date(d))
      d.setDate(d.getDate() + 1)
      count++
    }
    setDiasSel(proximos)
  }, [disponibilidad])

  // saltar automáticamente a la categoría donde hay resultados al buscar
  useEffect(() => {
    if (!busqueda.trim()) return
    const q = sinTildes(busqueda.trim())
    const hayServicios = servicios.some(s => sinTildes(s.nombre).includes(q) || sinTildes(s.descripcion||'').includes(q))
    const hayCursos = cursos.some(c => sinTildes(c.titulo).includes(q) || sinTildes(c.descripcion_corta||'').includes(q))
    const hayLinks = (terapeuta?.links||[]).some(l => sinTildes(l.titulo).includes(q) || sinTildes(l.descripcion||'').includes(q) || sinTildes(l.tipo||'').includes(q))
    if (tabActiva === 'servicios' && hayServicios) return
    if (tabActiva === 'cursos' && hayCursos) return
    if (tabActiva === 'links' && hayLinks) return
    if (hayServicios) setTabActiva('servicios')
    else if (hayCursos) setTabActiva('cursos')
    else if (hayLinks) setTabActiva('links')
  }, [busqueda])

  // ── carga de datos ────────────────────────────────────────────────────────

  async function cargarDatos() {
    try {
      const supabase = createClient()
      const { slug } = await Promise.resolve(params)
      const slugDecoded = decodeURIComponent(slug)
      const { data: perfil } = await supabase
        .from('therapist_profiles').select('*')
        .eq('slug', slugDecoded).single()
      if (!perfil) { setLoading(false); return }
      setTerapeuta(perfil)
      refrescarAgenda(perfil.user_id)
      // artículos del blog: van por su cuenta, sin demorar la página (si falla, la sección no aparece)
      fetch(`/api/articulos?slug=${encodeURIComponent(slugDecoded)}`).then(r => r.ok ? r.json() : null).then(j => { if (Array.isArray(j?.articulos)) setBlog({ articulos: j.articulos, total: j.total || 0 }) }).catch(() => {})
      // la mini sección de la membresía: también por su cuenta (si falla o no hay, la sección no existe)
      fetch(`/api/membresias/mini?slug=${encodeURIComponent(slugDecoded)}`).then(r => r.ok ? r.json() : null).then(j => { if (j?.membresia?.href) setMemb({ d: j.membresia, ahora: Number(j.ahora) || Date.now() }) }).catch(() => {})
      try {
        const { data: { user: visitante } } = await supabase.auth.getUser()
        setEsDuena(!!visitante && visitante.id === perfil.user_id)
      } catch {}
      // ¿puede tomar reservas? (si falla la consulta, seguimos mostrando la página: nunca cortamos por un error)
      try {
        const r = await fetch(`/api/pagina-disponible?slug=${encodeURIComponent(slugDecoded)}`, { cache: 'no-store' })
        if (r.ok) { const j = await r.json(); if (j && j.disponible === false) setDisponible(false); if (j && j.ventas === false) setVentasAbiertas(false); if (typeof j?.mp === 'boolean') setMpListo(j.mp) }
      } catch {}
      const [{ data: servs }, { data: disp }, { data: sess }, { data: blocks }, { data: cursosData }] = await Promise.all([
        supabase.from('services').select('*').eq('user_id', perfil.user_id).eq('activo', true),
        supabase.from('availability').select('*').eq('user_id', perfil.user_id),
        supabase.rpc('horarios_ocupados', { p_terapeuta: perfil.user_id }),
        supabase.from('calendar_blocks').select('fecha_inicio,fecha_fin').eq('user_id', perfil.user_id),
        supabase.from('courses').select('id,titulo,slug,descripcion_corta,imagen_url,precio,nivel')
          .eq('user_id', perfil.user_id).eq('estado', 'publicado'),
      ])
      if (servs) setServicios(ordenarServicios(servs)) // el orden que eligió en Servicios (sin orden → por fecha de creación)
      // cursos "solo para la membresía": no se venden sueltos, así que no aparecen en la página (se miran ANTES de mostrar,
      // así no aparecen ni un instante). Si la base todavía no tiene la columna o falla la consulta, se muestran todos como siempre.
      let visibles: any[] | null = cursosData
      if (cursosData && cursosData.length) {
        try {
          const { data: vis, error: errVis } = await supabase.from('courses').select('id, visibilidad').in('id', cursosData.map((c: any) => c.id))
          if (!errVis && vis) { const solo = new Set((vis as any[]).filter(v => v.visibilidad === 'membresia').map(v => v.id)); visibles = cursosData.filter((c: any) => !solo.has(c.id)) }
        } catch {}
      }
      if (visibles) setCursos(visibles)
      // testimonios en audio (si la tabla todavía no existe o falla, la página sigue igual)
      try {
        const { data: aud, error: errAud } = await supabase.from('testimonios_audio').select('id, path, duracion, nombre, frase, servicio, orden').eq('terapeuta_id', perfil.user_id).order('orden', { ascending: true }).limit(15)
        if (!errAud && aud) setAudiosTesti(aud.map((a: any) => ({ id: a.id, url: supabase.storage.from('testimonios-audio').getPublicUrl(a.path).data.publicUrl, duracion: Number(a.duracion) || 0, nombre: a.nombre || '', frase: a.frase || '', servicio: a.servicio || '' })))
      } catch {}
      // precio en dólares de los cursos (aparte: si la base todavía no tiene la columna, los cursos se ven igual que siempre)
      if (visibles && visibles.length) {
        try {
          const { data: usd, error: errUsd } = await supabase.from('courses').select('id, precio_usd').in('id', visibles.map((c: any) => c.id))
          if (!errUsd && usd) setCursos(visibles.map((c: any) => ({ ...c, precio_usd: (usd as any[]).find(u => u.id === c.id)?.precio_usd ?? null })))
        } catch {}
        try {
          const { data: tipos, error: errTipo } = await supabase.from('courses').select('id, tipo').in('id', visibles.map((c: any) => c.id))
          if (!errTipo && tipos) setCursos(prev => prev.map((c: any) => ({ ...c, tipo: (tipos as any[]).find(x => x.id === c.id)?.tipo || 'curso' })))
        } catch {}
      }
      if (disp) setDisponibilidad(disp)
        if (sess) setSesionesOcupadas(sess.map((s: any) => ({
          fecha: s.fecha?.split('T')[0] || '',
          hora: s.hora || '',
          duracion: s.duracion || 60,
        })))
        if (blocks) setBloqueos(blocks)

        // Verificar límite de entregas
      if (perfil.max_entregas_activas) {
        const { data: cantidadEntregas } = await supabase
          .rpc('contar_entregas_pendientes', { p_terapeuta: perfil.user_id })
        
        
        
          if ((cantidadEntregas ?? 0) >= perfil.max_entregas_activas) {
          setEntregasLlenas(true)
        }
      }
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  // ── helpers de calendario ─────────────────────────────────────────────────

  // ocupados de la página + del servidor, sin repetir
  const todosOcupados = useMemo(() => {
    const vistos = new Set<string>(); const lista: {fecha:string;hora:string;duracion:number}[] = []
    for (const s of [...sesionesOcupadas, ...ocupadosServidor]) {
      const k = `${s.fecha}|${s.hora}|${s.duracion}`
      if (!vistos.has(k)) { vistos.add(k); lista.push(s) }
    }
    return lista
  }, [sesionesOcupadas, ocupadosServidor])

  // al elegir un servicio en vivo, queda elegido el primer día CON lugar (antes quedaba marcado el primero pero vacío)
  useEffect(() => {
    if (!servicioSel || servicioSel.tipo_servicio === 'entrega' || fechaSel || diasSel.length === 0) return
    const idx = diasSel.findIndex(d => horariosDisponibles(formatDate(d)).length > 0)
    const i = idx >= 0 ? idx : 0
    setDiaActivoIdx(i); setFechaSel(formatDate(diasSel[i]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [servicioSel, fechaSel, diasSel, diasLlenos, todosOcupados])

  // ¿ese día ya llegó al máximo de sesiones? (entregas no cuentan)
  function diaCompleto(fecha: string): boolean {
    if (diasLlenos.includes(fecha)) return true
    const maxDia = Number((terapeuta as any)?.max_sesiones_dia) || 0
    if (!(maxDia > 0)) return false
    return todosOcupados.filter(s => s.fecha === fecha && s.hora && s.hora !== '00:00').length >= maxDia
  }

  function horariosDisponibles(fecha: string): string[] {
    if (!servicioSel) return []
    const diaSemana = new Date(fecha + 'T12:00:00').getDay()
    const franjas = disponibilidad.filter(d => d.dia_semana === diaSemana && d.activo)
    if (franjas.length === 0) return []
    // máximo de sesiones por día (opcional, lo pone la terapeuta en Agenda → Disponibilidad).
    // Las entregas (hora 00:00) no cuentan. El servidor lo vuelve a revisar al reservar.
    if (diaCompleto(fecha)) return []
    const ahoraFecha = new Date()
    const hoyStr = formatDate(ahoraFecha)
    const ahoraMin = ahoraFecha.getHours() * 60 + ahoraFecha.getMinutes()
    const dur = servicioSel.duracion_estimada || 60
    const horarios: string[] = []
    // inicios posibles según el horario (lib/horarios: 00:00 al final = medianoche; franjas rotas o invertidas no dan turnos;
    // si dos franjas se pisan, cada horario aparece una sola vez). Es la misma cuenta que revisa el servidor al reservar.
    {
    for (const min of iniciosDelDia(franjas, diaSemana, dur)) {
      if (fecha === hoyStr && min <= ahoraMin) continue // hoy: no se ofrecen horarios que ya pasaron
      const h = Math.floor(min / 60), m = min % 60
      const horaStr = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`
      const pausa = terapeuta?.pausa_entre_turnos || 0
      const conflictoSesion = todosOcupados.some(s => {
        if (s.fecha !== fecha) return false
        const sI = horaAMin(s.hora), sF = sI + s.duracion + pausa
        return min < sF && min + dur > sI
      })
      const conflictoBloqueo = bloqueos.some(b =>
        slotConflictsWithBlock(fecha, min, dur, b)
      )
      const conflicto = conflictoSesion || conflictoBloqueo
      if (!conflicto) horarios.push(horaStr)
    }
    }
    return [...new Set(horarios)].sort()
  }

  function diasDelMes() {
    const año = mesBase.getFullYear(), mes = mesBase.getMonth()
    const offset = new Date(año, mes, 1).getDay()
    const total = new Date(año, mes + 1, 0).getDate()
    const dias: (Date | null)[] = []
    for (let i = 0; i < offset; i++) dias.push(null)
    for (let i = 1; i <= total; i++) dias.push(new Date(año, mes, i))
    return dias
  }

  function diaDisponible(fecha: Date) {
    if (fecha < new Date(new Date().setHours(0, 0, 0, 0))) return false
    if (servicioSel && servicioSel.tipo_servicio !== 'entrega' && diaCompleto(formatDate(fecha))) return false
    return disponibilidad.find(d => d.dia_semana === fecha.getDay())?.activo || false
  }

  // ── acciones de pago ──────────────────────────────────────────────────────

  // PAGO LIBRE (sin cobro)
  async function confirmarReservaLibre() {
    if (!terapeuta || !servicioSel || !fechaSel || !horaSel || !form.nombre || !form.whatsapp) return
    if (!datosBien()) return
    setEnviando(true)
    setErrorMsg('')
    try {
      const supabase = createClient()
      const pacienteId = await buscarOCrearPaciente(supabase, terapeuta.user_id, form.nombre, form.whatsapp)
      const sesion = await crearSesionYBooking(supabase, {
        terapeutaId: terapeuta.user_id, pacienteId,
        servicio: servicioSel, fecha: fechaSel, hora: horaSel,
        mensaje: form.mensaje, nombre: form.nombre, whatsapp: form.whatsapp,
        metodoPago: 'libre',
      })
      if (sesion) setEnviado(true)
      else setErrorMsg(errorDeReserva || 'Hubo un error al confirmar. Intentá de nuevo.')
    } catch (e) {
      console.error(e)
      setErrorMsg('Hubo un error al confirmar. Intentá de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  // TRANSFERENCIA
  async function confirmarTransferencia() {
    if (!terapeuta || !servicioSel || !fechaSel || !horaSel || !form.nombre || !form.whatsapp) {
      setErrorMsg('Para reservar, elegí el servicio, el día y el horario, y completá tu nombre y WhatsApp.')
      return
    }
    if (!datosBien()) return
    setEnviandoTransferencia(true)
    setErrorMsg('')
    try {
      const supabase = createClient()
      const pacienteId = await buscarOCrearPaciente(supabase, terapeuta.user_id, form.nombre, form.whatsapp)
      const sesion = await crearSesionYBooking(supabase, {
        terapeutaId: terapeuta.user_id, pacienteId,
        servicio: servicioSel, fecha: fechaSel, hora: horaSel,
        mensaje: form.mensaje, nombre: form.nombre, whatsapp: form.whatsapp,
        metodoPago: 'transferencia',
      })
      if (sesion) setEnviado(true)
      else setErrorMsg(errorDeReserva || 'Hubo un error al confirmar. Intentá de nuevo.')
    } catch (e) {
      console.error(e)
      setErrorMsg('Hubo un error al confirmar. Intentá de nuevo.')
    } finally {
      setEnviandoTransferencia(false)
    }
  }

  // DÓLARES: pagó por fuera (link, cuenta o USDT) y avisa. El turno queda pendiente hasta que la terapeuta confirma.
  async function confirmarUSD() {
    if (enviandoUSD) return
    if (!terapeuta || !servicioSel || !fechaSel || !horaSel || !form.nombre || !form.whatsapp) {
      setErrorMsg('Para reservar, elegí el servicio, el día y el horario, y completá tu nombre y WhatsApp.')
      return
    }
    if (!datosBien()) return
    setEnviandoUSD(true)
    setErrorMsg('')
    try {
      const supabase = createClient()
      const pacienteId = await buscarOCrearPaciente(supabase, terapeuta.user_id, form.nombre, form.whatsapp)
      const sesion = await crearSesionYBooking(supabase, {
        terapeutaId: terapeuta.user_id, pacienteId,
        servicio: servicioSel, fecha: fechaSel, hora: horaSel,
        mensaje: form.mensaje, nombre: form.nombre, whatsapp: form.whatsapp,
        metodoPago: 'usd',
      })
      if (sesion) setEnviado(true)
      else setErrorMsg(errorDeReserva || 'No se pudo reservar. Revisá tu conexión e intentá de nuevo.')
    } catch (e) {
      console.error(e)
      setErrorMsg('No se pudo reservar. Revisá tu conexión e intentá de nuevo.')
    } finally {
      setEnviandoUSD(false)
    }
  }

  // MERCADO PAGO
  // Orden seguro: 1) se prepara el pago  2) recién si salió bien se guarda el turno (una sola vez)  3) se va a pagar.
  // Si Mercado Pago falla, no se crea ningún turno. Si reintenta, se reutiliza el mismo turno.
  function mensajeErrorMP(motivo?: string) {
    if (motivo === 'reserva_vencida') return 'Pasó el tiempo para pagar este turno. Elegí el horario de nuevo, por favor.'
    if (motivo === 'servicio_invalido') return 'Este servicio ya no está disponible. Actualizá la página, por favor.'
    const alternativa = mostrarTransferencia
      ? ' Podés elegir pagar por transferencia.'
      : terapeuta?.whatsapp ? ' Escribile por WhatsApp para coordinar el pago.' : ''
    return 'En este momento no se puede pagar con Mercado Pago. Tu turno todavía no se reservó.' + alternativa
  }

  async function pedirPagoMP(reservaId: string, serviceId: string, reemplazaId?: string) {
    const res = await fetch('/api/mp/create-preference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reservaId, serviceId, therapistId: terapeuta!.user_id, ...(reemplazaId ? { reemplazaId } : {}) }),
    })
    const data = await res.json().catch(() => ({}))
    return { ok: res.ok && !!data.init_point, ...data } as { ok: boolean; init_point?: string; existe?: boolean; ya_pagado?: boolean; motivo?: string }
  }

  async function prepararMP() {
    if (!terapeuta || !servicioSel || !fechaSel || !horaSel || !form.nombre || !form.whatsapp) return
    if (!datosBien()) return
    if (preparandoMP) return
    setPreparandoMP(true)
    setMpError('')
    try {
      const clave = [terapeuta.user_id, servicioSel.id, fechaSel, horaSel, form.whatsapp.replace(/\D/g, '')].join('|')
      const previa = leerReservaMP()
      const reservaId = previa && previa.clave === clave && reservaMPVigente(previa) ? previa.id : nuevoId()
      // si esta misma persona ya tenía otro turno sin pagar con esta terapeuta (eligió otro horario),
      // ese turno viejo se cancela para que no quede ocupando lugar ni sumando como pendiente
      const reemplazaId = previa && previa.id !== reservaId && reservaMPVigente(previa)
        && previa.clave.startsWith(terapeuta.user_id + '|') ? previa.id : undefined

      // 1) preparar el pago
      const pago = await pedirPagoMP(reservaId, servicioSel.id, reemplazaId)
      if (pago.ya_pagado) { borrarReservaMP(); setEnviado(true); return }
      if (!pago.ok) {
        if (pago.motivo === 'reserva_vencida') borrarReservaMP()
        setMpError(mensajeErrorMP(pago.motivo))
        return
      }

      // 2) guardar el turno solo si todavía no existe
      if (!pago.existe) {
        const supabase = createClient()
        const pacienteId = await buscarOCrearPaciente(supabase, terapeuta.user_id, form.nombre, form.whatsapp)
        const sesion = await crearSesionYBooking(supabase, {
          terapeutaId: terapeuta.user_id, pacienteId,
          servicio: servicioSel, fecha: fechaSel, hora: horaSel,
          mensaje: form.mensaje, nombre: form.nombre, whatsapp: form.whatsapp,
          metodoPago: 'mercadopago',
          id: reservaId,
        })
        if (!sesion) { setMpError(errorDeReserva || 'No pudimos guardar tu turno. Intentá de nuevo en unos minutos.'); return }
        guardarReservaMP({ clave, id: reservaId, creada: Date.now(), servicioId: servicioSel.id, servicioNombre: servicioSel.nombre, fecha: fechaSel, hora: horaSel })
      }

      // 3) ir a pagar
      window.location.href = pago.init_point!
    } catch (e) {
      console.error(e)
      setMpError(mensajeErrorMP())
    } finally {
      setPreparandoMP(false)
    }
  }

  // reintentar el pago del mismo turno (cuando vuelve de Mercado Pago sin pagar)
  async function reintentarMP() {
    const r = pagoFallido?.reserva
    if (!terapeuta || !r || reintentandoMP) return
    setReintentandoMP(true)
    try {
      const pago = await pedirPagoMP(r.id, r.servicioId)
      if (pago.ya_pagado) { borrarReservaMP(); setPagoFallido(null); setMetodoPago('mp'); setEnviado(true); return }
      if (!pago.ok || !pago.existe) {
        if (pago.motivo === 'reserva_vencida' || !pago.existe) borrarReservaMP()
        setPagoFallido({ sessionId: r.id, reserva: null, error: mensajeErrorMP(pago.motivo) })
        return
      }
      window.location.href = pago.init_point!
    } catch (e) {
      console.error(e)
      setPagoFallido({ sessionId: r.id, reserva: r, error: mensajeErrorMP() })
    } finally {
      setReintentandoMP(false)
    }
  }

  // ── derivados ─────────────────────────────────────────────────────────────

  const t = temaPagina(terapeuta?.template, terapeuta?.template_modo, terapeuta?.fondo_estilo)
  // portada nueva (idea 2). Emprende no la tiene: pd es null y se dibuja como siempre
  const pd = t.portada
  const velo = pd?.velo && (t.estilo === 'aura' || pd.fondo !== t.bg) ? pd.velo : null
  const fotoUrl = terapeuta?.avatar_url || '' // sin foto: se muestra la inicial (nunca una foto de ejemplo)
  const secciones = terapeuta?.secciones || { sobre_mi: true, testimonios: true, faq: false, disponibilidad: true }
  const faqItems = (terapeuta?.faq || []).filter(f => (f?.pregunta || '').trim())
  const isLuna = (terapeuta?.template || 'luna') === 'luna'
  const hayUSD = !!(terapeuta?.usd_link || terapeuta?.usd_cuenta || terapeuta?.usd_usdt)
  const mostrarTransferencia = !!(terapeuta?.acepta_transferencia && terapeuta?.alias_pago)
  // Mercado Pago solo si está prendido Y con el token conectado (si el servidor no pudo decirlo, se usa el interruptor)
  const mostrarMP = !!terapeuta?.mp_activo && mpListo !== false
  const requierePago = (terapeuta?.tipo_pago === 'sena' || terapeuta?.tipo_pago === 'completo') && (mostrarMP || mostrarTransferencia)
  const formularioListo = !!(form.nombre.trim() && form.whatsapp.trim())

  // ?cupon=CODIGO: se guarda para la reserva y para los links de cursos
  useEffect(() => {
    try { const c = new URLSearchParams(window.location.search).get('cupon'); if (c) { const limpio = c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20); setCuponLink(limpio); setCuponTexto(limpio) } } catch {}
  }, [])
  // ?servicio=ID (lo usa el link de un regalo): abre la ficha de ese servicio UNA vez, cuando ya cargaron los servicios.
  // Si el servicio ya no está activo, no se abre nada y la página queda normal (nunca un error).
  const servicioDelLink = useRef(false)
  useEffect(() => {
    if (servicioDelLink.current || !servicios.length) return
    servicioDelLink.current = true
    let id = ''
    try { id = new URLSearchParams(window.location.search).get('servicio') || '' } catch {}
    const sv = id ? servicios.find(x => x.id === id) : null
    if (!sv) return
    setTabActiva('servicios')
    // sin limpieza a propósito: si la lista se vuelve a ordenar justo después, la ficha igual se abre
    setTimeout(() => { reservaRef.current?.scrollIntoView({ behavior: 'smooth' }); abrirModal(sv) }, 350)
  }, [servicios])
  // si cambia el servicio, el cupón se vuelve a revisar (puede no servir para el otro)
  useEffect(() => { if (cupon && servicioSel && cupon.servicioId !== servicioSel.id) { setCupon(null); ponerCuponDeReserva('') } }, [servicioSel?.id])
  // con el link de cupón, se aplica solo cuando ya completó nombre y WhatsApp
  useEffect(() => {
    if (cuponLink && formularioListo && servicioSel && !cupon && !validandoCupon && !cuponError && Number(servicioSel.precio_base) > 0) aplicarCupon(cuponLink)
  }, [cuponLink, formularioListo, servicioSel?.id])
  async function aplicarCupon(codigo?: string) {
    const cod = (codigo ?? cuponTexto).trim()
    if (!servicioSel || !cod || validandoCupon) return
    setValidandoCupon(true); setCuponError('')
    try {
      const res = await fetch('/api/cupones/validar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo: 'sesion', id: servicioSel.id, codigo: cod, whatsapp: form.whatsapp }) })
      const r = await res.json().catch(() => ({ ok: false, mensaje: 'No pudimos revisar el cupón. Probá de nuevo.' }))
      if (!r.ok) { setCupon(null); ponerCuponDeReserva(''); setCuponError(r.mensaje || 'Este cupón ya no está disponible.'); return }
      setCupon({ codigo: r.codigo, porcentaje: r.porcentaje, precioFinal: r.precioFinal, precioFinalUsd: r.precioFinalUsd, servicioId: servicioSel.id })
      setCuponTexto(r.codigo); ponerCuponDeReserva(r.codigo)
      toast(r.porcentaje >= 100 ? 'Tu regalo ya está aplicado: no tenés que pagar nada' : `Cupón ${r.codigo} aplicado: −${r.porcentaje}%`)
    } finally { setValidandoCupon(false) }
  }
  function quitarCupon() { setCupon(null); setCuponTexto(''); setCuponLink(''); setCuponError(''); ponerCuponDeReserva('') }
  const precioARS = cupon ? cupon.precioFinal : Number(servicioSel?.precio_base || 0)
  // regalo que cubre todo el servicio: no hay nada que pagar (ni en pesos ni en dólares). El servidor hace lo mismo.
  const gratisConRegalo = !!cupon && cupon.porcentaje >= 100 && Number(cupon.precioFinal) === 0
  useEffect(() => { if (gratisConRegalo && enUSD) setEnUSD(false) }, [gratisConRegalo, enUSD])
  const precioUSDFinal = cupon && cupon.precioFinalUsd ? cupon.precioFinalUsd : Number(servicioSel?.precio_usd || 0)
  const linkCurso = (slugCurso: string) => `/p/${terapeuta?.slug}/cursos/${slugCurso}${cuponLink ? `?cupon=${encodeURIComponent(cuponLink)}` : ''}`

  const qBusqueda = sinTildes(busqueda.trim())
  const serviciosFiltrados = !qBusqueda ? servicios : servicios.filter(s => sinTildes(s.nombre).includes(qBusqueda) || sinTildes(s.descripcion||'').includes(qBusqueda))
  const cursosFiltrados = !qBusqueda ? cursos : cursos.filter(c => sinTildes(c.titulo).includes(qBusqueda) || sinTildes(c.descripcion_corta||'').includes(qBusqueda))
  const linksFiltrados = !qBusqueda ? (terapeuta?.links||[]) : (terapeuta?.links||[]).filter(l => sinTildes(l.titulo).includes(qBusqueda) || sinTildes(l.descripcion||'').includes(qBusqueda) || sinTildes(l.tipo||'').includes(qBusqueda))

  // ── renders de carga/error ────────────────────────────────────────────────

  if (loading) return (
    <div style={{minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',background:TEMA_CARGA.bg,color:TEMA_CARGA.primary,fontFamily:'serif',fontSize:'14px',letterSpacing:'2px'}}>
      {TEMA_CARGA.deco} cargando {TEMA_CARGA.deco}
    </div>
  )

  if (!terapeuta) return (
    <div style={{minHeight:'100vh',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',background:'#0D0B14',gap:'16px'}}>
      <div style={{fontSize:'48px'}}>🌙</div>
      <div style={{fontSize:'18px',fontWeight:'700',color:'#E8D5A3',fontFamily:'serif'}}>Página no encontrada</div>
      <div style={{fontSize:'13px',color:'#6B5B7A'}}>Esta página no existe o no está activa</div>
    </div>
  )

  // ── bloques especiales (servicio destacado y anuncio) ──
  const waNumero = (terapeuta.whatsapp || '').replace(/\D/g,'').replace(/^0+/,'')

  // ── página apagada o sin nada para ofrecer: el público ve "se está preparando" (nunca contenido de ejemplo)
  const paginaApagada = !terapeuta.pagina_activa
  const sinConfigurar = !(terapeuta.nombre_profesional || '').trim() || (servicios.length === 0 && cursos.length === 0)
  if ((paginaApagada || sinConfigurar) && !esDuena) return (
    <div style={{minHeight:'100vh',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',background:t.bg,gap:'14px',padding:'24px',textAlign:'center',fontFamily:t.fontBody}}>
      <div style={{fontSize:'40px',color:t.primary}}>{t.deco}</div>
      <div style={{fontSize:'22px',fontWeight:600,color:t.primary,fontFamily:t.fontTitle}}>Esta página se está preparando ✨</div>
      <div style={{fontSize:'14px',color:t.textDim,maxWidth:'340px',lineHeight:1.6}}>
        {(terapeuta.nombre_profesional || '').trim() ? `${terapeuta.nombre_profesional.trim()} está armando su espacio de reservas.` : 'Este espacio de reservas todavía no está listo.'} Volvé a entrar en unos días.
      </div>
      {waNumero && (
        <a href={`https://wa.me/${waNumero}`} target="_blank" rel="noopener noreferrer"
          style={{marginTop:'6px',padding:'11px 22px',borderRadius:'50px',background:t.btnBg,color:t.btnColor,fontSize:'13px',fontWeight:600,textDecoration:'none'}}>
          Escribir por WhatsApp
        </a>
      )}
    </div>
  )
  // prueba o plan vencido: no se pueden tomar reservas que la terapeuta no va a ver
  if (!disponible && !esDuena) return (
    <div style={{minHeight:'100vh',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',background:t.bg,gap:'14px',padding:'24px',textAlign:'center',fontFamily:t.fontBody}}>
      <div style={{fontSize:'40px',color:t.primary}}>{t.deco}</div>
      <div style={{fontSize:'22px',fontWeight:600,color:t.primary,fontFamily:t.fontTitle}}>No disponible por el momento</div>
      <div style={{fontSize:'14px',color:t.textDim,maxWidth:'340px',lineHeight:1.6}}>
        Las reservas online de {(terapeuta.nombre_profesional || '').trim() || 'esta página'} están pausadas.{waNumero ? ' Podés escribirle directamente:' : ' Volvé a entrar en unos días.'}
      </div>
      {waNumero && (
        <a href={`https://wa.me/${waNumero}`} target="_blank" rel="noopener noreferrer"
          style={{marginTop:'6px',padding:'11px 22px',borderRadius:'50px',background:t.btnBg,color:t.btnColor,fontSize:'13px',fontWeight:600,textDecoration:'none'}}>
          Escribir por WhatsApp
        </a>
      )}
    </div>
  )
  const valoresReales = (terapeuta.valores || []).filter(v => (v?.name || '').trim())
  const bioReal = (terapeuta.bio || '').trim()
  const testiReales = (terapeuta.testimonios || []).filter((x: any) => (x?.texto || '').trim())
  // "Sobre mí" muestra una cosa a la vez: el video o las fotos, lo que haya elegido en Ajustes
  const conFotos = medioValido(terapeuta.sobre_mi_medio) === 'fotos'
  const videoId = conFotos ? null : idYouTube(terapeuta.video_presentacion)
  const fotosSobreMi = conFotos ? fotosValidas(terapeuta.sobre_mi_fotos) : []
  const logoUrl = urlImagen(terapeuta.logo_url)
  const comoFunciona = comoFuncionaValido(terapeuta.como_funciona)
  const pasosComo = comoFunciona.pasos.map(p => (p || '').trim()).filter(Boolean)
  const etiquetaFoto = (terapeuta.especialidad || '').split('·')[0].trim()
  function armarHref(b: { accion: string; url: string; curso_slug: string; mensaje_whatsapp: string }) {
    if (b.accion === 'whatsapp') return waNumero ? `https://wa.me/${waNumero}${b.mensaje_whatsapp ? `?text=${encodeURIComponent(b.mensaje_whatsapp)}` : ''}` : ''
    if (b.accion === 'curso') return b.curso_slug && cursos.some(c => c.slug === b.curso_slug) ? `/p/${terapeuta!.slug}/cursos/${b.curso_slug}` : ''
    if (b.accion === 'link') return b.url || ''
    return ''
  }
  const dest = terapeuta.destacado
  // «Reservan uno de mis servicios»: solo si ese servicio sigue activo (servicios ya viene solo con los activos).
  // Si se desactivó o se borró, la tarjeta no se muestra: nunca un botón que no lleva a nada.
  const destServicio = dest?.accion === 'servicio' ? servicios.find(s => s.id === dest.servicio_id) || null : null
  const destHref = !dest ? '' : dest.accion === 'servicio' ? (destServicio ? `#servicio-${destServicio.id}` : '') : armarHref(dest)
  // toque en el destacado de servicio: abre la ficha de ese servicio (la misma de la lista, con su botón de reservar).
  // Doble toque → si ya hay una ficha abierta o abriéndose, no hace nada. Con teclado funciona igual (es un <a> con href).
  function abrirDestacado(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!destServicio) return
    e.preventDefault()
    if (servicioModal || esperaServ.current) return
    origenDestacado.current = e.currentTarget
    abrirModal(destServicio)
  }
  const mostrarDestacado = !!(dest && dest.activa && dest.titulo && destHref)
  const anuncio = terapeuta.anuncio
  const anuncioFechaOk = !!(anuncio?.fecha && new Date(anuncio.fecha).getTime() > Date.now())
  const mostrarAnuncio = !!(anuncio && anuncio.activa && anuncio.titulo && anuncioFechaOk)
  const anuncioHref = anuncio ? armarHref(anuncio) : ''
  const fechaAnuncioTexto = anuncio?.fecha ? new Date(anuncio.fecha).toLocaleString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : ''

  // ── secciones que se pueden ordenar (idea 11) ─────────────────────────────
  // Cada una devuelve su contenido, o algo vacío si está apagada o sin datos. El orden lo decide ordenValido().
  // Se mueven de verdad en la página (no con CSS), para que el teclado y los lectores de pantalla sigan el mismo orden.
  const bloques: Record<IdOrdenable, React.ReactNode> = {
    como_funciona: comoFunciona.mostrar && pasosComo.length > 0 && (
          <section className="section">
            <div className="section-label">Cómo funciona</div>
            <div className="como-grid" style={{gridTemplateColumns:`repeat(${pasosComo.length}, minmax(0, 1fr))`}}>
              {pasosComo.map((p, i) => (
                <div key={i} className="como-paso">
                  <span className="como-num">{i + 1}</span>
                  <span className="como-txt">{p}</span>
                </div>
              ))}
            </div>
          </section>
    ),

    destacado: mostrarDestacado && dest && (
        <section className="section">
          <a className="dest-card" href={destHref}
            {...(dest.accion === 'servicio' ? { onClick: abrirDestacado, 'aria-haspopup': 'dialog' as const } : dest.accion === 'curso' ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>
<div className="dest-badge">{t.deco} {dest.etiqueta || 'Destacado'} {t.deco}</div>
            <div className={dest.imagen_url ? 'dest-img' : 'dest-img dest-img-vacia'}>
              {dest.imagen_url ? <img src={dest.imagen_url} alt={dest.titulo}/> : <span>{t.deco}</span>}
            </div>
            <div className="dest-body">
            <h2 className="dest-titulo">{dest.titulo}</h2>
            {dest.descripcion && <p className="dest-desc">{dest.descripcion}</p>}
            <span className="hero-cta">{t.deco} {dest.texto_boton || 'Quiero saber más'}</span>
            </div>
          </a>
        </section>
    ),

    // ── SECCIÓN RESERVA ── (siempre está: no se puede apagar)
    reservas: (
      <section className="section" ref={reservaRef}>
        <div className="section-label">Servicios</div>
        <h2 className="section-title">¿Cómo puedo acompañarte?</h2>
        <p className="section-sub">Elegí el servicio que resuene con lo que necesitás hoy</p>
        {(terapeuta.zona_horaria || terapeuta.moneda) && (
  <div style={{fontSize:'11px',color:'var(--text-dim)',fontFamily:'var(--font-subtitle)',marginBottom:'16px',marginTop:'-8px',letterSpacing:'0.3px'}}>
    Horarios y precios en zona horaria y moneda de {terapeuta.zona_horaria?.split('/')[1]?.replace(/_/g,' ') || 'Argentina'}
  </div>
)}

        <div className="tabs-toggle">
          <input type="radio" id="tab-servicios" name="tab" checked={tabActiva==='servicios'} onChange={() => setTabActiva('servicios')}/>
          <label htmlFor="tab-servicios">Servicios</label>
          <input type="radio" id="tab-cursos" name="tab" checked={tabActiva==='cursos'} onChange={() => setTabActiva('cursos')}/>
          <label htmlFor="tab-cursos">Cursos</label>
          <input type="radio" id="tab-links" name="tab" checked={tabActiva==='links'} onChange={() => setTabActiva('links')}/>
          <label htmlFor="tab-links">Links</label>
          <div className="tabs-glider"/>
        </div>

        <div style={{position:'relative',maxWidth:'420px',margin:'0 auto 24px'}}>
          <input
            type="text"
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            placeholder="Buscar servicios, cursos o links..."
            style={{width:'100%',padding:'12px 16px',borderRadius:'50px',border:'0.5px solid var(--border)',background:'var(--card-bg)',color:'var(--cream)',fontSize:'14px',fontFamily:'var(--font-body)',outline:'none'}}
          />
        </div>

        {tabActiva === 'links' && (
          !terapeuta.links || terapeuta.links.length === 0 ? (
            <div className="links-placeholder">{t.deco} Todavía no hay links cargados {t.deco}</div>
          ) : linksFiltrados.length === 0 ? (
            <div className="links-placeholder">{t.deco} No se encontraron resultados {t.deco}</div>
          ) : (
            <div>
              {linksFiltrados.map((link, i) => {
                const IconComp = link.tipo === 'tiktok' ? Music2
                : link.tipo === 'instagram' ? Camera
                : link.tipo === 'podcast' ? Mic
                : link.tipo === 'youtube' ? PlayCircle
                : link.tipo === 'descargable' ? FileDown
                : LinkIcon
                return (
                  <a key={i} className="link-card" href={link.url} target="_blank" rel="noopener noreferrer">
                    <div className="link-icono-wrap"><div className="link-icono"><IconComp size={30} color="color-mix(in srgb, var(--accent) 85%, black)"/></div></div>
                    <div className="link-body">
                      <div className="link-tipo">{link.tipo}</div>
                      <div className="link-titulo">{link.titulo}</div>
                      {link.descripcion && <div className="link-desc">{link.descripcion}</div>}
                      <div className="link-btn">{t.deco} Ir</div>
                    </div>
                  </a>
                )
              })}
            </div>
          )
        )}

{tabActiva === 'cursos' && (
          cursos.length === 0 ? (
            <div style={{textAlign:'center',color:'var(--text-dim)',padding:'40px',fontFamily:'var(--font-subtitle)',fontSize:'16px'}}>
              Próximamente disponibles {t.deco}
            </div>
          ) : cursosFiltrados.length === 0 ? (
            <div style={{textAlign:'center',color:'var(--text-dim)',padding:'40px',fontFamily:'var(--font-subtitle)',fontSize:'16px'}}>
              No se encontraron resultados {t.deco}
            </div>
          ) : (<>
            <div className="cursos-mobile">
              {cursosFiltrados.map(c => (
                <a key={c.id} className="curso-card" href={linkCurso(c.slug)} style={{backgroundImage: c.imagen_url ? `url(${c.imagen_url})` : undefined}}>
                  <div className="curso-overlay"/>
                  {c.tipo === 'descargable' ? <div className="curso-badge">Descargable</div> : c.nivel && <div className="curso-badge">{c.nivel}</div>}
                  <div className="curso-h2">{c.titulo}</div>
                  {c.descripcion_corta && <div className="curso-desc">{c.descripcion_corta}</div>}
                  <div className="curso-bottom">
                  <div className="curso-precio">{!ventasAbiertas ? 'No disponible por ahora' : c.precio != null && Number(c.precio) === 0 ? 'Gratis' : `$${c.precio?.toLocaleString()}`}{ventasAbiertas && hayUSD && Number((c as any).precio_usd) > 0 && Number(c.precio) !== 0 && <span className="curso-precio-usd"> · USD {Number((c as any).precio_usd).toLocaleString('es-AR')}</span>}</div>
                    <div className="curso-btn">{t.deco} Ver detalle</div>
                  </div>
                </a>
              ))}
            </div>

            <div className="cursos-desktop">
              {cursosFiltrados.slice(cursoPageIdx*3, cursoPageIdx*3+3).map(c => (
                <a key={c.id} className="curso-card" href={linkCurso(c.slug)} style={{backgroundImage: c.imagen_url ? `url(${c.imagen_url})` : undefined}}>
                  <div className="curso-overlay"/>
                  {c.tipo === 'descargable' ? <div className="curso-badge">Descargable</div> : c.nivel && <div className="curso-badge">{c.nivel}</div>}
                  <div className="curso-h2">{c.titulo}</div>
                  {c.descripcion_corta && <div className="curso-desc">{c.descripcion_corta}</div>}
                  <div className="curso-bottom">
                  <div className="curso-precio">{!ventasAbiertas ? 'No disponible por ahora' : c.precio != null && Number(c.precio) === 0 ? 'Gratis' : `$${c.precio?.toLocaleString()}`}{ventasAbiertas && hayUSD && Number((c as any).precio_usd) > 0 && Number(c.precio) !== 0 && <span className="curso-precio-usd"> · USD {Number((c as any).precio_usd).toLocaleString('es-AR')}</span>}</div>
                    <div className="curso-btn">{t.deco} Ver detalle</div>
                  </div>
                </a>
              ))}
            </div>
            {cursosFiltrados.length > 3 && (
              <div className="cursos-dots">
                {Array.from({length: Math.ceil(cursosFiltrados.length/3)}).map((_,i) => (
                  <button key={i} className={`cursos-dot${cursoPageIdx===i?' act':''}`} onClick={() => setCursoPageIdx(i)}/>
                ))}
              </div>
            )}
          </>)
        )}

{tabActiva === 'servicios' && (
        servicios.length === 0 ? (
          <div style={{textAlign:'center',color:'var(--text-dim)',padding:'40px',fontFamily:'var(--font-subtitle)',fontSize:'16px'}}>
            Próximamente disponibles {t.deco}
          </div>
        ) : serviciosFiltrados.length === 0 ? (
          <div style={{textAlign:'center',color:'var(--text-dim)',padding:'40px',fontFamily:'var(--font-subtitle)',fontSize:'16px'}}>
            No se encontraron resultados {t.deco}
          </div>
        ) : (
          (() => {
            const { ver, quedan } = cuantosVer(serviciosFiltrados.length, mostrados, !!qBusqueda)
            const simbolo = SIMBOLOS_MONEDA[terapeuta.moneda || 'ARS'] || '$'
            return (<>
          <div className="serv-list">
            {serviciosFiltrados.slice(0, ver).map(s => {
              const lleno = entregasLlenas && s.tipo_servicio === 'entrega'
              const col = colorServicio(s.color, t.accent)
              const lt = lineaTipo(s)
              return (
              <div key={s.id} ref={el => { tarjetasServ.current[s.id] = el }}
                className={`serv-card${servicioSel?.id===s.id?' sel':''}${lleno?' lleno':''}`}
                role={lleno ? undefined : 'button'} tabIndex={lleno ? -1 : 0} aria-disabled={lleno || undefined}
                aria-label={lleno ? undefined : `${s.nombre}. ${lt.tipo}${lt.tiempo ? ', ' + lt.tiempo : ''}. Ver detalles y reservar`}
                style={{ '--sc': col, '--sc-txt': colorLegible(col, t.cardBg, t.cream), '--sc-brillo': alfa(col, 0.22), '--sc-brillo-2': alfa(col, 0.34) } as React.CSSProperties}
                onClick={e => { if (!lleno) tocarServicio(e, s) }}
                onKeyDown={e => { if (!lleno && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tocarServicio(e, s) } }}>
                {anilloServ?.id === s.id && <span className="serv-anillo" style={{ left: anilloServ.x, top: anilloServ.y }} aria-hidden="true"/>}
                <span className="serv-deco" aria-hidden="true">{t.deco}</span>
                <div className="serv-tipo"><i className="serv-punto" aria-hidden="true"/><span>{lt.tipo}{lt.tiempo && <> · <span className="serv-tiempo">{lt.tiempo}</span></>}</span></div>
                <h3 className="serv-nombre">{s.nombre}</h3>
                {s.descripcion && <p className="serv-desc">{s.descripcion}</p>}
                <div className="serv-footer">
                  <div style={{ minWidth: 0 }}>
                    <div className="serv-precio">{simbolo} {precioAR(s.precio_base)}</div>
                    {Number(s.precio_usd) > 0 && <div className="serv-usd">USD {precioAR(s.precio_usd)}</div>}
                  </div>
                  {lleno
                    ? <span className="serv-sin">Sin disponibilidad</span>
                    : <span className="serv-btn" aria-hidden="true">Reservar <ArrowRight size={16} strokeWidth={1.8}/></span>}
                </div>
              </div>
            )})}
          </div>
          {quedan > 0 && (
            <button type="button" className="serv-mas" onClick={() => setMostrados(m => m + PASO_SERVICIOS)}>
              Ver más servicios <span>({quedan})</span>
            </button>
          )}
          </>)
          })()
        ))}

        {/* HORARIOS — solo para sesiones en vivo */}
        {paso >= 1 && paso < 3 && servicioSel && servicioSel.tipo_servicio !== 'entrega' && !enviado && secciones.disponibilidad && (
          <div ref={horariosRef} style={{marginTop:'32px'}}>
            <div className="section-label" style={{marginBottom:'16px'}}>Próximos turnos disponibles</div>
            {!mostrarCalFull ? (<>
              <div className="dias-scroll">
                {diasSel.map((d,i) => (
                  <div key={i} className={`dia-pill${diaActivoIdx===i?' act':''}${diaCompleto(formatDate(d))?' lleno':''}`}
                    onClick={() => { setDiaActivoIdx(i); setFechaSel(formatDate(d)); setHoraSel('') }}>
                    <div className="dia-pill-dia">{DIAS_CORTO[d.getDay()]}</div>
                    <div className="dia-pill-num">{d.getDate()}</div>
                    {diaCompleto(formatDate(d)) && <div className="dia-pill-lleno">Completo</div>}
                  </div>
                ))}
              </div>
              {fechaSel && (
                <div className="horas-grid">
                  {horariosDisponibles(fechaSel).length === 0
                    ? (() => {
                        const lleno = diaCompleto(fechaSel)
                        const idxProx = diasSel.findIndex(d => formatDate(d) > fechaSel && horariosDisponibles(formatDate(d)).length > 0)
                        return (
                          <div style={{gridColumn:'1/-1',textAlign:'center',color:'var(--text-dim)',fontSize:'13px',padding:'16px',fontFamily:'var(--font-subtitle)',lineHeight:1.5}}>
                            {lleno ? 'Este día ya está completo.' : 'No hay horarios disponibles este día.'} Probá con otra fecha.
                            {idxProx >= 0 && (
                              <button onClick={() => { setDiaActivoIdx(idxProx); setFechaSel(formatDate(diasSel[idxProx])); setHoraSel('') }}
                                style={{display:'block',margin:'12px auto 0',padding:'10px 16px',borderRadius:'10px',border:'0.5px solid var(--border)',background:'var(--card-bg)',color:'var(--cream)',fontSize:'12px',fontWeight:600,cursor:'pointer',fontFamily:'inherit',minHeight:'44px'}}>
                                Ver el próximo día con lugar: {DIAS_CORTO[diasSel[idxProx].getDay()]} {diasSel[idxProx].getDate()}
                              </button>
                            )}
                          </div>
                        )
                      })()
                    : horariosDisponibles(fechaSel).map(h => (
                      <button key={h} className={`hora-btn${horaSel===h?' sel':''}`}
                        onClick={() => { setHoraSel(h); setPaso(3); setTimeout(() => formularioRef.current?.scrollIntoView({behavior:'smooth',block:'nearest'}), 100) }}>{h}</button>
                    ))}
                </div>
              )}
              <button onClick={() => setMostrarCalFull(true)}
                style={{marginTop:'16px',width:'100%',padding:'10px',background:'transparent',border:'0.5px solid var(--border)',color:'var(--text-dim)',borderRadius:'10px',fontSize:'12px',letterSpacing:'2px',textTransform:'uppercase',cursor:'pointer',fontFamily:'var(--font-subtitle)',fontWeight:600,minHeight:'44px'}}>
                Ver calendario completo
              </button>
            </>) : (
              <div className="cal-full">
                <div className="cal-nav">
                  <button className="cal-nav-btn" onClick={() => { const d=new Date(mesBase);d.setMonth(d.getMonth()-1);setMesBase(d) }}><ChevronLeft size={12}/></button>
                  <div className="cal-mes-lbl">{MESES[mesBase.getMonth()]} {mesBase.getFullYear()}</div>
                  <button className="cal-nav-btn" onClick={() => { const d=new Date(mesBase);d.setMonth(d.getMonth()+1);setMesBase(d) }}><ChevronRight size={12}/></button>
                </div>
                <div className="cal-grid">
                  {DIAS_CORTO.map(d => <div key={d} className="cal-hdr">{d}</div>)}
                  {diasDelMes().map((dia,i) => {
                    if (!dia) return <div key={`v${i}`} className="cal-dia"/>
                    const f = formatDate(dia)
                    const disp = diaDisponible(dia)
                    const pas = dia < new Date(new Date().setHours(0,0,0,0))
                    return (
                      <div key={i} className={`cal-dia${f===fechaSel?' sel-d':disp&&!pas?' disp':pas?' pasado':''}`}
                        onClick={() => { if(!disp||pas) return;setFechaSel(f); setHoraSel(''); setMostrarCalFull(false);
                          const idx = diasSel.findIndex(d => formatDate(d) === f);
                          if (idx >= 0) setDiaActivoIdx(idx);}}>
                        {dia.getDate()}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* FORMULARIO */}
        {paso >= 3 && fechaSel && horaSel && !enviado && (
          <div className="form-wrap" ref={formularioRef}>
            <div style={{height:'1px',background:'var(--border)',margin:'28px 0'}}/>
            <div className="section-label" style={{marginBottom:'20px'}}>Tus datos</div>

            <div className="field">
              <label>Nombre completo</label>
              <input ref={nombreRef} id="rs-nombre" autoComplete="name" maxLength={80} placeholder="Ej: María López" value={form.nombre}
                onChange={e => setForm({...form,nombre:e.target.value})} onBlur={() => { if (form.nombre) setVerAvisoNombre(true) }}
                aria-invalid={!!avisoNombre} aria-describedby={avisoNombre ? 'rs-nombre-aviso' : undefined} className={avisoNombre ? 'campo-mal' : ''}/>
              {avisoNombre && <div id="rs-nombre-aviso" className="campo-aviso" role="alert">{avisoNombre}</div>}
            </div>
            <div className="field">
              <label htmlFor="rs-cel">WhatsApp</label>
              <input ref={celularRef} id="rs-cel" type="tel" inputMode="tel" autoComplete="tel" maxLength={30} placeholder="Ej: 5492236789012" value={form.whatsapp}
                onChange={e => setForm({...form,whatsapp:e.target.value})} onBlur={() => { if (form.whatsapp.trim()) setVerAvisoCel(true) }}
                aria-invalid={!!avisoCel} aria-describedby={avisoCel ? 'rs-cel-aviso' : 'rs-cel-ayuda'} className={avisoCel ? 'campo-mal' : ''}/>
              {avisoCel
                ? <div id="rs-cel-aviso" className="campo-aviso" role="alert">{avisoCel}</div>
                : <div id="rs-cel-ayuda" className="field-hint">Con código de país, sin + ni 0 ni 15 · Ej: 5492236789012 (Argentina)</div>}
            </div>
            <div className="field">
              <label>¿Qué querés trabajar? (opcional)</label>
              <textarea placeholder="Contanos un poco sobre lo que querés consultar..."
                value={form.mensaje} onChange={e => setForm({...form,mensaje:e.target.value})}/>
            </div>

            {/* RESUMEN + BOTONES — aparecen cuando nombre y whatsapp están completos */}
            {formularioListo && (<>
              <div className="resumen">
                <div className="resumen-row"><span className="resumen-lbl">Servicio</span><span className="resumen-val">{servicioSel?.nombre}</span></div>
                {servicioSel?.tipo_servicio !== 'entrega' && <>
                  <div className="resumen-row"><span className="resumen-lbl">Fecha</span><span className="resumen-val">{new Date(fechaSel+'T12:00:00').toLocaleDateString('es-AR',{weekday:'long',day:'numeric',month:'long'})}</span></div>
                  <div className="resumen-row"><span className="resumen-lbl">Hora</span><span className="resumen-val">{horaSel} hs</span></div>
                </>}
                {servicioSel?.tipo_servicio === 'entrega' && (
                  <div className="resumen-row"><span className="resumen-lbl">Entrega estimada</span><span className="resumen-val">En {servicioSel.plazo_horas}hs</span></div>
                )}
                {cupon && (
                  <div className="resumen-row"><span className="resumen-lbl">{cupon.porcentaje >= 100 ? `Tu regalo (${cupon.codigo})` : `Cupón ${cupon.codigo} (−${cupon.porcentaje}%)`}</span>
                    <span className="resumen-val" style={{textDecoration:'line-through',opacity:0.6}}>{enUSD ? `USD ${servicioSel?.precio_usd}` : `$${servicioSel?.precio_base.toLocaleString()}`}</span></div>
                )}
                <div className="resumen-row"><span className="resumen-lbl">Total</span><span className="resumen-total">{enUSD ? `USD ${precioUSDFinal}` : `$${precioARS.toLocaleString('es-AR')}`}</span></div>
              </div>

              {Number(servicioSel?.precio_base) > 0 && (
                <div className="field" style={{marginTop:'-4px'}}>
                  <label>¿Tenés un cupón?</label>
                  <div style={{display:'flex',gap:'8px'}}>
                    <input value={cuponTexto} placeholder="Ej: LUNA20" disabled={!!cupon} style={{flex:1,textTransform:'uppercase',letterSpacing:'1px'}}
                      onChange={e => { setCuponTexto(e.target.value); setCuponError('') }}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); aplicarCupon() } }}/>
                    {cupon
                      ? <button type="button" onClick={quitarCupon} style={{padding:'0 14px',borderRadius:'12px',border:'1px solid var(--border)',background:'transparent',color:'var(--cream)',fontSize:'13px',fontWeight:600,cursor:'pointer',fontFamily:'inherit',minHeight:'44px'}}>Quitar</button>
                      : <button type="button" onClick={() => aplicarCupon()} disabled={!cuponTexto.trim() || validandoCupon} style={{padding:'0 14px',borderRadius:'12px',border:'1px solid var(--border)',background:'transparent',color:'var(--cream)',fontSize:'13px',fontWeight:600,cursor:'pointer',fontFamily:'inherit',minHeight:'44px'}}>{validandoCupon ? '...' : 'Aplicar'}</button>}
                  </div>
                  {cupon && <div className="field-hint" style={{color:'#34D399'}}>{cupon.porcentaje >= 100 ? 'Tu regalo cubre esta sesión: no pagás nada.' : `Cupón aplicado al total: −${cupon.porcentaje}%`}</div>}
                  {cuponError && <div className="field-hint" style={{color:'#F87171'}}>{cuponError}</div>}
                </div>
              )}

              {errorMsg && <div className="error-msg">{errorMsg}</div>}

              {/* CASO 0: paga en dólares (formas que configuró la terapeuta) */}
              {enUSD && (<>
                <div className="section-label" style={{marginBottom:'12px',justifyContent:'flex-start'}}>Pagá en dólares</div>
                <div className="transferencia-datos">
                  {terapeuta.usd_link && (
                    <div style={{marginBottom:'12px'}}>
                      <div className="transferencia-titulo">Link de pago</div>
                      <a className="confirmar-btn" style={{display:'flex',alignItems:'center',justifyContent:'center',textDecoration:'none',marginTop:'8px'}}
                        href={/^https?:\/\//i.test(terapeuta.usd_link) ? terapeuta.usd_link : `https://${terapeuta.usd_link}`} target="_blank" rel="noopener noreferrer">
                        Pagar USD {precioUSDFinal} ↗
                      </a>
                    </div>
                  )}
                  {terapeuta.usd_cuenta && (
                    <div style={{marginBottom:'12px'}}>
                      <div className="transferencia-titulo">Datos de cuenta</div>
                      <div className="transferencia-instrucciones" style={{whiteSpace:'pre-line'}}>{terapeuta.usd_cuenta}</div>
                    </div>
                  )}
                  {terapeuta.usd_usdt && (
                    <div>
                      <div className="transferencia-titulo">USDT{terapeuta.usd_usdt_red ? ` · red ${terapeuta.usd_usdt_red}` : ''}</div>
                      <div className="transferencia-val" style={{fontSize:'12px',wordBreak:'break-all',margin:'6px 0'}}>{terapeuta.usd_usdt}</div>
                      <button type="button" style={{width:'100%',padding:'11px',borderRadius:'12px',border:'1px solid var(--border)',background:'transparent',color:'var(--cream)',fontSize:'13px',fontWeight:600,cursor:'pointer',fontFamily:'inherit',minHeight:'44px'}}
                        onClick={() => navigator.clipboard?.writeText(terapeuta.usd_usdt || '').then(() => toast('Dirección copiada'), () => toast('No se pudo copiar: copiala a mano', 'error'))}>
                        Copiar dirección
                      </button>
                      {terapeuta.usd_usdt_red && <div className="field-hint" style={{marginTop:'6px'}}>Enviá solo por la red {terapeuta.usd_usdt_red}: si usás otra, el pago se pierde.</div>}
                    </div>
                  )}
                </div>
                <div className="field-hint" style={{margin:'10px 0 12px',lineHeight:1.5}}>
                  1. Pagá USD {precioUSDFinal} con alguna de estas formas. 2. Volvé acá y tocá «Ya pagué»: tu turno queda reservado mientras {terapeuta.nombre_profesional} confirma el pago.
                </div>
                <button className="confirmar-btn" onClick={confirmarUSD} disabled={enviandoUSD}>
                  {enviandoUSD ? `${t.deco} Reservando...` : `${t.deco} Ya pagué`}
                </button>
                {terapeuta.whatsapp && (
                  <a className="field-hint" style={{display:'block',textAlign:'center',marginTop:'10px',textDecoration:'underline'}} target="_blank" rel="noopener noreferrer"
                    href={`https://wa.me/${terapeuta.whatsapp.replace(/\D/g,'').replace(/^0+/,'')}?text=${encodeURIComponent(`Hola! Tengo una duda para pagar ${servicioSel?.nombre} en dólares.`)}`}>
                    ¿Dudas? Escribile por WhatsApp
                  </a>
                )}
              </>)}

              {/* CASO 1: requiere pago (sena o completo) */}
              {requierePago && !enUSD && !gratisConRegalo && (<>
                <div className="section-label" style={{marginBottom:'12px',justifyContent:'flex-start'}}>¿Cómo querés pagar?</div>
                <div className="metodo-pago-wrap">
                  {mostrarMP && (
                  <div className={`metodo-pago-opt${metodoPago==='mp'?' sel':''}`}
                    onClick={() => setMetodoPago('mp')}>
                    <div className="metodo-radio">{metodoPago==='mp' && <div className="metodo-radio-inner"/>}</div>
                    <div>
                      <div className="metodo-label">💳 Mercado Pago</div>
                      <div className="metodo-sub">Pagá con tarjeta, débito o saldo MP</div>
                    </div>
                  </div>
                  )}
                  {mostrarTransferencia && (
                    <div className={`metodo-pago-opt${metodoPago==='transferencia'?' sel':''}`}
                      onClick={() => setMetodoPago('transferencia')}>
                      <div className="metodo-radio">{metodoPago==='transferencia' && <div className="metodo-radio-inner"/>}</div>
                      <div>
                        <div className="metodo-label">🏦 Transferencia bancaria</div>
                        <div className="metodo-sub">Transferí y enviá el comprobante por WhatsApp</div>
                      </div>
                    </div>
                  )}
                </div>

                {/* TRANSFERENCIA seleccionada */}
                {metodoPago === 'transferencia' && (<>
                  <div className="transferencia-datos">
                    <div className="transferencia-titulo">Datos para transferir</div>
                    <div className="transferencia-row"><span className="transferencia-lbl">Monto</span><span className="transferencia-val">${precioARS.toLocaleString('es-AR')}{cupon ? ` (con ${cupon.codigo})` : ''}</span></div>
                    {terapeuta.alias_pago && <div className="transferencia-row"><span className="transferencia-lbl">Alias</span><span className="transferencia-val">{terapeuta.alias_pago}</span></div>}
                    {terapeuta.cbu && <div className="transferencia-row"><span className="transferencia-lbl">CBU</span><span className="transferencia-val" style={{fontSize:'12px'}}>{terapeuta.cbu}</span></div>}
                    {terapeuta.titular_cuenta && <div className="transferencia-row"><span className="transferencia-lbl">Titular</span><span className="transferencia-val">{terapeuta.titular_cuenta}</span></div>}
                    {terapeuta.banco && <div className="transferencia-row"><span className="transferencia-lbl">Banco</span><span className="transferencia-val">{terapeuta.banco}</span></div>}
                    {terapeuta.instrucciones_pago && <div className="transferencia-instrucciones">{terapeuta.instrucciones_pago}</div>}
                  </div>
                  <button className="confirmar-btn" onClick={confirmarTransferencia} disabled={enviandoTransferencia}>
                    {enviandoTransferencia ? `${t.deco} Confirmando...` : `${t.deco} Ya realicé el pago`}
                  </button>
                </>)}

                {/* MP seleccionado */}
                {metodoPago === 'mp' && (<>
                  {mpError && <div className="error-msg">{mpError}</div>}
                  {mpError && !mostrarTransferencia && terapeuta.whatsapp && (
                    <a className="wsp-btn" style={{width:'100%',justifyContent:'center',marginBottom:'12px'}} target="_blank" rel="noopener noreferrer"
                      href={`https://wa.me/${terapeuta.whatsapp.replace(/\D/g,'').replace(/^0+/,'')}?text=${encodeURIComponent(`Hola! Quiero reservar ${servicioSel?.nombre || 'un turno'}${horaSel ? ` el ${fechaSel} a las ${horaSel}hs` : ''} pero no pude pagar con Mercado Pago.`)}`}>
                      💬 Coordinar por WhatsApp
                    </a>
                  )}
                  <button className="confirmar-btn" onClick={prepararMP} disabled={preparandoMP}>
                    {preparandoMP ? `${t.deco} Preparando pago...` : `${t.deco} Pagar con Mercado Pago`}
                  </button>
                </>)}

                {/* ningún método seleccionado */}
                {!metodoPago && (
                  <div style={{fontSize:'13px',color:'var(--text-dim)',textAlign:'center',fontFamily:'var(--font-subtitle)',padding:'8px 0'}}>
                    Elegí cómo querés pagar para continuar
                  </div>
                )}
              </>)}

              {/* CASO 2: reserva libre (sin pago) */}
              {(!requierePago || gratisConRegalo) && !enUSD && (
                <button className="confirmar-btn" onClick={confirmarReservaLibre} disabled={enviando}>
                  {enviando ? `${t.deco} Confirmando...` : `${t.deco} Confirmar reserva`}
                </button>
              )}
            </>)}
          </div>
        )}

        {/* ÉXITO */}
        {enviado && (
          <div className="exito-wrap">
            <div className="exito-circle"><Check size={36} color="white"/></div>
            <h2 className="exito-title">
              {metodoPago === 'transferencia' || enUSD ? '¡Reserva recibida!' : '¡Reserva confirmada!'}
            </h2>
            <p className="exito-sub">
              {enUSD
                ? <>Tu turno de <em>{servicioSel?.nombre}</em> quedó reservado. {terapeuta.nombre_profesional} confirma tu pago en dólares y te avisa.</>
                : metodoPago === 'transferencia'
                ? <>Tu reserva de <em>{servicioSel?.nombre}</em> fue registrada. Una vez que confirmemos tu pago, te vamos a avisar por WhatsApp.</>
                : <>Tu sesión de <em>{servicioSel?.nombre}</em> quedó agendada. {terapeuta.nombre_profesional} se va a contactar con vos pronto.</>}
            </p>
            {metodoPago === 'transferencia' && terapeuta.whatsapp && (
  <a className="wsp-btn" style={{marginBottom:'12px'}}
    href={`https://wa.me/${terapeuta.whatsapp.replace(/\D/g,'').replace(/^0+/,'')}?text=${encodeURIComponent(
      servicioSel?.tipo_servicio === 'entrega'
        ? `Hola! Te envío el comprobante de pago por mi pedido de ${servicioSel?.nombre}. 🧾`
        : `Hola! Te envío el comprobante de pago por mi reserva de ${servicioSel?.nombre} el ${fechaSel} a las ${horaSel}hs. 🧾`
    )}`}
    target="_blank" rel="noopener noreferrer">
    📎 Enviar comprobante por WhatsApp
  </a>
)}
            {terapeuta.whatsapp && (
              <a className="wsp-btn" href={`https://wa.me/${terapeuta.whatsapp.replace(/\D/g,'').replace(/^0+/,'')}`} target="_blank" rel="noopener noreferrer">
                💬 Escribir por WhatsApp
              </a>
            )}
          </div>
        )}
      </section>
    ),

    sobre_mi: secciones.sobre_mi && (bioReal || valoresReales.length > 0 || videoId || fotosSobreMi.length > 0) && (
        <section className="section">
          <div className="section-label">Sobre mí</div>
          <h2 className="section-title">Mi propósito</h2>
          <div className="sobre-card">
            {bioReal && (
            <p style={{fontSize:'15px',lineHeight:'1.9',color:'var(--text)',fontFamily:'var(--font-subtitle)',fontWeight:400,marginBottom:'8px',whiteSpace:'pre-line'}}>
              {terapeuta.bio}
            </p>
            )}
            {valoresReales.length > 0 && <div className="sobre-values">
              {valoresReales.map((v, i) => (
                <div key={i} className="sobre-val">
                  <div className="sobre-val-icon">{v.icon}</div>
                  <div className="sobre-val-name">{v.name}</div>
                  <div className="sobre-val-desc">{v.desc}</div>
                </div>
              ))}
            </div>}
            {videoId && (
              <div className="video-pres">
                <iframe src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1`}
                  title={`Video de presentación de ${terapeuta.nombre_profesional || 'la terapeuta'}`} loading="lazy"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>
              </div>
            )}
            {fotosSobreMi.length > 0 && (
              <GaleriaFotos fotos={fotosSobreMi} nombre={terapeuta.nombre_profesional || 'la terapeuta'}
                colores={{ fondo: t.bg, superficie: t.superficie, texto: t.cream, acento: t.acento, sobreAcento: t.sobreAcento, foto: t.foto }}/>
            )}
          </div>
        </section>
    ),

    anuncio: mostrarAnuncio && anuncio && (
        <section className="section">
          <div className="anuncio-card">
            {anuncio.etiqueta && <div className="dest-etiqueta">{t.deco} {anuncio.etiqueta}</div>}
            <h2 className="dest-titulo">{anuncio.titulo}</h2>
            {anuncio.descripcion && <p className="dest-desc" style={{marginBottom:'12px'}}>{anuncio.descripcion}</p>}
            <div className="anuncio-fecha">{fechaAnuncioTexto} hs</div>
            <ContadorAnuncio fecha={anuncio.fecha}/>
            {anuncioHref && (
              <a className="hero-cta" href={anuncioHref}
                {...(anuncio.accion === 'curso' ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>
                {t.deco} {anuncio.texto_boton || 'Quiero mi lugar'}
              </a>
            )}
          </div>
        </section>
    ),

    // la invitación a la membresía (Premium). Se prende desde la membresía; si no hay ninguna marcada y publicada, no existe
    membresia: memb && (
        <section className="section">
          <div className="section-label">Membresía</div>
          <MiniMembresia d={memb.d} tema={t} href={memb.d.href} ahoraServidor={memb.ahora}/>
        </section>
    ),

    // los 2 últimos artículos (Premium). Si no hay, falla la carga o la apagó, la sección no existe
    blog: (secciones as { blog?: boolean }).blog !== false && blog.articulos.length > 0 && (
        <section className="section">
          <div className="section-label">Blog</div>
          <h2 className="section-title" style={{marginBottom:'24px'}}>Para leer con calma</h2>
          <TarjetasBlog articulos={blog.articulos} base={`/p/${terapeuta.slug}/blog`} tema={t}/>
          {blog.total > blog.articulos.length && <div style={{textAlign:'center'}}><a className="hero-cta-secundario" href={`/p/${terapeuta.slug}/blog`} style={{display:'inline-flex',marginTop:'24px',textDecoration:'none',color:'var(--cream)',borderColor:'var(--primary)'}}>Ver más</a></div>}
        </section>
    ),

    testimonios: secciones.testimonios && (testiReales.length > 0 || audiosTesti.length > 0) && (
        <section className="section">
          <div className="section-label">Testimonios</div>
          <h2 className="section-title">Lo que dicen</h2>
          {audiosTesti.length > 0 && (
            <div style={{marginBottom: testiReales.length > 0 ? '20px' : 0}}>
              <CarruselDeslizable etiqueta="Testimonios en audio">
                {audiosTesti.slice(0, ventasAbiertas ? 15 : 3).map(a => (
                  <AudioTestimonio key={a.id} t={a} colores={{ fondo: t.superficie, texto: t.cream, suave: t.text, acento: t.acento, sobreAcento: t.sobreAcento, ondaOff: t.ondaOff, chip: t.chip, chipTxt: t.chipTxt, titulo: t.fontTitle }}/>
                ))}
              </CarruselDeslizable>
            </div>
          )}
          {testiReales.length > 0 && (<>

          <div className="testi-card">
            <div className="testi-quote">"</div>
            <p className="testi-texto">{testiReales[testiIdx]?.texto}</p>
            <div className="testi-nombre">— {testiReales[testiIdx]?.nombre}</div>
          </div>
          <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:'12px',marginTop:'16px'}}>
            <button
              onClick={() => setTestiIdx(i => Math.max(0, i-1))}
              disabled={testiIdx === 0}
              style={{width:'32px',height:'32px',borderRadius:'50%',border:'0.5px solid var(--border)',background:'var(--card-bg)',color:'var(--primary)',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',opacity:testiIdx===0?0.3:1,fontSize:'16px',transition:'all 0.2s'}}>
              ‹
            </button>
            <div style={{display:'flex',gap:'8px',alignItems:'center'}}>
              {testiReales.map((_,i) => (
                <div key={i} className={`testi-dot${testiIdx===i?' act':''}`} onClick={() => setTestiIdx(i)}/>
              ))}
            </div>
            <button
              onClick={() => setTestiIdx(i => Math.min(testiReales.length - 1, i+1))}
              disabled={testiIdx === testiReales.length - 1}
              style={{width:'32px',height:'32px',borderRadius:'50%',border:'0.5px solid var(--border)',background:'var(--card-bg)',color:'var(--primary)',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',opacity:testiIdx===testiReales.length-1?0.3:1,fontSize:'16px',transition:'all 0.2s'}}>
              ›
            </button>
          </div>
                  </>)}
        </section>
    ),

    faq: secciones.faq && faqItems.length > 0 && (
        <section className="section">
          <div className="section-label">FAQ</div>
          <h2 className="section-title">Preguntas frecuentes</h2>
          {faqItems.map((item, i) => (
            <div key={i} className="faq-item">
              <div className="faq-pregunta" onClick={() => setFaqAbierto(faqAbierto === i ? null : i)}>
                <span>{item.pregunta}</span>
                <span style={{fontSize:'18px',color:'var(--primary)'}}>{faqAbierto === i ? '−' : '+'}</span>
              </div>
              {faqAbierto === i && <div className="faq-respuesta">{item.respuesta}</div>}
            </div>
          ))}
        </section>
    ),
  }

  // ── render principal ──────────────────────────────────────────────────────

  return (
    <div data-public-page="true" style={{colorScheme:'normal'}}>
      {(paginaApagada || sinConfigurar || !disponible) && esDuena && (
        <a href={!disponible ? '/suscripcion' : '/settings?bloque=compartir'} style={{position:'fixed',left:'50%',transform:'translateX(-50%)',bottom:'calc(16px + env(safe-area-inset-bottom))',zIndex:9999,padding:'11px 18px',borderRadius:'50px',background:'#1A1035',color:'#F0E8D5',fontSize:'12.5px',fontWeight:600,textDecoration:'none',boxShadow:'0 8px 24px rgba(0,0,0,0.35)',fontFamily:'system-ui,sans-serif',maxWidth:'92vw',textAlign:'center'}}>
          👁 Vista previa: solo vos la ves. {!disponible ? 'Tu prueba o tu plan venció: tus consultantes ven «No disponible»' : paginaApagada ? 'Tu página está apagada' : 'Todavía no tiene servicios'} · {!disponible ? 'Ver planes' : 'Ir a Ajustes'} →
        </a>
      )}
      <style>{`
        `}</style>
      <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${t.googleFonts}&display=swap`}/>
      <style>{`
        :root {
          --bg:${t.bg};--bg2:${t.bg2};--bg3:${t.bg3};
          --primary:${t.primary};--primary-light:${t.primaryLight};--primary-dim:${t.primaryDim};
          --accent:${t.accent};--accent-light:${t.accentLight};--accent-dim:${t.accentDim};
          --text:${t.text};--text-dim:${t.textDim};--cream:${t.cream};
          --border:${t.border};--card-bg:${t.cardBg};
          --font-title:${t.fontTitle};--font-body:${t.fontBody};--font-subtitle:${t.fontSubtitle};
          --btn-bg:${t.btnBg};--btn-color:${t.btnColor};
          --superficie:${t.superficie};--banda:${t.banda};--acento:${t.acento};--sobre-acento:${t.sobreAcento};
          --chip:${t.chip};--chip-txt:${t.chipTxt};--linea:${t.linea};--icono:${t.icono};--luz:${t.luz};
          --final:${t.final};--final-txt:${t.finalTxt};--final-suave:${t.finalSuave};--cta-final-fondo:${t.ctaFinalFondo};--cta-final-txt:${t.ctaFinalTxt};
        }
        *{box-sizing:border-box;margin:0;padding:0}
        html{background:${t.bg} !important;width:100%}
        body{background:${t.bg} !important;color:${t.text} !important;font-family:var(--font-body);overflow-x:hidden;width:100%}
        html.dark body{background:${t.bg} !important;color:${t.text} !important}

        .nav{position:fixed;top:0;left:0;right:0;width:100%;z-index:100;padding:calc(16px + env(safe-area-inset-top)) 24px 16px;display:flex;justify-content:space-between;align-items:center;background:${pd ? pd.barra : t.navBg};${!t.dark?'border-bottom:0.5px solid var(--border);backdrop-filter:blur(12px);':''}}
        .nav-logo{font-family:var(--font-title);font-size:clamp(11px,2.5vw,20px);font-weight:600;color:var(--primary);letter-spacing:1px;overflow:hidden;max-width:55vw;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.2}
        .nav-logo-img{width:40px;height:40px;border-radius:8px;object-fit:contain;object-position:center;flex-shrink:0;margin-right:10px;align-self:center;display:block}
        @media(max-width:360px){.nav-logo-img{width:36px;height:36px;margin-right:8px}}
        .nav.con-logo .nav-logo{font-size:clamp(14px,2.5vw + 3px,23px);margin-right:auto;min-width:0;overflow-wrap:anywhere}
        .nav.con-logo .nav-logo.larga{font-size:clamp(11.5px,2.5vw + 2.5px,23px);letter-spacing:0}
        .nav.con-logo .nav-cta{flex-shrink:0;margin-left:12px}
        .nav-cta{padding:8px 20px;background:var(--btn-bg);color:var(--btn-color);border:0.5px solid var(--primary-dim);border-radius:50px;font-size:12px;font-weight:500;cursor:pointer;font-family:var(--font-body);letter-spacing:1px;text-transform:uppercase;transition:all 0.3s}

        .hero{position:relative;min-height:100vh;width:100%;max-width:100vw;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:80px 20px 60px;text-align:center;z-index:1;
          background:${pd ? pd.fondo : `
            radial-gradient(circle at 14% 18%, var(--accent-dim) 0%, transparent 42%),
            radial-gradient(circle at 88% 8%, var(--primary-dim) 0%, transparent 38%),
            radial-gradient(circle at 78% 92%, var(--accent-dim) 0%, transparent 46%),
            ${t.heroBg}`};
        }
        .hero-grano::before{content:'';position:absolute;inset:0;z-index:0;pointer-events:none;
          opacity:${t.dark ? 0.14 : 0.09};
          background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>")}
        .hero-mandala{
          position:absolute;inset:0;z-index:0;pointer-events:none;
          opacity:${t.dark ? 0.2 : 0.16};
          background-image:url('${t.patronFondo}');
          background-size:cover;
          background-position:center;
          background-repeat:no-repeat;
        }
        .hero-destello{position:absolute;z-index:0;color:var(--accent-light);opacity:0;pointer-events:none;animation:destellar 2.8s ease-in-out infinite}
        @keyframes destellar{0%,100%{opacity:0;transform:scale(.6) rotate(0deg)}50%{opacity:.8;transform:scale(1) rotate(90deg)}}
        .carta-wrap{position:relative;margin-bottom:32px;animation:float 6s ease-in-out infinite}
        @keyframes float{0%,100%{transform:translateY(0px)}50%{transform:translateY(-12px)}}
        .carta{width:220px;height:340px;border-radius:16px;border:1.5px solid var(--primary);position:relative;overflow:hidden;box-shadow:0 0 40px var(--primary-dim),0 0 80px var(--accent-dim),inset 0 0 30px var(--primary-dim)}
        .carta-foto{width:100%;height:100%;object-fit:cover;object-position:center top;display:block}
        .carta-inicial{width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:130px;font-weight:500;font-family:var(--font-title,serif);color:var(--primary);background:radial-gradient(circle at 50% 38%,var(--primary-dim),transparent 72%)}
        .carta-overlay{position:absolute;inset:0;background:${t.dark?'linear-gradient(to bottom,rgba(0,0,0,0.2) 0%,transparent 30%,transparent 60%,rgba(0,0,0,0.6) 100%)':'linear-gradient(to bottom,rgba(0,0,0,0.05) 0%,transparent 40%,transparent 60%,rgba(0,0,0,0.2) 100%)'}}
        .carta-frame{position:absolute;inset:8px;border:0.5px solid var(--primary-dim);border-radius:10px;pointer-events:none}
        .carta-roman{position:absolute;top:12px;left:0;right:0;text-align:center;font-family:var(--font-subtitle);font-size:11px;font-weight:600;color:var(--primary);letter-spacing:4px}
        .carta-name{position:absolute;bottom:12px;left:0;right:0;text-align:center;font-family:var(--font-subtitle);font-size:11px;font-weight:600;color:var(--primary-light);letter-spacing:3px;text-transform:uppercase}
        .hero-nombre{font-family:var(--font-title);font-size:clamp(24px,5vw,64px);font-weight:300;color:var(--cream);letter-spacing:-1px;line-height:1.15;margin-bottom:8px;word-break:break-word;overflow-wrap:break-word}
        .hero-esp{font-size:13px;font-weight:600;color:var(--primary);letter-spacing:3px;text-transform:uppercase;margin-bottom:16px;font-family:var(--font-subtitle)}
        .hero-bio{font-size:17px;line-height:1.5;color:var(--text);max-width:340px;margin-left:auto;margin-right:auto;font-weight:400;margin-bottom:24px;font-family:var(--font-subtitle)}
        .hero-cta{display:inline-flex;align-items:center;gap:10px;padding:16px 36px;background:var(--btn-bg);color:var(--btn-color);border:0.5px solid var(--primary-dim);border-radius:50px;font-size:14px;font-weight:600;cursor:pointer;font-family:var(--font-body);letter-spacing:2px;text-transform:uppercase;box-shadow:0 8px 32px var(--accent-dim);transition:all 0.3s;margin-bottom:16px}
        .hero-cta:hover{transform:translateY(-2px)}
        .hero-ctas{display:flex;flex-direction:column;align-items:center}
        .hero-cta-fancy{
          --heroBlack:color-mix(in srgb, black 80%, var(--accent) 20%);
          --border_radius:9999px; --transtion:0.3s ease-in-out;
          cursor:pointer; position:relative; display:flex; align-items:center; gap:0.5rem;
          transform-origin:center; padding:16px 36px; background-color:transparent;
          border:none; border-radius:var(--border_radius);
          transform:scale(calc(1 + (var(--active,0) * 0.06)));
          transition:transform var(--transtion); margin-bottom:16px; font-family:var(--font-body);
        }
        .hero-cta-fancy::before{
          content:''; position:absolute; top:50%; left:50%; transform:translate(-50%,-50%);
          width:100%; height:100%; background-color:var(--heroBlack); border-radius:var(--border_radius);
          box-shadow:inset 0 0.5px hsl(0,0%,100%), inset 0 -1px 2px 0 hsl(0,0%,0%),
            0px 4px 10px -4px hsla(0 0% 0% / calc(1 - var(--active,0))),
            0 0 0 calc(var(--active,0) * 0.375rem) var(--accent-dim);
          transition:all var(--transtion); z-index:0;
        }
        .hero-cta-fancy::after{
          content:''; position:absolute; top:50%; left:50%; transform:translate(-50%,-50%);
          width:100%; height:100%;
          background-color:color-mix(in srgb, var(--accent) 75%, transparent);
          background-image:
            radial-gradient(at 51% 89%, var(--accent-light) 0px, transparent 50%),
            radial-gradient(at 100% 100%, var(--accent) 0px, transparent 50%),
            radial-gradient(at 22% 91%, var(--accent) 0px, transparent 50%);
          background-position:top; opacity:var(--active,0); border-radius:var(--border_radius);
          transition:opacity var(--transtion); z-index:2;
        }
        .hero-cta-fancy:is(:hover,:focus-visible){ --active:1; }
        .hero-cta-fancy:active{ transform:scale(1); }
        .hero-cta-dots{ overflow:hidden; position:absolute; top:50%; left:50%; transform:translate(-50%,-50%);
          width:calc(100% + 2px); height:calc(100% + 2px); background-color:transparent;
          border-radius:var(--border_radius); z-index:-10; }
        .hero-cta-dots::before{ content:''; position:absolute; top:30%; left:50%;
          transform-origin:left; width:100%; height:2rem; background-color:var(--primary-light);
          mask:linear-gradient(transparent 0%, white 120%); animation:heroCtaRotate 2s linear infinite; }
        @keyframes heroCtaRotate{ to{ transform:rotate(360deg); } }
        .hero-cta-sparkle{ position:relative; z-index:10; width:1.6rem; flex-shrink:0; }
        .hero-cta-sparkle .path{ fill:currentColor; stroke:currentColor; transform-origin:center; color:var(--btn-color); }
        .hero-cta-fancy:is(:hover,:focus) .hero-cta-sparkle .path{ animation:heroCtaPath 1.5s linear 0.5s infinite; }
        .hero-cta-sparkle .path:nth-child(1){ --scale1:1.2; }
        .hero-cta-sparkle .path:nth-child(2){ --scale2:1.2; }
        .hero-cta-sparkle .path:nth-child(3){ --scale3:1.2; }
        @keyframes heroCtaPath{
          0%,34%,71%,100%{ transform:scale(1); }
          17%{ transform:scale(var(--scale1,1)); }
          49%{ transform:scale(var(--scale2,1)); }
          83%{ transform:scale(var(--scale3,1)); }
        }
        .hero-cta-texto{ position:relative; z-index:10; color:var(--btn-color); font-size:14px; font-weight:600; letter-spacing:2px; text-transform:uppercase; }
        .hero-cta-secundario{display:inline-flex;align-items:center;gap:8px;padding:12px 28px;background:transparent;color:var(--primary);border:0.5px solid var(--primary-dim);border-radius:50px;font-size:12px;font-weight:600;cursor:pointer;font-family:var(--font-body);letter-spacing:1.5px;text-transform:uppercase;transition:all 0.3s;margin-bottom:16px}
        .hero-cta-secundario:hover{background:var(--primary-dim);color:var(--cream)}
        .hero-trust{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--text-dim);letter-spacing:1px;font-family:var(--font-subtitle)}

        .dest-card{position:relative;display:flex;flex-direction:column;overflow:hidden;text-decoration:none;border-radius:20px 20px 56px 56px;background:var(--card-bg);border:1px solid var(--border);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 14px 34px rgba(0,0,0,0.18),0 0 40px var(--primary-dim);transition:transform 0.3s}
        .dest-card::before{content:'';position:absolute;inset:6px;border:1px solid var(--border);border-radius:16px 16px 46px 46px;pointer-events:none;z-index:2}
        .dest-badge{position:absolute;top:14px;left:50%;transform:translateX(-50%);z-index:3;max-width:85%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--font-subtitle);font-size:10px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#fff;background:rgba(0,0,0,0.38);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);padding:5px 14px;border-radius:50px}
        .dest-img{width:100%;aspect-ratio:820/312;overflow:hidden}
        .dest-img img{width:100%;height:100%;object-fit:cover;display:block}
        .dest-img-vacia{aspect-ratio:auto;height:120px;display:flex;align-items:center;justify-content:center;background:linear-gradient(160deg,var(--primary-dim),var(--bg));color:var(--primary);font-size:34px}
        .dest-body{padding:22px 24px 38px;text-align:center}
        .dest-card:hover{transform:translateY(-3px)}
        .dest-etiqueta{display:inline-block;font-size:10px;letter-spacing:3px;text-transform:uppercase;color:var(--primary);border:0.5px solid var(--primary-dim);border-radius:50px;padding:5px 14px;margin-bottom:16px;font-family:var(--font-subtitle);font-weight:700}
        .dest-titulo{font-family:var(--font-title);font-size:clamp(28px,6vw,40px);font-weight:300;color:var(--cream);line-height:1.1;margin-bottom:12px}
        .dest-desc{font-size:15px;line-height:1.7;color:var(--text-dim);font-family:var(--font-subtitle);margin-bottom:24px}
        .dest-card .hero-cta{margin-bottom:0}
        .anuncio-card{position:relative;overflow:hidden;isolation:isolate;border-radius:24px;padding:36px 20px;text-align:center;box-shadow:0 0 28px var(--primary-dim)}
        .anuncio-card::before{content:'';position:absolute;z-index:-2;left:50%;top:50%;width:200%;aspect-ratio:1;transform:translate(-50%,-50%);background:conic-gradient(from 0deg,transparent 0deg,var(--primary-dim) 50deg,var(--primary-light) 80deg,var(--primary-dim) 110deg,transparent 150deg,transparent 200deg,var(--primary-dim) 240deg,var(--primary) 265deg,var(--primary-dim) 290deg,transparent 330deg);opacity:0.6;animation:anuncioGira 6s linear infinite}
        .anuncio-card::after{content:'';position:absolute;z-index:-1;inset:2px;border-radius:22px;background:radial-gradient(circle at 50% 0%,var(--primary-dim),transparent 65%),var(--bg2)}
        @keyframes anuncioGira{to{transform:translate(-50%,-50%) rotate(360deg)}}
        @media (prefers-reduced-motion:reduce){.anuncio-card::before{animation:none}}
        .anuncio-fecha{font-size:13px;color:var(--primary-light);font-family:var(--font-subtitle);font-weight:600;letter-spacing:1px;margin-bottom:22px;text-transform:capitalize}
        .anuncio-contador{display:flex;justify-content:center;gap:10px;margin-bottom:24px}
        .anuncio-num{min-width:64px;padding:12px 6px;border-radius:14px;background:var(--bg3);border:0.5px solid var(--primary-dim);box-shadow:inset 0 0 18px var(--primary-dim),0 0 14px var(--primary-dim)}
        .anuncio-num b{display:block;font-family:var(--font-title);font-size:clamp(26px,7vw,36px);font-weight:400;color:var(--cream);line-height:1;font-variant-numeric:tabular-nums}
        .anuncio-num span{display:block;margin-top:6px;font-size:9px;letter-spacing:2px;text-transform:uppercase;color:var(--primary);font-family:var(--font-subtitle);font-weight:700}
        .anuncio-card .hero-cta{margin-bottom:0;text-decoration:none}
        .section{position:relative;z-index:1;padding:60px 20px;max-width:560px;margin:0 auto;width:100%}
        .section-label{display:flex;align-items:center;gap:10px;font-size:10px;letter-spacing:4px;text-transform:uppercase;color:var(--primary);margin-bottom:12px;justify-content:center;font-family:var(--font-subtitle);font-weight:700}
        .section-title{font-family:var(--font-title);font-size:clamp(32px,6vw,48px);font-weight:300;color:var(--cream);letter-spacing:-1px;line-height:1.1;text-align:center;margin-bottom:8px}
        .section-sub{font-size:14px;color:var(--text-dim);text-align:center;margin-bottom:32px;font-family:var(--font-subtitle);font-weight:400}

        .sobre-card{background:var(--card-bg);border:0.5px solid var(--border);border-radius:20px;padding:28px 24px;${!t.dark?'box-shadow:0 4px 24px rgba(0,0,0,0.06);':''}}
        .sobre-values{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:20px}
        .sobre-val{text-align:center;padding:12px 8px;background:var(--primary-dim);border-radius:12px;border:0.5px solid var(--border)}
        .sobre-val-icon{font-size:20px;margin-bottom:6px}
        .sobre-val-name{font-size:10px;letter-spacing:2px;text-transform:uppercase;color:var(--primary);margin-bottom:4px;font-family:var(--font-subtitle);font-weight:700;word-break:break-word;overflow-wrap:break-word;hyphens:auto}
        .sobre-val-desc{font-size:12px;color:var(--text-dim);line-height:1.4;font-family:var(--font-subtitle)}

        .serv-list{display:flex;flex-direction:column;gap:12px;width:100%}
        /* Tarjetas de servicios (diseño Aura, 16/12). --sc: color del servicio · --sc-txt: el mismo, legible sobre la tarjeta */
        .serv-card{position:relative;overflow:hidden;overflow:clip;isolation:isolate;display:flex;flex-direction:column;background:var(--card-bg);border:0.5px solid var(--border);border-radius:26px;padding:22px 20px 18px;cursor:pointer;transition:transform .2s ease,box-shadow .2s ease,border-color .2s ease;${!t.dark?'box-shadow:0 2px 14px rgba(0,0,0,0.05);':''}-webkit-tap-highlight-color:transparent;min-width:0}
        .serv-card::before{content:'';position:absolute;z-index:-1;top:0;right:0;width:75%;height:85%;background:radial-gradient(circle at 100% 0%,var(--sc-brillo),transparent 70%);transition:opacity .25s ease;pointer-events:none}
        .serv-card::after{content:'';position:absolute;inset:0;z-index:-1;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23g)' opacity='.5'/%3E%3C/svg%3E");opacity:${t.dark?'.05':'.035'};mix-blend-mode:${t.dark?'screen':'multiply'};pointer-events:none}
        .serv-card:focus-visible{outline:2px solid var(--sc-txt);outline-offset:3px}
        .serv-card.sel{border-color:var(--sc);border-width:1.5px}
        .serv-card.lleno{cursor:default;opacity:.55}
        @media(hover:hover){.serv-card:not(.lleno):hover{transform:translateY(-2px);box-shadow:0 10px 28px var(--sc-brillo)}.serv-card:not(.lleno):hover::before{background:radial-gradient(circle at 100% 0%,var(--sc-brillo-2),transparent 70%)}}
        .serv-anillo{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:3px solid var(--sc);pointer-events:none;animation:gfAnillo .5s ease-out both;z-index:1}
        @keyframes gfAnillo{from{transform:scale(.1);opacity:.9}to{transform:scale(1.9);opacity:0}}
        .serv-deco{position:absolute;top:18px;right:20px;font-size:18px;line-height:1;color:var(--sc-txt);opacity:.45;pointer-events:none}
        .serv-tipo{display:flex;align-items:center;gap:8px;font-size:13.5px;color:var(--text-dim);font-family:var(--font-subtitle);margin-bottom:10px;padding-right:28px;min-width:0}
        .serv-tipo>span{min-width:0;overflow-wrap:anywhere}
        .serv-punto{display:inline-block;flex-shrink:0;width:7px;height:7px;border-radius:50%;background:var(--sc);box-shadow:0 0 0 4px var(--sc-brillo)}
        .serv-tiempo{color:var(--sc-txt);font-weight:600}
        .serv-nombre{font-family:var(--font-title);font-size:22px;font-weight:500;line-height:1.15;color:var(--cream);margin:0 0 8px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
        .serv-desc{font-size:14.5px;color:var(--text-dim);line-height:1.55;margin:0 0 16px;font-family:var(--font-subtitle);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
        .serv-footer{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:auto}
        .serv-precio{font-family:var(--font-title);font-size:24px;line-height:1.1;color:var(--cream);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .serv-usd{font-size:12.5px;color:var(--text-dim);font-family:var(--font-subtitle);margin-top:3px}
        .serv-btn{display:inline-flex;align-items:center;gap:8px;flex-shrink:0;padding:0 20px;min-height:46px;border-radius:50px;background:var(--btn-bg);color:var(--btn-color);font-size:15px;font-weight:600;font-family:var(--font-subtitle);box-shadow:0 8px 20px var(--accent-dim);white-space:nowrap}
        .serv-sin{font-size:12px;color:var(--text-dim);font-family:var(--font-subtitle);font-weight:600;letter-spacing:.5px;text-align:right}
        .serv-mas{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;margin-top:16px;min-height:56px;border-radius:50px;border:1px solid var(--border);background:var(--card-bg);color:var(--cream);font-family:var(--font-subtitle);font-size:16px;font-weight:600;cursor:pointer}
        .serv-mas span{color:var(--text-dim);font-weight:500}
        .serv-mas:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
        @media(min-width:768px){.serv-nombre{font-size:26px}}
        @media(prefers-reduced-motion:reduce){.serv-card{transition:none}.serv-anillo{display:none}}
        /* contenido del modal (se dibuja en <body>: usa las variables de :root) */
        .sm{position:relative}
        .sm-brillo{position:absolute;top:0;right:0;width:200px;height:200px;background:radial-gradient(circle at 100% 0%,var(--sc-brillo),transparent 70%);pointer-events:none}
        .sm{overflow:hidden;overflow:clip;margin:-26px -22px 0;padding:26px 22px 0}
        .sm .serv-tipo{position:relative;padding-right:44px}
        .sm-nombre{position:relative;font-family:var(--font-title);font-size:28px;font-weight:500;line-height:1.15;color:var(--cream);margin:0 0 12px;overflow-wrap:anywhere}
        .sm-desc{position:relative;font-size:15.5px;color:var(--text);line-height:1.7;font-family:var(--font-subtitle);margin:0 0 18px;white-space:pre-line;overflow-wrap:anywhere}
        .sm-pill{position:relative;display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border-radius:50px;border:0.5px solid var(--border);font-size:13px;color:var(--text-dim);font-family:var(--font-subtitle)}
        .sm-monedas{display:flex;gap:8px;margin-bottom:10px}
        .sm-monedas button{flex:1;min-height:40px;border-radius:12px;border:1px solid var(--border);background:transparent;color:var(--cream);font-family:var(--font-subtitle);font-size:13px;font-weight:600;cursor:pointer}
        .sm-monedas button[aria-pressed="true"]{border-color:var(--accent);background:var(--accent-dim)}
        .sm-fila{display:flex;align-items:center;gap:12px}
        .sm-precio{font-family:var(--font-title);font-size:26px;font-weight:600;color:var(--cream);white-space:nowrap;flex-shrink:0}
        .sm-btn{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 18px;border:none;border-radius:50px;background:var(--btn-bg);color:var(--btn-color);font-family:var(--font-subtitle);font-size:15.5px;font-weight:600;cursor:pointer;text-decoration:none;box-shadow:0 8px 20px var(--accent-dim)}
        .sm-btn:focus-visible,.sm-monedas button:focus-visible{outline:2px solid var(--cream);outline-offset:2px}

        .tabs-toggle{display:flex;position:relative;background:var(--card-bg);border:0.5px solid var(--border);border-radius:14px;backdrop-filter:blur(10px);overflow:hidden;width:fit-content;margin:0 auto 28px;box-shadow:0 8px 24px rgba(0,0,0,0.15)}
        .tabs-toggle input{display:none}
        .tabs-toggle label{flex:1;display:flex;align-items:center;justify-content:center;min-width:90px;font-size:12px;padding:10px 18px;cursor:pointer;font-weight:600;color:var(--text-dim);position:relative;z-index:2;transition:color 0.25s;font-family:var(--font-subtitle)}
        .tabs-toggle input:checked + label{color:var(--btn-color)}
        .tabs-glider{position:absolute;top:0;bottom:0;width:calc(100% / 3);border-radius:12px;z-index:1;background:var(--btn-bg);transition:transform 0.4s cubic-bezier(0.37,1.95,0.66,0.56);box-shadow:0 0 18px var(--accent-dim)}
        #tab-servicios:checked ~ .tabs-glider{transform:translateX(0%)}
        #tab-cursos:checked ~ .tabs-glider{transform:translateX(100%)}
        #tab-links:checked ~ .tabs-glider{transform:translateX(200%)}

        .curso-card{position:relative;border-radius:24px;overflow:hidden;padding:20px 18px 18px;display:flex;flex-direction:column;justify-content:flex-end;box-shadow:0 16px 40px rgba(0,0,0,0.35);background-size:cover;background-position:center;text-decoration:none}
.curso-overlay{position:absolute;inset:0;z-index:1;background:linear-gradient(to bottom, transparent 0%, color-mix(in srgb, color-mix(in srgb, black 60%, var(--accent) 40%) 65%, transparent) 45%, color-mix(in srgb, color-mix(in srgb, black 88%, var(--accent) 12%) 65%, transparent) 100%)}
        .curso-badge{position:relative;z-index:2;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--primary-light);opacity:0.9;margin-bottom:4px;font-family:var(--font-subtitle);text-decoration:none}
        .curso-h2{position:relative;z-index:2;font-family:var(--font-title);font-weight:600;font-size:21px;line-height:1.15;color:white;margin-bottom:6px;text-decoration:none}
        .curso-desc{position:relative;z-index:2;font-size:12px;color:rgba(255,255,255,0.8);line-height:1.3;margin-bottom:14px;font-family:var(--font-subtitle);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;text-decoration:none}
        .curso-bottom{position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:8px}
        .curso-precio{font-family:var(--font-title);font-weight:600;font-size:16px;color:white;text-decoration:none}
        .curso-precio-usd{font-size:13px;font-weight:500;opacity:.85}
        .curso-btn{display:inline-flex;align-items:center;gap:5px;padding:9px 16px;background:white;color:#1A1035;border-radius:50px;font-size:11px;font-weight:700;white-space:nowrap;font-family:var(--font-subtitle);text-decoration:none}

        .cursos-mobile{display:flex;flex-direction:column;gap:16px}
        .cursos-mobile .curso-card{min-height:380px}
        .cursos-desktop{display:none}
        .cursos-dots{display:none}
        @media(min-width:768px){
          .cursos-mobile{display:none}
          .cursos-desktop{display:grid;grid-template-columns:1.15fr 1fr;grid-template-rows:1fr 1fr;gap:14px;height:440px}
          .cursos-desktop .curso-card:first-child{grid-row:1/3}
          .cursos-dots{display:flex;justify-content:center;gap:8px;margin-top:18px}
        }
        .cursos-dot{width:7px;height:7px;border-radius:50%;background:var(--border);cursor:pointer;transition:all 0.2s;border:none;padding:0}
        .cursos-dot.act{width:22px;border-radius:4px;background:var(--primary)}

        .links-placeholder{text-align:center;padding:48px 20px;color:var(--text-dim);font-family:var(--font-subtitle);font-size:14px;line-height:1.7}

        .link-card{display:flex;align-items:stretch;border-radius:20px;overflow:hidden;background:linear-gradient(135deg,color-mix(in srgb, var(--accent-light) 35%, white) 0%,color-mix(in srgb, var(--primary-light) 35%, white) 100%);margin-bottom:14px;box-shadow:0 10px 26px rgba(0,0,0,0.1);text-decoration:none;max-width:520px;margin-left:auto;margin-right:auto}
        .link-icono-wrap{width:38%;flex-shrink:0;display:flex;align-items:center;justify-content:center;padding:16px}
        .link-icono{width:100%;aspect-ratio:1/1;border-radius:14px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.5);box-shadow:0 4px 14px rgba(0,0,0,0.08)}
        .link-body{flex:1;padding:16px 18px 16px 4px;display:flex;flex-direction:column;justify-content:center;min-width:0}
        .link-tipo{font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:color-mix(in srgb, var(--accent) 70%, black);opacity:0.85;margin-bottom:5px;font-family:var(--font-subtitle)}
        .link-titulo{font-family:var(--font-title);font-weight:700;font-size:19px;color:color-mix(in srgb, var(--accent) 85%, black);margin-bottom:7px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .link-desc{font-size:13px;color:color-mix(in srgb, var(--accent) 60%, black);line-height:1.5;margin-bottom:12px;font-family:var(--font-subtitle);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
        .link-btn{display:inline-flex;align-items:center;gap:6px;padding:8px 16px;background:color-mix(in srgb, var(--accent) 85%, black);color:white;border-radius:50px;font-size:12px;font-weight:700;width:fit-content;font-family:var(--font-subtitle)}

        @keyframes fadeIn{from{opacity:0}to{opacity:1}}
        @keyframes slideUp{from{transform:translateY(20px);opacity:0}to{transform:translateY(0);opacity:1}}

        .metodo-pago-wrap{display:flex;flex-direction:column;gap:10px;margin-bottom:20px}
        .metodo-pago-opt{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:14px;border:1px solid var(--border);background:var(--card-bg);cursor:pointer;transition:all 0.18s;font-family:var(--font-subtitle)}
        .metodo-pago-opt.sel{border-color:var(--primary);box-shadow:0 0 0 1px var(--primary)}
        .metodo-radio{width:18px;height:18px;border-radius:50%;border:2px solid var(--border);flex-shrink:0;display:flex;align-items:center;justify-content:center;transition:all 0.18s}
        .metodo-pago-opt.sel .metodo-radio{border-color:var(--primary);background:var(--primary)}
        .metodo-radio-inner{width:8px;height:8px;border-radius:50%;background:white}
        .metodo-label{font-size:14px;font-weight:600;color:var(--cream)}
        .metodo-sub{font-size:11px;color:var(--text-dim);margin-top:2px}

        .transferencia-datos{background:var(--card-bg);border:0.5px solid var(--border);border-radius:14px;padding:18px;margin-bottom:20px}
        .transferencia-titulo{font-size:11px;letter-spacing:2px;text-transform:uppercase;color:var(--primary);font-family:var(--font-subtitle);font-weight:700;margin-bottom:12px}
        .transferencia-row{display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:0.5px solid var(--border);font-family:var(--font-subtitle)}
        .transferencia-row:last-child{border-bottom:none}
        .transferencia-lbl{font-size:11px;color:var(--text-dim)}
        .transferencia-val{font-size:14px;font-weight:600;color:var(--cream)}
        .transferencia-instrucciones{font-size:13px;color:var(--text);line-height:1.6;margin-top:12px;font-family:var(--font-subtitle)}

        .dias-scroll{display:flex;gap:8px;overflow-x:auto;padding-bottom:8px;margin-bottom:20px;scrollbar-width:none}
        .dias-scroll::-webkit-scrollbar{display:none}
        .dia-pill.lleno{opacity:.55}
        .dia-pill-lleno{font-size:9px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;margin-top:2px}
        .dia-pill{flex-shrink:0;padding:10px 16px;border-radius:50px;border:0.5px solid var(--border);background:var(--card-bg);cursor:pointer;transition:all 0.2s;text-align:center}
        .dia-pill.act{background:var(--btn-bg);border-color:var(--accent)}
        .dia-pill-dia{font-size:9px;letter-spacing:2px;text-transform:uppercase;color:var(--text-dim);margin-bottom:2px;font-family:var(--font-subtitle);font-weight:600}
        .dia-pill.act .dia-pill-dia{color:rgba(255,255,255,0.7)}
        .dia-pill-num{font-family:var(--font-title);font-size:18px;font-weight:500;color:var(--cream)}
        .horas-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
        .hora-btn{padding:11px 6px;border-radius:10px;border:0.5px solid var(--border);background:var(--card-bg);font-size:13px;color:var(--text);cursor:pointer;text-align:center;transition:all 0.2s;font-family:var(--font-body);min-height:44px}
        .hora-btn:hover{border-color:var(--primary-dim);color:var(--primary)}
        .hora-btn.sel{background:var(--btn-bg);border-color:var(--accent);color:var(--btn-color)}
        .cal-full{margin-top:16px}
        .cal-nav{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
        .cal-mes-lbl{font-family:var(--font-subtitle);font-size:16px;font-weight:600;color:var(--cream)}
        .cal-nav-btn{width:28px;height:28px;border-radius:50%;border:0.5px solid var(--border);background:transparent;display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--text-dim)}
        .cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}
        .cal-hdr{text-align:center;font-size:9px;letter-spacing:2px;text-transform:uppercase;color:var(--text-dim);padding:4px 0;font-family:var(--font-subtitle);font-weight:700}
        .cal-dia{height:36px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:13px;color:var(--text-dim);transition:all 0.15s;font-family:var(--font-body)}
        .cal-dia.disp{cursor:pointer;color:var(--text)}
        .cal-dia.disp:hover{background:var(--accent-dim);color:var(--primary)}
        .cal-dia.sel-d{background:var(--btn-bg);color:var(--btn-color)}
        .cal-dia.pasado{opacity:0.3;cursor:not-allowed}

        .form-wrap{margin-top:20px}
        .field{display:flex;flex-direction:column;gap:6px;margin-bottom:14px}
        .field label{font-size:10px;letter-spacing:3px;text-transform:uppercase;color:var(--primary);font-family:var(--font-subtitle);font-weight:700}
        .field input,.field textarea{padding:12px 14px;border-radius:10px;border:0.5px solid var(--border);background:var(--card-bg);font-size:16px;font-family:var(--font-body);color:var(--cream);outline:none;width:100%;transition:border-color 0.2s;min-height:44px}
        .field input:focus,.field textarea:focus{border-color:var(--primary-dim)}
        .field textarea{min-height:90px;resize:none;font-size:14px}
        .field-hint{font-size:11px;color:var(--text-dim);font-family:var(--font-subtitle)}
        .campo-mal{border-color:#F87171 !important;box-shadow:0 0 0 1px rgba(248,113,113,.45)}
        .campo-aviso{font-size:12px;line-height:1.4;color:#F87171;font-family:var(--font-subtitle);overflow-wrap:anywhere}
        .resumen{background:var(--card-bg);border:0.5px solid var(--border);border-radius:14px;padding:18px;margin-bottom:20px}
        .resumen-row{display:flex;justify-content:space-between;font-size:13px;margin-bottom:8px;font-family:var(--font-subtitle)}
        .resumen-row:last-child{margin-bottom:0;padding-top:10px;border-top:0.5px solid var(--border);font-size:16px}
        .resumen-lbl{color:var(--text-dim)}
        .resumen-val{color:var(--cream);font-weight:500}
        .resumen-total{color:var(--primary);font-family:var(--font-title);font-size:20px}
        .confirmar-btn{width:100%;padding:16px;background:var(--btn-bg);color:var(--btn-color);border:0.5px solid var(--primary-dim);border-radius:50px;font-size:14px;font-weight:600;cursor:pointer;font-family:var(--font-subtitle);letter-spacing:2px;text-transform:uppercase;box-shadow:0 8px 32px var(--accent-dim);transition:all 0.3s;min-height:52px;display:flex;align-items:center;justify-content:center;text-decoration:none}
        .confirmar-btn:hover{transform:translateY(-1px)}
        .confirmar-btn:disabled{opacity:0.5;cursor:not-allowed;transform:none}
        .error-msg{font-size:13px;color:#F87171;padding:10px 14px;background:rgba(248,113,113,0.1);border-radius:10px;border:0.5px solid rgba(248,113,113,0.3);margin-bottom:12px;text-align:center}

        .testi-card{background:var(--card-bg);border:0.5px solid var(--border);border-radius:16px;padding:24px;${!t.dark?'box-shadow:0 4px 24px rgba(0,0,0,0.06);':''}}
        .testi-quote{font-size:48px;color:var(--primary-dim);font-family:serif;line-height:0.8;margin-bottom:12px}
        .testi-texto{font-family:var(--font-subtitle);font-size:17px;font-weight:400;color:var(--cream);line-height:1.7;margin-bottom:16px}
        .testi-nombre{font-size:11px;letter-spacing:3px;text-transform:uppercase;color:var(--primary);font-family:var(--font-subtitle);font-weight:700}
        .testi-dots{display:flex;gap:8px;justify-content:center;margin-top:16px}
        .testi-dot{width:6px;height:6px;border-radius:50%;background:var(--border);cursor:pointer;transition:all 0.2s}
        .testi-dot.act{width:20px;border-radius:3px;background:var(--primary)}

        .faq-item{border:0.5px solid var(--border);border-radius:12px;overflow:hidden;margin-bottom:8px;background:var(--card-bg)}
        .faq-pregunta{padding:14px 16px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;font-size:14px;font-weight:600;color:var(--cream);font-family:var(--font-subtitle)}
        .faq-respuesta{padding:0 16px 14px;font-size:13px;color:var(--text-dim);line-height:1.7;font-family:var(--font-subtitle)}

        .divider{display:flex;align-items:center;gap:12px;margin:0 auto 48px;max-width:200px;color:var(--primary);font-size:10px;justify-content:center}
        .divider::before,.divider::after{content:'';flex:1;height:0.5px;background:var(--border)}
        .cta-final{background:${t.dark?'linear-gradient(135deg,rgba(107,63,160,0.3),rgba(26,22,40,0.9))':'linear-gradient(135deg,var(--accent-dim),var(--primary-dim))'};border:0.5px solid var(--border);border-radius:24px;padding:48px 24px;text-align:center;margin:0 0 60px}

        .exito-wrap{text-align:center;padding:48px 20px}
        .exito-circle{width:80px;height:80px;border-radius:50%;background:linear-gradient(135deg,#10B981,#34D399);display:flex;align-items:center;justify-content:center;margin:0 auto 24px;box-shadow:0 0 40px rgba(16,185,129,0.4)}
        .exito-title{font-family:var(--font-title);font-size:32px;font-weight:300;color:var(--cream);margin-bottom:12px}
        .exito-sub{font-size:14px;color:var(--text-dim);line-height:1.8;margin-bottom:28px;font-family:var(--font-subtitle)}
        .wsp-btn{display:inline-flex;align-items:center;gap:8px;padding:14px 28px;background:#25D366;color:white;border:none;border-radius:50px;font-size:14px;font-weight:600;cursor:pointer;font-family:var(--font-body);letter-spacing:1px;box-shadow:0 6px 20px rgba(37,211,102,0.3);text-decoration:none;min-height:52px}

        .footer{text-align:center;padding:20px;font-size:11px;color:var(--text-dim);letter-spacing:2px;z-index:1;position:relative;font-family:var(--font-subtitle)}
        .footer span{color:var(--primary)}

        .stars-bg{position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden}
        .star{position:absolute;width:2px;height:2px;background:var(--primary-light);border-radius:50%;opacity:0;animation:twinkle var(--dur,3s) var(--delay,0s) infinite}
        @keyframes twinkle{0%,100%{opacity:0}50%{opacity:var(--op,0.6)}}
        @keyframes pulseGlow{0%,100%{opacity:0.5;transform:translate(-50%,-50%) scale(1)}50%{opacity:1;transform:translate(-50%,-50%) scale(1.1)}}
        @keyframes bounce{0%,100%{transform:translateX(-50%) translateY(0)}50%{transform:translateX(-50%) translateY(6px)}}
        .hero-scroll{position:absolute;bottom:24px;left:50%;transform:translateX(-50%);color:var(--primary-dim);animation:bounce 2s infinite}
        .carta-glow{position:absolute;width:260px;height:260px;border-radius:50%;background:radial-gradient(circle,var(--accent-dim) 0%,transparent 70%);top:50%;left:50%;transform:translate(-50%,-50%);pointer-events:none;z-index:-1;animation:pulseGlow 4s ease-in-out infinite}

        @media(min-width:768px){
          .hero{flex-direction:row;text-align:left;width:100vw;padding:100px 80px 80px;justify-content:center;align-items:center;gap:80px}
          .hero .carta-wrap{flex-shrink:0}
          .hero .hero-text{max-width:500px;flex:1}
          .hero .hero-nombre{font-size:clamp(52px,6vw,80px)}
          .hero .hero-bio{font-size:18px;max-width:none}
          .carta{width:280px;height:420px}
          .hero-cta{margin-bottom:0}
          .section{max-width:800px}
          .serv-list{display:grid;grid-template-columns:1fr 1fr}
          .sobre-values{grid-template-columns:repeat(3,1fr)}
          .cta-final{margin:0 40px 60px}
          .nav{padding:20px 40px}
          .hero-trust{justify-content:flex-start}
          .hero .hero-ctas{align-items:flex-start}
        }
        @media(max-width:767px){
          .hero{flex-direction:column;text-align:center;padding:90px 24px 60px;gap:32px;align-items:center}
          .hero .hero-text{max-width:100%;flex:unset}
          .hero-trust{justify-content:center}
        }
        .pago-fallido-fondo{position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;padding:20px}
        .pago-fallido{width:100%;max-width:420px;max-height:90vh;overflow-y:auto;background:var(--bg2);border:0.5px solid var(--border);border-radius:22px;padding:28px 22px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.4)}
        .pago-fallido-icono{font-size:28px;color:var(--primary);margin-bottom:8px}
        .pago-fallido-titulo{font-family:var(--font-title);font-size:24px;font-weight:400;color:var(--cream);margin:0 0 10px}
        .pago-fallido-texto{font-size:14px;line-height:1.6;color:var(--text);font-family:var(--font-subtitle);margin:0 0 14px}
        .pago-fallido .wsp-btn{margin-top:12px;width:100%;justify-content:center}
        /* ── estructura nueva (etapa 7): franjas, foto en arco, cómo funciona, video ── */
        .divider{display:none}
        .franja{position:relative;z-index:1;background:var(--bg)}
        .franja-b{background:var(--banda)}
        .franja > .section{padding:56px 20px}
        .carta{width:230px;height:290px;border-radius:115px 115px 26px 26px;border:none;background:${t.foto};box-shadow:0 18px 36px rgba(0,0,0,0.22)}
        .carta-inicial{color:${t.fotoTxt};background:none}
        .carta-overlay{display:none}
        .carta-etiqueta{position:absolute;left:50%;bottom:-14px;transform:translateX(-50%);white-space:nowrap;max-width:260px;overflow:hidden;text-overflow:ellipsis;font-size:11px;font-weight:700;letter-spacing:0.1em;padding:8px 14px;border-radius:18px;background:var(--superficie);color:var(--cream);box-shadow:0 6px 16px rgba(0,0,0,0.18);font-family:var(--font-subtitle);z-index:2}
        /* marco de la foto (28/10): arco con estrellas, del color firme de la plantilla, y brillo del color principal */
        .carta-wrap{width:290px;max-width:78vw}
        .carta-glow{display:none}
        .marco{position:relative;width:100%;aspect-ratio:1080/1608}
        .marco .carta{position:absolute;left:6.1%;width:87.8%;top:10.6%;height:78.1%;border-radius:50% 50% 0 0 / 37.7% 37.7% 0 0;border:2px solid ${t.label};box-shadow:0 0 34px 4px ${alfa(t.acento, 0.6)},0 0 70px 10px ${alfa(t.acento, 0.28)}}
        .marco-linea{position:absolute;inset:0;z-index:2;pointer-events:none;background:${t.label};-webkit-mask:url('/landing/tarotista.png') center / 100% 119.4% no-repeat;mask:url('/landing/tarotista.png') center / 100% 119.4% no-repeat;filter:drop-shadow(0 0 6px ${alfa(t.acento, 0.55)})}
        .carta-wrap .carta-etiqueta{bottom:3%;z-index:3}
        @media(min-width:768px){.carta-wrap{width:340px;max-width:none}}
        .hero-cta-fancy{--heroBlack:var(--acento)}
        .hero-cta-dots::before{background-color:var(--luz)}
        .hero-cta-texto,.hero-cta-fancy .hero-cta-sparkle .path{color:var(--sobre-acento)}
        .hero-cta-fancy::before{box-shadow:0 12px 24px var(--accent-dim)}
        @media (prefers-reduced-motion:reduce){.hero-cta-dots::before,.carta-wrap{animation:none}}
        .como-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:6px}
        .como-paso{display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center}
        .como-num{width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-family:var(--font-title);font-size:23px;font-weight:700;background:var(--superficie);color:var(--cream);box-shadow:0 6px 14px rgba(0,0,0,0.12)}
        .como-txt{font-size:13px;font-weight:600;line-height:1.35;color:var(--cream);font-family:var(--font-subtitle);overflow-wrap:anywhere}
        .sobre-card{background:none !important;border:none !important;box-shadow:none !important;padding:0 !important}
        .sobre-values{grid-template-columns:repeat(3,minmax(0,1fr))}
        .sobre-val{background:var(--superficie);border:none;border-radius:16px;padding:14px 8px;box-shadow:0 6px 16px rgba(0,0,0,0.08)}
        .sobre-val-icon{width:44px;height:44px;margin:0 auto 8px;border-radius:14px;display:flex;align-items:center;justify-content:center;background:var(--chip);font-size:20px}
        .sobre-val-name{font-family:var(--font-title);font-size:17px;letter-spacing:0;text-transform:none;color:var(--cream)}
        .video-pres{position:relative;width:100%;aspect-ratio:16/9;margin-top:24px;border-radius:20px;overflow:hidden;background:${t.foto};box-shadow:0 12px 26px rgba(0,0,0,0.2)}
        .video-pres iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
        .anuncio-card::after{background:var(--superficie)}
        .anuncio-num{background:var(--chip);border:none;box-shadow:none}
        .anuncio-num span{color:var(--chip-txt)}
        .cta-final{background:var(--final) !important;border:none !important}
        .cta-final .section-label{color:var(--final-suave)}
        .cta-final h2{color:var(--final-txt) !important}
        .cta-final p{color:var(--final-suave) !important}
        .cta-final .hero-cta{background:var(--cta-final-fondo);color:var(--cta-final-txt);border:none;box-shadow:none}
        @media(max-width:420px){.sobre-values{gap:8px}.sobre-val{padding:12px 6px}.sobre-val-name{font-size:15px}.como-txt{font-size:12px}}
        @media(max-width:340px){.sobre-values{grid-template-columns:1fr}}
        ${pd ? `
        /* ── portada por roles (idea 2) ──
           Los textos y el botón de la portada tienen sus propios colores, sin tocar los del resto de la página.
           .hero-text::before es el degradé fijo (claras) o el velo (oscuras): nace del bloque de texto, así lo acompaña
           con nombres o bienvenidas largas, en cualquier alto de pantalla y cuando se mueve la barra del celular. */
        .nav .nav-cta{background:${pd.barraBoton};color:${pd.barraBotonTxt}}
        .hero-destello{color:${pd.dibujo}}
        .hero-text{position:relative;
          --cream:${pd.nombre};--text:${pd.bio};--text-dim:${pd.bio};--primary:${pd.especialidad};--primary-dim:${alfa(pd.especialidad, 0.4)};
          --acento:${pd.boton};--sobre-acento:${pd.botonTxt};--accent:${pd.boton};--accent-light:${pd.boton};--accent-dim:${alfa(pd.boton, 0.2)};--btn-color:${pd.botonTxt}}
        .hero-text::before{content:'';position:absolute;z-index:-1;pointer-events:none;
          ${pd.pie ? `left:-100vw;right:-100vw;top:-150px;bottom:-1200px;background:${degradePie(pd.pie)}`
            : velo ? `left:-30%;right:-30%;top:-22%;bottom:-22%;background:radial-gradient(closest-side,${alfa(velo.color, velo.fuerza + 0.1)} 0%,${alfa(velo.color, velo.fuerza)} 62%,${alfa(velo.color, 0)} 100%)` : 'display:none'}}
        .hero-scroll{color:${alfa(pd.nombre, 0.6)}}
        .marco .carta{border-color:${pd.dibujo}}
        .marco-linea{background:linear-gradient(to bottom,${pd.dibujo} 70%,${pd.marcoPie} 86%)}
        @media(min-width:768px){.marco-linea{background:${pd.dibujo}}
          ${pd.pie ? `.hero-text::before{top:-100vh;bottom:-100vh;left:-500px;right:-100vw;background:${degradeLateral(pd.pie)}}
          .hero-esp,.hero-nombre,.hero-bio,.hero-trust{text-shadow:0 0 3px ${alfa(pd.pie.color, 0.45)},0 0 18px ${alfa(pd.pie.color, 0.6)}}
          ` : ''}}` : ''}
        .pago-fallido-cerrar{margin-top:14px;background:none;border:none;color:var(--text-dim);font-size:13px;cursor:pointer;font-family:var(--font-subtitle);text-decoration:underline}
      `}</style>

      {pagoFallido && (
        <div className="pago-fallido-fondo" onClick={() => setPagoFallido(null)}>
          <div className="pago-fallido" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <div className="pago-fallido-icono">{t.deco}</div>
            <h2 className="pago-fallido-titulo">Tu pago no se completó</h2>
            <p className="pago-fallido-texto">Quedate tranquila: no se te cobró nada.</p>
            {pagoFallido.reserva && reservaMPVigente(pagoFallido.reserva) ? (<>
              <p className="pago-fallido-texto">
                Tu turno de <strong>{pagoFallido.reserva.servicioNombre}</strong>
                {pagoFallido.reserva.hora !== '00:00' && <> del {new Date(pagoFallido.reserva.fecha + 'T12:00:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })} a las {pagoFallido.reserva.hora} hs</>}
                {' '}queda guardado unos minutos más para que puedas pagarlo.
              </p>
              <button className="confirmar-btn" onClick={reintentarMP} disabled={reintentandoMP}>
                {reintentandoMP ? `${t.deco} Preparando pago...` : `${t.deco} Reintentar el pago`}
              </button>
            </>) : !pagoFallido.error && (
              <p className="pago-fallido-texto">Si querés, volvé a elegir tu turno.</p>
            )}
            {pagoFallido.error && <div className="error-msg" style={{marginTop:'12px'}}>{pagoFallido.error}</div>}
            {terapeuta.whatsapp && (
              <a className="wsp-btn" target="_blank" rel="noopener noreferrer"
                href={`https://wa.me/${terapeuta.whatsapp.replace(/\D/g,'').replace(/^0+/,'')}?text=${encodeURIComponent('Hola! Quise pagar mi turno por Mercado Pago y no pude. ¿Me ayudás?')}`}>
                💬 Escribir por WhatsApp
              </a>
            )}
            <button className="pago-fallido-cerrar" onClick={() => setPagoFallido(null)}>Cerrar</button>
          </div>
        </div>
      )}

      {t.stars && (
        <div className="stars-bg">
          {Array.from({length:40}).map((_,i) => (
            <div key={i} className="star" style={{
              left:`${Math.random()*100}%`, top:`${Math.random()*100}%`,
              '--dur':`${2+Math.random()*4}s`, '--delay':`${Math.random()*4}s`,
              '--op': Math.random()*0.5+0.2,
            } as any}/>
          ))}
        </div>
      )}

      <nav className={`nav${logoUrl ? ' con-logo' : ''}`}>
        {logoUrl && <LogoBarra key={logoUrl} url={logoUrl}/>}
        <div className={`nav-logo${(terapeuta.nombre_profesional?.split(' ')[0]?.length || 0) > 8 ? ' larga' : ''}`}>{isLuna && !logoUrl ? '✦ ' : ''}{terapeuta.nombre_profesional?.split(' ')[0]?.toUpperCase() || 'LUMA'}</div>
        <button className="nav-cta" onClick={() => reservaRef.current?.scrollIntoView({behavior:'smooth'})}>
          Reservar sesión
        </button>
      </nav>

      <section className={`hero${pd && t.estilo === 'aura' ? '' : ' hero-grano'}`}>
      {pd ? <FondoPortada portada={pd} estilo={t.estilo}/> : <div className="hero-mandala"/>}
        {DESTELLOS_HERO.map((d, i) => (
          <div key={i} className="hero-destello" style={{top:d.top,left:d.left,fontSize:d.size,animationDelay:d.delay}}>{d.simbolo}</div>
        ))}
        <div className="carta-wrap">
          <div className="marco">
          <div className="carta">
            {fotoUrl ? (
              <img src={fotoUrl} alt={terapeuta.nombre_profesional} className="carta-foto"
                onError={e => { (e.target as HTMLImageElement).style.display='none' }}/>
            ) : (
              <div className="carta-inicial">{(terapeuta.nombre_profesional || '').trim().charAt(0).toUpperCase() || t.deco}</div>
            )}
            <div className="carta-overlay"/>
          </div>
          {/* marco dorado del diseño (public/landing/tarotista.png), pintado con el color de la plantilla */}
          <div className="marco-linea" aria-hidden="true"/>
          </div>
          {etiquetaFoto && <div className="carta-etiqueta">{t.deco} {etiquetaFoto}</div>}
        </div>
        <div className="hero-text">
          {(terapeuta.especialidad || '').trim() && <div className="hero-esp">{terapeuta.especialidad}</div>}
          <h1 className="hero-nombre">{terapeuta.nombre_profesional}</h1>
          {(terapeuta.mensaje_bienvenida || '').trim() && <p className="hero-bio">{terapeuta.mensaje_bienvenida}</p>}
          <div className="hero-ctas">
          <button className="hero-cta-fancy" onClick={() => { setTabActiva('servicios'); reservaRef.current?.scrollIntoView({behavior:'smooth'}) }}>
              <div className="hero-cta-dots"/>
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" className="hero-cta-sparkle">
                <path className="path" strokeLinejoin="round" strokeLinecap="round" stroke="currentColor" fill="currentColor" d="M14.187 8.096L15 5.25L15.813 8.096C16.0231 8.83114 16.4171 9.50062 16.9577 10.0413C17.4984 10.5819 18.1679 10.9759 18.903 11.186L21.75 12L18.904 12.813C18.1689 13.0231 17.4994 13.4171 16.9587 13.9577C16.4181 14.4984 16.0241 15.1679 15.814 15.903L15 18.75L14.187 15.904C13.9769 15.1689 13.5829 14.4994 13.0423 13.9587C12.5016 13.4181 11.8321 13.0241 11.097 12.814L8.25 12L11.096 11.187C11.8311 10.9769 12.5006 10.5829 13.0413 10.0423C13.5819 9.50162 13.9759 8.83214 14.186 8.097L14.187 8.096Z"></path>
                <path className="path" strokeLinejoin="round" strokeLinecap="round" stroke="currentColor" fill="currentColor" d="M6 14.25L5.741 15.285C5.59267 15.8785 5.28579 16.4206 4.85319 16.8532C4.42059 17.2858 3.87853 17.5927 3.285 17.741L2.25 18L3.285 18.259C3.87853 18.4073 4.42059 18.7142 4.85319 19.1468C5.28579 19.5794 5.59267 20.1215 5.741 20.715L6 21.75L6.259 20.715C6.40725 20.1216 6.71398 19.5796 7.14639 19.147C7.5788 18.7144 8.12065 18.4075 8.714 18.259L9.75 18L8.714 17.741C8.12065 17.5925 7.5788 17.2856 7.14639 16.853C6.71398 16.4204 6.40725 15.8784 6.259 15.285L6 14.25Z"></path>
                <path className="path" strokeLinejoin="round" strokeLinecap="round" stroke="currentColor" fill="currentColor" d="M6.5 4L6.303 4.5915C6.24777 4.75718 6.15472 4.90774 6.03123 5.03123C5.90774 5.15472 5.75718 5.24777 5.5915 5.303L5 5.5L5.5915 5.697C5.75718 5.75223 5.90774 5.84528 6.03123 5.96877C6.15472 6.09226 6.24282 6.15472 6.24777 6.4085L6.5 7L6.697 6.4085C6.75223 6.24282 6.84528 6.09226 6.96877 5.96877C7.09226 5.84528 7.24282 5.75223 7.4085 5.697L8 5.5L7.4085 5.303C7.24282 5.24777 7.09226 5.15472 6.96877 5.03123C6.84528 4.90774 6.75223 4.75718 6.697 4.5915L6.5 4Z"></path>
              </svg>
              <span className="hero-cta-texto">{t.deco} Reservar sesión</span>
            </button>
            {cursos.length > 0 && (
              <button className="hero-cta-secundario" onClick={() => { setTabActiva('cursos'); reservaRef.current?.scrollIntoView({behavior:'smooth'}) }}>
                Ver cursos
              </button>
            )}
          </div>
          <div className="hero-trust"><Shield size={11}/> Sesiones online · Espacio seguro y confidencial</div>
        </div>
        <div className="hero-scroll"><ChevronDown size={20}/></div>
      </section>

      {/* las secciones, en el orden que eligió en Ajustes. Solo cuentan las visibles, así los fondos siempre alternan */}
      {ordenValido(terapeuta.orden_secciones).filter(id => bloques[id]).map((id, n) => (
        <div key={id} className={n % 2 === 0 ? 'franja franja-b' : 'franja'}>
          {bloques[id]}
        </div>
      ))}

      <section className="section">
        <div className="cta-final">
          <div className="section-label">¿Lista para tu próximo paso?</div>
          <h2 style={{fontFamily:'var(--font-title)',fontSize:'clamp(28px,5vw,40px)',fontWeight:300,color:'var(--cream)',marginBottom:'8px'}}>
            Tu proceso merece<br/>un espacio cuidado {t.deco}
          </h2>
          <p style={{fontSize:'15px',color:'var(--text-dim)',marginBottom:'28px',fontFamily:'var(--font-subtitle)'}}>
            Estoy aquí para acompañarte
          </p>
          <button className="hero-cta" onClick={() => reservaRef.current?.scrollIntoView({behavior:'smooth'})}>
            {t.deco} Reservar mi sesión
          </button>
        </div>
      </section>

      {terapeuta.whatsapp && (
        <a href={`https://wa.me/${terapeuta.whatsapp.replace(/\D/g,'').replace(/^0+/,'')}`}
          target="_blank" rel="noopener noreferrer"
          style={{position:'fixed',bottom:'24px',right:'24px',zIndex:200,display:'flex',alignItems:'center',gap:'10px',padding:'12px 20px',background:'#25D366',color:'white',borderRadius:'50px',fontFamily:'var(--font-body)',fontSize:'13px',fontWeight:600,textDecoration:'none',boxShadow:'0 6px 24px rgba(37,211,102,0.4)'}}>
          💬 ¿Dudas? Escribime
        </a>
      )}

      {/* MODAL del servicio: crece desde la tarjeta (components/publica/ModalServicio.tsx). El flujo de reserva queda igual. */}
      {servicioModal && (() => {
        const sm = servicioModal
        const col = colorServicio(sm.color, t.accent), lt = lineaTipo(sm)
        const fondoHex = hexValido(t.bg)
        return (
        <ModalServicio key={sm.id} origen={() => origenDestacado.current ?? tarjetasServ.current[sm.id] ?? null} tituloId="serv-modal-titulo"
          velo={fondoHex ? alfa(fondoHex, 0.96) : 'rgba(0,0,0,.85)'} veloBlur={fondoHex ? alfa(fondoHex, 0.88) : 'rgba(0,0,0,.7)'}
          fondo={t.cardBg} borde={t.border} texto={t.cream} onCerrado={cerrarModal}
          pie={({ cerrarYa }) => (<>
            {Number(sm.precio_usd) > 0 && (
              <div className="sm-monedas" role="group" aria-label="Moneda">
                <button type="button" aria-pressed={monedaSel==='ars'} onClick={() => setMonedaSel('ars')}>{terapeuta?.moneda || 'ARS'}</button>
                <button type="button" aria-pressed={monedaSel==='usd'} onClick={() => setMonedaSel('usd')}>USD</button>
              </div>
            )}
            <div className="sm-fila">
              <div className="sm-precio">
                {monedaSel === 'usd' && Number(sm.precio_usd) > 0
                  ? `USD ${precioAR(sm.precio_usd)}`
                  : `${SIMBOLOS_MONEDA[terapeuta.moneda || 'ARS'] || '$'} ${precioAR(sm.precio_base)}`}
              </div>
              {monedaSel === 'usd' && Number(sm.precio_usd) > 0 && !hayUSD ? (
                <a className="sm-btn"
                  href={`https://wa.me/${terapeuta.whatsapp?.replace(/\D/g,'').replace(/^0+/,'')}?text=${encodeURIComponent(`Hola! Quiero abonar ${sm.nombre} en dólares (USD ${sm.precio_usd}).`)}`}
                  target="_blank" rel="noopener noreferrer">
                  Seguir por WhatsApp <ArrowRight size={16} strokeWidth={1.8}/>
                </a>
              ) : (
                <button type="button" className="sm-btn" onClick={() => {
                  setEnUSD(monedaSel === 'usd' && Number(sm.precio_usd) > 0 && hayUSD)
                  setServicioSel(sm)
                  setFechaSel('')
                  setHoraSel('')
                  setMetodoPago(null)
                  setMpInitPoint(null)
                  setMpError('')
                  setErrorMsg('')
                  setEnviado(false)
                  setEnviando(false)
                  setEnviandoTransferencia(false)
                  setForm({ nombre: '', whatsapp: '', mensaje: '' })
                  setPaso(0)
                  // cierre inmediato: el scroll de la página ya está destrabado cuando se baja al calendario o al formulario
                  cerrarYa(() => {
                    if (sm.tipo_servicio === 'entrega') {
                      // entrega: no necesita fecha/hora del calendario
                      setFechaSel(new Date().toISOString().split('T')[0])
                      setHoraSel('12:00')
                      setPaso(3)
                      setTimeout(() => formularioRef.current?.scrollIntoView({behavior:'smooth',block:'nearest'}), 60)
                    } else {
                      // sesión en vivo: ir al calendario (con la agenda recién pedida al servidor)
                      refrescarAgenda()
                      setPaso(2)
                      setTimeout(() => horariosRef.current?.scrollIntoView({behavior:'smooth',block:'nearest'}), 60)
                    }
                  })
                }}>
                  Reservar <ArrowRight size={16} strokeWidth={1.8}/>
                </button>
              )}
            </div>
          </>)}>
          {() => (
            <div className="sm" style={{ '--sc': col, '--sc-txt': colorLegible(col, t.cardBg, t.cream), '--sc-brillo': alfa(col, 0.2) } as React.CSSProperties}>
              <span className="sm-brillo" aria-hidden="true"/>
              <div className="serv-tipo"><i className="serv-punto" aria-hidden="true"/><span>{lt.tipo}{lt.tiempo && <> · <span className="serv-tiempo">{lt.tiempo}</span></>}</span></div>
              <h2 id="serv-modal-titulo" className="sm-nombre">{sm.nombre}</h2>
              {sm.descripcion && <p className="sm-desc">{sm.descripcion}</p>}
              {lt.tiempo && <div className="sm-pill"><i className="serv-punto" aria-hidden="true"/>{lt.tipo} · {lt.tiempo}</div>}
            </div>
          )}
        </ModalServicio>
        )
      })()}

<footer className="footer">
        © {new Date().getFullYear()} {terapeuta.nombre_profesional}
        <div style={{marginTop:'8px',fontSize:'10px',opacity:0.5}}>
          Creado con{' '}
          <a href="https://lumaapp.lat" target="_blank" rel="noopener noreferrer"
            style={{color:'var(--primary)',textDecoration:'none',fontWeight:600}}>
            Luma
          </a>
          {' '}· La plataforma para terapeutas holísticas
        </div>
      </footer>
    </div>
  )
}