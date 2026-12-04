'use client'
// Wrapped Brujil · lado navegador: pedidos a la API y estado (pendiente / visto / completado) sincronizado.
//
// QUÉ DEBE HACER
// 1. Saber si la ventana está abierta (con las fechas públicas), y volver a revisarlo cada minuto.
// 2. Traer el estado de la base; combinarlo con el respaldo del dispositivo (gana el más avanzado).
// 3. Avanzar el estado: primero en el dispositivo (instantáneo), después en la base; si la base no responde,
//    queda pendiente y se reintenta al volver la conexión.
// 4. Avisar a las otras pestañas del mismo navegador (BroadcastChannel + evento storage) y releer al volver a la pestaña.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
//  1-2. Doble toque / spam: avanzar al mismo estado o a uno anterior no hace nada (combinarEstados).
//  3.   Cargando: `cargando` true hasta tener respuesta → el Inicio no muestra el pop-up antes de tiempo.
//  4-5. API caída, sin internet, conexión lenta: tiempo máximo 15 s por pedido; sin respuesta → `sinConexion`
//       y se usa el respaldo; al volver `online` se reintenta solo.
//  12.  Sesión vencida: el pedido no lleva token → la API devuelve 401 → se trata como "no mostrar" (sin romper el Inicio).
//  13.  Recarga / atrás / cierre a mitad: el estado ya quedó en el dispositivo antes de pedirle nada a la base.
//  14.  Dos pestañas o dispositivos: pestañas → BroadcastChannel; dispositivos → la base (y se relee al enfocar).
//  17.  La ventana termina mientras está abierta: el chequeo por minuto la cierra y el widget desaparece.
//  +    localStorage bloqueado (modo privado de Safari): todo está en try/catch y sigue funcionando en memoria.
//  +    SQL todavía sin aplicar: la API responde persistencia "local" y el respaldo del dispositivo es la fuente.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { ANIO_ENV, VENTANA_ENV } from './config.ts'
import { combinarEstados, estadoVentana, periodoResumen, type EstadoWrapped } from './motor.ts'

const TIEMPO_MAXIMO = 25000 // alcanza para conexiones lentas (y para la primera compilación en desarrollo)

export type Respuesta<T> = { ok: true; datos: T } | { ok: false; motivo: 'sesion' | 'red' | 'cerrado' | 'sin-permiso' | 'error' }

/** fetch a la API con el token de la sesión y tiempo máximo. Nunca tira: siempre devuelve ok/motivo. */
export async function pedirApi<T>(ruta: string, init?: RequestInit): Promise<Respuesta<T>> {
  let token = ''
  try {
    const { data } = await createClient().auth.getSession()
    token = data.session?.access_token || ''
  } catch { /* sin sesión */ }
  // En desarrollo, el demo (?demo=…) funciona sin sesión: son datos de ejemplo.
  const demoDev = process.env.NODE_ENV !== 'production' && ruta.includes('demo=')
  if (!token && !demoDev) return { ok: false, motivo: 'sesion' }
  const corte = new AbortController()
  const timer = setTimeout(() => corte.abort(), TIEMPO_MAXIMO)
  try {
    const res = await fetch(ruta, {
      ...init, signal: corte.signal, cache: 'no-store',
      headers: { ...(init?.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
    })
    const j = await res.json().catch(() => null)
    if (res.ok && j?.ok) return { ok: true, datos: j as T }
    const motivo = j?.motivo
    if (res.status === 401 || motivo === 'sesion') return { ok: false, motivo: 'sesion' }
    if (motivo === 'cerrado' || motivo === 'sin-permiso') return { ok: false, motivo }
    return { ok: false, motivo: 'error' }
  } catch {
    return { ok: false, motivo: 'red' }
  } finally {
    clearTimeout(timer)
  }
}

// ── ventana (se recalcula cada minuto) ──────────────────────────────────────────────────────────
export const edicionActual = () => String(periodoResumen(Date.now(), ANIO_ENV, VENTANA_ENV.inicio).anio)
export const ventanaAhora = () => estadoVentana(Date.now(), VENTANA_ENV.inicio, VENTANA_ENV.fin)

export function useVentanaWrapped() {
  const [activa, setActiva] = useState<boolean | null>(null) // null = todavía no se sabe (evita parpadeos al hidratar)
  useEffect(() => {
    const revisar = () => setActiva(ventanaAhora().activa)
    revisar()
    const t = setInterval(revisar, 60000)
    document.addEventListener('visibilitychange', revisar)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', revisar) }
  }, [])
  return activa
}

// ── respaldo en el dispositivo ──────────────────────────────────────────────────────────────────
const claveLocal = (edicion: string) => `luma-wrapped-${edicion}`
const claveSync = (edicion: string) => `luma-wrapped-${edicion}-sin-sincronizar`
const leerLocal = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const escribirLocal = (k: string, v: string | null) => {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* modo privado: queda en memoria */ }
}

const CANAL = 'luma-wrapped'
function avisarPestanas(estado: EstadoWrapped) {
  try { const c = new BroadcastChannel(CANAL); c.postMessage({ estado }); c.close() } catch { /* navegador viejo: queda el evento storage */ }
}

type DatosEstado = { activa: boolean; estado?: EstadoWrapped | null; persistencia?: 'base' | 'local'; edicion?: string }

/** Estado del Wrapped para el Inicio y para la página. */
export function useEstadoWrapped(habilitado: boolean) {
  const [estado, setEstado] = useState<EstadoWrapped | null>(null)
  const [cargando, setCargando] = useState(true)
  const [sinConexion, setSinConexion] = useState(false)
  const [activaServidor, setActivaServidor] = useState(true)
  const edicion = useRef(edicionActual())
  const enCurso = useRef(false)

  /** Toma el más avanzado entre lo que ya hay y lo nuevo, y lo guarda en el dispositivo. */
  const fusionar = useCallback((...otros: unknown[]) => {
    setEstado(prev => {
      const e = combinarEstados(prev, leerLocal(claveLocal(edicion.current)), ...otros)
      if (e) escribirLocal(claveLocal(edicion.current), e)
      return e
    })
  }, [])

  const sincronizar = useCallback(async () => {
    const pendiente = leerLocal(claveSync(edicion.current)) as EstadoWrapped | null
    if (!pendiente) return
    const r = await pedirApi<DatosEstado>('/api/wrapped-brujil/estado', { method: 'POST', body: JSON.stringify({ estado: pendiente }) })
    if (r.ok) { escribirLocal(claveSync(edicion.current), null); fusionar(r.datos.estado) }
  }, [fusionar])

  const cargar = useCallback(async () => {
    if (!habilitado || enCurso.current) return
    enCurso.current = true
    try {
      const r = await pedirApi<DatosEstado>('/api/wrapped-brujil/estado')
      if (r.ok) {
        setSinConexion(false)
        setActivaServidor(r.datos.activa !== false)
        if (r.datos.edicion) edicion.current = r.datos.edicion
        fusionar(r.datos.estado)
        // si el dispositivo sabe más que la base (quedó algo sin sincronizar), lo sube ahora
        const local = leerLocal(claveLocal(edicion.current))
        if (r.datos.persistencia === 'base' && local && combinarEstados(local, r.datos.estado) !== combinarEstados(r.datos.estado)) {
          escribirLocal(claveSync(edicion.current), local)
          sincronizar()
        }
      } else if (r.motivo === 'sesion' || r.motivo === 'cerrado' || r.motivo === 'sin-permiso') {
        setActivaServidor(false)
      } else {
        setSinConexion(true)
        fusionar()
      }
    } finally {
      enCurso.current = false
      setCargando(false)
    }
  }, [habilitado, fusionar, sincronizar])

  useEffect(() => {
    if (!habilitado) return
    cargar()
    const alVolver = () => { if (document.visibilityState === 'visible') cargar() }
    const alConectar = () => { sincronizar().then(cargar) }
    const alStorage = (e: StorageEvent) => { if (e.key === claveLocal(edicion.current)) fusionar(e.newValue) }
    let canal: BroadcastChannel | null = null
    try { canal = new BroadcastChannel(CANAL); canal.onmessage = ev => fusionar(ev.data?.estado) } catch {}
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('online', alConectar)
    window.addEventListener('storage', alStorage)
    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('online', alConectar)
      window.removeEventListener('storage', alStorage)
      canal?.close()
    }
  }, [habilitado, cargar, sincronizar, fusionar])

  /** Avanza el estado. Primero en el dispositivo (no se pierde aunque cierre), después en la base. */
  const avanzar = useCallback(async (nuevo: EstadoWrapped) => {
    const e = combinarEstados(leerLocal(claveLocal(edicion.current)), nuevo)
    if (e) { escribirLocal(claveLocal(edicion.current), e); avisarPestanas(e) }
    fusionar(nuevo)
    escribirLocal(claveSync(edicion.current), e)
    await sincronizar()
  }, [fusionar, sincronizar])

  return { estado, cargando, sinConexion, activaServidor, avanzar, recargar: cargar }
}

/** Para las pruebas en desarrollo: borra el estado guardado en este dispositivo (?reiniciar=1). */
export function reiniciarEstadoLocal() {
  const e = edicionActual()
  escribirLocal(claveLocal(e), null)
  escribirLocal(claveSync(e), null)
}
