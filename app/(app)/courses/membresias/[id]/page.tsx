'use client'
// Una membresía (idea 10). Está dentro de Cursos, así que el candado de Premium del layout ya corrió.
// Carga la membresía, los cursos de la terapeuta, cuáles están incluidos y su moneda.
// Se rompe si: no hay red → Reintentar · no existe o es de otra cuenta → "no está" · id raro → "no está" · plan Básico → solo mirar.
import { useContext, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { Crown, WifiOff } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { PlanCursos } from '@/lib/planCursos'
import EditorMembresia, { type CursoPropio } from '@/components/membresia/EditorMembresia'
import type { PerfilPrevia } from '@/components/membresia/VistaPreviaMembresia'
import { datosMembresia, type Membresia } from '@/lib/membresia'

export default function PaginaMembresia() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { pausa } = useContext(PlanCursos)
  const [todo, setTodo] = useState<{ m: Membresia; cursos: CursoPropio[]; incluidos: string[]; moneda: string; perfil: PerfilPrevia } | null>(null)
  const [problema, setProblema] = useState<'' | 'no-esta' | 'red'>('')
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const s = createClient()
      const { data: { user } } = await s.auth.getUser()
      if (!user) { window.location.href = '/auth/login'; return }
      if (!/^[0-9a-f-]{36}$/i.test(id)) { setProblema('no-esta'); return }
      const [m, c, i, p] = await Promise.all([
        s.from('membresias').select('*').eq('id', id).eq('user_id', user.id).maybeSingle(),
        s.from('courses').select('id, titulo, estado, tipo, imagen_url').eq('user_id', user.id).order('created_at', { ascending: false }),
        s.from('membresia_cursos').select('course_id').eq('membresia_id', id),
        s.from('therapist_profiles').select('slug, nombre_profesional, especialidad, avatar_url, whatsapp, moneda, template, template_modo, fondo_estilo').eq('user_id', user.id).maybeSingle(),
      ])
      if (!vivo) return
      if (m.error || c.error || i.error) { setProblema('red'); return }
      if (!m.data) { setProblema('no-esta'); return }
      // "solo para la membresía" y en cuántas membresías está cada curso (aparte: si la base no tiene la columna, todo sigue igual)
      const cursos = (c.data || []) as CursoPropio[]
      try {
        const [v, todas] = await Promise.all([
          s.from('courses').select('id, visibilidad').eq('user_id', user.id),
          s.from('membresia_cursos').select('course_id'),
        ])
        const vis = new Map(((v.error ? [] : v.data) || []).map(x => [x.id as string, (x as { visibilidad?: string }).visibilidad]))
        const cuenta: Record<string, number> = {}
        if (!todas.error) for (const x of todas.data || []) cuenta[x.course_id as string] = (cuenta[x.course_id as string] || 0) + 1
        for (const cu of cursos) { cu.visibilidad = vis.get(cu.id) || 'publico'; cu.enMembresias = cuenta[cu.id] || 0 }
      } catch {}
      if (!vivo) return
      setTodo({ m: datosMembresia(m.data), cursos, incluidos: (i.data || []).map(x => x.course_id as string), moneda: p.data?.moneda || 'ARS', perfil: { slug: '', nombre_profesional: null, especialidad: null, avatar_url: null, template: null, template_modo: null, fondo_estilo: null, ...(p.data || {}) } as PerfilPrevia })
    })().catch(() => { if (vivo) setProblema('red') })
    return () => { vivo = false }
  }, [id, intento])

  const volver = () => { try { localStorage.setItem('luma-cursos-vista', 'membresias') } catch {} router.push('/courses') }
  const aviso = (Ico: typeof Crown, titulo: string, texto: string, accion?: React.ReactNode) => (
    <div style={{ maxWidth: 440, margin: '0 auto', padding: '80px 20px', textAlign: 'center', color: 'var(--text-primary)' }}>
      <Ico size={30} color="var(--accent)"/>
      <div style={{ fontSize: 20, fontWeight: 800, margin: '12px 0 8px', fontFamily: 'Manrope,sans-serif' }}>{titulo}</div>
      <div style={{ color: 'var(--text-muted)', fontSize: 14, lineHeight: 1.55, marginBottom: 20 }}>{texto}</div>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>{accion}<Link href="/courses?ver=membresias" style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center', padding: '0 18px', borderRadius: 12, border: '.5px solid var(--border)', color: 'inherit', textDecoration: 'none', fontWeight: 700, fontSize: 13.5 }}>Volver a membresías</Link></div>
    </div>
  )
  if (problema === 'no-esta') return aviso(Crown, 'Esta membresía no está', 'Puede que la hayas borrado.')
  if (problema === 'red') return aviso(WifiOff, 'No pudimos abrir la membresía', 'Revisá tu conexión y probá de nuevo. No se borró nada.',
    <button onClick={() => { setProblema(''); setIntento(n => n + 1) }} style={{ minHeight: 44, padding: '0 18px', borderRadius: 12, border: 'none', background: 'var(--accent)', color: '#fff', fontWeight: 700, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit' }}>Reintentar</button>)
  if (!todo) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh', color: 'var(--text-muted)', fontSize: 14 }}>Cargando…</div>
  return <EditorMembresia key={todo.m.id} inicial={todo.m} cursos={todo.cursos} incluidosIniciales={todo.incluidos} moneda={todo.moneda} perfil={todo.perfil} soloLectura={pausa} onSalir={volver}/>
}
