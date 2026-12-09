'use client'
// Cápsula del tiempo · pantalla. Enero: armarla (camino de 12 consignas). Después: guardada. 1/12: se abre de a una.
//
// QUÉ DEBE HACER, PASO A PASO
// 1. Pedir al servidor qué se puede ver hoy (/api/capsula). Mientras tanto, esqueleto gris que late.
// 2. Creación (1 al 15/01): camino vertical con las 12 consignas; cada una se despliega para escribir; la que sigue late;
//    "N de 12"; se guarda sola 2 s después de dejar de escribir ("Guardado ✓"). Fotos solo en la 1 y la 2.
// 3. "Cerrar mi cápsula" → confirmación clara → sello que se estampa → "Tu cápsula quedó guardada".
// 4. Cerrada antes del 1/12: solo una tarjeta discreta, sin contenido (el servidor ni lo manda).
// 5. Desde el 1/12: "Abrir mi cápsula" → las respuestas se revelan de a una con el camino animado; la carta final al último.
//
// LAS FORMAS DE ROMPERSE Y CÓMO SE EVITAN
//  1-2. Doble toque / spam: useAccionUnica en crear, sellar y fotos; el guardado automático junta los cambios.
//  3-4. Carga lenta o error: esqueleto y "Reintentar"; nunca pantalla en blanco.
//  5.   Sin conexión: lo escrito queda en el aparato (localStorage) y se avisa "Sin conexión: se guarda cuando vuelva".
//  6.   Vacía: se puede cerrar con lo que haya (se avisa cuántas faltan); la carta vacía en diciembre dice "Esta la dejaste en blanco".
//  7.   Mucho texto: tope por consigna con contador; no deja escribir de más (nunca recorta en silencio).
//  8.   Foto pesada o formato raro: se achica en el celu (lado mayor 1600 px); si no se puede leer, se explica qué hacer.
//  9.   Textos larguísimos: se muestran tal cual (pre-wrap + overflow-wrap), nunca como código.
//  10.  Modo oscuro: variables (--cp-*) con versión oscura.
//  11.  Celu chico: una columna, botones de 44 px o más.
//  12.  Sesión vencida: "Entrá de nuevo"; plan vencido o de baja: igual puede escribir y abrir (no se revisa el plan).
//  13.  Cerrar a mitad / recargar: todo se guarda solo; al volver se abre en la primera sin contestar.
//  14.  Dos dispositivos: cada guardado lleva versión; si cambió, pregunta con cuál quedarse.
//  15.  La fuente no carga: Fraunces → Georgia; Nunito → system-ui.
//  16.  Accesibilidad: botones reales, aria-expanded en cada consigna, etiquetas, foco visible, sin animaciones si se pide.
//  17.  El 15/01 a las 23:59 la está escribiendo: el servidor rechaza los cambios ("ya se cerró") y la pantalla lo explica.
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'
import { useAccionUnica } from '@/lib/useAccionUnica'
import { achicarCaptura } from '@/lib/imagenCaptura'
import { toast } from '@/components/ToastProvider'
import { CONSIGNAS, METAS, contestadas, type Respuestas } from '@/lib/capsula'

type Vista = {
  fase: 'creacion' | 'guardada' | 'apertura'; cierreMs: number; abreMs: number
  capsula: null | { estado: 'borrador' | 'sellada'; version: number; selladaAuto: boolean; contestadas: number; respuestas?: Respuestas; fotos?: (string | null)[] }
}
type Carga = 'cargando' | 'listo' | 'no' | 'sesion' | 'error'
const CLAVE_LOCAL = 'luma-capsula-2027-borrador'
const CLAVE_LEIDAS = 'luma-capsula-2027-leidas'

async function token() { const { data } = await createClient().auth.getSession(); return data.session?.access_token || '' }
type Resp = { ok?: boolean; motivo?: string; version?: number; otra?: { respuestas: Respuestas; version: number }; token?: string; path?: string; url?: string }
async function api(metodo: 'GET' | 'POST', body?: unknown): Promise<{ status: number; j: Resp | null }> {
  try {
    const t = await token()
    if (!t) return { status: 401, j: null }
    const r = await fetch('/api/capsula', { method: metodo, cache: 'no-store', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    return { status: r.status, j: await r.json().catch(() => null) }
  } catch { return { status: 0, j: null } }
}

export default function Capsula() {
  const [carga, setCarga] = useState<Carga>('cargando')
  const [v, setV] = useState<Vista | null>(null)
  const cargar = useCallback(async () => {
    const { status, j } = await api('GET')
    if (status === 200 && j?.ok) { setV(j as unknown as Vista); setCarga('listo') }
    else setCarga(status === 404 ? 'no' : status === 401 ? 'sesion' : 'error')
  }, [])
  useEffect(() => { document.title = 'Cápsula del tiempo · Luma'; api('GET').then(({ status, j }) => {
    if (status === 200 && j?.ok) { setV(j as unknown as Vista); setCarga('listo') } else setCarga(status === 404 ? 'no' : status === 401 ? 'sesion' : 'error')
  }) }, [])

  return (
    <div className="cp">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT@9..144,700..900,100&family=Nunito:wght@500;700;800;900&display=swap" />
      <style>{ESTILOS}</style>
      <div className="cp-in">
        <Link href="/dashboard" className="cp-volver">← Inicio</Link>
        {carga === 'cargando' && <div aria-busy="true" aria-label="Cargando">{[70, 120, 90, 90, 90].map((h, i) => <div key={i} className="cp-esq" style={{ height: h }} />)}</div>}
        {carga === 'no' && <Mensaje titulo="Esta página no existe" texto="Volvé al Inicio para seguir con lo tuyo." />}
        {carga === 'sesion' && <Mensaje titulo="Tu sesión se cerró" texto="Entrá de nuevo a tu cuenta." boton={<a className="cp-btn" href="/auth/login">Entrar</a>} />}
        {carga === 'error' && <Mensaje titulo="No pudimos abrir esto ahora" texto="Revisá tu conexión. Lo que escribiste está guardado." boton={<button className="cp-btn" onClick={() => { setCarga('cargando'); cargar() }}>Reintentar</button>} />}
        {carga === 'listo' && v && (
          !v.capsula ? <Inicio onCreada={cargar} />
          : v.capsula.estado === 'borrador' && v.fase === 'creacion' ? <Armar v={v} onSellada={cargar} />
          : v.capsula.respuestas ? <Abrir v={v} />
          : <Guardada v={v} />
        )}
      </div>
    </div>
  )
}

function Mensaje({ titulo, texto, boton }: { titulo: string; texto: string; boton?: React.ReactNode }) {
  return <div className="cp-card cp-entra" style={{ textAlign: 'center', alignItems: 'center' }}><div className="cp-f" style={{ fontSize: 26 }}>{titulo}</div><div className="cp-gris">{texto}</div>{boton}</div>
}

function Inicio({ onCreada }: { onCreada: () => void }) {
  const { correr, ocupado } = useAccionUnica(600)
  const [error, setError] = useState('')
  return (
    <div className="cp-col cp-entra">
      <div className="cp-eyebrow">Luma · Cápsula del tiempo</div>
      <h1 className="cp-f cp-h1">Escribite a vos dentro de un año</h1>
      <div className="cp-gris" style={{ fontSize: 16 }}>Del 1 al 15 de enero la armás. El 1 de diciembre se abre. Hasta entonces, nadie puede verla, ni siquiera vos.</div>
      <div className="cp-oscura">
        <div className="cp-f" style={{ fontSize: 24 }}>12 consignas, a tu ritmo</div>
        <div style={{ fontWeight: 700, lineHeight: 1.5, color: 'var(--cp-crema2)' }}>Dos fotos, algunos números y tres cartitas para tu yo del futuro. Se guarda sola y podés dejarla a medias.</div>
        <button className="cp-btn cp-btn-oro cp-late" disabled={ocupado} onClick={() => correr(async () => {
          setError('')
          const { status } = await api('POST', { accion: 'crear' })
          if (status === 200) onCreada(); else setError(status === 403 ? 'La cápsula ya se cerró para este año.' : 'No pudimos empezarla. Probá de nuevo.')
        })}>{ocupado ? 'Preparando…' : 'Empezar mi cápsula'}</button>
        {error && <div role="alert" style={{ fontWeight: 800 }}>{error}</div>}
      </div>
    </div>
  )
}

// ── Armarla ─────────────────────────────────────────────────────────────────────────────────────
function Armar({ v, onSellada }: { v: Vista; onSellada: () => void }) {
  const cap = v.capsula!
  const inicial = (() => {
    try { const loc = JSON.parse(localStorage.getItem(CLAVE_LOCAL) || 'null'); if (loc && loc.version === cap.version) return loc.respuestas as Respuestas } catch {}
    return cap.respuestas || {}
  })()
  const [resp, setResp] = useState<Respuestas>(inicial)
  const [fotos, setFotos] = useState<(string | null)[]>(cap.fotos || [null, null])
  const [estado, setEstado] = useState<'guardado' | 'pendiente' | 'guardando' | 'sinred' | 'error' | 'cerrada'>('guardado')
  const [conflicto, setConflicto] = useState<{ respuestas: Respuestas; version: number } | null>(null)
  const hechas = contestadas(resp, fotos)
  const primeraSin = CONSIGNAS.find(c => !hechas.has(c.n))?.n || 0
  const [abierta, setAbierta] = useState<number>(primeraSin || 1)
  const [paso, setPaso] = useState<'edit' | 'conf' | 'sellando' | 'sellada'>('edit')
  const version = useRef(cap.version)
  const respRef = useRef(resp)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const guardando = useRef(false)
  const repetir = useRef(false)
  const { correr, ocupado } = useAccionUnica(600)

  const guardar = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
    if (guardando.current) { repetir.current = true; return } // al terminar el guardado en curso, se vuelve a guardar
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { setEstado('sinred'); return }
    guardando.current = true
    setEstado('guardando')
    const { status, j } = await api('POST', { accion: 'guardar', respuestas: respRef.current, version: version.current })
    guardando.current = false
    if (repetir.current && status === 200) { repetir.current = false; version.current = j?.version ?? version.current; timer.current = setTimeout(() => window.dispatchEvent(new Event('luma-capsula-guardar')), 300) }
    if (status === 200 && j?.ok) {
      version.current = j.version ?? version.current
      try { localStorage.removeItem(CLAVE_LOCAL) } catch {}
      setEstado('guardado')
    } else if (status === 409 && j?.otra) { setConflicto(j.otra); setEstado('error') }
    else if (status === 403) setEstado('cerrada')
    else setEstado(status === 0 ? 'sinred' : 'error')
  }, [])

  const cambiar = (n: number, valor: string | Record<string, string>) => {
    const nuevo = { ...respRef.current, [String(n)]: valor }
    respRef.current = nuevo; setResp(nuevo); setEstado('pendiente')
    try { localStorage.setItem(CLAVE_LOCAL, JSON.stringify({ version: version.current, respuestas: nuevo })) } catch {}
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { guardar() }, 2000)
  }

  useEffect(() => {
    const online = () => guardar()
    const otraVez = () => guardar()
    window.addEventListener('luma-capsula-guardar', otraVez)
    const oculta = () => { if (document.visibilityState === 'hidden' && timer.current) guardar() }
    window.addEventListener('online', online); document.addEventListener('visibilitychange', oculta)
    return () => { window.removeEventListener('online', online); window.removeEventListener('luma-capsula-guardar', otraVez); document.removeEventListener('visibilitychange', oculta) }
  }, [guardar])

  const subirFoto = (n: number, archivo: File) => correr(async () => {
    try {
      const blob = await achicarCaptura(archivo)
      const tipo = blob.type || 'image/jpeg'
      const u = await api('POST', { accion: 'foto_url', n, tipo, tamano: blob.size })
      if (u.status !== 200 || !u.j?.token) { toast(u.j?.motivo === 'pesada' ? 'La foto pesa más de 5 MB. Probá con una captura.' : u.j?.motivo === 'formato' ? 'Ese formato no se puede usar. Probá con una foto JPG o PNG.' : u.status === 403 ? 'La cápsula ya se cerró.' : 'No pudimos subir la foto. Probá de nuevo.', 'error'); return }
      const { error } = await createClient().storage.from('capsulas').uploadToSignedUrl(u.j.path || '', u.j.token, blob, { contentType: tipo })
      if (error) { toast('No pudimos subir la foto. Revisá tu conexión y probá de nuevo.', 'error'); return }
      const c = await api('POST', { accion: 'foto_confirmar', n, path: u.j.path })
      if (c.status !== 200 || !c.j?.url) { toast('No pudimos guardar la foto. Probá de nuevo.', 'error'); return }
      const url = c.j.url
      setFotos(f => { const x = [...f]; x[n - 1] = url; return x })
    } catch (e) { toast((e as Error)?.message || 'No pudimos leer esa foto. Probá con una captura de pantalla.', 'error') }
  })
  const quitarFoto = (n: number) => correr(async () => {
    if (!window.confirm('¿Sacar esta foto?')) return
    const { status } = await api('POST', { accion: 'foto_quitar', n })
    if (status === 200) setFotos(f => { const x = [...f]; x[n - 1] = null; return x })
    else toast('No se pudo sacar la foto. Probá de nuevo.', 'error')
  })

  const sellar = () => correr(async () => {
    if (timer.current || estado === 'pendiente') await guardar()
    const { status } = await api('POST', { accion: 'sellar' })
    if (status !== 200) { toast(status === 403 ? 'Tu cápsula ya está cerrada.' : 'No pudimos cerrarla. Probá de nuevo.', 'error'); return }
    try { localStorage.removeItem(CLAVE_LOCAL) } catch {}
    setPaso('sellando')
    setTimeout(() => setPaso('sellada'), 650)
  })

  const textoEstado = { guardado: 'Guardado ✓', pendiente: 'Guardando…', guardando: 'Guardando…', sinred: 'Sin conexión: se guarda cuando vuelva', error: 'No se guardó · tocá para reintentar', cerrada: 'La cápsula ya se cerró: no se pueden hacer cambios' }[estado]

  if (paso === 'sellando' || paso === 'sellada') return (
    <div className="cp-oscura cp-entra" style={{ alignItems: 'center', textAlign: 'center', padding: '44px 24px' }}>
      <div className={`cp-sello${paso === 'sellando' ? ' cp-estampa' : ''}`} aria-hidden="true">✦</div>
      {paso === 'sellada' && (<>
        <div className="cp-f cp-entra" style={{ fontSize: 28 }}>Tu cápsula quedó guardada</div>
        <div className="cp-entra" style={{ fontWeight: 700, color: 'var(--cp-crema2)', lineHeight: 1.5, maxWidth: 460 }}>Se abre el 1 de diciembre. Te vamos a avisar ese día. Mientras tanto nadie puede verla, ni siquiera vos.</div>
        <button className="cp-btn cp-btn-borde" onClick={onSellada}>Listo</button>
      </>)}
    </div>
  )

  return (
    <div className="cp-col">
      <div className="cp-oscura cp-entra" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 560 }}>
          <div className="cp-f" style={{ fontSize: 24 }}>Tu cápsula está abierta hasta el 15 de enero</div>
          <div style={{ fontWeight: 700, color: 'var(--cp-crema2)', lineHeight: 1.5 }}>Contestá a tu ritmo, una consigna por vez. Se guarda sola y podés dejarla a medias.</div>
        </div>
        <div style={{ textAlign: 'right' }}><div className="cp-f" style={{ fontSize: 40, color: 'var(--cp-oro)', lineHeight: 1 }} aria-live="polite">{hechas.size} de 12</div><div style={{ fontSize: 13, fontWeight: 700, color: 'var(--cp-crema2)' }}>consignas contestadas</div></div>
      </div>
      <button className="cp-estado" data-estado={estado} onClick={() => { if (estado === 'error' || estado === 'sinred') guardar() }} aria-live="polite">{textoEstado}</button>

      <ol className="cp-camino" aria-label="Las 12 consignas">
        {CONSIGNAS.map(c => {
          const hecha = hechas.has(c.n), actual = c.n === primeraSin, abiertaAca = abierta === c.n
          const valor = resp[String(c.n)]
          return (
            <li key={c.n} className="cp-paso">
              <div className="cp-riel"><div className={`cp-punto${hecha ? ' hecha' : actual ? ' actual cp-late' : ''}`}>{c.n}</div><div className="cp-linea" /></div>
              <div className={`cp-consigna${abiertaAca ? ' abierta' : ''}`}>
                <button className="cp-cab" aria-expanded={abiertaAca} onClick={() => setAbierta(abiertaAca ? 0 : c.n)}>
                  <span className="cp-f" style={{ fontSize: 19, lineHeight: 1.25, flex: '1 1 240px' }}>{c.titulo}</span>
                  <span className={`cp-chip ${hecha ? 'hecha' : actual ? 'actual' : ''}`}>{hecha ? 'Contestada' : actual ? 'Seguí por acá' : 'Sin contestar'}</span>
                </button>
                {abiertaAca && (
                  <div className="cp-cuerpo cp-entra">
                    <div className="cp-gris" style={{ fontSize: 14 }}>{c.ayuda}</div>
                    {c.tipo === 'foto' ? (
                      fotos[c.n - 1] ? (
                        <div className="cp-foto"><img src={fotos[c.n - 1]!} alt={`Tu foto: ${c.titulo}`} />
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <label className="cp-mini">Cambiar foto<input type="file" accept="image/*" hidden disabled={ocupado} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) subirFoto(c.n, f) }} /></label>
                            <button className="cp-mini" onClick={() => quitarFoto(c.n)} disabled={ocupado}>Sacar</button>
                          </div>
                        </div>
                      ) : (
                        <label className="cp-subir" aria-busy={ocupado}>{ocupado ? 'Subiendo tu foto…' : 'Tocá para elegir tu foto'}
                          <input type="file" accept="image/*" hidden disabled={ocupado} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) subirFoto(c.n, f) }} /></label>
                      )
                    ) : c.tipo === 'numeros' ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                        {METAS.map(m => {
                          const o = (valor && typeof valor === 'object' ? valor : {}) as Record<string, string>
                          return (
                            <label key={m.id} className="cp-meta"><span className="cp-eyebrow" style={{ fontSize: 12 }}>{m.nombre}</span>
                              <input className="cp-f cp-input-meta" inputMode="text" maxLength={c.tope} value={o[m.id] || ''} placeholder="[ número ]" onChange={e => cambiar(c.n, { ...o, [m.id]: e.target.value })} /></label>
                          )
                        })}
                      </div>
                    ) : (<>
                      <label className="cp-sr" htmlFor={`cp-c${c.n}`}>{c.titulo}</label>
                      <textarea id={`cp-c${c.n}`} className={`cp-input${c.tipo === 'carta' ? ' cp-f cp-carta' : ''}`} rows={c.tipo === 'carta' ? 7 : c.tope <= 200 ? 2 : 4} maxLength={c.tope}
                        value={typeof valor === 'string' ? valor : ''} placeholder={c.ejemplo || 'Tu respuesta va acá.'} onChange={e => cambiar(c.n, e.target.value)} />
                      <span className="cp-contador" data-lleno={(typeof valor === 'string' ? valor.length : 0) >= c.tope ? '1' : undefined}>{typeof valor === 'string' ? valor.length : 0}/{c.tope}</span>
                    </>)}
                    <div className="cp-gris" style={{ fontSize: 13 }}>Se guarda sola. Podés cambiarla hasta que cierres la cápsula.</div>
                    {c.n < 12 && <button className="cp-mini" style={{ alignSelf: 'flex-start' }} onClick={() => setAbierta(c.n + 1)}>Siguiente consigna →</button>}
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      <div className="cp-card">
        <div className="cp-f" style={{ fontSize: 24 }}>Cuando termines, cerrá tu cápsula</div>
        <div className="cp-gris" style={{ lineHeight: 1.5 }}>Si no la cerrás vos, se cierra sola el 15 de enero a las 23:59 con lo que tengas escrito. Te avisamos antes, en la app y por mail.</div>
        {paso === 'edit' && <div><button className="cp-btn" onClick={() => setPaso('conf')} disabled={estado === 'cerrada'}>Cerrar mi cápsula</button></div>}
        {paso === 'conf' && (
          <div className="cp-confirma cp-entra" role="alertdialog" aria-label="Confirmar cierre">
            <div className="cp-f" style={{ fontSize: 20 }}>¿La cerramos?</div>
            <div style={{ fontWeight: 700, lineHeight: 1.5 }}>Una vez cerrada no se puede abrir ni cambiar hasta el 1 de diciembre.{hechas.size < 12 ? ` Te quedan ${12 - hechas.size} sin contestar: se guardan así, en blanco.` : ''}</div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="cp-btn" onClick={sellar} disabled={ocupado}>{ocupado ? 'Cerrando…' : 'Sí, cerrarla'}</button>
              <button className="cp-btn cp-btn-claro" onClick={() => setPaso('edit')}>Seguir escribiendo</button>
            </div>
          </div>
        )}
      </div>

      {conflicto && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(26,34,50,.4)', zIndex: 300, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div role="dialog" aria-modal="true" aria-label="Dos versiones" className="cp-card cp-entra" style={{ width: '100%', maxWidth: 520, borderRadius: '24px 24px 0 0' }}>
            <div className="cp-f" style={{ fontSize: 22 }}>Tu cápsula cambió en otro lado</div>
            <div className="cp-gris">La abriste en otro dispositivo (o en otra pestaña) y se guardó ahí. ¿Con cuál te quedás? La otra se pierde.</div>
            <button className="cp-btn" onClick={() => { version.current = conflicto.version; setConflicto(null); guardar() }}>Quedarme con la de acá</button>
            <button className="cp-btn cp-btn-claro" onClick={() => { version.current = conflicto.version; respRef.current = conflicto.respuestas; setResp(conflicto.respuestas); setConflicto(null); setEstado('guardado'); try { localStorage.removeItem(CLAVE_LOCAL) } catch {} }}>Traer la del otro dispositivo</button>
          </div>
        </div>
      )}
    </div>
  )
}

function Guardada({ v }: { v: Vista }) {
  return (
    <div className="cp-oscura cp-entra" style={{ padding: '36px 28px' }}>
      <div className="cp-eyebrow" style={{ color: 'var(--cp-oro)' }}>Cápsula del tiempo</div>
      <div className="cp-f" style={{ fontSize: 30, lineHeight: 1.15 }}>Tu cápsula está guardada</div>
      <div style={{ fontWeight: 700, color: 'var(--cp-crema2)', lineHeight: 1.5, maxWidth: 520 }}>
        {v.capsula?.selladaAuto ? 'Se cerró sola el 15 de enero, con lo que tenías escrito. ' : ''}Se abre el 1 de diciembre. Te vamos a avisar ese día. Mientras tanto nadie puede verla, ni siquiera vos.
      </div>
    </div>
  )
}

// ── Abrirla (1/12) ──────────────────────────────────────────────────────────────────────────────
function Abrir({ v }: { v: Vista }) {
  const r = v.capsula!.respuestas || {}
  const fotos = v.capsula!.fotos || []
  const [abierta, setAbierta] = useState(() => { try { return Number(localStorage.getItem(CLAVE_LEIDAS)) > 0 } catch { return false } })
  const [rev, setRev] = useState(() => { try { return Math.min(12, Math.max(1, Number(localStorage.getItem(CLAVE_LEIDAS)) || 1)) } catch { return 1 } })
  const avanzar = (n: number) => { setRev(n); try { localStorage.setItem(CLAVE_LEIDAS, String(n)) } catch {} }
  const ultima = useRef<HTMLLIElement | null>(null)
  useEffect(() => { if (abierta && rev > 1) ultima.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }) }, [rev, abierta])
  const texto = (n: number) => {
    const val = r[String(n)]
    if (!val) return null
    if (typeof val === 'string') return val
    return METAS.map(m => val[m.id] ? `${m.nombre}: ${val[m.id]}` : '').filter(Boolean).join(' · ')
  }
  return (
    <div className="cp-col">
      <div className="cp-oscura cp-entra" style={{ position: 'relative', overflow: 'hidden', padding: '36px 28px' }}>
        <div className="cp-brilla" aria-hidden="true" />
        <div className="cp-eyebrow" style={{ color: 'var(--cp-oro)' }}>1 de diciembre</div>
        <div className="cp-f" style={{ fontSize: 'clamp(30px,7vw,40px)', lineHeight: 1.1, maxWidth: 600 }}>Tu cápsula del tiempo se abre hoy</div>
        <div style={{ fontWeight: 700, color: 'var(--cp-crema2)', lineHeight: 1.5 }}>Hace un año te escribiste esto. Leelo de a una, sin apuro.</div>
        {!abierta && <button className="cp-btn cp-btn-oro cp-late" onClick={() => { setAbierta(true); avanzar(1) }}>Abrir mi cápsula</button>}
      </div>
      {abierta && (
        <ol className="cp-camino" aria-label="Tu cápsula">
          {CONSIGNAS.map(c => {
            const vis = c.n <= rev, ult = c.n === 12
            const t = texto(c.n)
            return (
              <li key={c.n} className="cp-paso" ref={c.n === rev ? ultima : undefined}>
                <div className="cp-riel"><div className={`cp-punto${vis ? ' encendido' : ''}`}>{c.n}</div><div className={`cp-linea${vis ? ' dibujada' : ''}`} /></div>
                <div className={`cp-consigna${vis && ult ? ' final' : ''}`} style={{ opacity: vis ? 1 : .6 }}>
                  <div className="cp-f" style={{ fontSize: 19, lineHeight: 1.25 }}>{c.titulo}</div>
                  {vis ? (
                    c.tipo === 'foto' ? (fotos[c.n - 1] ? <img className="cp-foto-abierta cp-aparece" src={fotos[c.n - 1]!} alt={`Tu foto de hace un año: ${c.titulo}`} /> : <div className="cp-gris cp-aparece">Esta la dejaste sin foto.</div>)
                    : <div className={`cp-respuesta cp-aparece${c.tipo === 'carta' ? ' cp-f' : ''}`}>{t || 'Esta la dejaste en blanco. También dice algo.'}</div>
                  ) : <div className="cp-gris" style={{ fontSize: 14 }}>Todavía cerrada. Se abre cuando leas la anterior.</div>}
                </div>
              </li>
            )
          })}
        </ol>
      )}
      {abierta && rev < 12 && <div style={{ paddingLeft: 60 }}><button className="cp-btn" onClick={() => avanzar(rev + 1)}>Ver la siguiente</button></div>}
      {abierta && rev >= 12 && (
        <div className="cp-card cp-entra" style={{ background: '#F6E4E2', color: '#6E3433', borderColor: 'transparent' }}>
          <div className="cp-f" style={{ fontSize: 24 }}>Ese fue tu año a la vuelta</div>
          <div style={{ fontWeight: 700, lineHeight: 1.5 }}>Ahora podés mirar cómo estás hoy. Tu cápsula queda guardada: la podés volver a leer cuando quieras desde acá.</div>
        </div>
      )}
    </div>
  )
}

const ESTILOS = `
.cp{--cp-bg:#F4F1EC;--cp-card:#FFFCF7;--cp-borde:#E6DCCE;--cp-texto:#27344A;--cp-texto2:#6E7388;--cp-acento:#626B91;--cp-suave:#ECE7F2;--cp-oro:#D9B96E;--cp-crema:#F0E6D8;--cp-crema2:#D8D0E0;--cp-noche:#27344A;
  min-height:100vh;background:var(--cp-bg);color:var(--cp-texto);font-family:Nunito,system-ui,sans-serif}
html.dark .cp{--cp-bg:#1A2232;--cp-card:#27344A;--cp-borde:#34425C;--cp-texto:#F0E6D8;--cp-texto2:#B9B3C6;--cp-acento:#A99BB8;--cp-suave:#2E3A5A;--cp-noche:#12192A}
.cp-in{max-width:820px;margin:0 auto;padding:22px 16px 80px;display:flex;flex-direction:column;gap:18px}
.cp-f{font-family:Fraunces,Georgia,serif;font-variation-settings:'SOFT' 100;font-weight:900;letter-spacing:-.01em}
.cp-h1{margin:0;font-size:clamp(32px,7vw,42px);line-height:1.1}
.cp-eyebrow{font-size:13px;font-weight:900;letter-spacing:.12em;text-transform:uppercase;color:var(--cp-acento)}
.cp-gris{font-weight:700;color:var(--cp-texto2)}
.cp-volver{align-self:flex-start;min-height:40px;display:inline-flex;align-items:center;padding:0 14px;border-radius:999px;border:1.5px solid var(--cp-borde);background:var(--cp-card);color:var(--cp-texto);font-weight:900;text-decoration:none}
.cp-col{display:flex;flex-direction:column;gap:16px}
.cp-card{background:var(--cp-card);border:1.5px solid var(--cp-borde);border-radius:24px;padding:24px;display:flex;flex-direction:column;gap:12px;box-shadow:0 14px 34px rgba(39,52,74,.07)}
.cp-oscura{background:var(--cp-noche);color:var(--cp-crema);border-radius:26px;padding:26px;display:flex;flex-direction:column;gap:12px;align-items:flex-start;box-shadow:0 20px 50px rgba(15,20,35,.25)}
.cp-btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 24px;border-radius:999px;border:none;background:var(--cp-noche);color:var(--cp-crema);font:900 16px Nunito,system-ui,sans-serif;cursor:pointer;text-decoration:none;transition:transform .15s,opacity .2s}
html.dark .cp-btn{background:var(--cp-acento);color:#1A2232}
.cp-btn-oro{background:var(--cp-oro)!important;color:#27344A!important}
.cp-btn-borde{background:transparent!important;color:var(--cp-crema)!important;border:2px solid #A99BB8}
.cp-btn-claro{background:var(--cp-card)!important;color:var(--cp-texto)!important;border:2px solid var(--cp-texto)}
.cp-btn:disabled{opacity:.5;cursor:default}
.cp-btn:active:not(:disabled),.cp-mini:active,.cp-cab:active{transform:scale(.97)}
.cp-mini{display:inline-flex;align-items:center;min-height:40px;padding:0 14px;border-radius:12px;border:1.5px solid var(--cp-borde);background:var(--cp-card);color:var(--cp-texto);font:800 14px Nunito,system-ui,sans-serif;cursor:pointer}
.cp-estado{align-self:flex-end;border:none;background:none;font:800 13px Nunito,system-ui,sans-serif;color:#5E8F6B;min-height:32px;cursor:default}
.cp-estado[data-estado="pendiente"],.cp-estado[data-estado="guardando"]{color:var(--cp-texto2)}
.cp-estado[data-estado="sinred"]{color:#B8862F;cursor:pointer}
.cp-estado[data-estado="error"],.cp-estado[data-estado="cerrada"]{color:#A24B47;cursor:pointer}
.cp-camino{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}
.cp-paso{display:flex;gap:14px;align-items:stretch}
.cp-riel{display:flex;flex-direction:column;align-items:center;width:44px;flex:none}
.cp-punto{width:44px;height:44px;border-radius:50%;background:var(--cp-suave);color:var(--cp-texto);font-weight:900;display:flex;align-items:center;justify-content:center;transition:background .4s,color .4s}
.cp-punto.hecha{background:#8FB39A;color:#1A2232}
.cp-punto.actual,.cp-punto.encendido{background:var(--cp-noche);color:var(--cp-crema)}
html.dark .cp-punto.actual,html.dark .cp-punto.encendido{background:var(--cp-oro);color:#1A2232}
.cp-linea{flex:1;width:3px;background:var(--cp-borde);margin-top:4px;border-radius:2px;transform-origin:top;transition:background .4s}
.cp-linea.dibujada{background:#A99BB8;animation:cpDibujar .5s ease both}
.cp-consigna{flex:1;min-width:0;background:var(--cp-card);border:1.5px solid var(--cp-borde);border-radius:22px;padding:14px 18px;display:flex;flex-direction:column;gap:10px;transition:border-color .2s}
.cp-consigna.abierta{border-color:var(--cp-acento)}
.cp-consigna.final{background:#F6E4E2;color:#27344A}
.cp-cab{background:none;border:none;padding:0;text-align:left;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;color:inherit;min-height:44px;cursor:pointer;font-family:inherit}
.cp-chip{font-size:13px;font-weight:900;padding:6px 12px;border-radius:999px;background:var(--cp-suave);color:var(--cp-texto)}
.cp-chip.hecha{background:#E2EDE4;color:#284633}.cp-chip.actual{background:#F7ECD3;color:#5A4416}
.cp-cuerpo{display:flex;flex-direction:column;gap:10px}
.cp-input{width:100%;box-sizing:border-box;border:1.5px solid var(--cp-borde);border-radius:16px;background:var(--cp-bg);color:var(--cp-texto);padding:12px 14px;font:700 16px/1.5 Nunito,system-ui,sans-serif;resize:vertical}
.cp-input:focus,.cp-input-meta:focus{outline:2.5px solid var(--cp-acento);outline-offset:1px}
.cp-carta{font-size:18px;line-height:1.6}
.cp-contador{align-self:flex-end;font-size:12px;font-weight:800;color:var(--cp-texto2)}.cp-contador[data-lleno]{color:#A24B47}
.cp-meta{flex:1 1 180px;background:var(--cp-bg);border:1.5px solid var(--cp-borde);border-radius:16px;padding:12px 14px;display:flex;flex-direction:column;gap:4px}
.cp-input-meta{border:none;background:transparent;color:var(--cp-texto);font-size:24px;width:100%;padding:0}
.cp-subir{border:2px dashed #A99BB8;border-radius:18px;background:var(--cp-suave);min-height:150px;display:flex;align-items:center;justify-content:center;color:var(--cp-texto);font-weight:900;text-align:center;padding:16px;cursor:pointer}
.cp-foto{display:flex;flex-direction:column;gap:10px}
.cp-foto img,.cp-foto-abierta{max-width:100%;max-height:360px;object-fit:contain;border-radius:16px;align-self:flex-start;background:var(--cp-suave)}
.cp-respuesta{font-size:17px;font-weight:700;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}
.cp-confirma{background:#F7ECD3;color:#5A4416;border:2px solid #D9B96E;border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:12px}
.cp-sello{width:96px;height:96px;border-radius:50%;border:3px solid var(--cp-oro);color:var(--cp-oro);display:flex;align-items:center;justify-content:center;font-size:44px;line-height:1}
.cp-estampa{animation:cpEstampa .45s cubic-bezier(.2,.9,.3,1.2) both}
.cp-brilla{position:absolute;right:36px;top:28px;width:90px;height:90px;border-radius:50%;background:rgba(217,185,110,.28);animation:cpBrillo 3s ease-in-out infinite}
.cp-esq{background:var(--cp-suave);border-radius:22px;margin-bottom:14px;animation:cpEsq 1.2s ease-in-out infinite}
.cp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.cp-entra{animation:cpSubir .3s ease both}
.cp-aparece{animation:cpAparece .6s ease both}
.cp-late{animation:cpLatido 2.4s ease-in-out infinite}
.cp :focus-visible{outline:2.5px solid var(--cp-acento);outline-offset:2px}
@keyframes cpSubir{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes cpAparece{from{opacity:0}to{opacity:1}}
@keyframes cpLatido{0%,100%{box-shadow:0 0 0 0 rgba(201,165,92,.55)}50%{box-shadow:0 0 0 12px rgba(201,165,92,0)}}
@keyframes cpBrillo{0%,100%{opacity:.5;transform:scale(.9)}50%{opacity:1;transform:scale(1.1)}}
@keyframes cpDibujar{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@keyframes cpEstampa{0%{transform:scale(2.2) rotate(-12deg);opacity:0}70%{transform:scale(.92) rotate(2deg);opacity:1}100%{transform:scale(1) rotate(0)}}
@keyframes cpEsq{50%{opacity:.5}}
@media (max-width:768px){.cp .cp-input-meta{font-size:24px!important}.cp .cp-carta{font-size:18px!important}}
@media (prefers-reduced-motion:reduce){.cp-entra,.cp-aparece,.cp-late,.cp-brilla,.cp-estampa,.cp-linea.dibujada,.cp-esq{animation:none}.cp *{transition:none!important}}
`
