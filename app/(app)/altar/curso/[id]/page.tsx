'use client'
// Un cuaderno para crear un curso (solo Premium). Con Básico no se abre: se explica y el cuaderno queda guardado.
// La base vuelve a revisar todo (tabla luma_cursos_cuaderno): aunque alguien se saltee esta pantalla, no lee ni guarda nada.
import { useContext, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { Lock, NotebookPen } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { PlanAltar } from '@/components/altar/PlanAltar'
import CuadernoCurso, { type FilaCuaderno } from '@/components/altar/CuadernoCurso'

export default function PaginaCuaderno() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { nivel } = useContext(PlanAltar)
  const [fila, setFila] = useState<FilaCuaderno | null>(null)
  const [noEsta, setNoEsta] = useState(false)
  const [intento, setIntento] = useState(0)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (nivel !== 'premium') return
    let vivo = true
    createClient().from('luma_cursos_cuaderno').select('*').eq('id', id).is('borrada_en', null).maybeSingle()
      .then(({ data, error: e }) => {
        if (!vivo) return
        if (e) { setError(true); return }
        if (!data) { setNoEsta(true); return }
        setFila(data as FilaCuaderno)
      }, () => { if (vivo) setError(true) })
    return () => { vivo = false }
  }, [id, nivel, intento])

  const centro: React.CSSProperties = { maxWidth: 460, margin: '0 auto', padding: '80px 20px', textAlign: 'center' }
  if (nivel !== 'premium') return (
    <div style={centro}>
      <span style={{ width: 64, height: 64, borderRadius: 20, background: 'var(--al-suave)', color: 'var(--al-acento)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Lock size={28} /></span>
      <div className="al-f" style={{ fontSize: 26, margin: '14px 0 8px' }}>El cuaderno para crear un curso es de Premium</div>
      <div style={{ color: 'var(--al-texto2)', fontWeight: 700, marginBottom: 22, lineHeight: 1.5 }}>De las ideas sueltas al curso armado, a tu ritmo. Si ya tenías cuadernos, siguen guardados y vuelven cuando tengas Premium.</div>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
        <Link href="/suscripcion" style={{ height: 46, padding: '0 20px', borderRadius: 23, background: 'var(--al-acento)', color: 'var(--al-sobre-acento)', font: '900 14.5px Nunito,sans-serif', display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Ver Premium</Link>
        <Link href="/altar" style={{ height: 46, padding: '0 20px', borderRadius: 23, border: '1.5px solid var(--al-borde)', color: 'var(--al-texto)', font: '800 14.5px Nunito,sans-serif', display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Volver al Altar</Link>
      </div>
    </div>
  )
  if (error) return (
    <div style={centro}>
      <div className="al-f" style={{ fontSize: 24, margin: '10px 0 8px' }}>No pudimos abrir tu cuaderno</div>
      <div style={{ color: 'var(--al-texto2)', fontWeight: 700, marginBottom: 20 }}>Revisá tu conexión. Tu cuaderno está guardado.</div>
      <button onClick={() => { setError(false); setIntento(n => n + 1) }} style={{ height: 46, padding: '0 20px', borderRadius: 23, border: 'none', background: 'var(--al-acento)', color: 'var(--al-sobre-acento)', font: '900 14.5px Nunito,sans-serif', cursor: 'pointer' }}>Reintentar</button>
    </div>
  )
  if (noEsta) return (
    <div style={centro}>
      <NotebookPen size={30} color="var(--al-acento)" />
      <div className="al-f" style={{ fontSize: 24, margin: '10px 0 8px' }}>Este cuaderno no está</div>
      <div style={{ color: 'var(--al-texto2)', fontWeight: 700, marginBottom: 20 }}>Puede que esté en la papelera del Altar o que se haya borrado.</div>
      <Link href="/altar" style={{ color: 'var(--al-acento)', fontWeight: 900 }}>Volver al Altar</Link>
    </div>
  )
  if (!fila) return (
    <div style={{ maxWidth: 1080, margin: '0 auto', padding: '22px 16px' }} aria-busy="true" aria-label="Cargando tu cuaderno">
      <style>{`.cu-esq{background:var(--al-suave);border-radius:22px;animation:cuEsq 1.2s ease-in-out infinite}@keyframes cuEsq{50%{opacity:.5}}@media (prefers-reduced-motion:reduce){.cu-esq{animation:none}}`}</style>
      <div className="cu-esq" style={{ height: 44, width: '60%', marginBottom: 18 }} />
      <div className="cu-esq" style={{ height: 90, marginBottom: 18 }} />
      <div className="cu-esq" style={{ height: 76, marginBottom: 18 }} />
      <div className="cu-esq" style={{ height: 260 }} />
    </div>
  )
  return <CuadernoCurso key={fila.id} fila={fila} onPapelera={() => router.push('/altar')} />
}
