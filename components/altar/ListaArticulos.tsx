'use client'
// Pestaña «Artículos» de Contenido (Altar, solo Premium): los artículos del blog, del último tocado al más viejo.
// QUÉ HACE: 1) trae la lista sin el texto (liviana); 2) cada tarjeta dice Borrador, Publicado o «Con cambios sin publicar»;
// 3) tocarla abre el editor; 4) «Crear artículo»; 5) la papelera guarda 30 días: recuperar o borrar para siempre (2 toques).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: carga lenta → «Cargando…» · falla → Reintentar · falta el SQL → lo explica · sin
// artículos → invitación a escribir el primero · doble toque en crear, recuperar o borrar → candado · sin título → «Sin título» ·
// título larguísimo → 3 renglones · portada rota → dibujo · vuelve de otra pestaña → se actualiza sola · recuperar → vuelve
// como borrador, nunca se publica solo · borrar → avisa que no se puede deshacer y limpia sus fotos · teclado → todo son botones.
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, Newspaper, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { toast } from '@/components/ToastProvider'
import { useCrearAltar } from '@/components/altar/NavAltar'
import PortadaArticulo from '@/components/publica/PortadaArticulo'
import { borrarImagenesPerfil } from '@/lib/imagenesPerfil'
import { fechaLarga, mensajeArticulo, type ArticuloFila } from '@/lib/articulo'

type Fila = Pick<ArticuloFila, 'id' | 'user_id' | 'nombre' | 'estado' | 'version' | 'pub_version' | 'oculto_google' | 'publicado_en' | 'borrada_en' | 'updated_at'> & { portada: string | null; pub_portada: string | null }
const COLUMNAS = 'id, user_id, nombre, estado, version, pub_version, oculto_google, acceso, publicado_en, borrada_en, updated_at, pub_portada, portada:datos->>portada'

export default function ListaArticulos() {
  const { crearArticulo, creando } = useCrearAltar()
  const [filas, setFilas] = useState<Fila[] | null>(null)
  const [error, setError] = useState('')
  const [papelera, setPapelera] = useState(false)
  const [confirmar, setConfirmar] = useState('')
  const [ahora] = useState(() => Date.now())
  const candado = useRef(false)

  const cargar = useCallback(async () => {
    const { data, error } = await createClient().from('articulos').select(COLUMNAS).order('updated_at', { ascending: false }).limit(500)
    if (error) { setError(mensajeArticulo(error).texto.replace('No se pudo guardar.', 'No pudimos traer tus artículos.')); return }
    setError(''); setFilas((data || []) as unknown as Fila[])
  }, [])
  useEffect(() => {
    const id = setTimeout(() => { cargar() }, 0)
    const ver = () => { if (document.visibilityState === 'visible') cargar() }
    document.addEventListener('visibilitychange', ver)
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', ver) }
  }, [cargar])

  async function conCandado(fn: () => Promise<void>) {
    if (candado.current) return
    candado.current = true
    try { await fn() } catch { toast('No se pudo. Probá de nuevo.', 'error') } finally { candado.current = false }
  }
  const recuperar = (f: Fila) => conCandado(async () => {
    const { data, error } = await createClient().from('articulos').update({ borrada_en: null }).eq('id', f.id).select('id')
    if (error || !data?.length) { toast(mensajeArticulo(error).texto, 'error'); return }
    toast('Recuperado como borrador.'); await cargar()
  })
  const borrar = (f: Fila) => conCandado(async () => {
    if (confirmar !== f.id) { setConfirmar(f.id); return }
    setConfirmar('')
    const { data, error } = await createClient().from('articulos').delete().eq('id', f.id).not('borrada_en', 'is', null).select('id')
    if (error || !data?.length) { toast('No se pudo borrar. Probá de nuevo.', 'error'); return }
    await borrarImagenesPerfil([f.portada, f.pub_portada].filter((x): x is string => !!x), f.user_id)
    toast('Borrado para siempre.', 'info'); await cargar()
  })

  const activas = (filas || []).filter(f => !f.borrada_en), tiradas = (filas || []).filter(f => f.borrada_en)
  const crear = <button className="al-boton al-boton-lleno" onClick={crearArticulo} disabled={creando}><Plus size={16}/> {creando ? 'Creando…' : 'Crear artículo'}</button>

  return (
    <section aria-label="Artículos" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <style>{`
        .la-grilla{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr));gap:14px}
        .la-t{display:flex;flex-direction:column;background:var(--al-tarjeta);border:1px solid var(--al-borde);border-radius:24px;overflow:hidden;text-decoration:none;color:var(--al-texto);box-shadow:0 8px 22px rgba(39,52,74,.07);transition:transform .2s}
        .la-t:active{transform:scale(.985)}
        .la-f{width:100%;aspect-ratio:16/9;object-fit:cover;display:flex;align-items:center;justify-content:center;background:var(--al-suave);color:var(--al-acento)}
        .la-est{align-self:flex-start;font:900 11.5px Nunito,sans-serif;padding:4px 10px;border-radius:99px;background:#F7ECD3;color:#5A4416}
        .la-est.pub{background:#DFF0E4;color:#1F4D31}.la-est.cam{background:#E2DAEF;color:#3E3560}
        .la-n{font-size:19px;line-height:1.2;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
        @media(prefers-reduced-motion:reduce){.la-t{transition:none}}
      `}</style>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
        <div><h2 className="al-f" style={{ margin: 0, fontSize: 26 }}>Artículos</h2>
          <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--al-texto2)' }}>Tu blog: se ve en tu página y cada artículo tiene su link.</div></div>
        {activas.length > 0 && crear}
      </div>
      {error && <div role="alert" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', background: 'var(--al-suave)', borderRadius: 18, padding: '12px 16px', fontWeight: 700, fontSize: 14 }}><span style={{ flex: '1 1 200px' }}>{error}</span><button className="al-boton" onClick={() => cargar()}><RotateCcw size={15}/> Reintentar</button></div>}
      {!filas && !error && <div style={{ color: 'var(--al-texto2)', fontWeight: 700 }}>Cargando…</div>}
      {filas && !activas.length && (
        <div className="al-tarjeta-g" style={{ textAlign: 'center' }}>
          <Newspaper size={30} color="var(--al-acento)"/>
          <div className="al-f" style={{ fontSize: 23, margin: '8px 0 4px' }}>Escribí tu primer artículo</div>
          <div style={{ fontWeight: 700, color: 'var(--al-texto2)', margin: '0 auto 16px', maxWidth: 400, lineHeight: 1.5 }}>Respondé esa pregunta que siempre te hacen. Después lo compartís en tus historias o por WhatsApp.</div>
          {crear}
        </div>
      )}
      {activas.length > 0 && <div className="la-grilla">{activas.map(f => {
        const cambios = f.estado === 'publicado' && f.version !== f.pub_version
        const dibujo = <span className="la-f" aria-hidden="true"><Newspaper size={30}/></span>
        return (
          <Link key={f.id} href={`/altar/articulo/${f.id}`} className="la-t">
            {f.portada ? <PortadaArticulo key={f.portada} url={f.portada} clase="la-f" perezosa respaldo={dibujo}/> : dibujo}
            <span style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '14px 16px 16px' }}>
              <span className={`la-est${cambios ? ' cam' : f.estado === 'publicado' ? ' pub' : ''}`}>{cambios ? 'Con cambios sin publicar' : f.estado === 'publicado' ? 'Publicado' : 'Borrador'}</span>
              {(f as { acceso?: string }).acceso === 'membresia' && <span className="la-est">Solo miembras</span>}
              <span className="al-f la-n">{f.nombre}</span>
              <span style={{ fontWeight: 700, fontSize: 12.5, color: 'var(--al-texto2)' }}>{f.estado === 'publicado' ? `Publicado el ${fechaLarga(f.publicado_en)}` : `Última edición: ${fechaLarga(f.updated_at)}`}{f.estado === 'publicado' && f.oculto_google ? ' · Oculto de Google' : ''}</span>
            </span>
          </Link>
        )
      })}</div>}
      {tiradas.length > 0 && <div>
        <button className="al-boton" onClick={() => setPapelera(v => !v)} aria-expanded={papelera}><Trash2 size={15}/> Papelera ({tiradas.length}) <ChevronDown size={15} style={{ rotate: papelera ? '180deg' : '0deg', transition: 'rotate .15s' }}/></button>
        {papelera && <ul className="luma-desplegable" style={{ listStyle: 'none', padding: 0, margin: '10px 0 0', display: 'flex', flexDirection: 'column', gap: 8 }}>{tiradas.map(f => (
          <li key={f.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', background: 'var(--al-tarjeta)', border: '1px solid var(--al-borde)', borderRadius: 18, padding: '10px 12px 10px 16px' }}>
            <span style={{ flex: '1 1 180px', minWidth: 0, overflowWrap: 'anywhere', fontWeight: 800 }}>{f.nombre}<span style={{ display: 'block', fontWeight: 700, fontSize: 12.5, color: 'var(--al-texto2)' }}>Se borra sola en {Math.max(1, 30 - Math.floor((ahora - new Date(f.borrada_en!).getTime()) / 86400000))} días</span></span>
            <button className="al-boton" onClick={() => recuperar(f)}><RotateCcw size={15}/> Recuperar</button>
            <button className="al-boton" style={{ color: 'var(--al-peligro)' }} onClick={() => borrar(f)} onBlur={() => setConfirmar('')}>{confirmar === f.id ? 'No se puede deshacer: borrar' : 'Borrar'}</button>
          </li>
        ))}</ul>}
      </div>}
    </section>
  )
}
