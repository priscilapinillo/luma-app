// Avisos al celular desde el navegador (mismo camino que Ajustes → Avisos, pero reutilizable).
// QUÉ HACE: 1) revisa que el navegador permita avisos; 2) pide permiso; 3) registra el service worker (o usa el que hay);
// 4) se suscribe con la llave pública de Luma; 5) lo anota en el servidor con SU sesión (/api/push/subscribe).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 navegador sin avisos (iPhone fuera de la app instalada, navegador viejo) → 'no_soportado' con explicación.
//  2 dijo que no o los tiene bloqueados → 'denegado' (se explica cómo habilitarlos; no se vuelve a preguntar a lo bruto).
//  3 cierra el cartel del permiso → 'denegado' o 'pendiente', sin romper.  4 el service worker tarda → corta a los 8 s.
//  5 sesión vencida → 'sin_sesion'.  6 falla el servidor o internet → 'error' y se puede reintentar.
//  7 doble toque → quien lo llama bloquea el botón; además suscribirse dos veces devuelve la misma suscripción.
//  8 ya estaba activo en este dispositivo → se vuelve a anotar (no duplica: un registro por dispositivo).
'use client'
import { createClient } from '@/lib/supabase'

export type ResultadoAvisos = 'ok' | 'no_soportado' | 'denegado' | 'sin_sesion' | 'error'

const conLimite = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('tardó demasiado')), ms))])

export function avisosSoportados(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
    && !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
}

// ¿este dispositivo ya está suscripto? (sin pedir permiso)
export async function avisosActivos(): Promise<boolean> {
  try {
    if (!avisosSoportados() || Notification.permission !== 'granted') return false
    const reg = await conLimite(navigator.serviceWorker.getRegistration(), 4000)
    return !!(reg && await reg.pushManager.getSubscription())
  } catch { return false }
}

export async function activarAvisos(): Promise<ResultadoAvisos> {
  if (!avisosSoportados()) return 'no_soportado'
  try {
    const permiso = await Notification.requestPermission()
    if (permiso !== 'granted') return 'denegado'
    const reg = (await navigator.serviceWorker.getRegistration()) || await conLimite(navigator.serviceWorker.register('/sw.js'), 8000)
    await conLimite(navigator.serviceWorker.ready, 8000)
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY })
    const { data: { session } } = await createClient().auth.getSession()
    if (!session) return 'sin_sesion'
    const r = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub, accessToken: session.access_token }) })
    return r.ok ? 'ok' : r.status === 401 ? 'sin_sesion' : 'error'
  } catch (e) {
    console.error('avisos:', e)
    return 'error'
  }
}

export const MENSAJE_AVISOS: Record<Exclude<ResultadoAvisos, 'ok'>, string> = {
  no_soportado: 'Este navegador no permite avisos. En iPhone, primero agregá Luma a tu pantalla de inicio (Compartir → Agregar a inicio) y abrila desde ahí.',
  denegado: 'Los avisos están bloqueados. Habilitalos en los ajustes del navegador para este sitio y probá de nuevo.',
  sin_sesion: 'Tu sesión venció. Volvé a entrar y probá de nuevo.',
  error: 'No se pudieron activar los avisos. Revisá tu conexión y probá de nuevo.',
}
