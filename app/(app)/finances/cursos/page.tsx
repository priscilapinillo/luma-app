'use client'
// Historial de cobros de cursos y, si tiene, de membresías (mismo historial, con filtro para ver solo unos u otros).
// MEMBRESÍAS, CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: la tabla todavía no existe o falla → el historial de cursos sigue igual ·
// membresía borrada → "Membresía eliminada" · miembra sin nombre → "Miembra" · cobro en dólares → se muestra en USD y no
// suma al total en pesos (igual que los cursos) · no se pueden borrar desde acá (los cobros de membresía los anota el
// servidor; la base no deja borrarlos) → no aparece el tachito · nombres larguísimos → puntos suspensivos · se cuentan una
// sola vez: dar acceso a cursos por membresía no anota nada en course_payments.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, GraduationCap, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { toast } from '@/components/ToastProvider'
import { BotonFiltrar, GrupoFiltro, OpcionFiltro } from '@/components/BotonFiltrar'

type Pago = {
  id: string; monto: number; fecha: string
  monto_usd?: number | null
  metodo: string; tipo: string
  course_id: string | null; enrollment_id: string | null
  membresia?: boolean; person_id?: string | null; meses?: number | null
}
const METODO_MEMB: Record<string, string> = { mercadopago: 'Mercado Pago', transferencia: 'Transferencia', usd: 'Dólares', whatsapp: 'Confirmado a mano' }

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

function formatPesos(n: number) {
  return '$' + Math.round(n).toLocaleString('es-AR')
}

export default function HistorialCursosPage() {
  const [pagos, setPagos] = useState<Pago[]>([])
  const [cursos, setCursos] = useState<Record<string, string>>({})
  const [alumnas, setAlumnas] = useState<Record<string, string>>({})
  const [membresias, setMembresias] = useState<Record<string, string>>({})
  const [filtroCurso, setFiltroCurso] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [borrando, setBorrando] = useState<string | null>(null)

  useEffect(() => { cargar() }, [])

  async function cargar() {
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { window.location.href = '/auth/login'; return }

      const [{ data: pagosData, error: errPagos }, { data: cursosData }] = await Promise.all([
        supabase.from('course_payments').select('*')
          .eq('terapeuta_id', user.id).order('fecha', { ascending: false }),
        supabase.from('courses').select('id,titulo').eq('user_id', user.id),
      ])
      if (errPagos) { setError('No pudimos cargar el historial. Probá de nuevo en un rato.'); return }

      const mapC: Record<string, string> = {}
      ;(cursosData || []).forEach((c: { id: string; titulo: string }) => { mapC[c.id] = c.titulo })

      // cobros de membresías: si la tabla no existe o falla, el historial de cursos sigue igual
      let pagosM: Pago[] = []
      const mapM: Record<string, string> = {}
      try {
        const [{ data: pm, error: epm }, { data: mm }] = await Promise.all([
          supabase.from('membresia_pagos').select('id, membresia_id, person_id, monto, monto_usd, fecha, metodo, tipo, meses').eq('user_id', user.id).order('fecha', { ascending: false }),
          supabase.from('membresias').select('id, nombre').eq('user_id', user.id),
        ])
        if (!epm && pm) {
          ;(mm || []).forEach((m: { id: string; nombre: string }) => { mapM['memb:' + m.id] = 'Membresía · ' + (m.nombre || 'sin nombre') })
          pagosM = pm.map((x: { id: string; membresia_id: string; person_id: string | null; monto: number; monto_usd: number | null; fecha: string; metodo: string | null; tipo: string | null; meses: number | null }) => ({
            id: x.id, monto: Number(x.monto) || 0, monto_usd: x.monto_usd, fecha: x.fecha, metodo: x.metodo || 'mercadopago', tipo: x.tipo || 'alta',
            course_id: 'memb:' + x.membresia_id, enrollment_id: null, membresia: true, person_id: x.person_id, meses: x.meses,
          }))
        }
      } catch {}
      setMembresias(mapM)

      const lista: Pago[] = [...(pagosData || []), ...pagosM].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
      setPagos(lista)
      setCursos(mapC)

      // nombre de cada alumna: pago -> inscripción -> persona
      const enrIds = [...new Set(lista.map(p => p.enrollment_id).filter(Boolean))] as string[]
      if (enrIds.length > 0) {
        const { data: enrs } = await supabase.from('enrollments').select('id,person_id').in('id', enrIds)
        const personIds = [...new Set((enrs || []).map((e: { person_id: string }) => e.person_id))]
        const { data: personas } = personIds.length > 0
          ? await supabase.from('persons').select('id,nombre,apellido').in('id', personIds)
          : { data: [] as { id: string; nombre: string; apellido: string }[] }
        const mapA: Record<string, string> = {}
        ;(enrs || []).forEach((e: { id: string; person_id: string }) => {
          const p = (personas || []).find((x: { id: string }) => x.id === e.person_id)
          if (p) mapA[e.id] = `${p.nombre || ''} ${p.apellido || ''}`.trim()
        })
        setAlumnas(prev => ({ ...prev, ...mapA }))
      }
      // nombre de cada miembra: pago -> persona (clave 'p:<id>' para no mezclar con las inscripciones)
      const perIds = [...new Set(pagosM.map(p => p.person_id).filter(Boolean))] as string[]
      if (perIds.length > 0) {
        const { data: pers } = await supabase.from('persons').select('id,nombre,apellido').in('id', perIds)
        const mapP: Record<string, string> = {}
        ;(pers || []).forEach((x: { id: string; nombre: string; apellido: string }) => { mapP['p:' + x.id] = `${x.nombre || ''} ${x.apellido || ''}`.trim() })
        setAlumnas(prev => ({ ...prev, ...mapP }))
      }
    } catch (e) {
      console.error(e)
      setError('No pudimos cargar el historial. Probá de nuevo en un rato.')
    } finally { setLoading(false) }
  }

  async function borrarPago(id: string) {
    if (!confirm('¿Borrar este pago de tus Finanzas? Usalo solo si lo cargaste por error. El acceso de la alumna no cambia.')) return
    setBorrando(id)
    try {
      const supabase = createClient()
      const { error: err } = await supabase.from('course_payments').delete().eq('id', id)
      if (err) { toast('No se pudo borrar: ' + err.message, 'error'); return }
      setPagos(prev => prev.filter(p => p.id !== id))
    } finally { setBorrando(null) }
  }

  // filtro: todo, solo cursos, solo membresías, o uno puntual
  const filtrados = useMemo(() => {
    if (!filtroCurso) return pagos
    if (filtroCurso === '_cursos') return pagos.filter(p => !p.membresia)
    if (filtroCurso === '_memb') return pagos.filter(p => p.membresia)
    return pagos.filter(p => p.course_id === filtroCurso)
  }, [pagos, filtroCurso])
  const hayMemb = pagos.some(p => p.membresia)
  const nombreDe = (p: Pago) => p.membresia ? (membresias[p.course_id || ''] || 'Membresía eliminada') : ((p.course_id && cursos[p.course_id]) || 'Curso eliminado')
  const etiquetaTotal = filtroCurso === '_cursos' ? 'Total cobrado en cursos' : filtroCurso === '_memb' ? 'Total cobrado en membresías' : filtroCurso ? (filtroCurso.startsWith('memb:') ? 'Total de esta membresía' : 'Total de este curso') : (hayMemb ? 'Total en cursos y membresías' : 'Total cobrado en cursos')

  const porMes = useMemo(() => {
    const grupos: { clave: string; titulo: string; total: number; pagos: Pago[] }[] = []
    filtrados.forEach(p => {
      const f = new Date(p.fecha)
      const clave = `${f.getFullYear()}-${f.getMonth()}`
      let g = grupos.find(x => x.clave === clave)
      if (!g) { g = { clave, titulo: `${MESES[f.getMonth()]} ${f.getFullYear()}`, total: 0, pagos: [] }; grupos.push(g) }
      g.pagos.push(p)
      g.total += Number(p.monto) || 0
    })
    return grupos
  }, [filtrados])

  const totalGeneral = filtrados.reduce((a, p) => a + (Number(p.monto) || 0), 0)

  if (loading) return (
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',fontSize:'13px',color:'var(--text-muted)',background:'var(--bg)'}}>
      Cargando...
    </div>
  )

  return (
    <>
      <style>{`
        .hc{height:100vh;overflow-y:auto;font-family:'Inter',sans-serif;background:var(--bg);padding:20px 24px}
        @media(max-width:768px){ .hc{height:auto;min-height:100vh;padding:14px 12px 90px} }
        .hc-back{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:600;color:var(--accent);text-decoration:none;margin-bottom:10px}
        .hc-title{font-size:22px;font-weight:800;color:var(--text-primary);letter-spacing:-0.5px;font-family:'Manrope',sans-serif;display:flex;align-items:center;gap:8px}
        .hc-sub{font-size:12px;color:var(--text-muted);margin:4px 0 18px;line-height:1.5}
        .hc-top{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:16px}
        .hc-total{background:linear-gradient(135deg,var(--accent),var(--accent-2));color:white;border-radius:16px;padding:12px 18px;font-family:'Manrope',sans-serif}
        .hc-total small{display:block;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;opacity:0.75}
        .hc-total b{font-size:20px;font-weight:800}
        .hc-select{padding:9px 12px;border-radius:10px;border:0.5px solid var(--border);background:var(--bg-card);color:var(--text-primary);font-size:13px;font-family:inherit;outline:none;max-width:100%}
        .hc-mes{background:var(--bg-card);border-radius:18px;padding:16px 18px;border:0.5px solid var(--border-light);box-shadow:0 2px 12px var(--shadow);margin-bottom:14px}
        .hc-mes-head{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px}
        .hc-mes-titulo{font-size:13px;font-weight:800;color:var(--text-primary);font-family:'Manrope',sans-serif}
        .hc-mes-total{font-size:13px;font-weight:800;color:#059669;font-family:'Manrope',sans-serif}
        .hc-row{display:grid;grid-template-columns:70px 1fr 1fr 110px 90px 28px;gap:10px;align-items:center;padding:9px 0;border-top:0.5px solid var(--border-light);font-size:12px;color:var(--text-primary)}
        .hc-fecha{color:var(--text-muted);font-size:11px}
        .hc-metodo{font-size:11px;color:var(--text-muted)}
        .hc-monto{text-align:right;font-weight:700;font-family:'Manrope',sans-serif}
        .hc-del{width:26px;height:26px;border-radius:8px;border:none;background:transparent;color:var(--text-muted);cursor:pointer;display:flex;align-items:center;justify-content:center}
        .hc-del:hover{background:#FEF2F2;color:#EF4444}
        .hc-empty{text-align:center;padding:50px 20px;color:var(--text-muted);font-size:13px;line-height:1.6}
        @media(max-width:768px){
          .hc-row{grid-template-columns:1fr auto 28px;gap:2px 10px}
          .hc-row .hc-fecha{grid-column:1}
          .hc-row .hc-alumna{grid-column:1}
          .hc-row .hc-curso{grid-column:1;color:var(--text-muted)}
          .hc-row .hc-metodo{grid-column:1}
          .hc-row .hc-monto{grid-row:1;grid-column:2}
          .hc-row .hc-del{grid-row:1;grid-column:3}
        }
      `}</style>

      <div className="hc">
        <Link href="/finances" className="hc-back"><ChevronLeft size={14}/> Volver a Finanzas</Link>
        <div className="hc-title"><GraduationCap size={20}/> {hayMemb ? 'Historial de cursos y membresías' : 'Historial de cursos'}</div>
        <div className="hc-sub">Cada pago de curso confirmado: los de Mercado Pago se cargan solos, y los que confirmás a mano desde la pestaña Alumnas de cada curso.{hayMemb ? ' Los de membresías se anotan solos al confirmarse cada cobro.' : ''}</div>

        {error ? <div className="hc-empty">{error}</div> : (<>
          <div className="hc-top">
            <div className="hc-total"><small>{etiquetaTotal}</small><b>{formatPesos(totalGeneral)}</b></div>
            {(Object.keys(cursos).length > 1 || hayMemb) && (
              // Filtrar (botón chico + hoja desde abajo): un solo valor elegido a la vez, igual que la lista de antes
              // ('' = todo, '_cursos', '_memb', o el id de un curso / 'memb:<id>'). Tocar la opción elegida la saca (vuelve a Todo).
              <BotonFiltrar cantidad={filtroCurso ? 1 : 0} onQuitar={() => setFiltroCurso('')} textoListo={`Ver ${filtrados.length} ${filtrados.length === 1 ? 'pago' : 'pagos'}`}>
                {hayMemb && <GrupoFiltro titulo="Mostrar">
                  <OpcionFiltro activa={filtroCurso === '_cursos'} onClick={() => setFiltroCurso(filtroCurso === '_cursos' ? '' : '_cursos')}>Solo cursos</OpcionFiltro>
                  <OpcionFiltro activa={filtroCurso === '_memb'} onClick={() => setFiltroCurso(filtroCurso === '_memb' ? '' : '_memb')}>Solo membresías</OpcionFiltro>
                </GrupoFiltro>}
                {Object.keys(cursos).length > 0 && <GrupoFiltro titulo="Cursos">
                  {Object.entries(cursos).map(([id, titulo]) => <OpcionFiltro key={id} activa={filtroCurso === id} onClick={() => setFiltroCurso(filtroCurso === id ? '' : id)}>{titulo}</OpcionFiltro>)}
                </GrupoFiltro>}
                {hayMemb && Object.keys(membresias).length > 0 && <GrupoFiltro titulo="Membresías">
                  {Object.entries(membresias).map(([id, n]) => <OpcionFiltro key={id} activa={filtroCurso === id} onClick={() => setFiltroCurso(filtroCurso === id ? '' : id)}>{n.replace(/^Membresía · /, '')}</OpcionFiltro>)}
                </GrupoFiltro>}
              </BotonFiltrar>
            )}
          </div>

          {porMes.length === 0 ? (
            <div className="hc-empty">
              {filtroCurso === '_memb' || filtroCurso.startsWith('memb:') ? 'Todavía no hay cobros de esta membresía.' : 'Todavía no hay pagos de cursos registrados.'}<br/>
              Aparecen acá cuando una alumna paga con Mercado Pago o cuando confirmás un pago desde la pestaña Alumnas.
            </div>
          ) : porMes.map(g => (
            <div key={g.clave} className="hc-mes">
              <div className="hc-mes-head">
                <div className="hc-mes-titulo">{g.titulo}</div>
                <div className="hc-mes-total">{formatPesos(g.total)}</div>
              </div>
              {g.pagos.map(p => (
                <div key={p.id} className="hc-row">
                  <div className="hc-fecha">{new Date(p.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}</div>
                  <div className="hc-alumna" style={{fontWeight:600,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                    {p.membresia ? ((p.person_id && alumnas['p:' + p.person_id]) || 'Miembra') : ((p.enrollment_id && alumnas[p.enrollment_id]) || 'Alumna')}
                  </div>
                  <div className="hc-curso" style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                    {nombreDe(p)}
                  </div>
                  <div className="hc-metodo">
                    {p.membresia
                      ? <>{METODO_MEMB[p.metodo] || p.metodo}{p.tipo === 'renovacion' ? ' · renovación' : ' · alta'}{(p.meses || 1) >= 12 ? ' · anual' : ''}</>
                      : <>{p.metodo === 'mercadopago' ? '💳 Mercado Pago' : '✋ Confirmado a mano'}{p.tipo === 'renovacion' ? ' · renovación' : ''}</>}
                  </div>
                  <div className="hc-monto">{Number(p.monto_usd) > 0 ? `USD ${Number(p.monto_usd).toLocaleString('es-AR')}` : formatPesos(Number(p.monto) || 0)}</div>
                  {p.membresia ? <span className="hc-del" aria-hidden="true"/> : (
                    <button className="hc-del" onClick={() => borrarPago(p.id)} disabled={borrando === p.id} aria-label="Borrar pago">
                      <Trash2 size={13}/>
                    </button>
                  )}
                </div>
              ))}
            </div>
          ))}
        </>)}
      </div>
    </>
  )
}