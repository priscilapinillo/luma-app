'use client'
// /wrapped-brujil · el Wrapped Brujil a pantalla completa (fuera del panel con menú lateral, a propósito).
//
// QUÉ DEBE HACER, PASO A PASO
// 1. Pedir el resumen a la API (con la sesión). Mientras tanto, pantalla de carga con una luna que late.
// 2. Si está todo bien: marcar "visto", mostrar las 12 tarjetas y, al llegar a la última, marcar "completado".
// 3. Cerrar (botón, Esc) vuelve al Inicio.
// 4. En desarrollo: ?demo=emperatriz|mago|carro|loco|vacia|enorme, &plantilla=rosa…, &modo=claro, &debug=1.
//
// LAS FORMAS DE ROMPERSE Y CÓMO SE EVITA
//  1-2. Tocar cerrar / reintentar muchas veces: useAccionUnica (un solo pedido o navegación a la vez).
//  3.   Cargando: pantalla propia con texto ("Leyendo tus cartas…") y aria-busy.
//  4.   Falla la API: "Reintentar" + "Volver al inicio". Nunca una pantalla en blanco.
//  5.   Sin internet: mensaje propio; se reintenta solo cuando vuelve la conexión (evento online).
//  6-9. Datos vacíos, enormes, raros o textos largos: los resuelven el motor, textos.ts y el CSS.
//  10.  Un solo diseño Blue Hour para todas (no depende de su plantilla): contraste alto y fijo.
//  11.  Pantallas: ver estilos.ts (dvh, clamp, landscape).
//  12.  Sesión vencida / sin permiso: pantallas propias con salida (entrar de nuevo / volver).
//  13.  Recarga, atrás o cierre a mitad: el estado "visto" se guarda al entrar; la tarjeta actual queda en #t-N.
//  14.  Dos pestañas: el estado se sincroniza (lib/wrapped/cliente.ts) y nunca retrocede.
//  15.  Avigea no carga: respaldo Cormorant / Georgia (font-display: swap).
//  16.  Accesibilidad: foco en el contenido, teclado, lector de pantalla, sin movimiento si se pide.
//  17.  La ventana termina mientras la está mirando: aparece un aviso suave y puede terminar de verlo
//       (los datos ya están cargados); al cerrar, el Wrapped ya no vuelve a aparecer.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAccionUnica } from '@/lib/useAccionUnica'
import { pedirApi, useEstadoWrapped } from '@/lib/wrapped/cliente'
import type { Resumen } from '@/lib/wrapped/motor'
import Experiencia from '@/components/wrapped/Experiencia'
import Debug from '@/components/wrapped/Debug'
import Simbolo from '@/components/wrapped/Simbolo'
import { PALETA_WRAPPED } from '@/components/wrapped/paleta'
import { ESTILOS_WRAPPED } from '@/components/wrapped/estilos'

type Respuesta = { resumen: Resumen; edicion: string; finMs: number; demo?: boolean; debug?: boolean }
type Fase = 'cargando' | 'listo' | 'sesion' | 'cerrado' | 'sin-permiso' | 'error' | 'red'
const DEV = process.env.NODE_ENV !== 'production'

export default function WrappedBrujilPagina() {
  const router = useRouter()
  const [fase, setFase] = useState<Fase>('cargando')
  const [datos, setDatos] = useState<Respuesta | null>(null)
  // ?debug=1 solo en desarrollo. Leerlo al crear el estado es seguro: el panel se dibuja recién después de cargar
  // (en el navegador), así que no cambia lo que se ve en el primer render.
  const [verDebug] = useState(() => DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('debug') === '1')
  const [seCierra, setSeCierra] = useState(false)
  const { correr, ocupado } = useAccionUnica(800)
  const consulta = useRef('')
  const esDemo = !!datos?.demo
  const { avanzar } = useEstadoWrapped(fase === 'listo' && !esDemo)
  const marcadoVisto = useRef(false)
  const faseRef = useRef<Fase>('cargando')
  useEffect(() => { faseRef.current = fase }, [fase])

  // Pide el resumen. La pantalla de carga la pone quien llama (al entrar ya arranca en "cargando").
  const cargar = useCallback(async () => {
    const r = await pedirApi<Respuesta>(`/api/wrapped-brujil${consulta.current}`)
    if (r.ok) { setDatos(r.datos); setFase('listo'); return }
    setFase(r.motivo)
  }, [])

  useEffect(() => {
    document.title = 'Tu Wrapped Brujil · Luma'
    if (DEV) {
      const q = new URLSearchParams(window.location.search)
      const pasar = new URLSearchParams()
      for (const k of ['demo', 'plantilla', 'modo']) { const v = q.get(k); if (v) pasar.set(k, v) }
      consulta.current = pasar.toString() ? `?${pasar}` : ''
    }
    cargar()
    const alConectar = () => { if (faseRef.current === 'red') { setFase('cargando'); cargar() } }
    window.addEventListener('online', alConectar)
    return () => window.removeEventListener('online', alConectar)
  }, [cargar])

  // Al entrar con datos reales: queda "visto" (si cierra a mitad, el widget dice "Seguí donde quedaste").
  useEffect(() => {
    if (fase !== 'listo' || esDemo || marcadoVisto.current) return
    marcadoVisto.current = true
    avanzar('visto')
  }, [fase, esDemo, avanzar])

  // La ventana termina mientras mira: aviso suave, sin cortarle la experiencia.
  useEffect(() => {
    if (!datos?.finMs || esDemo) return
    const falta = datos.finMs - Date.now()
    if (falta > 2 ** 31 - 1) return // más de 24 días: setTimeout no lo soporta, y no hace falta
    const t = setTimeout(() => setSeCierra(true), Math.max(0, falta + 1000))
    return () => clearTimeout(t)
  }, [datos, esDemo])

  const alFinal = useCallback(() => { if (!esDemo) avanzar('completado') }, [esDemo, avanzar])
  const cerrar = useCallback(() => correr(() => router.push('/dashboard')), [correr, router])
  const p = PALETA_WRAPPED // un solo diseño: Blue Hour de Luma

  return (
    <div className="wb-raiz" style={{ ['--wb-fondo' as string]: p.fondo, ['--wb-texto' as string]: p.texto }}>
      <style>{ESTILOS_WRAPPED}</style>
      {fase === 'listo' && datos ? (
        <>
          <Experiencia resumen={datos.resumen} p={p} onCerrar={cerrar} onFinal={alFinal} />
          {seCierra && <div className="wb-aviso-cierre" role="status">El Wrapped Brujil se despide por este año. Podés terminar de verlo con calma.</div>}
          {DEV && verDebug && <Debug resumen={datos.resumen} demo={esDemo} />}
        </>
      ) : (
        <Pantalla fase={fase} ocupado={ocupado} onReintentar={() => correr(() => { setFase('cargando'); return cargar() })} onVolver={cerrar} />
      )}
    </div>
  )
}

function Pantalla({ fase, ocupado, onReintentar, onVolver }: { fase: Fase; ocupado: boolean; onReintentar: () => void; onVolver: () => void }) {
  const textos: Record<Exclude<Fase, 'listo'>, { titulo: string; texto: string }> = {
    cargando: { titulo: 'Leyendo tus cartas…', texto: 'Estamos juntando todo lo que hiciste este año.' },
    red: { titulo: 'Se cortó la conexión', texto: 'Cuando vuelva internet, lo retomamos automáticamente. También podés reintentar ahora.' },
    error: { titulo: 'Las cartas se mezclaron', texto: 'No pudimos armar tu Wrapped en este momento. Probá de nuevo en un ratito.' },
    sesion: { titulo: 'Tu sesión se cerró', texto: 'Entrá de nuevo a tu cuenta y te llevamos directo a tu Wrapped.' },
    cerrado: { titulo: 'Hasta la próxima vuelta', texto: 'El Wrapped Brujil ya se guardó por este año. Te esperamos en el próximo.' },
    'sin-permiso': { titulo: 'Este rincón es para profesionales', texto: 'El Wrapped Brujil resume el trabajo de las profesionales en Luma.' },
  }
  const t = textos[fase as Exclude<Fase, 'listo'>]
  return (
    <main className="wb-estado" aria-busy={fase === 'cargando'}>
      <Simbolo id="luna" color="#B8862F" tam={84} className={fase === 'cargando' ? 'wb-luna-carga' : undefined} />
      <h1>{t.titulo}</h1>
      <p role={fase === 'cargando' ? undefined : 'alert'}>{t.texto}</p>
      {(fase === 'error' || fase === 'red') && (
        <button type="button" className="wb-btn wb-btn-principal" onClick={onReintentar} disabled={ocupado}>{ocupado ? 'Reintentando…' : 'Reintentar'}</button>
      )}
      {fase === 'sesion' && (
        <a className="wb-btn wb-btn-principal" style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }} href="/auth/login?volver=%2Fwrapped-brujil">Entrar</a>
      )}
      {fase !== 'cargando' && fase !== 'sesion' && (
        <button type="button" className="wb-btn wb-btn-texto" onClick={onVolver} disabled={ocupado}>Volver al inicio</button>
      )}
    </main>
  )
}
