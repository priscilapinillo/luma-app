'use client'
// Un artículo del blog (solo Premium). Con Básico no se abre: se explica y los artículos quedan guardados.
// La base vuelve a revisar todo (tabla articulos): aunque alguien se saltee esta pantalla, no lee ni guarda nada.
// Se rompe si: no hay red al abrir → Reintentar · está en la papelera, no existe o es de otra cuenta → "no está".
import { useContext, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { Lock, Newspaper, WifiOff } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { PlanAltar } from '@/components/altar/PlanAltar'
import { EstilosAltar } from '@/components/altar/NavAltar'
import EditorArticulo, { type AutoraEditor } from '@/components/altar/EditorArticulo'
import type { ArticuloFila } from '@/lib/articulo'

export default function PaginaArticulo() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { nivel, userId } = useContext(PlanAltar)
  const [todo, setTodo] = useState<{ fila: ArticuloFila; autora: AutoraEditor } | null>(null)
  const [problema, setProblema] = useState<'' | 'no-esta' | 'red'>('')
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    if (nivel !== 'premium') return
    // al volver, Contenido se abre en la pestaña Artículos
    try { localStorage.setItem('luma-contenido-pestana', 'articulos') } catch {}
    let vivo = true
    ;(async () => {
      const s = createClient()
      const [{ data, error }, { data: perfil }] = await Promise.all([
        s.from('articulos').select('*').eq('id', id).is('borrada_en', null).maybeSingle(),
        s.from('therapist_profiles').select('nombre_profesional, avatar_url, slug, template, template_modo, pagina_activa').eq('user_id', userId).maybeSingle(),
      ])
      if (!vivo) return
      if (error && error.code !== '22P02') { setProblema('red'); return }
      if (!data) { setProblema('no-esta'); return }
      setTodo({ fila: data as ArticuloFila, autora: (perfil || {}) as AutoraEditor })
    })().catch(() => { if (vivo) setProblema('red') })
    return () => { vivo = false }
  }, [id, nivel, userId, intento])

  const aviso = (Ico: typeof Lock, titulo: string, texto: string, accion: React.ReactNode) => (
    <div style={{ maxWidth: 460, margin: '0 auto', padding: '80px 20px', textAlign: 'center' }}>
      <EstilosAltar/>
      <Ico size={30} color="var(--al-acento)"/>
      <div className="al-f" style={{ fontSize: 25, margin: '12px 0 8px' }}>{titulo}</div>
      <div style={{ color: 'var(--al-texto2)', fontWeight: 700, marginBottom: 20, lineHeight: 1.5 }}>{texto}</div>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>{accion}<Link href="/altar/contenido" className="al-boton" style={{ textDecoration: 'none' }}>Volver a Contenido</Link></div>
    </div>
  )
  if (nivel !== 'premium') return aviso(Lock, 'El blog es de Premium', 'Escribí artículos con su propio link y mostralos en tu página. Si ya tenías, siguen guardados y vuelven a verse cuando tengas Premium.', <Link href="/suscripcion" className="al-boton al-boton-lleno" style={{ textDecoration: 'none' }}>Ver Premium</Link>)
  if (problema === 'no-esta') return aviso(Newspaper, 'Este artículo no está', 'Puede que esté en la papelera o que se haya borrado.', null)
  if (problema === 'red') return aviso(WifiOff, 'No pudimos abrir tu artículo', 'Revisá tu conexión y probá de nuevo. No se borró nada.', <button className="al-boton al-boton-lleno" onClick={() => { setProblema(''); setIntento(n => n + 1) }}>Reintentar</button>)
  if (!todo) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh', color: 'var(--al-texto2)', fontSize: 14 }}>Cargando…</div>
  return <EditorArticulo key={todo.fila.id} fila={todo.fila} autora={todo.autora} onSalir={() => router.push('/altar/contenido')}/>
}
