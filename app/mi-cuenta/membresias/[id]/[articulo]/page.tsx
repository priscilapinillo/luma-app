'use client'
// Un artículo solo para miembras, leído adentro de Mi cuenta. Es el MISMO lector del blog (ArticuloVista), pero el texto
// lo entrega el servidor solo si está al día (/api/membresias/contenido). No tiene link público ni botones de compartir.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: cargando → esqueleto · sin internet o falla → "Reintentar" · sesión vencida →
// "Volver a entrar" · venció o no es miembra → no ve el texto, solo cómo renovar · el artículo se despublicó, volvió a ser
// público o se borró → "ya no está" con vuelta a la membresía · texto con código → llega limpio del servidor ·
// sin portada o foto → no queda hueco · plantilla clara u oscura → la hoja blanca de siempre · los avisos (sesión,
// error, sin acceso, cargando) usan el marco del aula de Luma; el artículo, el diseño del blog.
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { temaPagina } from '@/lib/plantillas'
import ArticuloVista from '@/components/publica/ArticuloVista'
import MarcoAula from '@/components/aula/MarcoAula'

type Art = { estado: string; titulo?: string; portada?: string | null; html?: string; fecha?: string | null; minutos?: number; autora?: string; foto?: string | null; template?: string | null; template_modo?: string | null }

export default function ArticuloMiembra() {
  const p = useParams()
  const id = String(p.id || ''), slug = String(p.articulo || '')
  const [a, setA] = useState<Art | null>(null)
  const [fallo, setFallo] = useState<'' | 'red' | 'sesion'>('')
  const volver = `/mi-cuenta/membresias/${id}`

  const cargar = useCallback(async () => {
    setFallo('')
    try {
      const { data: { session } } = await createClient().auth.getSession()
      if (!session) { setFallo('sesion'); return }
      const r = await fetch('/api/membresias/contenido', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ membresiaId: id, articulo: slug, accessToken: session.access_token }) })
      if (r.status === 401) { setFallo('sesion'); return }
      if (!r.ok) { setFallo('red'); return }
      setA(await r.json())
    } catch { setFallo('red') }
  }, [id, slug])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar al entrar
  useEffect(() => { void cargar() }, [cargar])

  // los avisos (sesión, error, sin acceso) van con la estética del aula; solo el artículo lleva el diseño del blog
  const caja = (titulo: string, texto: string, boton: React.ReactNode) => (
    <MarcoAula volver={volver} textoVolver="Membresía">
      <section className="au-card" role="alert"><h1 className="au-t">{titulo}</h1><p className="au-p">{texto}</p>{boton}</section>
    </MarcoAula>
  )

  if (fallo === 'sesion') return caja('Tu sesión venció', 'Volvé a entrar para leer este artículo.', <Link href="/aula" className="au-b lleno">Volver a entrar</Link>)
  if (fallo === 'red') return caja('No pudimos cargar el artículo', 'Revisá tu conexión y probá de nuevo.', <button type="button" className="au-b lleno" onClick={() => void cargar()}>Reintentar</button>)
  if (!a) return <MarcoAula volver={volver} textoVolver="Membresía"><section className="au-card" aria-busy="true" aria-label="Cargando"><div className="au-esq" style={{ width: '70%', height: 26 }}/><div className="au-esq"/><div className="au-esq" style={{ width: '85%' }}/></section></MarcoAula>
  if (a.estado === 'sin_acceso' || a.estado === 'no_es_miembra') return caja('Este artículo es para miembras al día', 'Cuando tu membresía esté al día, lo podés leer acá.', <Link href="/mi-cuenta/cursos" className="au-b lleno">Ver mis membresías</Link>)
  if (a.estado !== 'ok') return caja('Este artículo ya no está', 'Puede que la autora lo haya despublicado o movido.', <Link href={volver} className="au-b lleno">Volver a la membresía</Link>)

  const tema = temaPagina(a.template || undefined, (a.template_modo || undefined) as never)
  return (
    <ArticuloVista titulo={a.titulo || ''} portada={a.portada} html={a.html || ''} autora={a.autora || ''} foto={a.foto} fecha={a.fecha} minutos={a.minutos || 1} tema={tema}>
      <p style={{ margin: '22px 0 0', textAlign: 'center' }}>
        <Link href={volver} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 46, padding: '0 20px', borderRadius: 99, background: 'rgba(255,255,255,.92)', color: tema.claro ? tema.cream : tema.bg, fontWeight: 700, textDecoration: 'none' }}>← Volver a la membresía</Link>
      </p>
    </ArticuloVista>
  )
}
