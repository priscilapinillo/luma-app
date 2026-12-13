'use client'
// Adentro de la membresía (lo ve la miembra): novedades, artículos solo para miembras y comunidad, con los colores de la
// plantilla de la terapeuta (las mismas hojas blancas sobre su Aura que el blog).
// QUÉ HACE, PASO A PASO: 1) toma la sesión; sin sesión → a entrar; 2) le pide el contenido al servidor (que decide si está
// al día); 3) muestra: aviso para activar avisos al celular, novedades (más nuevas primero), artículos y comunidad.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 cargando → esqueleto con aria-busy.  2 falla o sin internet → mensaje y "Reintentar".  3 sesión vencida → "Volver a entrar".
//  4 no pagó o venció → no ve nada del contenido, solo cómo renovar (lo decide el servidor, no esta pantalla).
//  5 sin novedades o sin artículos → texto vacío amable (o la sección no aparece si la membresía no incluye artículos).
//  6 muchas novedades → se muestran 10 y "Ver más".  7 textos larguísimos o sin espacios → cortan renglón (overflow-wrap).
//  8 novedad con código → se muestra como texto (React escapa), con saltos de línea.  9 link de la novedad → solo https, abre aparte.
// 10 doble toque en "Activar avisos" → candado + botón deshabilitado.  11 permiso denegado o iPhone sin instalar → se explica.
// 12 foto que no carga → la inicial.  13 plantilla oscura o clara → hojas blancas con el oscuro de la plantilla (contraste).
// 14 vence mientras mira → al volver a la pestaña se recarga (el servidor recalcula).  15 dos pestañas → cada una pide lo suyo.
// 16 teclado y lector → botones reales, títulos con jerarquía, aria-live en los avisos.  17 sin movimiento → no hay animaciones.
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { temaPagina } from '@/lib/plantillas'
import { varsArticulo, CSS_ARTICULO } from '@/components/publica/ArticuloVista'
import PortadaArticulo from '@/components/publica/PortadaArticulo'
import { fechaLarga } from '@/lib/articulo'
import { activarAvisos, avisosActivos, avisosSoportados, MENSAJE_AVISOS } from '@/lib/avisosCelular'

type Novedad = { id: string; texto: string; link: string | null; creada_at: string }
type Tarjeta = { slug: string; titulo: string; resumen: string; portada: string | null; fecha: string | null; minutos: number }
type Datos = {
  estado: 'ok' | 'sin_acceso' | 'no_es_miembra'; nombre?: string; autora?: string; foto?: string | null; template?: string | null; template_modo?: string | null
  acceso_hasta?: string; novedades?: Novedad[]; articulos?: Tarjeta[]; incluyeArticulos?: boolean; whatsapp?: string | null; mail?: string | null
}

export default function MembresiaMiembra() {
  const id = String(useParams().id || '')
  const [d, setD] = useState<Datos | null>(null)
  const [fallo, setFallo] = useState<'' | 'red' | 'sesion'>('')
  const [verTodas, setVerTodas] = useState(false)
  const [avisos, setAvisos] = useState<'?' | 'si' | 'no'>('?')
  const [msgAvisos, setMsgAvisos] = useState('')
  const [activando, setActivando] = useState(false)
  const candado = useRef(false)

  const cargar = useCallback(async () => {
    setFallo('')
    try {
      const { data: { session } } = await createClient().auth.getSession()
      if (!session) { setFallo('sesion'); return }
      const r = await fetch('/api/membresias/contenido', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ membresiaId: id, accessToken: session.access_token }) })
      if (r.status === 401) { setFallo('sesion'); return }
      if (!r.ok) { setFallo('red'); return }
      setD(await r.json())
    } catch { setFallo('red') }
  }, [id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar los datos al entrar
    void cargar()
    void avisosActivos().then(v => setAvisos(v ? 'si' : 'no'))
    // volvió a la pestaña: se vuelve a pedir (puede haber vencido o haber novedades)
    const alVolver = () => { if (document.visibilityState === 'visible') void cargar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [cargar])

  async function prenderAvisos() {
    if (candado.current) return
    candado.current = true; setActivando(true); setMsgAvisos('')
    const r = await activarAvisos()
    if (r === 'ok') { setAvisos('si'); setMsgAvisos('Listo: te avisamos al celular cuando haya novedades.') }
    else setMsgAvisos(MENSAJE_AVISOS[r])
    candado.current = false; setActivando(false)
  }

  const tema = temaPagina(d?.template || undefined, (d?.template_modo || undefined) as never)
  const nombre = (d?.autora || '').trim()
  const novedades = d?.novedades || []
  const visibles = verTodas ? novedades : novedades.slice(0, 10)

  return (
    <main className="ar mz" style={varsArticulo(tema)}>
      <style>{CSS_ARTICULO + CSS}</style>
      <div className="ar-caja">
        <Link href="/mi-cuenta/cursos" className="mz-volver">← Mi cuenta</Link>

        {fallo === 'sesion' ? (
          <section className="ar-hoja mz-hoja"><h1 className="mz-h1">Tu sesión venció</h1><p className="mz-p">Volvé a entrar para ver tu membresía.</p><Link className="mz-b lleno" href="/aula">Volver a entrar</Link></section>
        ) : fallo === 'red' ? (
          <section className="ar-hoja mz-hoja" role="alert"><h1 className="mz-h1">No pudimos cargar tu membresía</h1><p className="mz-p">Revisá tu conexión y probá de nuevo.</p><button type="button" className="mz-b lleno" onClick={() => void cargar()}>Reintentar</button></section>
        ) : !d ? (
          <section className="ar-hoja mz-hoja" aria-busy="true" aria-label="Cargando"><div className="mz-esq" style={{ width: '60%', height: 34 }}/><div className="mz-esq"/><div className="mz-esq" style={{ width: '80%' }}/></section>
        ) : d.estado !== 'ok' ? (
          <section className="ar-hoja mz-hoja">
            <h1 className="mz-h1">{d.nombre || 'Membresía'}</h1>
            <p className="mz-p">{d.estado === 'sin_acceso' ? 'Tu acceso venció o todavía no se confirmó tu pago. Cuando esté al día, acá vas a ver las novedades y los artículos.' : 'No encontramos esta membresía en tu cuenta.'}</p>
            <Link className="mz-b lleno" href="/mi-cuenta/cursos">Ver mis membresías</Link>
          </section>
        ) : (<>
          <section className="ar-hoja mz-hoja">
            <h1 className="mz-h1">{d.nombre}</h1>
            {nombre && <div className="ar-firma" style={{ margin: '12px 0 0' }}>
              {d.foto ? <PortadaArticulo key={d.foto} url={d.foto}/> : <i aria-hidden="true">{[...nombre][0].toUpperCase()}</i>}
              <div><b>{nombre}</b>{d.acceso_hasta && <>Al día hasta el {fechaLarga(d.acceso_hasta)}</>}</div>
            </div>}
            {avisos === 'no' && avisosSoportados() && (
              <div className="mz-avisos">
                <p className="mz-p" style={{ margin: 0 }}>¿Querés que te avise al celular cuando {nombre || 'ella'} publique una novedad?</p>
                <button type="button" className="mz-b lleno" disabled={activando} onClick={prenderAvisos}>{activando ? 'Activando…' : 'Activar avisos'}</button>
              </div>
            )}
            {msgAvisos && <p className="mz-nota" role="status" aria-live="polite">{msgAvisos}</p>}
          </section>

          <section className="ar-hoja mz-hoja" aria-labelledby="mz-nov">
            <h2 id="mz-nov" className="mz-h2">Novedades</h2>
            {novedades.length === 0 ? <p className="mz-p mz-vacio">Todavía no hay novedades. Cuando {nombre || 'ella'} publique algo, aparece acá.</p> : (
              <ol className="mz-lista">
                {visibles.map(n => (
                  <li key={n.id} className="mz-nov">
                    <time dateTime={n.creada_at}>{fechaLarga(n.creada_at)}</time>
                    <p>{n.texto}</p>
                    {n.link && <a href={n.link} target="_blank" rel="noopener noreferrer">{n.link.replace(/^https:\/\//, '').slice(0, 60)}</a>}
                  </li>
                ))}
              </ol>
            )}
            {!verTodas && novedades.length > 10 && <button type="button" className="mz-b" onClick={() => setVerTodas(true)}>Ver las {novedades.length - 10} anteriores</button>}
          </section>

          {d.incluyeArticulos && (
            <section className="ar-hoja mz-hoja" aria-labelledby="mz-art">
              <h2 id="mz-art" className="mz-h2">Artículos para miembras</h2>
              {(d.articulos || []).length === 0 ? <p className="mz-p mz-vacio">Todavía no hay artículos. Cuando {nombre || 'ella'} publique uno para miembras, aparece acá.</p> : (
                <div className="mz-arts">
                  {(d.articulos || []).map(a => (
                    <Link key={a.slug} href={`/mi-cuenta/membresias/${id}/${a.slug}`} className="mz-art">
                      {a.portada && <PortadaArticulo key={a.portada} url={a.portada} clase="mz-art-f"/>}
                      <span className="mz-art-t">{a.titulo}</span>
                      {a.resumen && <span className="mz-art-r">{a.resumen}</span>}
                      <span className="mz-art-m">{a.minutos} min de lectura</span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}

          {(d.whatsapp || d.mail) && (
            <section className="ar-hoja mz-hoja" aria-labelledby="mz-com">
              <h2 id="mz-com" className="mz-h2">Comunidad y contacto</h2>
              <div className="mz-fila">
                {d.whatsapp && <a className="mz-b lleno" href={d.whatsapp} target="_blank" rel="noopener noreferrer">Grupo de WhatsApp</a>}
                {d.mail && <a className="mz-b" href={`mailto:${d.mail}`}>Escribirle</a>}
              </div>
            </section>
          )}
        </>)}
      </div>
    </main>
  )
}

const CSS = `
.mz{min-height:100dvh}
.mz .ar-caja{display:flex;flex-direction:column;gap:14px;padding-bottom:calc(36px + env(safe-area-inset-bottom))}
.mz-volver{align-self:flex-start;display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:99px;background:rgba(255,255,255,.9);color:var(--a-fuerte);font-weight:700;font-size:14px;text-decoration:none}
.mz-hoja{padding:22px 20px}
.mz-h1{font-family:var(--a-tit);font-size:clamp(28px,7cqw,40px);line-height:1.1;margin:0;color:var(--a-fuerte);overflow-wrap:anywhere;text-wrap:balance}
.mz-h2{font-family:var(--a-tit);font-size:24px;line-height:1.2;margin:0 0 12px;color:var(--a-fuerte)}
.mz-p{margin:10px 0 14px;font-size:15.5px;line-height:1.6;color:color-mix(in srgb,var(--a-fuerte) 86%,#fff);overflow-wrap:anywhere}
.mz-vacio{opacity:.85;margin-bottom:0}
.mz-nota{margin:12px 0 0;font-size:14px;line-height:1.5;color:var(--a-fuerte)}
.mz-avisos{display:flex;flex-direction:column;gap:10px;margin-top:16px;padding:14px;border-radius:18px;background:color-mix(in srgb,var(--a-link) 12%,#fff)}
.mz-b{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 20px;border-radius:99px;border:1.5px solid var(--a-fuerte);background:none;color:var(--a-fuerte);font:inherit;font-size:14.5px;font-weight:700;text-decoration:none;cursor:pointer;align-self:flex-start}
.mz-b.lleno{background:var(--a-fuerte);color:#fff}
.mz-b:disabled{opacity:.6;cursor:wait}
.mz-b:focus-visible,.mz-art:focus-visible,.mz-volver:focus-visible{outline:2px solid var(--a-link);outline-offset:3px}
.mz-fila{display:flex;flex-wrap:wrap;gap:10px}
.mz-lista{list-style:none;margin:0 0 4px;padding:0;display:flex;flex-direction:column}
.mz-nov{padding:14px 0;border-top:1px solid rgba(20,14,26,.1)}
.mz-nov:first-child{border-top:none;padding-top:0}
.mz-nov time{font-size:12.5px;font-weight:700;letter-spacing:.02em;color:var(--a-fuerte);opacity:.7}
.mz-nov p{margin:6px 0 0;font-size:16px;line-height:1.65;white-space:pre-line;overflow-wrap:anywhere;color:color-mix(in srgb,var(--a-fuerte) 88%,#fff)}
.mz-nov a{display:inline-flex;align-items:center;min-height:40px;font-weight:700;color:var(--a-fuerte);text-decoration:underline;text-decoration-color:var(--a-link);overflow-wrap:anywhere}
.mz-arts{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
.mz-art{display:flex;flex-direction:column;gap:6px;padding:10px 10px 14px;border-radius:20px;border:1px solid rgba(20,14,26,.1);color:var(--a-fuerte);text-decoration:none;min-width:0}
.mz-art-f{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:14px;background:var(--a-banda)}
.mz-art-t{font-family:var(--a-tit);font-weight:700;font-size:19px;line-height:1.2;padding:0 4px;overflow-wrap:anywhere}
.mz-art-r{font-size:14px;line-height:1.5;padding:0 4px;opacity:.85;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.mz-art-m{font-size:12.5px;font-weight:700;padding:0 4px;opacity:.7}
.mz-esq{height:16px;border-radius:8px;background:rgba(20,14,26,.08);margin:12px 0}
`
