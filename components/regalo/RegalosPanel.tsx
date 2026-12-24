'use client'
// GIFT CARDS (dentro de Servicios, debajo de Cupones): crear una tarjeta de regalo en pocos pasos, compartirla y ver si ya la usaron.
// Se abre desde el botón «Nuevo → Gift card» de Servicios (prop `pedido`: cada vez que cambia, se abre la hoja de crear).
// Cada gift card crea SU PROPIO cupón (código REGALOxxxxxx, 1 uso): no hace falta crear un cupón antes.
//
// QUÉ HACE, PASO A PASO
// 0. «Nuevo → Gift card» en Servicios cambia `pedido` → si todavía está cargando, espera y después abre la hoja.
// 1. Carga plan, perfil (nombre, slug, WhatsApp), servicios activos (en el orden de Servicios) y los regalos con su estado.
// 2. «Crear regalo» abre una hoja desde abajo: qué regala (un servicio o un % de descuento), para quién, de parte de
//    quién, la cartita, hasta cuándo vale y (opcional) los mensajes de las 3 cartas. Todo viene pre-armado.
// 3. Al crear: la base arma cupón + regalo juntos (luma_crear_regalo) y la hoja muestra el link con
//    Compartir por WhatsApp · Copiar link · Ver cómo se ve.
// 4. Cada regalo de la lista: estado (Sin usar / Reservando ahora / Ya lo usó / Vencido / Archivado), compartir,
//    copiar link, ver, editar textos y archivar (archivar apaga el código).
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// 1-2. Doble toque o spam en Crear / Guardar / Archivar → useAccionUnica (candado inmediato) + botón deshabilitado.
// 3. Cargando → texto de carga; la lista aparece cuando está todo.
// 4. Falla la carga → estado de error con «Reintentar».
// 5. Sin internet al crear → la base no recibe nada o lo recibe entero (todo o nada): aviso y se puede reintentar.
// 6. Sin regalos → estado vacío que explica y lleva a crear. Sin servicios activos → solo descuento, con link a Servicios.
// 7. Muchos regalos → lista con scroll; archivados aparte y plegados.
// 8. Datos null (nombre, slug, servicio borrado) → textos por defecto, nunca "undefined".
// 9. Nombres o mensajes larguísimos → límites de largo en los campos (y en la base) + overflow-wrap.
// 10. Tema oscuro → colores por variables del panel.
// 11. Celu, tablet acostada, compu → grilla que se apila; hoja que sube desde abajo.
// 12. Sesión vencida o plan Básico → la base no deja crear (y la pantalla lo explica con el botón para pasar a Premium).
// 13. Recargar a mitad de crear → no se guardó nada (todo o nada); al recargar se ve la lista real.
// 14. Dos pestañas → cada acción vuelve a leer la lista; archivar dos veces no rompe (ya estaba archivado).
// 15. SQL todavía sin correr → aviso claro (no una pantalla rota).
// 16. Accesibilidad → botones reales con nombre, chips con aria-pressed, foco visible, áreas de 44 px.
// 17. Fechas → el vencimiento se calcula en hora de Argentina; el estado "vencido" también.
// 18. Sin WhatsApp en el celu/compu → el link de WhatsApp abre la web; además está Copiar link.
// 20. Tocar «Gift card» antes de que termine de cargar → se guarda el pedido y la hoja se abre al terminar (una sola vez).
// 21. Plan Básico toca «Gift card» → hoja que explica que es de Premium, con el botón para pasarse (no un error).
// 19. Copiar bloqueado por el navegador → aviso "copialo a mano" y el link queda a la vista para seleccionar.
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Gift, Plus, Copy, ExternalLink, Pencil, Archive, MessageCircle, Lock, ChevronDown } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { toast } from '@/components/ToastProvider'
import HojaInferior from '@/components/HojaInferior'
import { calcularAcceso } from '@/lib/acceso'
import { ordenarServicios } from '@/lib/ordenServicios'
import { useAccionUnica } from '@/lib/useAccionUnica'
import {
  CARTAS_DEFAULT, MENSAJE_DEFAULT, TITULO_DEFAULT, LARGOS, OPCIONES_VENCE, estadoRegalo, fechaLarga, fechaVence,
  linkRegalo, mensajeCompartir, queRegala, limpiarTextos, NOMBRE_ESTADO, type EstadoRegalo, type TipoRegalo,
} from '@/lib/regalos'

type Regalo = {
  id: string; clave: string; cupon_id: string; tipo: TipoRegalo; servicio_id: string | null; porcentaje: number
  de_nombre: string; para_nombre: string; titulo: string; mensaje: string; cartas: unknown; vence_el: string | null
  archivado: boolean; created_at: string
}
type Servicio = { id: string; nombre: string; activo: boolean; orden?: number | null; created_at?: string }
type Fila = Regalo & { estado: EstadoRegalo; codigo: string; servicioNombre: string; servicioApagado: boolean }

const PORCENTAJES = [10, 15, 20, 30, 50]
const vacio = () => ({ tipo: 'servicio' as TipoRegalo, servicio: '', porcentaje: 20, para: '', de: '', titulo: TITULO_DEFAULT, mensaje: MENSAJE_DEFAULT, vence: '3', cartas: [...CARTAS_DEFAULT], verCartas: false })

const COLOR_ESTADO: Record<EstadoRegalo, { fondo: string; txt: string }> = {
  disponible: { fondo: 'var(--green-light)', txt: '#047857' },
  reservado: { fondo: 'var(--amber-light)', txt: '#B45309' },
  usado: { fondo: 'var(--accent-light)', txt: 'var(--accent-deep)' },
  vencido: { fondo: 'var(--red-light)', txt: '#B91C1C' },
  archivado: { fondo: 'var(--border-light)', txt: 'var(--text-muted)' },
}

function mensajeError(m: string): string {
  if (/plan/.test(m)) return 'Los regalos son de Luma Premium.'
  if (/servicio/.test(m)) return 'Ese servicio ya no está activo. Elegí otro.'
  if (/porcentaje/.test(m)) return 'El descuento tiene que ser entre 5% y 90%.'
  if (/sin_sesion|JWT|session/i.test(m)) return 'Tu sesión venció. Volvé a entrar.'
  return 'No se pudo crear el regalo. Revisá tu conexión y probá de nuevo.'
}

export default function RegalosPanel({ pedido = 0 }: { pedido?: number }) {
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<'' | 'red' | 'sin_sql'>('')
  const [nivel, setNivel] = useState<'premium' | 'basico' | 'sin_acceso'>('premium')
  const [perfil, setPerfil] = useState<{ nombre: string; slug: string }>({ nombre: '', slug: '' })
  const [servicios, setServicios] = useState<Servicio[]>([])
  const [filas, setFilas] = useState<Fila[]>([])
  const [hoja, setHoja] = useState<null | { modo: 'crear' } | { modo: 'premium' } | { modo: 'sin_sql' } | { modo: 'editar'; fila: Fila } | { modo: 'listo'; clave: string; para: string }>(null)
  const [form, setForm] = useState(vacio())
  const [verArchivados, setVerArchivados] = useState(false)
  const { correr, ocupado } = useAccionUnica()
  const origen = typeof window !== 'undefined' ? window.location.origin : 'https://lumaapp.lat'

  useEffect(() => { cargar() }, [])
  // pedido desde «Nuevo → Gift card»: si está cargando, queda anotado y se resuelve al terminar
  const [quiereCrear, setQuiereCrear] = useState(false)
  useEffect(() => { if (pedido) setQuiereCrear(true) }, [pedido])
  useEffect(() => {
    if (!quiereCrear || cargando) return
    setQuiereCrear(false)
    if (error === 'sin_sql') setHoja({ modo: 'sin_sql' })
    else if (nivel !== 'premium') setHoja({ modo: 'premium' })
    else abrirCrear()
  }, [quiereCrear, cargando]) // eslint-disable-line react-hooks/exhaustive-deps

  async function cargar() {
    setCargando(true); setError('')
    try {
      const s = createClient()
      const { data: { user } } = await s.auth.getUser()
      if (!user) { setError('red'); return }
      const [{ data: sub }, { data: p }, { data: sv }, { data: rg, error: er }] = await Promise.all([
        s.from('subscriptions').select('status, plan, trial_ends_at, current_period_ends_at, mp_subscription_id').eq('user_id', user.id).maybeSingle(),
        s.from('therapist_profiles').select('nombre_profesional, slug').eq('user_id', user.id).maybeSingle(),
        s.from('services').select('*').eq('user_id', user.id).eq('activo', true),
        s.from('regalos').select('*').eq('terapeuta_id', user.id).order('created_at', { ascending: false }),
      ])
      setNivel(sub ? calcularAcceso(sub as any) : 'premium')
      setPerfil({ nombre: String(p?.nombre_profesional || '').trim(), slug: String(p?.slug || '') })
      const servs = ordenarServicios((sv || []) as Servicio[])
      setServicios(servs)
      if (er) { setError(/regalos|relation|schema cache|PGRST205|42P01/i.test(er.message + er.code) ? 'sin_sql' : 'red'); return }
      const lista = (rg || []) as Regalo[]
      const cupIds = lista.map(x => x.cupon_id)
      const [{ data: cups }, { data: usos }] = cupIds.length ? await Promise.all([
        s.from('cupones').select('id, codigo, activo, archivado').in('id', cupIds),
        s.from('cupon_usos').select('cupon_id, estado, expira_at').in('cupon_id', cupIds).neq('estado', 'liberado'),
      ]) : [{ data: [] }, { data: [] }] as any
      // el nombre del servicio se busca también entre los apagados (un regalo viejo puede ser de uno que ya no está activo)
      const faltan = lista.filter(x => x.servicio_id && !servs.some(z => z.id === x.servicio_id)).map(x => x.servicio_id!)
      const { data: viejos } = faltan.length ? await s.from('services').select('id, nombre').in('id', faltan) : { data: [] as any[] }
      const nombreServ = (id: string | null) => [...servs, ...(viejos || [])].find((z: any) => z.id === id)?.nombre || ''
      setFilas(lista.map(x => {
        const c = (cups || []).find((z: any) => z.id === x.cupon_id)
        const u = (usos || []).filter((z: any) => z.cupon_id === x.cupon_id)
        // regalo de una sesión cuyo servicio está apagado (o se borró): quien lo recibió no puede reservarlo → se avisa
        const servicioApagado = x.tipo === 'servicio' && !servs.some(z => z.id === x.servicio_id)
        return { ...x, codigo: c?.codigo || '', servicioNombre: nombreServ(x.servicio_id), servicioApagado, estado: estadoRegalo({ archivado: x.archivado || c?.archivado, vence_el: x.vence_el, cupon_activo: c ? c.activo : false }, u) }
      }))
    } catch (e) {
      console.error('regalos cargar:', e); setError('red')
    } finally { setCargando(false) }
  }

  function abrirCrear() {
    const f = vacio()
    f.de = perfil.nombre
    f.servicio = servicios[0]?.id || ''
    if (!servicios.length) f.tipo = 'porcentaje'
    setForm(f); setHoja({ modo: 'crear' })
  }
  function abrirEditar(fila: Fila) {
    const t = limpiarTextos({ de: fila.de_nombre, para: fila.para_nombre, titulo: fila.titulo, mensaje: fila.mensaje, cartas: fila.cartas })
    setForm({ ...vacio(), tipo: fila.tipo, para: t.para, de: t.de, titulo: t.titulo, mensaje: t.mensaje, cartas: t.cartas })
    setHoja({ modo: 'editar', fila })
  }

  const puedeCrear = form.tipo === 'servicio' ? !!form.servicio : form.porcentaje >= 5 && form.porcentaje <= 90

  async function crear() {
    await correr(async () => {
      if (!puedeCrear) { toast(form.tipo === 'servicio' ? 'Elegí qué servicio regalás.' : 'El descuento tiene que ser entre 5% y 90%.', 'error'); return }
      const t = limpiarTextos({ de: form.de, para: form.para, titulo: form.titulo, mensaje: form.mensaje, cartas: form.cartas })
      try {
        const { data, error } = await createClient().rpc('luma_crear_regalo', {
          p_tipo: form.tipo, p_servicio: form.tipo === 'servicio' ? form.servicio : null, p_porcentaje: form.tipo === 'porcentaje' ? form.porcentaje : null,
          p_de: t.de, p_para: t.para, p_titulo: t.titulo, p_mensaje: t.mensaje, p_cartas: t.cartas, p_vence: fechaVence(form.vence),
        })
        const r = data as any
        if (error || !r?.ok) { toast(mensajeError(error?.message || r?.motivo || ''), 'error'); return }
        setHoja({ modo: 'listo', clave: r.clave, para: t.para })
        cargar()
      } catch { toast(mensajeError(''), 'error') }
    })
  }

  async function guardarEdicion(fila: Fila, cerrar: () => void) {
    await correr(async () => {
      const t = limpiarTextos({ de: form.de, para: form.para, titulo: form.titulo, mensaje: form.mensaje, cartas: form.cartas })
      const { data, error } = await createClient().from('regalos')
        .update({ de_nombre: t.de, para_nombre: t.para, titulo: t.titulo, mensaje: t.mensaje, cartas: t.cartas }).eq('id', fila.id).select('id').maybeSingle()
      if (error || !data) { toast('No se pudo guardar. Revisá tu conexión y probá de nuevo.', 'error'); return }
      toast('Listo: el regalo ya muestra los cambios')
      cerrar(); cargar()
    })
  }

  async function archivar(fila: Fila) {
    if (!confirm(`¿Archivar el regalo${fila.para_nombre ? ` para ${fila.para_nombre}` : ''}? Su código deja de funcionar y no se puede volver a prender.`)) return
    await correr(async () => {
      const { error } = await createClient().from('regalos').update({ archivado: true }).eq('id', fila.id)
      if (error) { toast('No se pudo archivar. Probá de nuevo.', 'error'); return }
      toast('Regalo archivado'); cargar()
    })
  }

  async function copiar(texto: string, aviso: string) {
    try { await navigator.clipboard.writeText(texto); toast(aviso) }
    catch { toast(`No se pudo copiar solo. Copialo a mano: ${texto}`, 'error') }
  }
  const wa = (para: string, clave: string) => `https://wa.me/?text=${encodeURIComponent(mensajeCompartir(para, linkRegalo(origen, clave)))}`

  const vivos = useMemo(() => filas.filter(f => f.estado !== 'archivado'), [filas])
  const archivados = useMemo(() => filas.filter(f => f.estado === 'archivado'), [filas])
  const premium = nivel === 'premium'

  // ── pantallas ──
  return (
    <div className="rgp" id="gift-cards">
      <style>{`
        @font-face{font-family:'Avigea';src:url('/fonts/Avigea.ttf') format('truetype');font-display:swap}
        .rgp{background:var(--bg-card);border:0.5px solid var(--border-light);border-radius:18px;padding:18px;margin:0 0 20px;color:var(--text-primary)}
        .rgp-tit{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:800}
        .rgp-nota{font-size:12.5px;color:var(--text-muted);margin-top:4px;line-height:1.5}
        .rgp .rgp-card{background:var(--bg-input);box-shadow:none}
        .rgp *{box-sizing:border-box}
        .rgp-cab{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:12px}
        .rgp-cab h1{font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;font-size:34px;margin:0;line-height:1}
        .rgp-cab p{margin:3px 0 0;font-size:12px;color:var(--text-secondary);max-width:520px;line-height:1.5}
        .rgp-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 18px;border-radius:14px;border:none;background:var(--accent-strong);color:#fff;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer;text-decoration:none}
        .rgp-btn[disabled]{opacity:.55;cursor:default}
        .rgp-btn-sec{background:var(--bg-card);color:var(--text-primary);border:1px solid var(--border)}
        .rgp-btn:focus-visible,.rgp-chip:focus-visible,.rgp-mini:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
        .rgp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:12px}
        .rgp-card{background:var(--bg-card);border:1px solid var(--border-light);border-radius:18px;padding:16px;box-shadow:var(--shadow-card);display:flex;flex-direction:column;gap:10px;min-width:0}
        .rgp-card-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
        .rgp-para{font-family:'Cormorant Garamond',serif;font-size:22px;font-weight:600;line-height:1.1;overflow-wrap:anywhere}
        .rgp-que{font-size:13px;color:var(--text-secondary);overflow-wrap:anywhere}
        .rgp-estado{flex-shrink:0;font-size:11px;font-weight:700;border-radius:999px;padding:4px 10px;white-space:nowrap}
        .rgp-meta{font-size:12px;color:var(--text-muted);display:flex;gap:8px;flex-wrap:wrap}
        .rgp-acc{display:flex;gap:6px;flex-wrap:wrap;margin-top:2px}
        .rgp-mini{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 11px;border-radius:10px;border:1px solid var(--border);background:transparent;color:var(--text-primary);font-family:inherit;font-size:12.5px;font-weight:600;cursor:pointer;text-decoration:none}
        .rgp-mini[disabled]{opacity:.5;cursor:default}
        .rgp-vacio{background:var(--bg-card);border:1px dashed var(--border);border-radius:20px;padding:36px 20px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px}
        .rgp-vacio-ico{width:58px;height:58px;border-radius:18px;background:var(--accent-light);color:var(--accent-deep);display:flex;align-items:center;justify-content:center}
        .rgp-vacio h2{font-family:'Cormorant Garamond',serif;font-size:24px;margin:4px 0 0}
        .rgp-vacio p{font-size:13px;color:var(--text-secondary);max-width:420px;line-height:1.55;margin:0}
        .rgp-sec{font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--text-muted);margin:22px 0 10px;display:flex;align-items:center;gap:6px;background:none;border:none;cursor:pointer;font-family:inherit;padding:0}
        /* formulario */
        .rgp-f{display:flex;flex-direction:column;gap:16px;padding-bottom:6px}
        .rgp-f label,.rgp-lbl{font-size:12px;font-weight:700;color:var(--text-secondary);display:block;margin-bottom:6px}
        .rgp-f input,.rgp-f textarea,.rgp-f select{width:100%;min-height:44px;border:1px solid var(--border);border-radius:12px;background:var(--bg-input);color:var(--text-primary);font-family:inherit;font-size:15px;padding:10px 12px}
        .rgp-f textarea{min-height:96px;resize:vertical;line-height:1.45}
        .rgp-chips{display:flex;gap:8px;flex-wrap:wrap}
        .rgp-chip{min-height:40px;padding:0 14px;border-radius:999px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-primary);font-family:inherit;font-size:13.5px;font-weight:600;cursor:pointer}
        .rgp-chip[aria-pressed="true"]{background:var(--accent-strong);border-color:var(--accent-strong);color:#fff}
        .rgp-dos{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .rgp-ayuda{font-size:11.5px;color:var(--text-muted);margin-top:5px;line-height:1.45}
        .rgp-cuenta{font-size:11px;color:var(--text-muted);text-align:right;margin-top:3px}
        .rgp-listo{display:flex;flex-direction:column;gap:12px;align-items:stretch;text-align:center;padding:6px 0 4px}
        .rgp-listo-ico{width:64px;height:64px;margin:0 auto;border-radius:50%;background:var(--accent-light);color:var(--accent-deep);display:flex;align-items:center;justify-content:center}
        .rgp-link{font-size:13px;background:var(--bg-input);border:1px solid var(--border);border-radius:12px;padding:12px;word-break:break-all;user-select:all;color:var(--text-primary)}
        .rgp-bloqueo{background:var(--bg-card);border:1px solid var(--border-light);border-radius:20px;padding:26px 20px;display:flex;flex-direction:column;gap:10px;align-items:flex-start;max-width:560px}
        @media(max-width:768px){.rgp-dos{grid-template-columns:1fr}}
      `}</style>

      <div className="rgp-cab">
        <div>
          <div className="rgp-tit"><Gift size={16} /> Gift cards{!premium && <Lock size={13} style={{ opacity: .6 }} />}</div>
          <p>{premium ? 'Tarjetas de regalo con el diseño de tu página: una sesión o un descuento, con tu cartita. Cada una trae su propio código de un solo uso.' : 'Con Premium armás tarjetas de regalo con el diseño de tu página: una sesión o un descuento, con tu cartita y un link para compartir.'}</p>
        </div>
        {!premium && !cargando && !error && <Link href="/suscripcion" className="rgp-mini">Pasar a Premium</Link>}
        {premium && !cargando && !error && <button type="button" className="rgp-btn" style={{ minHeight: 38, fontSize: 12.5, padding: '0 14px', borderRadius: 11, whiteSpace: 'nowrap' }} onClick={abrirCrear}><Plus size={14} />Crear gift card</button>}
      </div>

      {cargando ? (
        <div className="rgp-nota">Cargando gift cards…</div>
      ) : error === 'sin_sql' ? (
        <div className="rgp-nota">Las gift cards todavía no están activadas. Probá de nuevo en un rato.</div>
      ) : error ? (
        <div className="rgp-nota">No pudimos cargar tus gift cards. <button type="button" className="rgp-mini" onClick={cargar} style={{ marginLeft: 6 }}>Reintentar</button></div>
      ) : (<>
        {vivos.length === 0 ? (
          premium && <div className="rgp-nota">Todavía no tenés gift cards. Creá una desde <b>Nuevo → Gift card</b>.</div>
        ) : (
          <div className="rgp-grid">
            {vivos.map(f => <Tarjeta key={f.id} f={f} />)}
          </div>
        )}
        {archivados.length > 0 && (<>
          <button type="button" className="rgp-sec" onClick={() => setVerArchivados(v => !v)} aria-expanded={verArchivados}>
            Archivadas ({archivados.length}) <ChevronDown size={14} style={{ transform: verArchivados ? 'rotate(180deg)' : 'none' }} />
          </button>
          {verArchivados && <div className="rgp-grid">{archivados.map(f => <Tarjeta key={f.id} f={f} />)}</div>}
        </>)}
      </>)}

      {/* hoja: crear / editar / listo */}
      {hoja && (
        <HojaInferior alto="alta" onCerrar={() => setHoja(null)}
          titulo={hoja.modo === 'premium' || hoja.modo === 'sin_sql' ? 'Gift cards' : hoja.modo === 'crear' ? 'Nueva gift card' : hoja.modo === 'editar' ? 'Editar textos' : 'Tu regalo está listo'}
          pie={hoja.modo === 'listo' || hoja.modo === 'premium' || hoja.modo === 'sin_sql' ? undefined : (cerrar => (
            <button type="button" className="rgp-btn" style={{ width: '100%' }} disabled={ocupado || (hoja.modo === 'crear' && !puedeCrear)}
              onClick={() => hoja.modo === 'crear' ? crear() : hoja.modo === 'editar' ? guardarEdicion(hoja.fila, cerrar) : undefined}>
              {ocupado ? 'Guardando…' : hoja.modo === 'crear' ? 'Crear gift card' : 'Guardar cambios'}
            </button>
          ))}>
          {cerrar => hoja.modo === 'premium' ? (
            <div className="rgp-listo">
              <div className="rgp-listo-ico"><Lock size={26} /></div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>Las gift cards son de Luma Premium</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>Regalá una sesión o un descuento con el diseño de tu página y tu cartita. Quien la recibe reserva con el regalo ya aplicado.</div>
              <Link href="/suscripcion" className="rgp-btn">Pasar a Premium</Link>
            </div>
          ) : hoja.modo === 'sin_sql' ? (
            <div className="rgp-listo"><div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Las gift cards todavía no están activadas. Probá de nuevo en un rato.</div></div>
          ) : hoja.modo === 'listo' ? (
            <div className="rgp-listo">
              <div className="rgp-listo-ico"><Gift size={30} /></div>
              <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Mandale este link{hoja.para ? ` a ${hoja.para}` : ''}. Lo abre y ve tu regalo con el diseño de tu página. El código ya viene adentro: no hace falta crear un cupón.</div>
              <div className="rgp-link">{linkRegalo(origen, hoja.clave)}</div>
              <a className="rgp-btn" href={wa(hoja.para, hoja.clave)} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} />Compartir por WhatsApp</a>
              <div className="rgp-dos">
                <button type="button" className="rgp-btn rgp-btn-sec" onClick={() => copiar(linkRegalo(origen, hoja.clave), 'Link copiado')}><Copy size={15} />Copiar link</button>
                <a className="rgp-btn rgp-btn-sec" href={`/regalo/${hoja.clave}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} />Ver cómo se ve</a>
              </div>
              <button type="button" className="rgp-mini" style={{ alignSelf: 'center', border: 'none' }} onClick={cerrar}>Listo</button>
            </div>
          ) : (
            <div className="rgp-f">
              {hoja.modo === 'crear' && (<>
                <div>
                  <span className="rgp-lbl">¿Qué regalás?</span>
                  <div className="rgp-chips">
                    <button type="button" className="rgp-chip" aria-pressed={form.tipo === 'servicio'} disabled={!servicios.length} onClick={() => setForm({ ...form, tipo: 'servicio' })}>Una sesión</button>
                    <button type="button" className="rgp-chip" aria-pressed={form.tipo === 'porcentaje'} onClick={() => setForm({ ...form, tipo: 'porcentaje' })}>Un descuento</button>
                  </div>
                  {!servicios.length && <div className="rgp-ayuda">Para regalar una sesión, primero activá un servicio en <Link href="/services" style={{ color: 'var(--accent)' }}>Servicios</Link>.</div>}
                </div>
                {form.tipo === 'servicio' ? (
                  <div>
                    <label htmlFor="rg-serv">Servicio</label>
                    <select id="rg-serv" value={form.servicio} onChange={e => setForm({ ...form, servicio: e.target.value })}>
                      {servicios.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                    </select>
                    <div className="rgp-ayuda">Queda en $0: quien lo recibe reserva ese servicio sin pagar.</div>
                  </div>
                ) : (
                  <div>
                    <span className="rgp-lbl">Descuento</span>
                    <div className="rgp-chips">
                      {PORCENTAJES.map(p => <button key={p} type="button" className="rgp-chip" aria-pressed={form.porcentaje === p} onClick={() => setForm({ ...form, porcentaje: p })}>{p}%</button>)}
                    </div>
                    <div className="rgp-ayuda">En la sesión que elija. ¿Otro? <input aria-label="Otro porcentaje" type="number" min={5} max={90} value={form.porcentaje} style={{ width: 80, minHeight: 34, display: 'inline-block', padding: '4px 8px', marginLeft: 4 }}
                      onChange={e => setForm({ ...form, porcentaje: Math.round(Number(e.target.value) || 0) })} />%</div>
                    {(form.porcentaje < 5 || form.porcentaje > 90) && <div className="rgp-ayuda" style={{ color: 'var(--red)' }}>Tiene que ser entre 5% y 90%.</div>}
                  </div>
                )}
              </>)}
              {hoja.modo === 'editar' && (
                <div className="rgp-ayuda" style={{ marginTop: 0 }}>Podés cambiar los textos. Lo que regala y el código no cambian.</div>
              )}
              <div className="rgp-dos">
                <div>
                  <label htmlFor="rg-para">Para</label>
                  <input id="rg-para" value={form.para} maxLength={LARGOS.nombre} placeholder="Ej: Sofi" onChange={e => setForm({ ...form, para: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="rg-de">De parte de</label>
                  <input id="rg-de" value={form.de} maxLength={LARGOS.nombre} placeholder="Tu nombre" onChange={e => setForm({ ...form, de: e.target.value })} />
                </div>
              </div>
              <div>
                <label htmlFor="rg-msj">Tu cartita</label>
                <textarea id="rg-msj" value={form.mensaje} maxLength={LARGOS.mensaje} onChange={e => setForm({ ...form, mensaje: e.target.value })} />
                <div className="rgp-cuenta">{form.mensaje.length}/{LARGOS.mensaje}</div>
              </div>
              <div>
                <label htmlFor="rg-tit">Título</label>
                <input id="rg-tit" value={form.titulo} maxLength={LARGOS.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })} />
              </div>
              {hoja.modo === 'crear' && (
                <div>
                  <span className="rgp-lbl">¿Hasta cuándo vale?</span>
                  <div className="rgp-chips">
                    {OPCIONES_VENCE.map(o => <button key={o.id} type="button" className="rgp-chip" aria-pressed={form.vence === o.id} onClick={() => setForm({ ...form, vence: o.id })}>{o.nombre}</button>)}
                  </div>
                  <div className="rgp-ayuda">{fechaVence(form.vence) ? `Vale hasta el ${fechaLarga(fechaVence(form.vence))}. Se usa una sola vez.` : 'Vale siempre. Se usa una sola vez.'}</div>
                </div>
              )}
              <div>
                <button type="button" className="rgp-sec" style={{ margin: 0 }} onClick={() => setForm({ ...form, verCartas: !form.verCartas })} aria-expanded={form.verCartas}>
                  Mensajes de las 3 cartas <ChevronDown size={14} style={{ transform: form.verCartas ? 'rotate(180deg)' : 'none' }} />
                </button>
                {!form.verCartas && <div className="rgp-ayuda">Ya vienen escritos. Quien recibe el regalo elige una carta y lee su mensaje.</div>}
                {form.verCartas && [0, 1, 2].map(i => (
                  <div key={i} style={{ marginTop: 10 }}>
                    <label htmlFor={`rg-c${i}`}>Carta {i + 1}</label>
                    <input id={`rg-c${i}`} value={form.cartas[i]} maxLength={LARGOS.carta}
                      onChange={e => { const c = [...form.cartas]; c[i] = e.target.value; setForm({ ...form, cartas: c }) }} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </HojaInferior>
      )}
    </div>
  )

  function Tarjeta({ f }: { f: Fila }) {
    const col = COLOR_ESTADO[f.estado]
    const link = linkRegalo(origen, f.clave)
    const vivo = f.estado === 'disponible' || f.estado === 'reservado'
    return (
      <div className="rgp-card">
        <div className="rgp-card-top">
          <div style={{ minWidth: 0 }}>
            <div className="rgp-para">{f.para_nombre ? `Para ${f.para_nombre}` : 'Para vos'}</div>
            <div className="rgp-que">{queRegala(f.tipo, f.porcentaje, f.servicioNombre)}</div>
            {f.servicioApagado && (f.estado === 'disponible' || f.estado === 'reservado') && (
              <div role="note" style={{ fontSize: '12.5px', lineHeight: 1.45, color: '#92400E', background: '#FEF3C7', borderRadius: '8px', padding: '6px 9px', marginTop: '6px' }}>
                {f.servicioNombre ? `«${f.servicioNombre}» está apagado` : 'El servicio de este regalo ya no está'}: quien lo recibió no puede reservarlo. Prendelo en Servicios o archivá este regalo y armá otro.
              </div>
            )}
          </div>
          <span className="rgp-estado" style={{ background: col.fondo, color: col.txt }}>{NOMBRE_ESTADO[f.estado]}</span>
        </div>
        <div className="rgp-meta">
          {f.codigo && <span>Código {f.codigo}</span>}
          <span>{f.vence_el ? `Vence el ${fechaLarga(f.vence_el)}` : 'Sin vencimiento'}</span>
        </div>
        <div className="rgp-acc">
          {vivo && <a className="rgp-mini" href={wa(f.para_nombre, f.clave)} target="_blank" rel="noopener noreferrer" aria-label={`Compartir por WhatsApp el regalo para ${f.para_nombre || 'vos'}`}><MessageCircle size={14} />Compartir</a>}
          <button type="button" className="rgp-mini" onClick={() => copiar(link, 'Link copiado')}><Copy size={14} />Link</button>
          <a className="rgp-mini" href={`/regalo/${f.clave}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} />Ver</a>
          {f.estado !== 'archivado' && f.estado !== 'usado' && <button type="button" className="rgp-mini" onClick={() => abrirEditar(f)}><Pencil size={14} />Editar</button>}
          {vivo && <button type="button" className="rgp-mini" disabled={ocupado} onClick={() => archivar(f)} aria-label={`Archivar el regalo para ${f.para_nombre || 'vos'}`}><Archive size={14} />Archivar</button>}
        </div>
      </div>
    )
  }
}
