'use client'

import { useState, useEffect, useRef } from 'react'
import AvisoPortada from '@/components/AvisoPortada'
import { createClient } from '@/lib/supabase'
import { Plus, X, Video, Trash2 } from 'lucide-react'
import { comprimirImagen } from '@/lib/comprimirImagen'
import { toast } from '@/components/ToastProvider'
import CampoPlata from '@/components/CampoPlata'
import { AYUDA_CURSO } from '@/lib/ayudaCursos'
import ArchivosDescargable, { type Archivo } from '@/components/ArchivosDescargable'
import BonusEditor, { limpiarBonus, type Bonus } from '@/components/BonusEditor'
import VentaCurso, { type EstadoVenta } from '@/components/cursos/VentaCurso'

type Curso = {
  id: string; titulo: string; slug: string
  descripcion_corta: string; descripcion_larga: string
  imagen_url: string; video_presentacion_url: string
  precio: number; precio_original: number | null
  precio_usd?: number | null
  modalidad: string; nivel: string; idioma: string
  duracion_estimada_horas: number | null
  politica_reembolso: string; dias_garantia: number | null
  para_quien: string[]; que_aprenderas: string[]; requisitos: string[]
  estado: string
  cobro_automatico?: boolean
  user_id: string
  tipo?: string
  bonus?: Bonus[]
  visibilidad?: string // 'publico' | 'membresia' (solo si la base ya tiene la columna)
}

type Testimonio = {
    id: string; tipo: string; nombre: string; texto: string
    avatar_url: string | null; video_url: string | null; orden: number
  }

  export default function CourseInfoTab({ curso, onUpdate, pausado = false }: { curso: Curso; onUpdate: (c: Curso) => void; pausado?: boolean }) {
    const esDescargable = curso.tipo === 'descargable'
    const [form, setForm] = useState({ ...curso,
    para_quien: curso.para_quien?.length ? curso.para_quien : [''],
    que_aprenderas: curso.que_aprenderas?.length ? curso.que_aprenderas : [''],
    requisitos: curso.requisitos?.length ? curso.requisitos : [''],
    bonus: Array.isArray(curso.bonus) ? curso.bonus : [],
  })
  const [archivos, setArchivos] = useState<Archivo[] | null>(null)
  const [guardando, setGuardando] = useState(false)
  // ── autoguardado
  const formRef = useRef(form)
  formRef.current = form
  const guardadoRef = useRef(JSON.stringify(form))
  const guardandoRef = useRef(false)
  const repetirRef = useRef(false)
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cursoRef = useRef(curso)
  cursoRef.current = curso
  const [subiendoImagen, setSubiendoImagen] = useState(false)
  const [avisoCobro, setAvisoCobro] = useState('')
  // pregunta sobre las alumnas suscriptas cuando cambia el precio o pasa a pago único
  const [pregunta, setPregunta] = useState<null | { tipo: 'precio' | 'modalidad'; suscriptas: number; precioAntes: number; precioAhora: number }>(null)
  const [resolviendo, setResolviendo] = useState(false)
  const [revisandoMP, setRevisandoMP] = useState(false)
  const [msg, setMsg] = useState('')
  // dónde se ofrece (suelto, solo membresía o las dos): la hoja se abre al Publicar si tiene membresías, o con Cambiar
  const [hojaVenta, setHojaVenta] = useState<null | 'publicar' | 'cambiar'>(null)
  const ventaRef = useRef<EstadoVenta>({ cargando: true, membresias: [] })
  const alEstadoVenta = useRef((e: EstadoVenta) => { ventaRef.current = e }).current
  function tocarPublicar() {
    if (esDescargable) return guardar('publicado')
    if (ventaRef.current.cargando) { toast('Un segundo: estamos revisando tus membresías.', 'info'); return }
    if (ventaRef.current.membresias.length > 0) setHojaVenta('publicar')
    else guardar('publicado')
  }

  const [testimonios, setTestimonios] = useState<Testimonio[]>([])
  const [subiendoTesti, setSubiendoTesti] = useState<string | null>(null)
  const [guardandoTesti, setGuardandoTesti] = useState(false)
  const [nuevoTesti, setNuevoTesti] = useState({ tipo: 'texto', nombre: '', texto: '', avatar_url: '', video_url: '' })

  useEffect(() => { cargarTestimonios() }, [])

  async function cargarTestimonios() {
    const supabase = createClient()
    const { data } = await supabase.from('course_testimonials').select('*').eq('course_id', curso.id).order('orden')
    if (data) setTestimonios(data)
  }

  async function subirImagen(file: File) {
    setSubiendoImagen(true)
    try {
      const archivoComprimido = await comprimirImagen(file)
      const supabase = createClient()
      const nombre = `${curso.user_id}/${Date.now()}.jpg` // cada terapeuta en su propia carpeta
      const { error: errSubida } = await supabase.storage.from('course-images').upload(nombre, archivoComprimido, { upsert: true })
      if (errSubida) throw errSubida
      const { data } = supabase.storage.from('course-images').getPublicUrl(nombre)
      setForm(prev => ({ ...prev, imagen_url: data.publicUrl }))
    } catch (err: any) {
      toast(err?.message || 'No se pudo procesar la imagen.', 'error')
    } finally { setSubiendoImagen(false) }
  }

  async function subirArchivoTesti(file: File, campo: 'avatar_url' | 'video_url') {
    setSubiendoTesti(campo)
    try {
      const supabase = createClient()
      const ext = file.name.split('.').pop()
      const path = `${curso.user_id}/testimonios/${curso.id}/${Date.now()}.${ext}`
      await supabase.storage.from('course-images').upload(path, file, { upsert: true })
      const { data } = supabase.storage.from('course-images').getPublicUrl(path)
      setNuevoTesti(prev => ({ ...prev, [campo]: data.publicUrl }))
    } finally { setSubiendoTesti(null) }
  }

  async function agregarTestimonio() {
    if (nuevoTesti.tipo === 'texto' && !nuevoTesti.texto.trim()) return
    if (nuevoTesti.tipo === 'imagen' && !nuevoTesti.avatar_url) return
    setGuardandoTesti(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase.from('course_testimonials').insert({
        course_id: curso.id,
        tipo: nuevoTesti.tipo,
        nombre: nuevoTesti.nombre,
        texto: nuevoTesti.texto,
        avatar_url: nuevoTesti.avatar_url || null,
        video_url: nuevoTesti.video_url || null,
        orden: testimonios.length,
      }).select().single()
      if (error) console.error('Error insertando testimonio:', error)
      if (data) {
        setTestimonios(prev => [...prev, data])
        setNuevoTesti({ tipo: 'texto', nombre: '', texto: '', avatar_url: '', video_url: '' })
      }
    } finally { setGuardandoTesti(false) }
  }

  async function eliminarTestimonio(id: string) {
    const supabase = createClient()
    await supabase.from('course_testimonials').delete().eq('id', id)
    setTestimonios(prev => prev.filter(t => t.id !== id))
  }

  // botón "Guardar cambios", "Publicar" y "Archivar"
  async function guardar(estado?: string): Promise<boolean> {
    if (autoTimerRef.current) clearTimeout(autoTimerRef.current)
    return !!(await guardarCurso({ estado, silencioso: false }))
  }

  function programarAutoguardado(ms: number) {
    if (autoTimerRef.current) clearTimeout(autoTimerRef.current)
    autoTimerRef.current = setTimeout(() => { guardarCurso({ silencioso: true }) }, ms)
  }

  async function guardarCurso({ estado, silencioso }: { estado?: string; silencioso: boolean }) {
    if (guardandoRef.current) { repetirRef.current = true; return }
    const f = formRef.current
    const foto = JSON.stringify(f)
    if (silencioso && !estado && foto === guardadoRef.current) return

    // precio vacío: no lo tocamos (se guarda el resto) y avisamos
    // un descargable sin archivos no se publica (nadie compraría algo vacío)
    if (estado === 'publicado' && esDescargable && archivos !== null && archivos.length === 0) {
      toast('Subí al menos un archivo antes de publicar.', 'error')
      return
    }
    if (estado === 'publicado' && pausado) {
      toast('Tu plan es Básico: publicar es parte de Luma Premium.', 'error')
      return
    }
    const precioVacio = (f.precio as any) === '' || f.precio == null
    if (precioVacio && (!silencioso || estado)) {
      toast('Escribí el precio del curso (0 si es gratuito) antes de guardar.', 'error')
      return
    }
    const precioNuevo = precioVacio ? null : Number(f.precio)
    const precioAnterior = cursoRef.current.precio == null ? null : Number(cursoRef.current.precio)
    if (precioNuevo === 0 && precioAnterior !== 0) {
      const ok = confirm('El precio quedó en $0: este curso va a ser GRATUITO. Las alumnas se van a inscribir sin pagar y van a tener acceso para siempre. ¿Confirmás?')
      if (!ok) {
        // vuelve al precio que tenía, así no queda guardado por error
        setForm(prev => ({ ...prev, precio: precioAnterior as any }))
        return
      }
    }

    guardandoRef.current = true
    setGuardando(true)
    setMsg('Guardando…')
    let ok = false
    try {
      const supabase = createClient()
      const datos: any = {
        titulo: f.titulo,
        descripcion_corta: f.descripcion_corta,
        descripcion_larga: f.descripcion_larga,
        imagen_url: f.imagen_url,
        video_presentacion_url: f.video_presentacion_url,
        precio_original: f.precio_original ? Number(f.precio_original) : null,
        modalidad: f.modalidad,
        nivel: f.nivel,
        duracion_estimada_horas: f.duracion_estimada_horas ? Number(f.duracion_estimada_horas) : null,
        politica_reembolso: f.politica_reembolso,
        dias_garantia: f.dias_garantia ? Number(f.dias_garantia) : null,
        para_quien: f.para_quien.filter(x => x.trim()),
        que_aprenderas: f.que_aprenderas.filter(x => x.trim()),
        requisitos: f.requisitos.filter(x => x.trim()),
        // el cobro automático solo vale para cursos mensuales
        cobro_automatico: !!f.cobro_automatico && f.modalidad === 'suscripcion',
        updated_at: new Date().toISOString(),
        ...(estado ? { estado } : {}),
      }
      if (precioNuevo !== null) datos.precio = precioNuevo
      // bonus de regalo: solo si la base ya tiene la columna
      if ('bonus' in curso) datos.bonus = limpiarBonus(f.bonus)
      // precio en dólares: solo si la base ya tiene la columna (si no, el curso se guarda igual que siempre)
      if ('precio_usd' in curso) datos.precio_usd = Number(f.precio_usd) > 0 ? Number(f.precio_usd) : null
      const { data, error } = await supabase.from('courses').update(datos).eq('id', curso.id).select().single()
      if (error || !data) {
        console.error('Error guardando curso:', error)
        const sinRed = typeof navigator !== 'undefined' && navigator.onLine === false
        const sinPremium = String(error?.message || '').includes('premium_requerido')
        setMsg(sinRed ? 'Sin conexión · se guarda cuando vuelva' : sinPremium ? 'Publicar es parte de Premium' : 'No se pudo guardar')
        if (!silencioso || estado) toast(sinPremium ? 'Publicar es parte de Luma Premium.' : 'No se pudo guardar: ' + (error?.message || 'intentá de nuevo.'), 'error')
        return
      }
      guardadoRef.current = precioVacio ? JSON.stringify({ ...f, precio: '' }) : foto
      const anterior = cursoRef.current
      onUpdate(data)
      // ¿cambió el precio o dejó de ser mensual? si tiene alumnas suscriptas, le preguntamos qué hacer con ellas
      const cambioPrecio = anterior.modalidad === 'suscripcion' && data.modalidad === 'suscripcion' && Number(anterior.precio) > 0 && Number(data.precio) > 0 && Number(anterior.precio) !== Number(data.precio)
      const dejoDeSerMensual = anterior.modalidad === 'suscripcion' && data.modalidad !== 'suscripcion'
      if (cambioPrecio || dejoDeSerMensual) {
        try {
          const { data: { session } } = await supabase.auth.getSession()
          const res = await fetch('/api/cursos/suscripcion/cambio-curso', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ courseId: curso.id, accion: 'contar', accessToken: session?.access_token }),
          })
          const r = await res.json().catch(() => ({}))
          if (r.suscriptas > 0) setPregunta({ tipo: dejoDeSerMensual ? 'modalidad' : 'precio', suscriptas: r.suscriptas, precioAntes: Number(anterior.precio), precioAhora: Number(data.precio) })
        } catch (e) { console.error('Error contando suscriptas:', e) }
      }
      ok = true
      setMsg('✓ Guardado')
      if (estado === 'publicado') toast(esDescargable ? 'Tu descargable ya está a la venta' : 'Tu curso ya está a la venta', 'success')
    } catch (err) {
      console.error(err)
      setMsg('No se pudo guardar')
      if (!silencioso) toast('No se pudo guardar. Revisá tu conexión e intentá de nuevo.', 'error')
    } finally {
      guardandoRef.current = false
      setGuardando(false)
      if (repetirRef.current) {
        repetirRef.current = false
        setTimeout(() => { guardarCurso({ silencioso: true }) }, 0)
      } else if (ok) {
        setTimeout(() => setMsg(prev => prev === '✓ Guardado' ? '' : prev), 2000)
      }
    }
    return ok
  }

  // cambios que no son escribir (modalidad, nivel, imagen, agregar o borrar ítems) se guardan solos
  useEffect(() => {
    if (JSON.stringify(form) === guardadoRef.current) return
    const el = typeof document !== 'undefined' ? document.activeElement as HTMLElement | null : null
    const tipoInput = el && el.tagName === 'INPUT' ? (el as HTMLInputElement).type : ''
    const escribiendo = !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox','radio','file','button','submit'].includes(tipoInput)))
    if (escribiendo) return // se guarda al salir del campo
    programarAutoguardado(700)
  }, [form])

  // si cierra la app, cambia de app o se va de la página: guardamos lo último
  useEffect(() => {
    function alOcultar() { if (document.visibilityState === 'hidden') guardarCurso({ silencioso: true }) }
    function alSalir() { guardarCurso({ silencioso: true }) }
    function alVolverRed() { programarAutoguardado(300) }
    document.addEventListener('visibilitychange', alOcultar)
    window.addEventListener('pagehide', alSalir)
    window.addEventListener('online', alVolverRed)
    return () => {
      document.removeEventListener('visibilitychange', alOcultar)
      window.removeEventListener('pagehide', alSalir)
      window.removeEventListener('online', alVolverRed)
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current)
      guardarCurso({ silencioso: true })
    }
  }, [])

  async function resolverPregunta(accion: 'aplicar_precio' | 'cancelar_todas' | null) {
    if (!accion) { setPregunta(null); return } // mantener: no se toca nada
    setResolviendo(true)
    try {
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/cursos/suscripcion/cambio-curso', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: curso.id, accion, accessToken: session?.access_token }),
      })
      const r = await res.json().catch(() => ({ ok: false }))
      if (!r.ok) { toast(r.mensaje || 'No se pudo completar. Probá de nuevo.', 'error'); return }
      const fallidas = Number(r.fallidas) || 0
      alert(accion === 'aplicar_precio'
        ? `Listo: ${r.cambiadas || 0} alumna(s) pasan a pagar el precio nuevo desde su próxima cuota. Les dejamos un aviso en su cuenta.${fallidas ? `\n\n${fallidas} no se pudieron cambiar: siguen con el precio anterior.` : ''}`
        : `Listo: se cancelaron ${r.canceladas || 0} suscripción(es). Cada alumna conserva el acceso que ya pagó.${fallidas ? `\n\n${fallidas} no se pudieron cancelar: probá de nuevo desde la pestaña Alumnas.` : ''}`)
      setPregunta(null)
    } finally { setResolviendo(false) }
  }

  // antes de prender el cobro automático, revisamos que tenga Mercado Pago conectado
  async function cambiarCobroAutomatico(prender: boolean) {
    setAvisoCobro('')
    if (!prender) { setForm(prev => ({ ...prev, cobro_automatico: false })); return }
    if (Number(form.precio) < 15) { setAvisoCobro('Mercado Pago no acepta cobros automáticos de menos de $15. Subí el precio para poder prenderlo.'); return }
    setRevisandoMP(true)
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setAvisoCobro('Tu sesión venció. Volvé a entrar.'); return }
      const [{ data: perfil }, { data: cred }] = await Promise.all([
        supabase.from('therapist_profiles').select('mp_activo').eq('user_id', user.id).maybeSingle(),
        supabase.from('mp_credenciales').select('user_id').eq('user_id', user.id).maybeSingle(),
      ])
      if (!perfil?.mp_activo || !cred) {
        setAvisoCobro('Para cobrar solo cada mes necesitás Mercado Pago conectado y activado.')
        return
      }
      setForm(prev => ({ ...prev, cobro_automatico: true }))
    } finally { setRevisandoMP(false) }
  }

  function agregarItem(campo: 'para_quien' | 'que_aprenderas' | 'requisitos') {
    setForm(prev => ({ ...prev, [campo]: [...prev[campo], ''] }))
  }
  function editarItem(campo: 'para_quien' | 'que_aprenderas' | 'requisitos', idx: number, valor: string) {
    setForm(prev => { const n = [...prev[campo]]; n[idx] = valor; return { ...prev, [campo]: n } })
  }
  function eliminarItem(campo: 'para_quien' | 'que_aprenderas' | 'requisitos', idx: number) {
    setForm(prev => ({ ...prev, [campo]: prev[campo].filter((_, i) => i !== idx) }))
  }

  return (
    <div style={{padding:'20px',maxWidth:'720px',paddingBottom:'160px'}} onBlurCapture={() => programarAutoguardado(300)}>
      <style>{`
        .field{display:flex;flex-direction:column;gap:4px;margin-bottom:16px}
        .field label{font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.5px}
        .field input,.field textarea,.field select{padding:10px 12px;border-radius:10px;border:0.5px solid var(--border);font-size:13px;font-family:inherit;color:var(--text-primary);background:var(--bg-input);outline:none;width:100%}
        .field textarea{resize:none;min-height:80px}
        .field-hint{font-size:11px;color:var(--text-muted);margin-top:2px;line-height:1.45}
        .section-hint{font-size:11px;color:var(--text-muted);margin:-6px 0 10px;line-height:1.45}
        .section-title{font-size:13px;font-weight:700;color:var(--text-primary);margin-bottom:12px;margin-top:24px;padding-bottom:8px;border-bottom:0.5px solid var(--border-light)}
        .bullet-item{display:flex;gap:8px;align-items:center;margin-bottom:6px}
        .bullet-item input{flex:1;padding:8px 10px;border-radius:8px;border:0.5px solid var(--border);font-size:12px;font-family:inherit;color:var(--text-primary);background:var(--bg-input);outline:none}
        .btn-add{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--accent);background:transparent;border:0.5px solid var(--accent);border-radius:8px;padding:5px 10px;cursor:pointer;font-family:inherit;margin-top:4px}
        .btn-remove{width:24px;height:24px;border-radius:6px;border:none;background:#FEE2E2;color:#EF4444;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0}
               .precio-row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
       .testi-tipo-row{display:flex;gap:6px;margin-bottom:12px}
       .testi-tipo-btn{flex:1;padding:8px;border-radius:8px;border:0.5px solid var(--border);background:var(--bg-input);font-size:11px;font-weight:600;color:var(--text-muted);cursor:pointer;font-family:inherit}
       .testi-tipo-btn.act{background:var(--accent);color:white;border-color:var(--accent)}
       .testi-card{display:flex;gap:10px;align-items:center;padding:10px;border:0.5px solid var(--border);border-radius:10px;margin-bottom:8px;background:var(--bg-input)}
       .testi-card-thumb{width:40px;height:40px;border-radius:8px;object-fit:cover;flex-shrink:0;background:var(--border-light)}
       .testi-card-texto{flex:1;font-size:12px;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
       .testi-upload-box{border:0.5px dashed var(--border);border-radius:10px;padding:14px;text-align:center;background:var(--bg-input);cursor:pointer;font-size:12px;color:var(--text-muted)}
       .bottom-bar{position:fixed;bottom:calc(72px + env(safe-area-inset-bottom));left:0;right:0;background:transparent;border-top:none;border-bottom:none;padding:12px 20px;display:flex;gap:8px;justify-content:flex-end;align-items:center;z-index:201;flex-wrap:wrap}
@media(min-width:768px){.bottom-bar{left:200px;bottom:0;border-bottom:none}}
      `}</style>

      <div className="section-title">Información básica</div>
      <div className="field">
        <label>Título *</label>
        <input value={form.titulo || ''} onChange={e => setForm({...form, titulo: e.target.value})}/>
        <span className="field-hint">{esDescargable ? AYUDA_CURSO.descargable.titulo : AYUDA_CURSO.titulo}</span>
      </div>
      <div className="field">
        <label>Descripción corta</label>
        <textarea value={form.descripcion_corta || ''} maxLength={150}
          onChange={e => setForm({...form, descripcion_corta: e.target.value})}/>
        <span className="field-hint">{esDescargable ? AYUDA_CURSO.descargable.descripcionCorta : AYUDA_CURSO.descripcionCorta} · {form.descripcion_corta?.length || 0}/150</span>
      </div>
      <div className="field">
        <label>Descripción completa</label>
        <textarea value={form.descripcion_larga || ''} style={{minHeight:'120px'}}
          onChange={e => setForm({...form, descripcion_larga: e.target.value})}/>
        <span className="field-hint">{esDescargable ? AYUDA_CURSO.descargable.descripcionLarga : AYUDA_CURSO.descripcionLarga}</span>
      </div>
      <div className="field">
        <label>Imagen de portada</label>
        <div style={{border:'0.5px dashed var(--border)',borderRadius:'12px',padding:'20px',textAlign:'center',background:'var(--bg-input)',cursor:'pointer'}}
          onClick={() => document.getElementById('img-edit')?.click()}>
          {form.imagen_url
            ? <img src={form.imagen_url} alt="portada" style={{width:'100%',height:'160px',objectFit:'cover',borderRadius:'8px'}}/>
            : <div style={{color:'var(--text-muted)',fontSize:'13px'}}>{subiendoImagen ? 'Subiendo...' : '📷 Tocá para cambiar la imagen'}</div>
          }
          <input id="img-edit" type="file" accept="image/*" style={{display:'none'}}
            onChange={e => e.target.files?.[0] && subirImagen(e.target.files[0])}/>
        </div>
        <AvisoPortada url={form.imagen_url} />
        {form.imagen_url && <button onClick={() => setForm({...form, imagen_url: ''})}
          style={{fontSize:'11px',color:'#EF4444',background:'transparent',border:'none',cursor:'pointer',marginTop:'4px',fontFamily:'inherit'}}>× Eliminar imagen</button>}
      </div>
      <div className="field">
        <label>Video de presentación (YouTube)</label>
        <input value={form.video_presentacion_url || ''} placeholder="https://youtube.com/watch?v=..."
          onChange={e => setForm({...form, video_presentacion_url: e.target.value})}/>
        <span className="field-hint">{AYUDA_CURSO.video}</span>
      </div>

      {esDescargable && (<>
        <div className="section-title">Archivos</div>
        <div className="section-hint">Lo que la compradora descarga. Marcá como «bonus» los archivos de regalo: aparecen solos en la franja de bonus de tu página.</div>
        <ArchivosDescargable cursoId={curso.id} pausado={pausado} onCambio={setArchivos}/>
      </>)}

      <div className="section-title">{esDescargable ? 'Precio' : 'Precio y modalidad'}</div>
      <div className="precio-row">
        <div className="field">
        <label htmlFor="precio-curso">Precio base *</label>
        {/* vacío ≠ 0: vacío = sin precio todavía (no se guarda); 0 = curso gratis (pide confirmar). Por eso mostrarCero. */}
        <CampoPlata id="precio-curso" placeholder="Ej: 15.000" mostrarCero
            valor={(form.precio as any) === '' || form.precio == null ? null : Number(form.precio)}
            onCambio={n => setForm({...form, precio: (n === null ? '' : n) as any})}/>
            {(form.precio as any) !== '' && Number(form.precio) > 0 && <span className="field-hint">{esDescargable ? 'Pago único: quien lo compra lo descarga cuando quiera.' : AYUDA_CURSO.precio(form.modalidad)}</span>}
            {(form.precio as any) === '' && (
              <span className="field-hint" style={{color:'#B45309'}}>Escribí el precio (0 si es gratuito).</span>
            )}
            {(form.precio as any) !== '' && form.precio != null && Number(form.precio) === 0 && (
              <span className="field-hint" style={{color:'#059669'}}>
                {esDescargable ? 'Con precio $0 se va a poder descargar gratis (sirve como regalo para juntar contactos).' : 'Con precio $0 el curso es gratuito: las alumnas se inscriben sin pagar ni esperar aprobación, con acceso para siempre.'}
              </span>
            )}
        </div>
        <div className="field">
        <label htmlFor="precio-tachado-curso">Precio anterior, tachado (opcional)</label>
          <CampoPlata id="precio-tachado-curso" placeholder="Ej: 20.000" valor={form.precio_original}
            onCambio={n => setForm({...form, precio_original: n || null})}/>
          <span className="field-hint">{AYUDA_CURSO.precioTachado}</span>
        </div>
      </div>
      {'precio_usd' in curso && Number(form.precio) > 0 && (
        <div className="field">
          <label>Precio en dólares (opcional)</label>
          <input type="number" min="0" step="0.01" value={form.precio_usd ?? ''} placeholder="Ej: 40"
            onChange={e => setForm({...form, precio_usd: e.target.value ? Number(e.target.value) : null})}/>
          <span className="field-hint">{AYUDA_CURSO.precioUsd}</span>
        </div>
      )}
      {!esDescargable && <div className="field">
        <label>Modalidad</label>
        <select value={form.modalidad} onChange={e => setForm({...form, modalidad: e.target.value})}>
          <option value="unico">Pago único — acceso para siempre</option>
          <option value="suscripcion">Suscripción mensual</option>
        </select>
        {!((form.precio as any) !== '' && form.precio != null && Number(form.precio) === 0) && <span className="field-hint">{AYUDA_CURSO.modalidad(form.modalidad)}</span>}
        {(form.precio as any) !== '' && form.precio != null && Number(form.precio) === 0 && (
          <span className="field-hint">Al ser gratuito, las alumnas tienen acceso para siempre, sin importar la modalidad.</span>
        )}
      </div>}

      {!esDescargable && form.modalidad === 'suscripcion' && Number(form.precio) > 0 && (
        <div style={{border:'0.5px solid var(--border)',borderRadius:'12px',padding:'14px',marginBottom:'16px',background:'var(--bg-input)'}}>
          <label style={{display:'flex',alignItems:'flex-start',gap:'10px',cursor:'pointer'}}>
            <input type="checkbox" checked={!!form.cobro_automatico} disabled={revisandoMP}
              onChange={e => cambiarCobroAutomatico(e.target.checked)}
              style={{width:'18px',height:'18px',marginTop:'2px',flexShrink:0,accentColor:'var(--accent)'}}/>
            <span>
              <span style={{display:'block',fontSize:'13px',fontWeight:700,color:'var(--text-primary)'}}>🔁 Cobro automático con Mercado Pago</span>
              <span style={{display:'block',fontSize:'11.5px',color:'var(--text-muted)',lineHeight:1.55,marginTop:'4px'}}>
                Mercado Pago le cobra a cada alumna todos los meses, solo, y la plata entra en tu cuenta de Mercado Pago. Si la alumna deja de pagar, pierde el acceso sola: no tenés que perseguir a nadie.
                Las alumnas que hoy te pagan a mano no cambian nada: ven un botón para activar la renovación automática si quieren.
              </span>
            </span>
          </label>
          {revisandoMP && <div className="field-hint" style={{marginTop:'8px'}}>Revisando tu Mercado Pago…</div>}
          {!!form.cobro_automatico && Number(form.precio) < 15 && (
            <div className="field-hint" style={{marginTop:'8px',color:'#B45309'}}>⚠️ Mercado Pago no acepta cobros automáticos de menos de $15: con este precio las alumnas no van a poder suscribirse.</div>
          )}
          {avisoCobro && (
            <div style={{marginTop:'10px',fontSize:'12px',color:'#92400E',background:'#FFFBEB',border:'0.5px solid #FDE68A',borderRadius:'8px',padding:'8px 10px',lineHeight:1.5}}>
              {avisoCobro} {avisoCobro.includes('conectado') && <a href="/settings?bloque=cobros" style={{color:'#92400E',fontWeight:700}}>Conectalo en Página de reservas → Cobros</a>}
            </div>
          )}
          {!form.cobro_automatico && curso.cobro_automatico && (
            <div className="field-hint" style={{marginTop:'8px',color:'#B45309'}}>
              Si lo apagás, las alumnas nuevas pagan a mano. Las que ya están suscriptas siguen con su cobro automático (podés cancelarlas una por una desde la pestaña Alumnas).
            </div>
          )}
        </div>
      )}

      {!esDescargable && <>
      <div className="section-title">Detalles</div>
      <div className="precio-row">
        <div className="field">
          <label>Nivel</label>
          <select value={form.nivel} onChange={e => setForm({...form, nivel: e.target.value})}>
            <option value="principiante">Principiante</option>
            <option value="intermedio">Intermedio</option>
            <option value="avanzado">Avanzado</option>
          </select>
        </div>
        <div className="field">
          <label>Duración estimada (horas)</label>
          <input type="number" min="0" step="0.5" value={form.duracion_estimada_horas || ''}
            onChange={e => setForm({...form, duracion_estimada_horas: e.target.value ? Number(e.target.value) : null})}/>
          <span className="field-hint">{AYUDA_CURSO.duracion}</span>
        </div>
      </div>
      </>}

      <div className="section-title">Para quién es</div>
      <div className="section-hint">{AYUDA_CURSO.listas}</div>
      {form.para_quien.map((item, i) => (
        <div key={i} className="bullet-item">
          <input value={item} placeholder="Ej: Para vos si querés aprender tarot desde cero"
            onChange={e => editarItem('para_quien', i, e.target.value)}/>
          {form.para_quien.length > 1 && <button className="btn-remove" onClick={() => eliminarItem('para_quien', i)}><X size={10}/></button>}
        </div>
      ))}
      <button className="btn-add" onClick={() => agregarItem('para_quien')}><Plus size={11}/>Agregar</button>

      <div className="section-title">{esDescargable ? 'Qué vas a encontrar' : 'Qué vas a aprender'}</div>
      {form.que_aprenderas.map((item, i) => (
        <div key={i} className="bullet-item">
          <input value={item} placeholder={esDescargable ? 'Ej: 12 rituales simples para cada luna nueva' : 'Ej: Leer las 78 cartas del tarot'}
            onChange={e => editarItem('que_aprenderas', i, e.target.value)}/>
          {form.que_aprenderas.length > 1 && <button className="btn-remove" onClick={() => eliminarItem('que_aprenderas', i)}><X size={10}/></button>}
        </div>
      ))}
      <button className="btn-add" onClick={() => agregarItem('que_aprenderas')}><Plus size={11}/>Agregar</button>

      {!esDescargable && <>
      <div className="section-title">Requisitos previos</div>
      {form.requisitos.map((item, i) => (
        <div key={i} className="bullet-item">
          <input value={item} placeholder="Ej: No necesitás experiencia previa"
            onChange={e => editarItem('requisitos', i, e.target.value)}/>
          {form.requisitos.length > 1 && <button className="btn-remove" onClick={() => eliminarItem('requisitos', i)}><X size={10}/></button>}
        </div>
      ))}
      <button className="btn-add" onClick={() => agregarItem('requisitos')}><Plus size={11}/>Agregar</button>
      </>}

      <div className="section-title">Garantía</div>
      <div className="section-hint">{AYUDA_CURSO.garantia}</div>
      <div className="precio-row">
        <div className="field">
          <label>Días de garantía</label>
          <input type="number" min="0" value={form.dias_garantia || ''}
            onChange={e => setForm({...form, dias_garantia: e.target.value ? Number(e.target.value) : null})}/>
        </div>
        <div className="field">
          <label>Política de reembolso</label>
          <input value={form.politica_reembolso || ''}
            onChange={e => setForm({...form, politica_reembolso: e.target.value})}/>
        </div>
      </div>

      {'bonus' in curso && (<>
        <div className="section-title">Bonus de regalo</div>
        <div className="section-hint">{esDescargable
          ? 'Regalos que suman valor: aparecen en tu página con su valor tachado. Los archivos marcados como bonus se muestran solos; acá sumás los que no son archivo (un grupo, un encuentro en vivo).'
          : 'Regalos que suman valor: aparecen en tu página con su valor tachado y «de regalo». El contenido del bonus va en un módulo «BONUS» del curso.'}</div>
        <BonusEditor value={form.bonus} onChange={b => setForm(prev => ({ ...prev, bonus: b }))}/>
      </>)}

      <div className="section-title">Testimonios</div>

      {testimonios.map(ti => (
        <div key={ti.id} className="testi-card">
          {ti.avatar_url
            ? <img src={ti.avatar_url} className="testi-card-thumb"/>
            : <div className="testi-card-thumb"/>
          }
          <div style={{flex:1,minWidth:0}}>
          <div style={{fontSize:'11px',fontWeight:700,color:'var(--text-primary)'}}>{ti.nombre || 'Sin nombre'}</div>
            <div className="testi-card-texto">{ti.texto}</div>
          </div>
          <button className="btn-remove" onClick={() => eliminarTestimonio(ti.id)}><X size={10}/></button>
        </div>
      ))}

      <div style={{border:'0.5px solid var(--border)',borderRadius:'12px',padding:'14px',marginTop:'10px'}}>
      <div className="testi-tipo-row">
          <button className={`testi-tipo-btn${nuevoTesti.tipo==='texto'?' act':''}`} onClick={() => setNuevoTesti({...nuevoTesti, tipo:'texto'})}>Texto</button>
          <button className={`testi-tipo-btn${nuevoTesti.tipo==='imagen'?' act':''}`} onClick={() => setNuevoTesti({...nuevoTesti, tipo:'imagen'})}>Imagen</button>
        </div>

        <div className="field">
          <label>Nombre de la alumna</label>
          <input value={nuevoTesti.nombre} placeholder="Ej: Camila R."
            onChange={e => setNuevoTesti({...nuevoTesti, nombre: e.target.value})}/>
        </div>

        {nuevoTesti.tipo === 'texto' && (
          <div className="field">
            <label>Testimonio</label>
            <textarea value={nuevoTesti.texto} placeholder="Qué dijo la alumna..."
              onChange={e => setNuevoTesti({...nuevoTesti, texto: e.target.value})}/>
          </div>
        )}

        {nuevoTesti.tipo === 'imagen' && (
          <div className="field">
            <label>Imagen o captura</label>
            <div className="testi-upload-box" onClick={() => document.getElementById('testi-img')?.click()}>
              {nuevoTesti.avatar_url ? <img src={nuevoTesti.avatar_url} style={{width:'100%',height:'100px',objectFit:'cover',borderRadius:'8px'}}/> : (subiendoTesti === 'avatar_url' ? 'Subiendo...' : '📷 Tocá para subir')}
            </div>
            <input id="testi-img" type="file" accept="image/*" style={{display:'none'}}
              onChange={e => e.target.files?.[0] && subirArchivoTesti(e.target.files[0], 'avatar_url')}/>
          </div>
        )}



        <button className="btn-add" onClick={agregarTestimonio} disabled={guardandoTesti}>
          <Plus size={11}/>{guardandoTesti ? 'Agregando...' : 'Agregar testimonio'}
        </button>
      </div>

      {pregunta && (
        <div className="hoja-vieja" style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.5)',zIndex:9999,display:'flex',alignItems:'center',justifyContent:'center',padding:'20px'}}>
          <div className="hoja-vieja-caja" style={{background:'var(--bg-card)',borderRadius:'20px',padding:'24px',width:'100%',maxWidth:'440px'}}>
            {pregunta.tipo === 'precio' ? (<>
              <div style={{fontSize:'16px',fontWeight:800,color:'var(--text-primary)',marginBottom:'8px'}}>
                {pregunta.precioAhora > pregunta.precioAntes ? 'Subiste el precio' : 'Bajaste el precio'}: ${pregunta.precioAntes.toLocaleString('es-AR')} → ${pregunta.precioAhora.toLocaleString('es-AR')}
              </div>
              <p style={{fontSize:'13px',color:'var(--text-secondary)',lineHeight:1.6,marginBottom:'16px'}}>
                Tenés {pregunta.suscriptas} alumna{pregunta.suscriptas !== 1 ? 's' : ''} con cobro automático. ¿Qué precio pagan ellas? Las alumnas nuevas pagan el precio nuevo igual.
              </p>
              <button disabled={resolviendo} onClick={() => resolverPregunta(null)}
                style={{width:'100%',padding:'12px',borderRadius:'12px',border:'2px solid var(--accent)',background:'var(--accent-light)',color:'var(--accent)',fontSize:'13px',fontWeight:700,cursor:'pointer',fontFamily:'inherit',marginBottom:'8px',textAlign:'left'}}>
                Mantienen su precio de ${pregunta.precioAntes.toLocaleString('es-AR')}
                <span style={{display:'block',fontSize:'11px',fontWeight:500,marginTop:'2px'}}>Recomendado: es lo que menos reclamos genera</span>
              </button>
              <button disabled={resolviendo} onClick={() => resolverPregunta('aplicar_precio')}
                style={{width:'100%',padding:'12px',borderRadius:'12px',border:'0.5px solid var(--border)',background:'var(--bg-input)',color:'var(--text-primary)',fontSize:'13px',fontWeight:700,cursor:'pointer',fontFamily:'inherit',textAlign:'left'}}>
                {resolviendo ? 'Aplicando…' : `Pasan a pagar $${pregunta.precioAhora.toLocaleString('es-AR')}`}
                <span style={{display:'block',fontSize:'11px',fontWeight:500,marginTop:'2px',color:'var(--text-muted)'}}>Desde su próxima cuota, nunca la de este mes. Les dejamos un aviso en su cuenta.</span>
              </button>
            </>) : (<>
              <div style={{fontSize:'16px',fontWeight:800,color:'var(--text-primary)',marginBottom:'8px'}}>Pasaste el curso a pago único</div>
              <p style={{fontSize:'13px',color:'var(--text-secondary)',lineHeight:1.6,marginBottom:'16px'}}>
                Tenés {pregunta.suscriptas} alumna{pregunta.suscriptas !== 1 ? 's' : ''} con cobro automático mensual. ¿Qué hacemos con ellas?
              </p>
              <button disabled={resolviendo} onClick={() => resolverPregunta(null)}
                style={{width:'100%',padding:'12px',borderRadius:'12px',border:'2px solid var(--accent)',background:'var(--accent-light)',color:'var(--accent)',fontSize:'13px',fontWeight:700,cursor:'pointer',fontFamily:'inherit',marginBottom:'8px',textAlign:'left'}}>
                Siguen pagando por mes
                <span style={{display:'block',fontSize:'11px',fontWeight:500,marginTop:'2px'}}>Sus suscripciones siguen como están. Las nuevas pagan una sola vez.</span>
              </button>
              <button disabled={resolviendo} onClick={() => resolverPregunta('cancelar_todas')}
                style={{width:'100%',padding:'12px',borderRadius:'12px',border:'0.5px solid #FECACA',background:'#FEF2F2',color:'#B91C1C',fontSize:'13px',fontWeight:700,cursor:'pointer',fontFamily:'inherit',textAlign:'left'}}>
                {resolviendo ? 'Cancelando…' : 'Cancelar todas las suscripciones'}
                <span style={{display:'block',fontSize:'11px',fontWeight:500,marginTop:'2px'}}>No se les cobra más. Cada una conserva el acceso que ya pagó, hasta su fecha de vencimiento.</span>
              </button>
            </>)}
          </div>
        </div>
      )}

      <VentaCurso curso={curso} modo={hojaVenta} onAbrir={() => setHojaVenta('cambiar')} onCerrar={() => setHojaVenta(null)}
        publicar={() => guardar('publicado')} onCambio={v => onUpdate({ ...cursoRef.current, visibilidad: v })} onEstado={alEstadoVenta}/>

      <div className="bottom-bar">
        {msg && <span style={{fontSize:'12px',color: msg.startsWith('✓') ? '#10B981' : msg === 'Guardando…' ? 'var(--text-muted)' : '#B45309',fontWeight:600,background:'var(--bg-card)',padding:'4px 10px',borderRadius:'20px'}}>{msg}</span>}
        {pausado && curso.estado !== 'publicado' && (
          <span style={{fontSize:'12px',color:'#92400E',background:'#FFFBEB',border:'0.5px solid #FDE68A',padding:'6px 10px',borderRadius:'10px'}}>En pausa: publicar es parte de Premium</span>
        )}
        {!pausado && curso.estado !== 'publicado' && (
          <button onClick={tocarPublicar} disabled={guardando}
            style={{padding:'10px 18px',background:'#DCFCE7',color:'#166534',border:'0.5px solid #86EFAC',borderRadius:'10px',fontSize:'13px',fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
            Publicar
          </button>
        )}
        {curso.estado === 'publicado' && (
          <button onClick={() => guardar('archivado')} disabled={guardando}
            style={{padding:'10px 18px',background:'#F1F5F9',color:'#475569',border:'0.5px solid #CBD5E1',borderRadius:'10px',fontSize:'13px',fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
            Archivar
          </button>
        )}
        <button onClick={() => guardar()} disabled={guardando}
          style={{padding:'10px 18px',background:'linear-gradient(135deg,var(--accent),var(--accent-strong))',color:'white',border:'none',borderRadius:'10px',fontSize:'13px',fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>
          {guardando ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </div>
    </div>
  )
}