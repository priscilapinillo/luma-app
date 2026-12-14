'use client'
// Adentro de la membresía (lo ve la miembra): con la estética del aula de cursos de Luma (MarcoAula). Lo único que lleva el
// diseño del blog, con la plantilla de la terapeuta, es la lista de artículos para miembras (las mismas TarjetasBlog).
// QUÉ HACE, PASO A PASO: 1) toma la sesión; sin sesión → a entrar; 2) le pide el contenido al servidor (que decide si está
// al día); 3) muestra: tarjeta principal (nombre, terapeuta, al día hasta), activar avisos al celular, novedades (más
// nuevas primero), artículos (diseño del blog) y comunidad.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA:
//  1 cargando → esqueleto con aria-busy.  2 falla o sin internet → mensaje y "Reintentar".  3 sesión vencida → "Volver a entrar".
//  4 no pagó o venció → no ve nada del contenido, solo cómo renovar (lo decide el servidor, no esta pantalla).
//  5 sin novedades o sin artículos → texto vacío amable (la sección de artículos no aparece si la membresía no los incluye).
//  6 muchas novedades → se muestran 10 y "Ver las anteriores".  7 textos larguísimos o sin espacios → cortan renglón.
//  8 novedad con código → se muestra como texto (React escapa), con saltos de línea.  9 link de la novedad → solo https, abre aparte.
// 10 doble toque en "Activar avisos" → candado + botón deshabilitado.  11 permiso denegado o iPhone sin instalar → se explica.
// 12 foto que no carga → la inicial.  13 plantilla clara u oscura → solo cambia la franja de artículos; el resto es el aula.
// 14 vence mientras mira → al volver a la pestaña se recarga (el servidor recalcula).  15 dos pestañas → cada una pide lo suyo.
// 16 teclado y lector → botones reales, títulos con jerarquía, aria-live en los avisos.  17 reducir movimiento → sin animaciones.
// 18 la fuente de la plantilla no carga → las tarjetas caen a la fuente del sistema, sin romper el tamaño.
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Bell, MessageCircle, Mail } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { temaPagina } from '@/lib/plantillas'
import MarcoAula from '@/components/aula/MarcoAula'
import TarjetasBlog from '@/components/publica/TarjetasBlog'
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

  const nombre = (d?.autora || '').trim()
  const novedades = d?.novedades || []
  const visibles = verTodas ? novedades : novedades.slice(0, 10)
  const articulos = d?.articulos || []

  if (fallo === 'sesion') return <MarcoAula><section className="au-card"><h1 className="au-t">Tu sesión venció</h1><p className="au-p">Volvé a entrar para ver tu membresía.</p><Link className="au-b lleno" href="/aula">Volver a entrar</Link></section></MarcoAula>
  if (fallo === 'red') return <MarcoAula><section className="au-card" role="alert"><h1 className="au-t">No pudimos cargar tu membresía</h1><p className="au-p">Revisá tu conexión y probá de nuevo.</p><button type="button" className="au-b lleno" onClick={() => void cargar()}>Reintentar</button></section></MarcoAula>
  if (!d) return <MarcoAula><section className="au-card" aria-busy="true" aria-label="Cargando"><div className="au-esq" style={{ width: '60%', height: 28 }}/><div className="au-esq"/><div className="au-esq" style={{ width: '80%' }}/></section></MarcoAula>
  if (d.estado !== 'ok') return (
    <MarcoAula>
      <section className="au-card">
        <h1 className="au-t">{d.nombre || 'Membresía'}</h1>
        <p className="au-p">{d.estado === 'sin_acceso' ? 'Tu acceso venció o todavía no se confirmó tu pago. Cuando esté al día, acá vas a ver las novedades y los artículos.' : 'No encontramos esta membresía en tu cuenta.'}</p>
        <Link className="au-b lleno" href="/mi-cuenta/cursos">Ver mis membresías</Link>
      </section>
    </MarcoAula>
  )

  const tema = temaPagina(d.template || undefined, (d.template_modo || undefined) as never)
  return (
    <MarcoAula>
      <style>{CSS}</style>
      <section className="au-hero">
        <h1>{d.nombre}</h1>
        {nombre && <div className="mz-quien">
          {d.foto ? <PortadaArticulo key={d.foto} url={d.foto} clase="mz-foto" respaldo={<i className="mz-foto" aria-hidden="true">{[...nombre][0].toUpperCase()}</i>}/> : <i className="mz-foto" aria-hidden="true">{[...nombre][0].toUpperCase()}</i>}
          <div><b>{nombre}</b>{d.acceso_hasta && <span>Al día hasta el {fechaLarga(d.acceso_hasta)}</span>}</div>
        </div>}
      </section>

      {avisos === 'no' && avisosSoportados() && (
        <section className="au-card mz-avisos">
          <Bell size={18} aria-hidden="true" className="mz-ic"/>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p className="au-p" style={{ margin: '0 0 10px', color: '#0A0A0A' }}>¿Querés que te avise al celular cuando {nombre || 'ella'} publique una novedad?</p>
            <button type="button" className="au-b lleno" disabled={activando} onClick={prenderAvisos}>{activando ? 'Activando…' : 'Activar avisos'}</button>
          </div>
        </section>
      )}
      {msgAvisos && <p className="au-aviso" role="status" aria-live="polite">{msgAvisos}</p>}

      <section className="au-card" aria-labelledby="mz-nov">
        <h2 id="mz-nov" className="au-h2">Novedades</h2>
        {novedades.length === 0 ? <p className="au-p" style={{ margin: 0 }}>Todavía no hay novedades. Cuando {nombre || 'ella'} publique algo, aparece acá.</p> : (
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
        {!verTodas && novedades.length > 10 && <button type="button" className="au-b" style={{ marginTop: 10 }} onClick={() => setVerTodas(true)}>Ver las {novedades.length - 10} anteriores</button>}
      </section>

      {d.incluyeArticulos && (
        // franja con el diseño del blog: fondo, letras y tarjetas de la plantilla de la terapeuta
        <section className="mz-blog" aria-labelledby="mz-art" style={{ background: tema.bg, color: tema.text, ['--font-title' as string]: tema.fontTitle, ['--font-body' as string]: tema.fontBody, ['--primary' as string]: tema.primary, ['--acento' as string]: tema.acento, ['--sobre-acento' as string]: tema.sobreAcento } as React.CSSProperties}>
          <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${tema.googleFonts}&display=swap`}/>
          <h2 id="mz-art" style={{ color: tema.cream }}>Artículos para miembras</h2>
          {articulos.length === 0 ? <p>Todavía no hay artículos. Cuando {nombre || 'ella'} publique uno para miembras, aparece acá.</p> : (
            <TarjetasBlog articulos={articulos.map(a => ({ ...a, inicio: a.resumen }))} base={`/mi-cuenta/membresias/${id}`} tema={tema}/>
          )}
        </section>
      )}

      {(d.whatsapp || d.mail) && (
        <section className="au-card" aria-labelledby="mz-com">
          <h2 id="mz-com" className="au-h2">Comunidad y contacto</h2>
          <div className="mz-fila">
            {d.whatsapp && <a className="au-b lleno" href={d.whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} aria-hidden="true"/>Grupo de WhatsApp</a>}
            {d.mail && <a className="au-b" href={`mailto:${d.mail}`}><Mail size={16} aria-hidden="true"/>Escribirle</a>}
          </div>
        </section>
      )}
    </MarcoAula>
  )
}

const CSS = `
.mz-quien{display:flex;align-items:center;gap:12px;margin-top:14px;min-width:0}
.mz-quien b{display:block;font-size:14px;color:#fff;overflow-wrap:anywhere}
.mz-quien span{display:block;font-size:12px;color:#C9A84C;font-weight:700;margin-top:2px}
.mz-foto{width:40px;height:40px;border-radius:50%;object-fit:cover;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:#C9A84C;color:#1A1230;font-style:normal;font-weight:800;font-size:16px}
.mz-avisos{display:flex;gap:12px;align-items:flex-start}
.mz-ic{color:#626B91;flex-shrink:0;margin-top:2px}
.mz-fila{display:flex;flex-wrap:wrap;gap:10px}
.mz-lista{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.mz-nov{padding:12px 0;border-top:1px solid #EFEFEF}
.mz-nov:first-child{border-top:none;padding-top:0}
.mz-nov time{font-size:11.5px;font-weight:700;color:#626B91}
.mz-nov p{margin:4px 0 0;font-size:14.5px;line-height:1.6;color:#262626;white-space:pre-line;overflow-wrap:anywhere}
.mz-nov a{display:inline-flex;align-items:center;min-height:40px;font-size:13.5px;font-weight:700;color:#27344A;overflow-wrap:anywhere}
.mz-blog{border-radius:16px;padding:22px 14px 24px;text-align:center;font-family:var(--font-body)}
.mz-blog h2{font:700 clamp(26px,6vw,34px)/1.1 var(--font-title);margin:0 0 18px}
.mz-blog p{font-size:15px;line-height:1.6;margin:0}
`
