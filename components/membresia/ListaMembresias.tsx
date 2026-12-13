'use client'
// Pestaña "Membresías" dentro de Cursos (idea 10). Lista las membresías de la terapeuta y crea una nueva.
// QUÉ HACE: 1) carga sus membresías con cuántos cursos incluye cada una; 2) "Nueva membresía" crea un borrador y lo abre;
// 3) tocar una tarjeta la abre.
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: doble o cien toques en "Nueva" → candado, se crea una sola · cargando → aviso ·
// falla la carga → mensaje con Reintentar · sin membresías → explicación de qué es y el botón · muchas → grilla con scroll ·
// nombre larguísimo → 2 renglones · plan Básico (en pausa) → se ven, no se crean · sesión vencida → al login ·
// precio raro en la base → se lee con las reglas (0 si no sirve) · otra pestaña creó una → aparece al volver a la pestaña.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Crown, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { toast } from '@/components/ToastProvider'
import { ahorroAnual, datosMembresia, formatoPrecio, type Membresia } from '@/lib/membresia'

type Fila = Membresia & { cursos: number }

export default function ListaMembresias({ pausa }: { pausa: boolean }) {
  const [moneda, setMoneda] = useState('ARS')
  const router = useRouter()
  const [filas, setFilas] = useState<Fila[] | null>(null)
  const [error, setError] = useState(false)
  const [creando, setCreando] = useState(false)
  const candado = useRef(false)

  // trae los datos sin tocar el estado; quien llama decide qué mostrar (así no hay cambios de estado dentro del efecto)
  const traer = useCallback(async () => {
    const s = createClient()
    const { data: { user } } = await s.auth.getUser()
    if (!user) { window.location.href = '/auth/login'; return null }
    const [{ data, error }, { data: perfil }] = await Promise.all([
      s.from('membresias').select('*, membresia_cursos(count)').eq('user_id', user.id).order('created_at', { ascending: false }),
      s.from('therapist_profiles').select('moneda').eq('user_id', user.id).maybeSingle(),
    ])
    if (error) throw error
    return { moneda: (perfil?.moneda as string) || 'ARS', filas: (data || []).map((f: Record<string, unknown>) => ({ ...datosMembresia(f as Partial<Membresia>), cursos: Number((f.membresia_cursos as { count: number }[] | undefined)?.[0]?.count) || 0 })) }
  }, [])
  const cargar = useCallback(() => traer().then(r => { if (r) { setMoneda(r.moneda); setFilas(r.filas); setError(false) } }, () => setError(true)), [traer])
  useEffect(() => {
    let vivo = true
    const ir = () => traer().then(r => { if (vivo && r) { setMoneda(r.moneda); setFilas(r.filas); setError(false) } }, () => { if (vivo) setError(true) })
    ir()
    const volver = () => { if (document.visibilityState === 'visible') ir() }
    document.addEventListener('visibilitychange', volver)
    return () => { vivo = false; document.removeEventListener('visibilitychange', volver) }
  }, [traer])

  async function nueva() {
    if (candado.current || pausa) return
    candado.current = true; setCreando(true)
    try {
      const s = createClient()
      const { data, error } = await s.from('membresias').insert({ nombre: '' }).select('id').single()
      if (error || !data) throw error
      router.push(`/courses/membresias/${data.id}`)
    } catch {
      toast('No se pudo crear. Revisá tu conexión y probá de nuevo.', 'error')
      candado.current = false; setCreando(false)
    }
  }

  return (
    <div>
      <style>{CSS}</style>
      <div className="lm-cab">
        <p>Juntá varios cursos (y tus artículos, si querés) en una suscripción mensual o anual. Quien se une entra a todo mientras esté al día.</p>
        {!pausa && <button type="button" className="lm-nueva" onClick={nueva} disabled={creando}><Plus size={15}/> {creando ? 'Creando…' : 'Nueva membresía'}</button>}
      </div>
      {error ? <div className="lm-vacio" role="alert">No pudimos cargar tus membresías. <button type="button" onClick={() => { setError(false); setFilas(null); cargar() }}>Reintentar</button></div>
        : filas === null ? <div className="lm-vacio">Cargando…</div>
        : filas.length === 0 ? <div className="lm-vacio"><Crown size={34} style={{ opacity: .35 }}/><b>Todavía no tenés membresías</b>Creá una, elegí qué cursos incluye y ponele precio. Se publica cuando esté completa.</div>
        : <div className="lm-grilla">{filas.map(f => {
            const ahorro = ahorroAnual(f.precio_mensual, f.precio_anual)
            return (
              <button type="button" key={f.id} className="lm-t" onClick={() => router.push(`/courses/membresias/${f.id}`)}>
                <span className={`lm-badge ${f.estado}`}>{f.estado === 'publicada' ? 'Publicada' : 'Borrador'}</span>
                <span className="lm-n">{f.nombre.trim() || 'Sin nombre'}</span>
                <span className="lm-d">{f.cursos} {f.cursos === 1 ? 'curso' : 'cursos'}{f.incluye_escritos ? ' · artículos' : ''}</span>
                <span className="lm-p">{f.precio_mensual > 0 ? <>{formatoPrecio(f.precio_mensual, moneda)} <small>por mes</small></> : <small>Sin precio</small>}{ahorro > 0 && <em>Anual −{ahorro}%</em>}</span>
              </button>
            )
          })}</div>}
    </div>
  )
}

const CSS = `
.lm-cab{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin:4px 0 14px}
.lm-cab p{flex:1 1 280px;margin:0;font-size:13px;line-height:1.55;color:var(--text-muted)}
.lm-nueva{display:flex;align-items:center;gap:7px;min-height:44px;padding:0 18px;border:none;border-radius:14px;background:linear-gradient(135deg,var(--accent),var(--accent-strong));color:#fff;font:700 13.5px inherit;font-family:inherit;cursor:pointer}
.lm-nueva:disabled{opacity:.6;cursor:default}
.lm-vacio{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;padding:48px 20px;color:var(--text-muted);font-size:13.5px;line-height:1.6}
.lm-vacio b{color:var(--text-primary);font-size:15.5px}
.lm-vacio button{border:none;background:none;color:var(--accent);font:inherit;font-weight:700;text-decoration:underline;cursor:pointer;min-height:44px}
.lm-grilla{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
.lm-t{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:18px;border-radius:20px;border:.5px solid var(--border-light);background:var(--bg-card);color:var(--text-primary);text-align:left;font-family:inherit;cursor:pointer;overflow:hidden;transition:transform .2s,box-shadow .2s}
.lm-t::before{content:'';position:absolute;inset:0 0 auto;height:5px;background:linear-gradient(90deg,#B0557A,var(--accent))}
.lm-t:hover{transform:translateY(-2px);box-shadow:0 8px 24px var(--shadow)}
.lm-t:focus-visible{outline:2.5px solid var(--accent);outline-offset:2px}
.lm-badge{font-size:9.5px;font-weight:800;letter-spacing:1px;text-transform:uppercase;padding:3px 9px;border-radius:20px;background:#FEF9C3;color:#92400E}
.lm-badge.publicada{background:#DCFCE7;color:#166534}
.lm-n{font-size:16px;font-weight:800;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.lm-d{font-size:12.5px;color:var(--text-muted)}
.lm-p{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;font-size:16px;font-weight:800;color:var(--accent)}
.lm-p small{font-size:11.5px;font-weight:600;color:var(--text-muted)}
.lm-p em{font-style:normal;font-size:11px;font-weight:800;padding:2px 8px;border-radius:20px;background:var(--accent-light);color:var(--accent)}
@media(prefers-reduced-motion:reduce){.lm-t{transition:none}.lm-t:hover{transform:none}}
`
