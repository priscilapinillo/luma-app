'use client'

import { useEffect, useState, useRef } from 'react'
import { toast } from '@/components/ToastProvider'
import { createClient } from '@/lib/supabase'
import { temaPagina } from '@/lib/plantillas'
import { useParams, useRouter } from 'next/navigation'
import { Check, Shield } from 'lucide-react'
import { tieneAccesoCurso } from '@/lib/acceso'
import { revisarCelular } from '@/lib/telefono'

type Terapeuta = {
  user_id: string; nombre_profesional: string; template?: string; template_modo?: string | null
  whatsapp?: string; mp_activo?: boolean; acepta_transferencia?: boolean
  alias_pago?: string; cbu?: string; titular_cuenta?: string; banco?: string
  instrucciones_pago?: string
  usd_link?: string | null; usd_cuenta?: string | null; usd_usdt?: string | null; usd_usdt_red?: string | null
}

type Curso = {
  id: string; titulo: string; slug: string; imagen_url: string
  precio: number; modalidad: string; user_id: string
  cobro_automatico?: boolean
  precio_usd?: number | null
  tipo?: string
  bonusCant?: number
}
type CuponVista = { codigo: string; porcentaje: number; precioFinal: number; precioFinalUsd: number; meses: string | null }

type EstadoSuscripcion = { suscripcion_estado: string | null; acceso: boolean; fecha_vencimiento: string | null; proximo_cobro: string | null; link: string | null }

// ── MEMBRESÍAS: este mismo checkout cobra las membresías (/p/<slug>/membresia/<m>/checkout) ──
// QUÉ HACE: con la dirección de una membresía, en vez de un curso carga la membresía (/api/membresias/checkout) y la muestra
// como un curso mensual: mismos métodos (Mercado Pago automático, transferencia, dólares, WhatsApp), mismos textos y pantallas.
// Suma un selector Mensual / Anual. El cobro y el acceso los decide el servidor (/api/membresias/unirme y /estado).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 doble toque o 100 toques → los botones se bloquean mientras procesa y el servidor reclama la creación una sola vez.
//  2 no cargó / se cae la red → "Cargando…" y, si falla, mensaje con "Reintentar" (no "no existe").
//  3 membresía despublicada o link viejo → "Membresía no encontrada".  4 sin plan anual → no aparece el selector.
//  5 cambia de plan con un link de Mercado Pago sin terminar → el servidor da de baja el viejo antes de armar el nuevo.
//  6 recarga o vuelve atrás después de avisar que transfirió → ve "¡Ya casi!" otra vez (lo dice la base), no paga dos veces.
//  7 ya es miembra → "Ya sos parte" (y puede activar la renovación automática sin pagar hoy: sus días van gratis).
//  8 dos pestañas → la base tiene una fila por persona y membresía: nunca dos suscripciones cobrando.
//  9 oferta que vence mientras mira → el precio lo vuelve a calcular el servidor al cobrar.
// 10 moneda que Mercado Pago no cobra en automático → no se ofrece Mercado Pago, sí transferencia y dólares.
// 11 sesión vencida → el servidor responde 401 y se ve el mensaje para volver a entrar.  12 nombre larguísimo → se corta con "…".
// 13 la cuenta es de terapeuta o es su propia membresía → el servidor lo explica y no cobra.
type PlanM = { precio: number; normal: number; usd: number }
type Memb = { id: string; nombre: string; user_id: string; slug: string; imagen: string; planes: { mensual: PlanM; anual: PlanM | null }; mpAutomatico: boolean; mpListo?: boolean }
// la membresía vista como un curso mensual (así sirven todas las pantallas y textos que ya existen)
const cursoDeMembresia = (m: Memb, plan: 'mensual' | 'anual'): Curso => {
  const p = (plan === 'anual' && m.planes.anual) || m.planes.mensual
  return { id: m.id, titulo: m.nombre, slug: m.slug, imagen_url: m.imagen, precio: p.precio, modalidad: 'suscripcion', user_id: m.user_id, cobro_automatico: true, precio_usd: p.usd || null, tipo: 'membresia', bonusCant: 0 }
}
const fechaCorta = (f: string | null) => f ? new Date(f).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }) : ''

// plantillas: lib/plantillas.ts

export default function CheckoutCursoPage() {
  const params = useParams()
  const router = useRouter()
  const slug = params.slug as string
  const slugCurso = params.slugCurso as string
  // si la dirección es de una membresía, este checkout cobra la membresía
  const slugMembresia = (params.membresia as string) || ''
  const esMembresia = !!slugMembresia

  const [terapeuta, setTerapeuta] = useState<Terapeuta | null>(null)
  const [curso, setCurso] = useState<Curso | null>(null)
  const [loading, setLoading] = useState(true)

  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [celular, setCelular] = useState('')
  // 'mp_unico': Mercado Pago pago único (acepta dinero en cuenta) cuando la opción principal es el cobro automático (solo tarjeta)
  const [metodoPago, setMetodoPago] = useState<'mp' | 'mp_unico' | 'transferencia' | 'usd' | null>(null)
  // Mercado Pago listo (prendido Y con token conectado), según el servidor. null = no se sabe: se usa el interruptor
  const [mpListo, setMpListo] = useState<boolean | null>(null)

  const [enviandoTransferencia, setEnviandoTransferencia] = useState(false)
  const [preparandoMP, setPreparandoMP] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [mailRecuperoEnviado, setMailRecuperoEnviado] = useState(false)
  const [sesionAlumna, setSesionAlumna] = useState<{ userId: string; personaId: string; email: string; nombre: string } | null>(null)
  const [yaTieneAcceso, setYaTieneAcceso] = useState(false)
  const [accesoTerminado, setAccesoTerminado] = useState(false) // la terapeuta le quitó el acceso
  // curso "solo para la membresía": no se vende suelto. Se muestra un cartel; quien ya lo tenía (renovar o completar el pago)
  // puede seguir igual. El servidor (api/cursos/inscribir) frena de todas formas a quien no lo tenía.
  const [soloMiembras, setSoloMiembras] = useState(false)
  const [seguirIgual, setSeguirIgual] = useState(false)
  const [avisoPago, setAvisoPago] = useState('')
  // suscripción automática
  const [inscripcion, setInscripcion] = useState<{ id: string; suscripcion_estado: string | null } | null>(null)
  const [suscripcionInfo, setSuscripcionInfo] = useState<EstadoSuscripcion | null>(null)
  const [consultando, setConsultando] = useState(false)
  const [volvioDeMP, setVolvioDeMP] = useState(false)
  const [volvioSinSesion, setVolvioSinSesion] = useState(false)
  // cupón (lo revisa y lo calcula el servidor; acá solo se muestra)
  const [cuponTexto, setCuponTexto] = useState('')
  const [cupon, setCupon] = useState<CuponVista | null>(null)
  const [cuponError, setCuponError] = useState('')
  const [validandoCupon, setValidandoCupon] = useState(false)
  const [ventasAbiertas, setVentasAbiertas] = useState(true)
  // membresía: los datos y el plan elegido (mensual o anual)
  const [memb, setMemb] = useState<Memb | null>(null)
  const [plan, setPlan] = useState<'mensual' | 'anual'>('mensual')
  const [errorCarga, setErrorCarga] = useState(false)

  // ¿viene de Mercado Pago después de suscribirse? Mercado Pago a veces le agrega cosas
  // al link de vuelta, así que se reconoce de dos formas
  function volvioDeSuscripcion() {
    if (typeof window === 'undefined') return false
    const q = window.location.search
    return q.includes('suscripcion=volver') || q.includes('preapproval_id=')
  }

  useEffect(() => { cargarDatos() }, [])

  async function cargarDatos() {
    try {
      const supabase = createClient()
      const { data: perfil } = await supabase
        .from('therapist_profiles').select('*')
        .eq('slug', slug).maybeSingle()
      if (!perfil) { setLoading(false); return }
      setTerapeuta(perfil)
      if (esMembresia) { await cargarMembresia(); return }

      const { data: cursoData } = await supabase
        .from('courses').select('id,titulo,slug,imagen_url,precio,modalidad,user_id,cobro_automatico')
        .eq('slug', slugCurso).eq('user_id', perfil.user_id).eq('estado', 'publicado')
        .maybeSingle()
      if (!cursoData) { setLoading(false); return }
      setCurso(cursoData)
      try { const { data: v, error: ev } = await supabase.from('courses').select('visibilidad').eq('id', cursoData.id).maybeSingle(); if (!ev && (v as any)?.visibilidad === 'membresia') { setSoloMiembras(true); const q = new URLSearchParams(window.location.search); if (q.get('status') || q.get('enrollment_id') || q.get('collection_status')) setSeguirIgual(true) /* vuelve de pagar: se muestra la confirmación */ } } catch {}
      // precio en dólares aparte: si la base todavía no tiene la columna, la compra sigue igual que siempre
      try {
        const { data: usd, error: errUsd } = await supabase.from('courses').select('precio_usd').eq('id', cursoData.id).maybeSingle()
        if (!errUsd && usd && Number((usd as any).precio_usd) > 0) setCurso(prev => prev ? { ...prev, precio_usd: Number((usd as any).precio_usd) } : prev)
      } catch {}
      // tipo (curso o descargable) y cuántos bonus trae (aparte: si la base no tiene las columnas, sigue igual)
      try {
        const { data: extra, error: errExtra } = await supabase.from('courses').select('tipo, bonus').eq('id', cursoData.id).maybeSingle()
        let bonusCant = !errExtra && Array.isArray((extra as any)?.bonus) ? (extra as any).bonus.filter((b: any) => b?.nombre).length : 0
        if (!errExtra && (extra as any)?.tipo === 'descargable') {
          const { count } = await supabase.from('descargable_archivos').select('id', { count: 'exact', head: true }).eq('course_id', cursoData.id).eq('es_bonus', true)
          bonusCant += count || 0
        }
        if (!errExtra) setCurso(prev => prev ? { ...prev, tipo: (extra as any)?.tipo || 'curso', bonusCant } : prev)
      } catch {}
      // ¿puede vender? (si la terapeuta bajó a Básico, está en pausa). El servidor lo revisa igual al inscribir.
      try {
        const r = await fetch(`/api/pagina-disponible?slug=${encodeURIComponent(slug)}`, { cache: 'no-store' })
        if (r.ok) { const j = await r.json(); if (j?.ventas === false || j?.disponible === false) setVentasAbiertas(false); if (typeof j?.mp === 'boolean') setMpListo(j.mp) }
      } catch {}
      // ?cupon=CODIGO (link de la terapeuta): se aplica solo
      try {
        const c = new URLSearchParams(window.location.search).get('cupon')
        const cod = (c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20)
        if (cod && Number(cursoData.precio) > 0) { setCuponTexto(cod); revisarCupon(cod, cursoData.id) }
      } catch {}

      // si ya entró como alumna, no le pedimos los datos de nuevo
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data: sub } = await supabase
          .from('subscriptions').select('user_id').eq('user_id', user.id).maybeSingle()
        if (!sub) {
          const { data: persona } = await supabase
            .from('persons').select('id, nombre, apellido').eq('auth_user_id', user.id).maybeSingle()
          if (persona) {
            setSesionAlumna({
              userId: user.id,
              personaId: persona.id,
              email: user.email || '',
              nombre: `${persona.nombre || ''} ${persona.apellido || ''}`.trim(),
            })
            const { data: previa } = await supabase
              .from('enrollments').select('id, estado, modalidad, fecha_vencimiento, suscripcion_estado')
              .eq('course_id', cursoData.id).eq('person_id', persona.id).maybeSingle()
            if (previa) setInscripcion({ id: previa.id, suscripcion_estado: previa.suscripcion_estado || null })
            if (previa && previa.estado === 'baja') setAccesoTerminado(true)
            if (previa && tieneAccesoCurso({ estado: previa.estado, modalidad: previa.modalidad, fecha_vencimiento: previa.fecha_vencimiento })) {
              setYaTieneAcceso(true)
            }
            // volvió de Mercado Pago después de suscribirse: le preguntamos a Mercado Pago cómo quedó
            if (previa && volvioDeSuscripcion()) {
              window.history.replaceState(null, '', window.location.pathname)
              setVolvioDeMP(true)
              setConsultando(true)
              let info = await consultarSuscripcion(previa.id)
              // recién pagó: Mercado Pago puede tardar unos segundos en mostrar la suscripción
              for (let i = 0; i < 6 && (!info || info.suscripcion_estado === 'pendiente' || info.suscripcion_estado === 'creando'); i++) {
                await new Promise(ok => setTimeout(ok, 4000))
                info = await consultarSuscripcion(previa.id)
              }
              setConsultando(false)
              return
            }
          }
        }
      }

      const p = new URLSearchParams(window.location.search)
      if (volvioDeSuscripcion()) {
        // volvió de Mercado Pago pero no hay sesión en este navegador
        window.history.replaceState(null, '', window.location.pathname)
        setVolvioSinSesion(true)
        return
      }
      const enrollmentId = p.get('enrollment_id')
      const paymentId = p.get('payment_id') || p.get('collection_id')
      if (p.get('status') === 'approved' && enrollmentId && paymentId) {
        // si la base o Mercado Pago no respondieron (503 o sin conexión) se reintenta 2 veces antes de avisar
        let r: { ok?: boolean } = { ok: false }
        for (let i = 0; i < 3; i++) {
          try {
            const res = await fetch('/api/mp/confirmar-pago-curso', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ enrollmentId, paymentId }),
            })
            r = await res.json().catch(() => ({ ok: false }))
            if (r.ok || res.status < 500) break
          } catch {}
          await new Promise(ok => setTimeout(ok, 2500))
        }
        window.history.replaceState(null, '', window.location.pathname)
        if (r.ok) setEnviado(true)
        else setErrorMsg('No pudimos confirmar tu pago todavía. Si ya pagaste, quedate tranquila: se habilita solo dentro de la próxima hora y te llega un mail. Si no, escribile a la terapeuta con el comprobante.')
      } else if (p.get('status') && p.get('status') !== 'approved') {
        window.history.replaceState(null, '', window.location.pathname)
        setAvisoPago(p.get('status') === 'pending' || p.get('status') === 'in_process'
          ? 'Tu pago quedó en proceso. Si pagaste en efectivo o con otro medio que tarda, mandale el comprobante a la terapeuta para que te habilite el acceso.'
          : 'El pago no se completó y no se te cobró nada. Podés intentarlo de nuevo cuando quieras.')
      }
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  // MEMBRESÍA: carga, sesión y vuelta de Mercado Pago (mismo orden que los cursos)
  async function cargarMembresia() {
    try {
      setErrorCarga(false)
      const r = await fetch(`/api/membresias/checkout?slug=${encodeURIComponent(slug)}&m=${encodeURIComponent(slugMembresia)}`, { cache: 'no-store' })
      if (r.status === 404) return // → "Membresía no encontrada"
      if (!r.ok) { setErrorCarga(true); return }
      const d: Memb = await r.json()
      const p0 = new URLSearchParams(window.location.search).get('plan') === 'anual' && d.planes.anual ? 'anual' : 'mensual'
      setMemb(d); setPlan(p0); setCurso(cursoDeMembresia(d, p0))
      try {
        const rv = await fetch(`/api/pagina-disponible?slug=${encodeURIComponent(slug)}`, { cache: 'no-store' })
        if (rv.ok) { const j = await rv.json(); if (j?.ventas === false || j?.disponible === false) setVentasAbiertas(false); if (typeof j?.mp === 'boolean') setMpListo(j.mp) }
      } catch {}
      // volvió del pago único de Mercado Pago (?pago=membresia&sus=…&payment_id=…): no necesita sesión, el servidor
      // le pregunta a Mercado Pago por ESE pago. Pendiente (efectivo) o rechazado: se explica; la revisión de cada hora lo vuelve a mirar.
      const pu = new URLSearchParams(window.location.search)
      if (pu.get('pago') === 'membresia') {
        const sus = pu.get('sus') || '', pagoId = pu.get('payment_id') || pu.get('collection_id') || '', st = pu.get('status') || pu.get('collection_status') || ''
        window.history.replaceState(null, '', window.location.pathname)
        setMetodoPago('mp_unico')
        if (sus && pagoId && pagoId !== 'null') {
          setConsultando(true)
          const rc = await fetch('/api/membresias/confirmar-pago-unico', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sus, paymentId: pagoId }) }).catch(() => null)
          const jc = rc ? await rc.json().catch(() => null) : null
          setConsultando(false)
          if (jc?.acceso) { setEnviado(true); return }
          if (jc?.motivo === 'pending' || jc?.motivo === 'in_process' || st === 'pending' || st === 'in_process') setAvisoPago('Tu pago quedó en proceso. Cuando Mercado Pago lo acredite (si pagaste en efectivo puede tardar), se habilita solo y lo ves en Mi cuenta.')
          else if (jc && !jc.ok) setAvisoPago('El pago no se completó y no se te cobró nada. Podés intentarlo de nuevo cuando quieras.')
          else setErrorMsg('No pudimos confirmar tu pago todavía. Si ya pagaste, en unos minutos se habilita solo. Si no, escribile a la terapeuta con el comprobante.')
        } else setAvisoPago(st === 'pending' || st === 'in_process' ? 'Tu pago quedó en proceso. Cuando se acredite, se habilita solo.' : 'El pago no se completó y no se te cobró nada. Podés intentarlo de nuevo cuando quieras.')
      }
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data: sub } = await supabase.from('subscriptions').select('user_id').eq('user_id', user.id).maybeSingle()
        const { data: persona } = sub ? { data: null } : await supabase.from('persons').select('id, nombre, apellido').eq('auth_user_id', user.id).maybeSingle()
        if (persona) {
          setSesionAlumna({ userId: user.id, personaId: persona.id, email: user.email || '', nombre: `${persona.nombre || ''} ${persona.apellido || ''}`.trim() })
          setInscripcion({ id: d.id, suscripcion_estado: null })
          if (volvioDeSuscripcion()) {
            window.history.replaceState(null, '', window.location.pathname)
            setVolvioDeMP(true); setConsultando(true)
            let info = await consultarSuscripcion(d.id)
            for (let i = 0; i < 6 && (!info || info.suscripcion_estado === 'pendiente' || info.suscripcion_estado === 'creando'); i++) {
              await new Promise(ok => setTimeout(ok, 4000))
              info = await consultarSuscripcion(d.id)
            }
            setConsultando(false)
            return
          }
          // cómo está hoy (sin mostrar pantallas de Mercado Pago: eso es solo al volver de pagar)
          const { data: { session } } = await supabase.auth.getSession()
          const re = await fetch('/api/membresias/estado', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ membresiaId: d.id, accessToken: session?.access_token }) })
          const e = re.ok ? await re.json().catch(() => null) : null
          if (e?.estado !== undefined) {
            setInscripcion({ id: d.id, suscripcion_estado: e.estado || null })
            if (e.plan === 'anual' && d.planes.anual) { setPlan('anual'); setCurso(cursoDeMembresia(d, 'anual')) }
            if (e.acceso) setYaTieneAcceso(true)
            else if (e.estado === 'por_confirmar') { // ya avisó que pagó: se le muestra eso, no el formulario (así no paga dos veces)
              setMetodoPago(e.metodo === 'usd' ? 'usd' : e.metodo === 'transferencia' ? 'transferencia' : null)
              setEnviado(true)
            }
          }
          return
        }
      }
      if (volvioDeSuscripcion()) { window.history.replaceState(null, '', window.location.pathname); setVolvioSinSesion(true) }
    } catch (e) { console.error(e); setErrorCarga(true) }
  }
  function elegirPlan(p: 'mensual' | 'anual') {
    if (!memb || (p === 'anual' && !memb.planes.anual)) return
    setPlan(p); setCurso(cursoDeMembresia(memb, p)); setErrorMsg('')
  }

  const t = temaPagina(terapeuta?.template, terapeuta?.template_modo)
  // piel de Luma Emprende: solo cambia el aspecto, nunca la lógica de pago
  const esEmprende = t.id === 'emprende'
  // membresía: Mercado Pago solo si cobra en automático en la moneda de la página (si no, transferencia o dólares)
  // Mercado Pago solo si está prendido Y con el token conectado (si no, el pago fallaría: no se ofrece)
  const mpConectado = !!terapeuta?.mp_activo && mpListo !== false && (!esMembresia || memb?.mpListo !== false)
  const tieneMP = mpConectado && (!esMembresia || !!memb?.mpAutomatico)
  const tieneTransferencia = !!(terapeuta?.acepta_transferencia && terapeuta?.alias_pago)
  // en dólares: el curso tiene precio en USD y la terapeuta configuró alguna forma de cobrar en dólares
  const tieneUSD = Number(curso?.precio_usd) > 0 && !!(terapeuta?.usd_link || terapeuta?.usd_cuenta || terapeuta?.usd_usdt)
  // pago único con Mercado Pago (dinero en cuenta, débito o tarjeta, sin renovación automática): en la membresía siempre
  // que haya Mercado Pago; en un curso mensual, cuando la opción principal es el cobro automático (que solo acepta tarjeta)
  const tieneMPUnico = tieneMP && (esMembresia || (curso?.modalidad === 'suscripcion' && !!curso?.cobro_automatico && !(curso?.precio != null && Number(curso.precio) === 0)))
  const sinMetodoPago = !tieneMP && !tieneTransferencia && !tieneUSD
  const esGratis = curso != null && curso.precio != null && Number(curso.precio) === 0
  const formularioListo = !!sesionAlumna || !!(nombre.trim() && email.trim() && password.trim().length >= 6)
  const nombreAlumna = sesionAlumna?.nombre || nombre
  // curso mensual con cobro automático: Mercado Pago cobra solo cada mes
  const usaSuscripcion = curso?.modalidad === 'suscripcion' && !!curso?.cobro_automatico && tieneMP && !esGratis
  const esDescargable = curso?.tipo === 'descargable'
  const precioFinal = cupon ? cupon.precioFinal : Number(curso?.precio || 0)
  const precioFinalUsd = cupon && cupon.precioFinalUsd ? cupon.precioFinalUsd : Number(curso?.precio_usd || 0)
  const periodo = esMembresia && plan === 'anual' ? 'año' : 'mes'
  const planM = memb ? (plan === 'anual' && memb.planes.anual) || memb.planes.mensual : null
  const textoMensual = cupon && cupon.meses === 'primero' && curso?.modalidad === 'suscripcion'
    ? `El primer mes $${precioFinal.toLocaleString('es-AR')}, después $${Number(curso?.precio).toLocaleString('es-AR')} por mes`
    : `Se cobra $${precioFinal.toLocaleString('es-AR')} por ${periodo}`

  async function autenticarAlumna(): Promise<string | null> {
    const cel = revisarCelular(celular)
    if (celular.trim() && !cel.ok) { setErrorMsg(cel.mensaje); return null }
    if (sesionAlumna) return sesionAlumna.userId
    const supabase = createClient()
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(), password,
      options: { data: { full_name: nombre } },
    })
    if (!signUpError && signUpData.user) return signUpData.user.id

    if (signUpError && signUpError.message.toLowerCase().includes('already')) {
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(), password,
      })
      if (signInError) {
        setErrorMsg('Ese email ya tiene una cuenta en Luma y la contraseña no coincide. Si no te acordás, tocá "Olvidé mi contraseña".')
        return null
      }
      const userId = signInData.user?.id
      if (!userId) return null
      // una cuenta de terapeuta no puede comprar como alumna: si no, queda con fila en ambas tablas
      const { data: sub } = await supabase
        .from('subscriptions').select('user_id').eq('user_id', userId).maybeSingle()
      if (sub) {
        setErrorMsg('Este email ya tiene una cuenta de terapeuta en Luma. Para comprar este curso como alumna, usá un email distinto.')
        return null
      }
      return userId
    }

    setErrorMsg(signUpError?.message || 'No se pudo crear la cuenta. Intentá de nuevo.')
    return null
  }

  async function asegurarPersona(userId: string): Promise<string | null> {
    const supabase = createClient()
    const { data: existente } = await supabase
      .from('persons').select('id').eq('auth_user_id', userId).maybeSingle()
    if (existente) return existente.id

    const partes = nombre.trim().split(' ')
    const { data: nueva, error } = await supabase.from('persons').insert({
      email: email.trim(),
      nombre: partes[0],
      apellido: partes.slice(1).join(' ') || '',
      auth_user_id: userId,
      celular: (() => { const c = revisarCelular(celular); return c.ok ? c.numero : null })(),
    }).select('id').single()
    if (error) { console.error('Error creando persona:', error); return null }
    return nueva?.id || null
  }

  // la inscripción se crea en el servidor, siempre como "pendiente de pago" (el navegador no elige el estado)
  // si el servidor explica por qué no se pudo (por ejemplo, inscripciones pausadas), se muestra eso
  const mensajeInscripcion = useRef('')
  async function crearOActualizarInscripcion(_personaId: string, _estado: string, metodo: 'usd' | 'mercadopago' | 'transferencia' | 'whatsapp' = 'mercadopago') {
    const supabase = createClient()
    const { data: { session } } = await supabase.auth.getSession()
    if (esMembresia) {
      // Mercado Pago: la suscripción la arma irASuscripcion. A mano: se avisa que pagó y queda por confirmar
      if (metodo === 'mercadopago') return { id: curso!.id, suscripcion_estado: inscripcion?.suscripcion_estado || null }
      const rm = await fetch('/api/membresias/unirme', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ membresiaId: curso!.id, plan, metodo, accessToken: session?.access_token }),
      })
      const j = await rm.json().catch(() => ({ estado: 'error' }))
      if (j.estado === 'por_confirmar') return { id: curso!.id, suscripcion_estado: 'por_confirmar' }
      mensajeInscripcion.current = j.mensaje || ''
      if (j.estado === 'no_disponible' && j.mensaje === 'No disponible por ahora.') setVentasAbiertas(false)
      return null
    }
    const res = await fetch('/api/cursos/inscribir', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseId: curso!.id, accessToken: session?.access_token, metodo, ...(cupon ? { cupon: cupon.codigo } : {}) }),
    })
    const r = await res.json().catch(() => ({ ok: false }))
    mensajeInscripcion.current = r.ok ? '' : (r.mensaje || '')
    // el cupón no se pudo usar (vencido, agotado, ya usado…): se avisa y se puede seguir sin cupón
    if (r.cuponError) { setCupon(null); setCuponError(r.cuponError); if (r.ok) toast(r.cuponError, 'error') }
    if (r.pausado) setVentasAbiertas(false)
    if (r.accesoQuitado) setAccesoTerminado(true)
    if (!r.ok || !r.inscripcion) { console.error('Error creando inscripción:', r); return null }
    if (r.tieneAcceso) {
      setInscripcion({ id: r.inscripcion.id, suscripcion_estado: r.inscripcion.suscripcion_estado || null })
      setYaTieneAcceso(true)
      return 'tiene_acceso' as const
    }
    return r.inscripcion
  }

  async function handleTransferencia() {
    setErrorMsg('')
    setEnviandoTransferencia(true)
    try {
      const userId = await autenticarAlumna()
      if (!userId) return
      const personaId = await asegurarPersona(userId)
      if (!personaId) { setErrorMsg('Hubo un error al registrar tus datos. Intentá de nuevo.'); return }
      const insc = await crearOActualizarInscripcion(personaId, 'pendiente_pago', 'transferencia')
      if (insc === 'tiene_acceso') return
      if (!insc) { setErrorMsg(mensajeInscripcion.current || 'Hubo un error al confirmar. Intentá de nuevo.'); return }
      setEnviado(true)
    } finally { setEnviandoTransferencia(false) }
  }

  // DÓLARES: pagó por fuera y avisa; queda pendiente hasta que la terapeuta confirma en Alumnas
  async function handleUSD() {
    setErrorMsg('')
    setEnviandoTransferencia(true)
    try {
      const userId = await autenticarAlumna()
      if (!userId) return
      const personaId = await asegurarPersona(userId)
      if (!personaId) { setErrorMsg('Hubo un error al registrar tus datos. Intentá de nuevo.'); return }
      const insc = await crearOActualizarInscripcion(personaId, 'pendiente_pago', 'usd')
      if (insc === 'tiene_acceso') return
      if (!insc) { setErrorMsg(mensajeInscripcion.current || 'Hubo un error al registrar tu inscripción. Intentá de nuevo.'); return }
      setEnviado(true)
    } finally { setEnviandoTransferencia(false) }
  }

  async function handleWhatsappSinPago() {
    setErrorMsg('')
    setEnviandoTransferencia(true)
    try {
      const userId = await autenticarAlumna()
      if (!userId) return
      const personaId = await asegurarPersona(userId)
      if (!personaId) { setErrorMsg('Hubo un error al registrar tus datos. Intentá de nuevo.'); return }
      const insc = await crearOActualizarInscripcion(personaId, 'pendiente_pago', 'whatsapp')
      if (insc === 'tiene_acceso') return
      if (!insc) { setErrorMsg(mensajeInscripcion.current || 'Hubo un error al registrar tu inscripción. Intentá de nuevo.'); return }
      setEnviado(true)
    } finally { setEnviandoTransferencia(false) }
  }

  async function handleGratis() {
    setErrorMsg('')
    setEnviandoTransferencia(true)
    try {
      const userId = await autenticarAlumna()
      if (!userId) return
      const personaId = await asegurarPersona(userId)
      if (!personaId) { setErrorMsg('Hubo un error al registrar tus datos. Intentá de nuevo.'); return }
      const supabase = createClient()
      // si la terapeuta le quitó el acceso, no se vuelve a inscribir sola
      const { data: previaGratis } = await supabase.from('enrollments').select('estado')
        .eq('course_id', curso!.id).eq('person_id', personaId).maybeSingle()
      if (previaGratis?.estado === 'baja') { setAccesoTerminado(true); return }
      const { data: resultado, error } = await supabase.rpc('inscribirme_gratis', { p_course_id: curso!.id })
      if (error && String(error.message || '').includes('ventas_pausadas')) { setVentasAbiertas(false); return }
      if (error || resultado !== 'ok') {
        console.error('Inscripción gratis:', error || resultado)
        setErrorMsg(
          resultado === 'no_es_gratis' ? 'Este curso ya no es gratuito. Recargá la página para ver el precio actual.'
          : resultado === 'es_terapeuta' ? 'Este email ya tiene una cuenta de terapeuta en Luma. Para inscribirte como alumna, usá un email distinto.'
          : 'No pudimos completar tu inscripción. Intentá de nuevo.'
        )
        return
      }
      try {
        const { data: { session: sesionAviso } } = await supabase.auth.getSession()
        await fetch('/api/push/aviso', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tipo: 'curso', courseId: curso!.id, evento: 'gratis', accessToken: sesionAviso?.access_token }),
        })
      } catch (e) { console.error('Error notificación:', e) }
      setEnviado(true)
    } finally { setEnviandoTransferencia(false) }
  }

  async function revisarCupon(codigo?: string, cursoId?: string) {
    const cod = (codigo ?? cuponTexto).trim()
    const id = cursoId || curso?.id
    if (!cod || !id || validandoCupon) return
    setValidandoCupon(true); setCuponError('')
    try {
      const { data: { session } } = await createClient().auth.getSession()
      const res = await fetch('/api/cupones/validar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo: 'curso', id, codigo: cod, accessToken: session?.access_token }) })
      const r = await res.json().catch(() => ({ ok: false, mensaje: 'No pudimos revisar el cupón. Probá de nuevo.' }))
      if (!r.ok) { setCupon(null); setCuponError(r.mensaje || 'Este cupón ya no está disponible.'); return }
      setCupon({ codigo: r.codigo, porcentaje: r.porcentaje, precioFinal: r.precioFinal, precioFinalUsd: r.precioFinalUsd, meses: r.meses })
      setCuponTexto(r.codigo)
    } finally { setValidandoCupon(false) }
  }
  function quitarCupon() { setCupon(null); setCuponTexto(''); setCuponError('') }

  async function recuperarContrasena() {
    if (!email.trim()) { setErrorMsg('Escribí tu email arriba y volvé a tocar "Olvidé mi contraseña".'); return }
    const supabase = createClient()
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/reset-password`,
    })
    if (error) { setErrorMsg('No pudimos enviar el mail. Intentá de nuevo en unos minutos.'); return }
    setErrorMsg('')
    setMailRecuperoEnviado(true)
  }

  async function usarOtraCuenta() {
    const supabase = createClient()
    await supabase.auth.signOut()
    setSesionAlumna(null)
    setYaTieneAcceso(false)
  }

  async function handleMP() {
    setErrorMsg('')
    setPreparandoMP(true)
    try {
      const userId = await autenticarAlumna()
      if (!userId) return
      const personaId = await asegurarPersona(userId)
      if (!personaId) { setErrorMsg('Hubo un error al registrar tus datos. Intentá de nuevo.'); return }
      const insc = await crearOActualizarInscripcion(personaId, 'pendiente_pago', 'mercadopago')
      if (insc === 'tiene_acceso') return
      if (!insc) { setErrorMsg(mensajeInscripcion.current || 'Hubo un error al crear la inscripción. Intentá de nuevo.'); return }

      const origin = window.location.origin
      const res = await fetch('/api/mp/create-preference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          servicioNombre: curso!.titulo,
          precio: curso!.precio,
          monto: curso!.precio,
          therapistId: curso!.user_id,
          externalReference: insc.id,
          successUrl: `${origin}/p/${slug}/cursos/${slugCurso}/checkout?status=approved&enrollment_id=${insc.id}`,
          failureUrl: `${origin}/p/${slug}/cursos/${slugCurso}/checkout?status=failure&enrollment_id=${insc.id}`,
        }),
      })
      const data = await res.json()
      if (data.init_point) window.location.href = data.init_point
      else setErrorMsg('No se pudo conectar con Mercado Pago. Intentá de nuevo.')
    } catch (e) {
      console.error(e)
      setErrorMsg('Error al conectar con Mercado Pago.')
    } finally { setPreparandoMP(false) }
  }

  // MEMBRESÍA con pago único de Mercado Pago (acepta dinero en cuenta).
  // QUÉ HACE: inicia sesión o crea la cuenta (igual que los otros botones), le pide el link al servidor (el precio sale de la base)
  // y lleva a Mercado Pago. Al volver, cargarMembresia confirma el pago con el servidor.
  // CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: doble toque o spam → candado (ref) + botón deshabilitado · sin sesión → la crea ·
  // ya tiene cobro automático → el servidor lo frena con mensaje (no paga dos veces) · se está creando → espera y reintenta ·
  // Mercado Pago caído o sin internet → mensaje, el botón vuelve · la terapeuta no conectó el token → la opción ni aparece ·
  // cierra la pestaña en Mercado Pago → la revisión de cada hora encuentra el pago.
  const candadoUnico = useRef(false)
  async function handleMPUnicoMembresia() {
    if (candadoUnico.current || !memb) return
    candadoUnico.current = true
    setErrorMsg(''); setPreparandoMP(true)
    let seVa = false
    try {
      const userId = await autenticarAlumna()
      if (!userId) return
      const personaId = await asegurarPersona(userId)
      if (!personaId) { setErrorMsg('Hubo un error al registrar tus datos. Intentá de nuevo.'); return }
      const supabase = createClient()
      for (let intento = 0; intento < 4; intento++) {
        const { data: { session } } = await supabase.auth.getSession()
        const res = await fetch('/api/membresias/unirme', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ membresiaId: memb.id, plan, metodo: 'mp_unico', accessToken: session?.access_token }),
        })
        const r = await res.json().catch(() => ({ estado: 'error' }))
        if (r.link) { seVa = true; window.location.href = r.link; return }
        if (r.estado === 'en_proceso') { await new Promise(ok => setTimeout(ok, 2500)); continue }
        setErrorMsg(r.mensaje || 'No se pudo conectar con Mercado Pago. Intentá de nuevo.')
        return
      }
      setErrorMsg('Mercado Pago está tardando. Esperá un momento y volvé a tocar el botón.')
    } catch (e) {
      console.error(e)
      setErrorMsg('No se pudo conectar con Mercado Pago. Revisá tu conexión e intentá de nuevo.')
    } finally { if (!seVa) { setPreparandoMP(false); candadoUnico.current = false } }
  }

  // ── suscripción automática ────────────────────────────────────────────────
  async function consultarSuscripcion(enrollmentId: string): Promise<EstadoSuscripcion | null> {
    try {
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch(esMembresia ? '/api/membresias/estado' : '/api/cursos/suscripcion/estado', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(esMembresia ? { membresiaId: enrollmentId, accessToken: session?.access_token } : { enrollmentId, accessToken: session?.access_token }),
      })
      if (!res.ok) return null
      const j = await res.json()
      // la membresía responde con sus nombres: se traducen a los de los cursos
      const info: EstadoSuscripcion = esMembresia
        ? { suscripcion_estado: j.estado ?? null, acceso: !!j.acceso, fecha_vencimiento: j.acceso_hasta ?? null, proximo_cobro: j.proximo_cobro ?? null, link: j.link ?? null }
        : j
      setSuscripcionInfo(info)
      setInscripcion(prev => prev ? { ...prev, suscripcion_estado: info.suscripcion_estado } : prev)
      if (info.acceso) { setYaTieneAcceso(false); setEnviado(true) }
      return info
    } catch (e) { console.error(e); return null }
  }

  // pide la suscripción al servidor (crea una nueva o devuelve la que ya existe) y lleva a Mercado Pago
  async function irASuscripcion(enrollmentId: string): Promise<boolean> {
    const supabase = createClient()
    for (let intento = 0; intento < 4; intento++) {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch(esMembresia ? '/api/membresias/unirme' : '/api/cursos/suscripcion/crear', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(esMembresia ? { membresiaId: enrollmentId, plan, accessToken: session?.access_token } : { enrollmentId, accessToken: session?.access_token }),
      })
      const r = await res.json().catch(() => ({ estado: 'error' }))
      if (r.link) { window.location.href = r.link; return true }
      if (r.estado === 'en_proceso') { await new Promise(ok => setTimeout(ok, 2500)); continue }
      if (r.estado === 'activa' || r.estado === 'esperando_cobro') { await consultarSuscripcion(enrollmentId); return false }
      if (r.estado === 'con_problemas') {
        setErrorMsg(`Ya tenés una suscripción a ${esMembresia ? 'esta membresía' : 'este curso'} con una cuota sin cobrar. Actualizá tu tarjeta en Mercado Pago (Tu perfil → Suscripciones).`)
        return false
      }
      setErrorMsg(r.mensaje || 'No se pudo conectar con Mercado Pago. Intentá de nuevo.')
      return false
    }
    setErrorMsg('Mercado Pago está tardando. Esperá un momento y volvé a tocar el botón.')
    return false
  }

  async function handleSuscripcion() {
    setErrorMsg('')
    setPreparandoMP(true)
    let seVa = false
    try {
      const userId = await autenticarAlumna()
      if (!userId) return
      const personaId = await asegurarPersona(userId)
      if (!personaId) { setErrorMsg('Hubo un error al registrar tus datos. Intentá de nuevo.'); return }
      const insc = await crearOActualizarInscripcion(personaId, 'pendiente_pago')
      if (insc === 'tiene_acceso') return // ya tiene el curso: ve la opción de activar la renovación automática
      if (!insc) { setErrorMsg(mensajeInscripcion.current || 'Hubo un error al crear la inscripción. Intentá de nuevo.'); return }
      setInscripcion({ id: insc.id, suscripcion_estado: insc.suscripcion_estado || null })
      seVa = await irASuscripcion(insc.id)
    } catch (e) {
      console.error(e)
      setErrorMsg('Error al conectar con Mercado Pago.')
    } finally { if (!seVa) setPreparandoMP(false) } // si se fue a Mercado Pago, el botón queda bloqueado
  }

  // mientras espera el primer cobro, se vuelve a preguntar solo cada 20 segundos (hasta 3 minutos)
  useEffect(() => {
    if (!inscripcion || suscripcionInfo?.suscripcion_estado !== 'esperando_cobro' || suscripcionInfo.acceso) return
    let vueltas = 0
    const id = setInterval(async () => {
      vueltas++
      const info = await consultarSuscripcion(inscripcion.id)
      if (vueltas >= 9 || !info || info.acceso || info.suscripcion_estado !== 'esperando_cobro') clearInterval(id)
    }, 20000)
    return () => clearInterval(id)
  }, [inscripcion?.id, suscripcionInfo?.suscripcion_estado, suscripcionInfo?.acceso])

  if (loading) return (
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',fontSize:'14px',color:'#6B7280',fontFamily:'sans-serif'}}>
      {consultando ? 'Confirmando tu pago con Mercado Pago… no cierres esta página.' : 'Cargando...'}
    </div>
  )

  if (errorCarga && !curso) return (
    <div role="alert" style={{display:'flex',flexDirection:'column',gap:'12px',alignItems:'center',justifyContent:'center',height:'100vh',fontSize:'14px',color:'#6B7280',fontFamily:'sans-serif',padding:'20px',textAlign:'center'}}>
      No pudimos cargar esta página. Revisá tu conexión.
      <button onClick={() => { setLoading(true); cargarDatos() }} style={{padding:'12px 22px',minHeight:'44px',borderRadius:'50px',border:'1px solid #D1D5DB',background:'white',fontSize:'14px',fontWeight:700,cursor:'pointer'}}>Reintentar</button>
    </div>
  )

  if (!curso || !terapeuta) return (
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',fontSize:'14px',color:'#6B7280',fontFamily:'sans-serif'}}>
      {esMembresia ? 'Membresía no encontrada' : 'Curso no encontrado'}
    </div>
  )

  if (soloMiembras && !seguirIgual && !esMembresia) return (
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',minHeight:'100dvh',padding:'24px',fontFamily:'sans-serif',background:'#F6F3EE'}}>
      <div role="status" style={{maxWidth:420,width:'100%',background:'#fff',borderRadius:20,padding:'26px 22px',textAlign:'center',boxShadow:'0 10px 30px rgba(31,42,68,.08)'}}>
        <div style={{fontSize:18,fontWeight:800,color:'#1F2A44',lineHeight:1.3,overflowWrap:'anywhere'}}>{curso.titulo}</div>
        <p style={{fontSize:14,color:'#4B5563',lineHeight:1.5,margin:'10px 0 18px'}}>Este curso es solo para miembras: no se vende suelto. Sumate a la membresía para tenerlo.</p>
        <a href={`/p/${slug}/cursos/${slugCurso}`} style={{display:'flex',alignItems:'center',justifyContent:'center',minHeight:46,borderRadius:999,background:'#1F2A44',color:'#fff',fontWeight:700,fontSize:14,textDecoration:'none'}}>Ver cómo sumarme</a>
        <button type="button" onClick={() => setSeguirIgual(true)} style={{marginTop:12,minHeight:40,background:'none',border:'none',color:'#4B5563',fontSize:12.5,textDecoration:'underline',cursor:'pointer',fontFamily:'inherit'}}>Ya lo había comprado y quiero renovar o terminar el pago</button>
      </div>
    </div>
  )

  return (
    <div style={{fontFamily:'var(--font-body)',background:'var(--bg)',minHeight:'100vh',color:'var(--text)'}}>
      <style>{`
        `}</style>
      <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${t.googleFonts}&display=swap`}/>
      <style>{`
        :root{
          --bg:${t.bg};--bg2:${t.bg2};--primary:${t.primary};--primary-light:${t.primaryLight};
          --primary-dim:${t.primaryDim};--accent:${t.accent};--accent-dim:${t.accentDim};
          --text:${t.text};--text-dim:${t.textDim};--cream:${t.cream};--border:${t.border};
          --card-bg:${t.cardBg};--font-body:${t.fontBody};--font-title:${t.fontTitle};--btn-bg:${t.btnBg};--btn-color:${t.btnColor};
        }
        *{box-sizing:border-box;margin:0;padding:0}
        html,body{background:var(--bg)}
        .wrap{max-width:460px;margin:0 auto;padding:32px 20px 60px}
        .resumen-curso{display:flex;gap:14px;align-items:center;background:var(--card-bg);border:1px solid var(--border);border-radius:16px;padding:14px;margin-bottom:24px}
        .resumen-img{width:56px;height:56px;border-radius:10px;object-fit:cover;flex-shrink:0}
        .resumen-titulo{font-size:14px;font-weight:700;color:var(--cream)}
        .resumen-precio{font-size:18px;font-weight:800;color:var(--primary-light);margin-top:2px}
        .field{display:flex;flex-direction:column;gap:6px;margin-bottom:14px}
        .field label{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--primary)}
        .field input{padding:12px 14px;border-radius:10px;border:1px solid var(--border);background:var(--card-bg);font-size:15px;color:var(--cream);outline:none;width:100%}
        .field-hint{font-size:11px;color:var(--text-dim)}
        .metodo-opt{display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:12px;border:1px solid var(--border);background:var(--card-bg);cursor:pointer;margin-bottom:10px}
        .metodo-opt.sel{border-color:var(--primary);box-shadow:0 0 0 1px var(--primary)}
        .metodo-radio{width:18px;height:18px;border-radius:50%;border:2px solid var(--border);flex-shrink:0;display:flex;align-items:center;justify-content:center}
        .metodo-opt.sel .metodo-radio{border-color:var(--primary);background:var(--primary)}
        .metodo-radio-inner{width:8px;height:8px;border-radius:50%;background:white}
        .metodo-label{font-size:14px;font-weight:700;color:var(--cream)}
        .metodo-sub{font-size:11px;color:var(--text-dim);margin-top:2px}
        .transferencia-datos{background:var(--card-bg);border:1px solid var(--border);border-radius:14px;padding:16px;margin:14px 0}
        .transferencia-row{display:flex;justify-content:space-between;padding:6px 0;font-size:13px}
        .confirmar-btn{width:100%;padding:16px;background:var(--btn-bg);color:var(--btn-color);border:none;border-radius:50px;font-size:14px;font-weight:800;cursor:pointer;box-shadow:0 10px 24px var(--accent-dim);margin-top:8px}
        .confirmar-btn:disabled{opacity:.5;cursor:not-allowed}
        .error-msg{font-size:13px;color:#F87171;padding:10px 14px;background:rgba(248,113,113,0.1);border-radius:10px;border:1px solid rgba(248,113,113,0.3);margin-bottom:12px}
        .exito-wrap{text-align:center;padding:40px 0}
        .exito-circle{width:72px;height:72px;border-radius:50%;background:linear-gradient(135deg,#10B981,#34D399);display:flex;align-items:center;justify-content:center;margin:0 auto 20px}
        .plan-opts{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:-8px 0 20px}
        .plan-opt{padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--card-bg);color:var(--cream);cursor:pointer;text-align:left;font-family:inherit;min-height:44px}
        .plan-opt.sel{border-color:var(--primary);box-shadow:0 0 0 1px var(--primary)}
        .plan-opt:disabled{opacity:.6;cursor:not-allowed}
        .plan-opt b{display:block;font-size:13px}
        .plan-opt span{display:block;font-size:11px;color:var(--text-dim);margin-top:2px}
        .resumen-titulo{overflow-wrap:anywhere}
        .exito-btn{display:inline-block;margin-top:16px;padding:14px 30px;background:var(--btn-bg);color:var(--btn-color);border-radius:50px;font-size:14px;font-weight:700;text-decoration:none}
        ${esEmprende ? `
        /* ── piel Luma Emprende ── */
        .wrap{max-width:480px}
        h2{font-family:var(--font-title);letter-spacing:-.5px}
        .em-strip{background:#2A1838;color:#FFE27A;font-size:12px;font-weight:700;letter-spacing:.4px;text-align:center;padding:10px 16px;line-height:1.4}
        .em-marca{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:22px}
        .em-logo{display:flex;align-items:center;gap:8px;font-family:var(--font-title);font-weight:800;font-size:22px;letter-spacing:-.5px;color:var(--cream);text-decoration:none}
        .em-volver{font-size:13px;font-weight:700;color:var(--cream);background:#FFC8DD;padding:9px 14px;border-radius:999px;text-decoration:none}
        .resumen-curso{background:#FFE27A;border:2px solid #2A1838;border-radius:24px;box-shadow:6px 6px 0 #2A1838;padding:16px}
        .resumen-img{width:64px;height:64px;border-radius:14px;border:2px solid #2A1838}
        .resumen-titulo{font-family:var(--font-title);font-weight:800;font-size:17px;line-height:1.15}
        .resumen-precio{font-family:var(--font-title);font-weight:800;font-size:34px;line-height:1.05;color:var(--cream)}
        .em-chips{display:flex;flex-wrap:wrap;gap:8px;margin:-8px 0 22px}
        .em-chips span{font-size:12px;font-weight:700;padding:7px 12px;border-radius:999px;color:#2A1838}
        .field label{color:var(--primary);letter-spacing:1.2px}
        .field input{border:2px solid #2A1838;border-radius:14px;padding:14px;background:#fff}
        .field input:focus{box-shadow:0 0 0 3px #FFC8DD}
        .metodo-opt{border:2px solid #2A1838;border-radius:18px;background:#fff}
        .metodo-opt.sel{background:#FFC8DD;border-color:#2A1838;box-shadow:4px 4px 0 #2A1838}
        .metodo-radio{border-color:#2A1838}
        .metodo-opt.sel .metodo-radio{background:#2A1838;border-color:#2A1838}
        .metodo-sub{color:var(--text)}
        .transferencia-datos{border:2px solid #2A1838;border-radius:18px}
        .confirmar-btn{padding:18px 20px;font-size:17px;box-shadow:0 7px 0 #2A1838;margin-bottom:8px}
        .confirmar-btn:active:not(:disabled){transform:translateY(4px);box-shadow:0 3px 0 #2A1838}
        .exito-btn{padding:16px 30px;font-size:16px;font-weight:800;box-shadow:0 6px 0 #2A1838}
        ` : ''}
      `}</style>

      {esEmprende && <div className="em-strip">Pago seguro con Mercado Pago · Acceso al instante por mail</div>}
      <div className="wrap">
        {esEmprende && (
          <div className="em-marca">
            <a className="em-logo" href="/emprende">
              <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><path d="M13 1l3.2 7.3L24 9.4l-5.8 5.3 1.7 7.8L13 18.2 6.1 22.5l1.7-7.8L2 9.4l7.8-1.1z" fill="#D6246E"/></svg>
              Luma Emprende
            </a>
            <a className="em-volver" href="/emprende">← Volver</a>
          </div>
        )}
        {volvioSinSesion && !sesionAlumna ? (
          <div className="exito-wrap">
            <div className="exito-circle"><Check size={32} color="white"/></div>
            <h2 style={{fontSize:'22px',fontWeight:800,color:'var(--cream)',marginBottom:'10px'}}>¡Gracias! Volviste de Mercado Pago</h2>
            <p style={{fontSize:'14px',color:'var(--text-dim)',lineHeight:1.6}}>
              Si completaste el pago, ya está: <strong>no pagues de nuevo</strong>. Entrá a tu cuenta con tu email y contraseña y vas a ver <strong>{curso.titulo}</strong> en Mis cursos (puede tardar unos minutos en habilitarse).
            </p>
            <a className="exito-btn" href="/mi-cuenta/cursos">Entrar a mi cuenta</a>
          </div>
        ) : !enviado && suscripcionInfo && !suscripcionInfo.acceso ? (
          <div className="exito-wrap">
            {suscripcionInfo.suscripcion_estado === 'esperando_cobro' ? (<>
              <div className="exito-circle"><Check size={32} color="white"/></div>
              <h2 style={{fontSize:'22px',fontWeight:800,color:'var(--cream)',marginBottom:'10px'}}>Tu suscripción está activa ✦</h2>
              <p style={{fontSize:'14px',color:'var(--text-dim)',lineHeight:1.6}}>
                El acceso a <strong>{curso.titulo}</strong> se habilita apenas se acredite el primer cobro. Suele tardar unos minutos (a veces hasta una hora).
                Podés cerrar esta página: {esMembresia ? 'los cursos te van a aparecer' : 'el curso te va a aparecer'} en Mi cuenta. <strong>No hace falta que pagues de nuevo.</strong>
              </p>
              <a className="exito-btn" href="/mi-cuenta/cursos">Ir a mi cuenta</a>
            </>) : volvioDeMP && suscripcionInfo.suscripcion_estado === 'pendiente' ? (<>
              <h2 style={{fontSize:'22px',fontWeight:800,color:'var(--cream)',marginBottom:'10px'}}>Estamos confirmando tu pago</h2>
              <p style={{fontSize:'14px',color:'var(--text-dim)',lineHeight:1.6}}>
                Mercado Pago todavía no nos avisó. Si completaste el pago, <strong>no pagues de nuevo</strong>: a veces tarda unos minutos. {esMembresia ? 'Los cursos te van a aparecer' : 'El curso te va a aparecer'} en Mi cuenta apenas se confirme.
              </p>
              <a className="exito-btn" href="/mi-cuenta/cursos">Ir a mi cuenta</a>
              {suscripcionInfo.link && (
                <p style={{fontSize:'12px',color:'var(--text-dim)',marginTop:'18px'}}>
                  ¿No llegaste a pagar? <a href={suscripcionInfo.link} style={{color:'var(--primary)'}}>Completalo acá</a>
                </p>
              )}
            </>) : suscripcionInfo.suscripcion_estado === 'pendiente' && suscripcionInfo.link ? (<>
              <h2 style={{fontSize:'22px',fontWeight:800,color:'var(--cream)',marginBottom:'10px'}}>Tenés una suscripción sin completar</h2>
              <p style={{fontSize:'14px',color:'var(--text-dim)',lineHeight:1.6}}>Todavía no terminaste en Mercado Pago. Si te llegó a descontar dinero, Mercado Pago lo devuelve solo. Para completarla, usá tarjeta de crédito o débito (no dinero en cuenta).</p>
              <a className="exito-btn" href={suscripcionInfo.link}>Completar ahora</a>
            </>) : suscripcionInfo.suscripcion_estado === 'con_problemas' ? (<>
              <h2 style={{fontSize:'22px',fontWeight:800,color:'var(--cream)',marginBottom:'10px'}}>No pudimos cobrar tu cuota</h2>
              <p style={{fontSize:'14px',color:'var(--text-dim)',lineHeight:1.6}}>Actualizá tu tarjeta en Mercado Pago (Tu perfil → Suscripciones). Cuando se cobre, el acceso vuelve solo.</p>
              <a className="exito-btn" href="/mi-cuenta/cursos">Ir a mi cuenta</a>
            </>) : (<>
              <h2 style={{fontSize:'22px',fontWeight:800,color:'var(--cream)',marginBottom:'10px'}}>
                {suscripcionInfo.suscripcion_estado === 'rechazada' ? 'Tu tarjeta fue rechazada' : 'La suscripción no se completó'}
              </h2>
              <p style={{fontSize:'14px',color:'var(--text-dim)',lineHeight:1.6}}>Si te llegó a descontar dinero, Mercado Pago lo devuelve solo. Podés probar de nuevo con tarjeta de crédito o débito (no dinero en cuenta).</p>
              {errorMsg && <div className="error-msg" style={{marginTop:'14px'}}>{errorMsg}</div>}
              <button className="confirmar-btn" style={{marginTop:'16px'}} disabled={preparandoMP || !inscripcion}
                onClick={async () => { if (!inscripcion) return; setErrorMsg(''); setPreparandoMP(true); const seVa = await irASuscripcion(inscripcion.id); if (!seVa) setPreparandoMP(false) }}>
                {preparandoMP ? 'Preparando…' : suscripcionInfo.suscripcion_estado === 'rechazada' ? 'Probar con otra tarjeta' : 'Intentar de nuevo'}
              </button>
            </>)}
          </div>
        ) : !enviado && accesoTerminado ? (
          <div className="exito-wrap">
            <h2 style={{fontSize:'22px',fontWeight:800,color:'var(--cream)',marginBottom:'10px'}}>Tu acceso a este curso terminó</h2>
            <p style={{fontSize:'14px',color:'var(--text-dim)',lineHeight:1.6}}>
              Si querés volver a <strong>{curso.titulo}</strong>, {esEmprende ? 'escribinos por mail.' : 'escribile a la terapeuta.'}
            </p>
            <a className="exito-btn" href="/mi-cuenta/cursos">Ir a Mis cursos</a>
          </div>
        ) : !enviado && yaTieneAcceso ? (
          <div className="exito-wrap">
            <div className="exito-circle"><Check size={32} color="white"/></div>
            <h2 style={{fontSize:'24px',fontWeight:800,color:'var(--cream)',marginBottom:'10px'}}>{esMembresia ? 'Ya sos parte ✦' : esDescargable ? 'Ya tenés este descargable ✦' : 'Ya tenés este curso ✦'}</h2>
            <p style={{fontSize:'14px',color:'var(--text-dim)',lineHeight:1.6}}>
              Tu acceso a <strong>{curso.titulo}</strong> está activo. No hace falta que pagues de nuevo.
            </p>
            <a className="exito-btn" href={esDescargable || esMembresia ? '/mi-cuenta/cursos' : `/mi-cuenta/cursos/${curso.id}`}>{esMembresia ? 'Ir a mis cursos' : esDescargable ? 'Ir a descargarlo' : 'Entrar al curso'}</a>
            {usaSuscripcion && inscripcion && (
              ['activa', 'esperando_cobro'].includes(inscripcion.suscripcion_estado || '') ? (
                <p style={{fontSize:'13px',color:'var(--text-dim)',marginTop:'18px'}}>🔁 Tenés la renovación automática activada.</p>
              ) : !['con_problemas', 'pendiente', 'creando'].includes(inscripcion.suscripcion_estado || '') ? (
                <div style={{marginTop:'22px',padding:'16px',borderRadius:'14px',border:'1px solid var(--border)',background:'var(--card-bg)',textAlign:'left'}}>
                  <div style={{fontSize:'14px',fontWeight:700,color:'var(--cream)',marginBottom:'6px'}}>¿Querés que se renueve solo?</div>
                  <div style={{fontSize:'12.5px',color:'var(--text-dim)',lineHeight:1.6}}>Activá la renovación automática con Mercado Pago. El primer cobro es el día que vence tu acceso actual: no se te cobra nada hoy.</div>
                  {errorMsg && <div className="error-msg" style={{marginTop:'10px'}}>{errorMsg}</div>}
                  <button className="confirmar-btn" style={{marginTop:'12px'}} disabled={preparandoMP}
                    onClick={async () => { setErrorMsg(''); setPreparandoMP(true); const seVa = await irASuscripcion(inscripcion.id); if (!seVa) setPreparandoMP(false) }}>
                    {preparandoMP ? 'Preparando…' : '🔁 Activar renovación automática'}
                  </button>
                </div>
              ) : null
            )}
          </div>
        ) : !enviado && !ventasAbiertas ? (
          <div className="exito-wrap">
            <h2 style={{fontSize:'22px',fontWeight:800,color:'var(--cream)',marginBottom:'10px'}}>No disponible por ahora</h2>
            <p style={{fontSize:'14px',color:'var(--text-dim)',lineHeight:1.6}}>{curso.titulo} no está a la venta en este momento. Si ya lo compraste, lo encontrás en tu cuenta.</p>
            <a className="exito-btn" href="/mi-cuenta/cursos">Ir a mi cuenta</a>
          </div>
        ) : !enviado ? (
          <>
            <div className="resumen-curso">
              {curso.imagen_url && <img src={curso.imagen_url} alt="" className="resumen-img" onError={e => { e.currentTarget.style.display = 'none' }}/>}
              <div style={{flex:1,minWidth:0}}>
                <div className="resumen-titulo">{curso.titulo}{esDescargable && <span style={{fontSize:'11px',fontWeight:600,opacity:.75}}> · descargable</span>}</div>
                <div className="resumen-precio">
                  {cupon && !esGratis && <span style={{fontSize:'13px',opacity:.6,textDecoration:'line-through',marginRight:'6px'}}>${curso.precio.toLocaleString()}</span>}
                  {esMembresia && planM && planM.normal > precioFinal && <span style={{fontSize:'13px',opacity:.6,textDecoration:'line-through',marginRight:'6px'}}>${planM.normal.toLocaleString('es-AR')}</span>}
                  {esGratis ? 'Gratis' : `$${precioFinal.toLocaleString('es-AR')}`}{esMembresia && <span style={{fontSize:'13px',fontWeight:600,opacity:.85}}> por {periodo}</span>}{tieneUSD && !esGratis && <span style={{fontSize:'13px',fontWeight:600,opacity:.85}}> · o USD {precioFinalUsd.toLocaleString('es-AR')}</span>}
                </div>
                {cupon && <div style={{fontSize:'12px',color:'#34D399',marginTop:'2px'}}>Cupón {cupon.codigo} · −{cupon.porcentaje}%{cupon.meses === 'primero' && curso.modalidad === 'suscripcion' ? ' el primer mes' : ''}</div>}
                {!!curso.bonusCant && <div style={{fontSize:'12px',color:'var(--primary-light)',marginTop:'2px'}}>+ {curso.bonusCant} bonus de regalo</div>}
              </div>
            </div>

            {esEmprende && !esGratis && (
              <div className="em-chips">
                <span style={{background:'#C9F0DD'}}>Pago único</span>
                <span style={{background:'#DCD0FF'}}>Acceso de por vida</span>
                <span style={{background:'#FFC8DD'}}>Entrás desde el celu</span>
              </div>
            )}

            {esMembresia && memb?.planes.anual && (
              <div className="plan-opts" role="radiogroup" aria-label="Elegí cómo pagar la membresía">
                {(['mensual', 'anual'] as const).map(p => {
                  const x = p === 'anual' ? memb.planes.anual! : memb.planes.mensual
                  const baseMes = memb.planes.mensual.normal || memb.planes.mensual.precio // contra el precio normal (no la oferta)
                  const ahorro = p === 'anual' && baseMes > 0 ? Math.round((1 - x.precio / (baseMes * 12)) * 100) : 0
                  return (
                    <button key={p} type="button" role="radio" aria-checked={plan === p} className={`plan-opt${plan === p ? ' sel' : ''}`}
                      disabled={preparandoMP || enviandoTransferencia} onClick={() => elegirPlan(p)}>
                      <b>{p === 'anual' ? 'Anual' : 'Mensual'}</b>
                      <span>${x.precio.toLocaleString('es-AR')} por {p === 'anual' ? 'año' : 'mes'}{ahorro > 0 ? ` · ahorrás ${ahorro}%` : ''}</span>
                    </button>
                  )
                })}
              </div>
            )}

            {!esGratis && !esMembresia && (
              <div className="field">
                <label>¿Tenés un cupón?</label>
                <div style={{display:'flex',gap:'8px'}}>
                  <input value={cuponTexto} placeholder="Ej: LUNA20" disabled={!!cupon} style={{textTransform:'uppercase',letterSpacing:'1px'}}
                    onChange={e => { setCuponTexto(e.target.value); setCuponError('') }}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); revisarCupon() } }}/>
                  {cupon
                    ? <button type="button" onClick={quitarCupon} style={{padding:'0 16px',borderRadius:'10px',border:'1px solid var(--border)',background:'var(--card-bg)',color:'var(--cream)',fontSize:'13px',fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>Quitar</button>
                    : <button type="button" onClick={() => revisarCupon()} disabled={!cuponTexto.trim() || validandoCupon} style={{padding:'0 16px',borderRadius:'10px',border:'1px solid var(--border)',background:'var(--card-bg)',color:'var(--cream)',fontSize:'13px',fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>{validandoCupon ? '…' : 'Aplicar'}</button>}
                </div>
                {cuponError && <div className="field-hint" style={{color:'#F87171'}}>{cuponError}</div>}
              </div>
            )}

            {avisoPago && <div className="error-msg" style={{color:'var(--cream)',background:'var(--primary-dim)',borderColor:'var(--border)'}}>{avisoPago}</div>}

            {sesionAlumna ? (
              <div style={{background:'var(--card-bg)',border:'1px solid var(--border)',borderRadius:'12px',padding:'12px 14px',marginBottom:'16px',fontSize:'13px',color:'var(--text)'}}>
                Comprando como <strong style={{color:'var(--cream)'}}>{sesionAlumna.email}</strong>
                <button type="button" onClick={usarOtraCuenta}
                  style={{display:'block',marginTop:'4px',background:'none',border:'none',padding:0,fontSize:'12px',color:'var(--primary)',textDecoration:'underline',cursor:'pointer',fontFamily:'inherit'}}>
                  ¿No sos vos? Usar otra cuenta
                </button>
              </div>
            ) : (<>
            <div className="field">
              <label>Nombre completo</label>
              <input value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Ej: María López"/>
            </div>
            <div className="field">
              <label>Email</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="tu@email.com"/>
            </div>
            {curso.modalidad === 'suscripcion' && (
              <div className="field">
                <label>WhatsApp</label>
                <input type="tel" inputMode="tel" autoComplete="tel" maxLength={30} value={celular} onChange={e => setCelular(e.target.value)} placeholder="Ej: 5492236789012"
                  aria-invalid={!!celular.trim() && !revisarCelular(celular).ok}/>
                {celular.trim().length > 5 && (() => { const c = revisarCelular(celular); return c.ok ? null : <div className="field-hint" role="alert" style={{color:'#F87171'}}>{c.mensaje}</div> })()}
                <div className="field-hint">{esMembresia ? 'Lo usamos para avisarte cuando se acerque el vencimiento.' : 'Este curso es de suscripción mensual — lo usamos para avisarte cuando se acerque el vencimiento.'}</div>
              </div>
            )}
            <div className="field">
              <label>Contraseña</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Mínimo 6 caracteres"/>
              <div className="field-hint">Con esto vas a poder entrar después a ver lo que compraste. Si ya compraste algo en Luma antes, usá la misma.</div>
              <button type="button" onClick={recuperarContrasena}
                style={{alignSelf:'flex-start',background:'none',border:'none',padding:0,fontSize:'12px',color:'var(--primary)',textDecoration:'underline',cursor:'pointer',fontFamily:'inherit'}}>
                Olvidé mi contraseña
              </button>
              {mailRecuperoEnviado && (
                <div className="field-hint" style={{color:'#10B981'}}>
                  Te mandamos un mail a {email.trim()} para elegir una contraseña nueva. Después volvé a esta página y completá la inscripción.
                </div>
              )}
            </div>
            </>)}

            {errorMsg && <div className="error-msg">{errorMsg}</div>}

            {formularioListo && (<>
              {esGratis ? (
                <button className="confirmar-btn" onClick={handleGratis} disabled={enviandoTransferencia}>
                  {enviandoTransferencia ? 'Un momento...' : esDescargable ? '✦ Descargar gratis' : '✦ Inscribirme gratis'}
                </button>
              ) : sinMetodoPago ? (
                <button className="confirmar-btn" onClick={handleWhatsappSinPago} disabled={enviandoTransferencia}>
                  {enviandoTransferencia ? 'Un momento...' : '💬 Continuar por WhatsApp'}
                </button>
              ) : (<>
                <div style={{fontSize:'11px',fontWeight:700,textTransform:'uppercase',letterSpacing:'1px',color:'var(--primary)',margin:'8px 0'}}>¿Cómo querés pagar?</div>

                {tieneMP && (
                  <div className={`metodo-opt${metodoPago==='mp'?' sel':''}`} onClick={() => setMetodoPago('mp')}>
                    <div className="metodo-radio">{metodoPago==='mp' && <div className="metodo-radio-inner"/>}</div>
                    <div>
                      <div className="metodo-label">{usaSuscripcion ? '🔁 Suscripción con Mercado Pago' : '💳 Mercado Pago'}</div>
                      <div className="metodo-sub">{usaSuscripcion ? `${textoMensual}, solo. Cancelás cuando quieras desde tu cuenta.` : 'Tarjeta, débito o saldo en cuenta'}</div>
                    </div>
                  </div>
                )}
                {tieneMPUnico && (
                  <div className={`metodo-opt${metodoPago==='mp_unico'?' sel':''}`} onClick={() => setMetodoPago('mp_unico')}>
                    <div className="metodo-radio">{metodoPago==='mp_unico' && <div className="metodo-radio-inner"/>}</div>
                    <div>
                      <div className="metodo-label">💳 Mercado Pago · pago único</div>
                      <div className="metodo-sub">Dinero en cuenta, débito o tarjeta. Pagás {periodo === 'año' ? 'un año' : 'un mes'} y lo renovás vos cuando vence.</div>
                    </div>
                  </div>
                )}
                {tieneTransferencia && (
                  <div className={`metodo-opt${metodoPago==='transferencia'?' sel':''}`} onClick={() => setMetodoPago('transferencia')}>
                    <div className="metodo-radio">{metodoPago==='transferencia' && <div className="metodo-radio-inner"/>}</div>
                    <div>
                      <div className="metodo-label">🏦 Transferencia bancaria</div>
                      <div className="metodo-sub">Transferís y enviás el comprobante por WhatsApp</div>
                    </div>
                  </div>
                )}

                {tieneUSD && (
                  <div className={`metodo-opt${metodoPago==='usd'?' sel':''}`} onClick={() => setMetodoPago('usd')}>
                    <div className="metodo-radio">{metodoPago==='usd' && <div className="metodo-radio-inner"/>}</div>
                    <div>
                      <div className="metodo-label">Pagar en dólares · USD {precioFinalUsd}</div>
                      <div className="metodo-sub">{[terapeuta.usd_link && 'link de pago', terapeuta.usd_cuenta && 'cuenta en dólares', terapeuta.usd_usdt && 'USDT'].filter(Boolean).join(', ')}. {terapeuta.nombre_profesional} confirma el pago y te da acceso.</div>
                    </div>
                  </div>
                )}
                {metodoPago === 'usd' && (<>
                  <div className="transferencia-datos">
                    {terapeuta.usd_link && (
                      <a className="confirmar-btn" style={{display:'flex',alignItems:'center',justifyContent:'center',textDecoration:'none',marginBottom:'10px'}}
                        href={/^https?:\/\//i.test(terapeuta.usd_link) ? terapeuta.usd_link : `https://${terapeuta.usd_link}`} target="_blank" rel="noopener noreferrer">
                        Pagar USD {precioFinalUsd} ↗
                      </a>
                    )}
                    {terapeuta.usd_cuenta && <div className="transferencia-row" style={{display:'block'}}><span>Datos de cuenta</span><div style={{whiteSpace:'pre-line',marginTop:'4px'}}><strong>{terapeuta.usd_cuenta}</strong></div></div>}
                    {terapeuta.usd_usdt && <div className="transferencia-row" style={{display:'block'}}><span>USDT{terapeuta.usd_usdt_red ? ` · red ${terapeuta.usd_usdt_red}` : ''}</span><div style={{wordBreak:'break-all',marginTop:'4px'}}><strong>{terapeuta.usd_usdt}</strong></div>{terapeuta.usd_usdt_red && <div className="field-hint">Enviá solo por la red {terapeuta.usd_usdt_red}: si usás otra, el pago se pierde.</div>}</div>}
                  </div>
                  <div className="field-hint" style={{margin:'0 0 12px',lineHeight:1.5}}>1. Pagá USD {precioFinalUsd}. 2. Tocá «Ya pagué». Cuando {terapeuta.nombre_profesional} lo confirme, tenés acceso.</div>
                  <button className="confirmar-btn" onClick={handleUSD} disabled={enviandoTransferencia}>
                    {enviandoTransferencia ? 'Un momento...' : '✦ Ya pagué'}
                  </button>
                </>)}

                {metodoPago === 'transferencia' && (
                  <div className="transferencia-datos">
                    <div className="transferencia-row"><span>Monto</span><strong>${precioFinal.toLocaleString('es-AR')}</strong></div>
                    {terapeuta.alias_pago && <div className="transferencia-row"><span>Alias</span><strong>{terapeuta.alias_pago}</strong></div>}
                    {terapeuta.cbu && <div className="transferencia-row"><span>CBU</span><strong>{terapeuta.cbu}</strong></div>}
                    {terapeuta.titular_cuenta && <div className="transferencia-row"><span>Titular</span><strong>{terapeuta.titular_cuenta}</strong></div>}
                    {terapeuta.banco && <div className="transferencia-row"><span>Banco</span><strong>{terapeuta.banco}</strong></div>}
                  </div>
                )}

                {metodoPago === 'mp' && usaSuscripcion && (
                  <div style={{fontSize:'13px',color:'var(--text-dim)',lineHeight:1.5,margin:'0 0 12px',padding:'10px 12px',border:'1px solid var(--border, rgba(255,255,255,.15))',borderRadius:'10px'}}>
                    💳 El cobro automático funciona <strong>solo con tarjeta de crédito o débito</strong>. No elijas &quot;dinero en cuenta&quot; de Mercado Pago, porque el pago no se completa. Para pagar con dinero en cuenta, elegí <strong>Mercado Pago · pago único</strong>.
                  </div>
                )}
                {metodoPago === 'mp' && (
                  <button className="confirmar-btn" onClick={usaSuscripcion ? handleSuscripcion : handleMP} disabled={preparandoMP}>
                    {preparandoMP ? 'Preparando pago...' : usaSuscripcion ? '✦ Suscribirme con Mercado Pago' : '✦ Pagar con Mercado Pago'}
                  </button>
                )}
                {metodoPago === 'mp_unico' && tieneMPUnico && (
                  <button className="confirmar-btn" onClick={esMembresia ? handleMPUnicoMembresia : handleMP} disabled={preparandoMP}>
                    {preparandoMP ? 'Preparando pago...' : '✦ Pagar con Mercado Pago'}
                  </button>
                )}
                {metodoPago === 'transferencia' && (
                  <button className="confirmar-btn" onClick={handleTransferencia} disabled={enviandoTransferencia}>
                    {enviandoTransferencia ? 'Un momento...' : '✦ Ya hice la transferencia'}
                  </button>
                )}
              </>)}
            </>)}
          </>
        ) : (
          <div className="exito-wrap">
            <div className="exito-circle"><Check size={32} color="white"/></div>
            <h2 style={{fontSize:'24px',fontWeight:800,color:'var(--cream)',marginBottom:'10px'}}>
            {!esGratis && (metodoPago === 'transferencia' || metodoPago === 'usd' || sinMetodoPago) ? '¡Ya casi!' : '¡Listo!'}
            </h2>
            <p style={{fontSize:'14px',color:'var(--text-dim)',lineHeight:1.6}}>
            {esDescargable && (esGratis || (!sinMetodoPago && metodoPago === 'mp'))
                ? <>Ya podés descargar <strong>{curso.titulo}</strong> desde tu cuenta, cuando quieras.</>
                : esGratis
                ? <>Ya tenés acceso a <strong>{curso.titulo}</strong>. Entrá a tu cuenta para empezar.</>
                : metodoPago === 'usd'
                ? <>Registramos tu inscripción a <strong>{curso.titulo}</strong>. En cuanto {terapeuta.nombre_profesional} confirme tu pago en dólares, tenés acceso.</>
                : metodoPago === 'transferencia'
                ? <>Registramos tu inscripción a <strong>{curso.titulo}</strong>. En cuanto {terapeuta.nombre_profesional} confirme tu transferencia, tenés acceso.</>
                : sinMetodoPago
                  ? <>Registramos tu inscripción a <strong>{curso.titulo}</strong>. Coordiná el pago por WhatsApp para que te den acceso.</>
                  : esMembresia ? <>Ya sos parte de <strong>{curso.titulo}</strong>. Los cursos incluidos ya están en tu cuenta.</>
                  : <>Tu pago de <strong>{curso.titulo}</strong> se acreditó. Ya podés entrar a ver el curso.</>}
            </p>
            {suscripcionInfo?.acceso && ['activa', 'esperando_cobro'].includes(suscripcionInfo.suscripcion_estado || '') && (
              <p style={{fontSize:'13px',color:'var(--text-dim)',lineHeight:1.6,marginTop:'10px'}}>
                🔁 Se renueva solo cada {periodo}{suscripcionInfo.proximo_cobro ? ` (próximo cobro: ${fechaCorta(suscripcionInfo.proximo_cobro)})` : ''}. Podés cancelarlo cuando quieras desde Mi cuenta.
              </p>
            )}
            {(metodoPago === 'transferencia' && terapeuta.whatsapp) && (
              <a className="exito-btn" style={{background:'#25D366',display:'block',marginBottom:'10px'}}
                href={`https://wa.me/${terapeuta.whatsapp.replace(/\D/g,'').replace(/^0+/,'')}?text=${encodeURIComponent(`Hola! Te envío el comprobante de mi inscripción a ${curso.titulo}.`)}`}
                target="_blank" rel="noopener noreferrer">
                📎 Enviar comprobante por WhatsApp
              </a>
            )}
            {sinMetodoPago && !esGratis && terapeuta.whatsapp && (
              <a className="exito-btn" style={{background:'#25D366',display:'block',marginBottom:'10px'}}
                href={`https://wa.me/${terapeuta.whatsapp.replace(/\D/g,'').replace(/^0+/,'')}?text=${encodeURIComponent(esMembresia ? `Hola! Quiero unirme a ${curso.titulo}, ¿cómo pago?` : `Hola! Quiero inscribirme al curso ${curso.titulo}, ¿cómo pago?`)}`}
                target="_blank" rel="noopener noreferrer">
                💬 Coordinar pago por WhatsApp
              </a>
            )}
            <a className="exito-btn" href="/mi-cuenta/cursos">{esDescargable && (esGratis || metodoPago === 'mp') ? 'Descargar ahora' : 'Ir a mi cuenta'}</a>
          </div>
        )}
      </div>
    </div>
  )
}