'use client'

import { useEffect, useRef, useState } from 'react'
import type React from 'react'
import { comprimirImagen } from '@/lib/comprimirImagen'
import { toast } from '@/components/ToastProvider'

// Pestaña "Testimonios" del panel de Novedades (16/12). Solo Priscila (el servidor lo verifica en cada pedido).
//
// QUÉ HACE, PASO A PASO
// 1. Carga todos los testimonios y filtra: Pendientes (por defecto), Publicados, Ocultos, Todos.
// 2. Pendiente → "Publicar" u "Ocultar". Publicado → flechas para subir/bajar (orden de la landing) u "Ocultar".
// 3. "Borrar" pide confirmación (no se puede deshacer).
// 4. "Subir captura": elegís una imagen de un chat, se comprime en el celu/compu, y queda publicada al final.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// 1. Doble toque en Publicar/Ocultar/Borrar → el testimonio queda "ocupado" hasta que responde el servidor.
// 2. Flechas tocadas muy rápido → se mueve en pantalla al instante y se guarda el orden completo (el último gana).
// 3. Falla guardar → se vuelve al estado anterior y aparece el aviso.
// 4. Cargando → "Cargando…". Error → mensaje + "Reintentar". Vacío → texto según el filtro.
// 5. Sesión vencida → el servidor da 403 y se avisa "Tu sesión venció".
// 6. SQL sin correr → "Falta correr el SQL de testimonios".
// 7. Imagen pesada → se comprime a ~400 KB; si igual pasa 2 MB, el servidor la rechaza con el motivo.
// 8. Archivo que no es imagen → el selector solo acepta imágenes y el servidor revisa el tipo.
// 9. Texto larguísimo o sin espacios → se corta a 6 líneas con "Ver todo" y overflow-wrap:anywhere.
// 10. Muchos testimonios → lista simple con contador en cada filtro.

type Testimonio = { id: string; tipo: 'texto' | 'imagen'; texto: string | null; nombre: string | null; imagen_url: string | null; estado: 'pendiente' | 'aprobado' | 'oculto'; orden: number; created_at: string }
type Filtro = 'pendiente' | 'aprobado' | 'oculto' | 'todos'

const tarjeta: React.CSSProperties = { background: 'white', border: '1px solid #E5E5E5', borderRadius: '16px', padding: '14px 16px' }
const btn: React.CSSProperties = { fontSize: '12px', fontWeight: 600, border: 'none', borderRadius: '8px', padding: '8px 12px', cursor: 'pointer', fontFamily: 'inherit', minHeight: 36 }
const campo: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '10px', border: '1px solid #E5E5E5', fontSize: '14px', fontFamily: 'inherit', outline: 'none', background: 'white' }

export default function PanelTestimonios({ token }: { token: () => Promise<string> }) {
  const [lista, setLista] = useState<Testimonio[]>([])
  const [carga, setCarga] = useState<'cargando' | 'error' | 'listo'>('cargando')
  const [error, setError] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('pendiente')
  const [ocupados, setOcupados] = useState<Set<string>>(new Set())
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set())
  const [captura, setCaptura] = useState<{ archivo: File | null; texto: string; nombre: string }>({ archivo: null, texto: '', nombre: '' })
  const [subiendo, setSubiendo] = useState(false)
  const inputArchivo = useRef<HTMLInputElement>(null)

  async function pedir(metodo: string, cuerpo?: unknown) {
    const r = await fetch('/api/admin/testimonios', {
      method: metodo,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    }).catch(() => null)
    if (!r) return { ok: false, error: 'Sin conexión. Probá de nuevo.' }
    return r.json().catch(() => ({ ok: false, error: 'Respuesta inválida.' }))
  }

  async function cargar() {
    setCarga('cargando')
    const d = await pedir('GET')
    if (!d.ok) { setError(d.error || 'No se pudieron cargar.'); setCarga('error'); return }
    setLista(d.testimonios || [])
    setCarga('listo')
  }
  useEffect(() => { cargar() }, [])

  const ocupar = (id: string, si: boolean) => setOcupados(prev => { const n = new Set(prev); if (si) n.add(id); else n.delete(id); return n })

  async function cambiarEstado(t: Testimonio, estado: Testimonio['estado']) {
    if (ocupados.has(t.id)) return
    ocupar(t.id, true)
    const antes = lista
    // al publicar, va al final del orden
    const orden = estado === 'aprobado' ? Math.max(0, ...lista.filter(x => x.estado === 'aprobado').map(x => x.orden)) + 1 : t.orden
    setLista(prev => prev.map(x => x.id === t.id ? { ...x, estado, orden } : x))
    const d = await pedir('PATCH', { id: t.id, estado })
    if (d.ok && estado === 'aprobado') await pedir('PATCH', { orden: ordenados(lista.map(x => x.id === t.id ? { ...x, estado, orden } : x)).map(x => x.id) })
    if (!d.ok) { setLista(antes); toast(d.error || 'No se pudo guardar.', 'error') }
    ocupar(t.id, false)
  }

  async function borrar(t: Testimonio) {
    if (ocupados.has(t.id)) return
    if (!confirm('¿Borrar este testimonio? No se puede deshacer.')) return
    ocupar(t.id, true)
    const d = await pedir('DELETE', { id: t.id })
    if (d.ok) setLista(prev => prev.filter(x => x.id !== t.id))
    else toast(d.error || 'No se pudo borrar.', 'error')
    ocupar(t.id, false)
  }

  const ordenados = (l: Testimonio[]) => l.filter(x => x.estado === 'aprobado').sort((a, b) => a.orden - b.orden || b.created_at.localeCompare(a.created_at))

  async function mover(t: Testimonio, paso: -1 | 1) {
    const publicados = ordenados(lista)
    const i = publicados.findIndex(x => x.id === t.id), j = i + paso
    if (i < 0 || j < 0 || j >= publicados.length) return
    ;[publicados[i], publicados[j]] = [publicados[j], publicados[i]]
    const antes = lista
    const nuevoOrden = new Map(publicados.map((x, k) => [x.id, k + 1]))
    setLista(prev => prev.map(x => nuevoOrden.has(x.id) ? { ...x, orden: nuevoOrden.get(x.id)! } : x))
    const d = await pedir('PATCH', { orden: publicados.map(x => x.id) })
    if (!d.ok) { setLista(antes); toast(d.error || 'No se pudo guardar el orden.', 'error') }
  }

  async function subirCaptura() {
    if (subiendo || !captura.archivo) { if (!captura.archivo) toast('Elegí una imagen.', 'error'); return }
    setSubiendo(true)
    try {
      const comprimida = await comprimirImagen(captura.archivo, 400).catch(() => captura.archivo!)
      const fd = new FormData()
      fd.append('archivo', comprimida)
      fd.append('texto', captura.texto)
      fd.append('nombre', captura.nombre)
      const r = await fetch('/api/admin/testimonios', { method: 'POST', headers: { Authorization: `Bearer ${await token()}` }, body: fd }).catch(() => null)
      const d = r ? await r.json().catch(() => ({ ok: false })) : { ok: false, error: 'Sin conexión. Probá de nuevo.' }
      if (!d.ok) { toast(d.error || 'No se pudo subir.', 'error'); return }
      setLista(prev => [...prev, d.testimonio])
      setCaptura({ archivo: null, texto: '', nombre: '' })
      if (inputArchivo.current) inputArchivo.current.value = ''
      toast('Captura publicada.', 'success')
    } finally { setSubiendo(false) }
  }

  const cuenta = (f: Filtro) => f === 'todos' ? lista.length : lista.filter(x => x.estado === f).length
  const visibles = filtro === 'aprobado' ? ordenados(lista)
    : (filtro === 'todos' ? lista : lista.filter(x => x.estado === filtro)).slice().sort((a, b) => b.created_at.localeCompare(a.created_at))
  const publicados = ordenados(lista)
  const VACIOS: Record<Filtro, string> = { pendiente: 'No hay testimonios esperando revisión.', aprobado: 'Todavía no publicaste ninguno. En la landing la sección no aparece hasta que publiques uno.', oculto: 'No hay testimonios ocultos.', todos: 'Todavía no llegó ningún testimonio. Compartí el link /testimonio de Luma.' }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ ...tarjeta, background: '#F5F3F8' }}>
        <div style={{ fontSize: '13px', color: '#404040', lineHeight: 1.5 }}>
          Link para pedir testimonios: <a href="/testimonio" target="_blank" style={{ color: '#27344A', fontWeight: 700 }}>/testimonio</a>.
          Lo que llega queda en Pendientes hasta que lo publiques.
        </div>
      </div>

      {/* subir captura */}
      <div style={tarjeta}>
        <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '6px' }}>Subir captura de un chat</div>
        <div style={{ fontSize: '12.5px', color: '#737373', lineHeight: 1.5, marginBottom: '10px' }}>
          Antes de subirla, tapá o difuminá el nombre, la foto y el número de la otra persona. Se publica al final de la lista.
        </div>
        <input ref={inputArchivo} type="file" accept="image/jpeg,image/png,image/webp"
          onChange={e => setCaptura(c => ({ ...c, archivo: e.target.files?.[0] || null }))} style={{ fontSize: '13px', marginBottom: '8px', maxWidth: '100%' }} />
        <input style={{ ...campo, marginBottom: '8px' }} maxLength={60} placeholder="Nombre que se muestra (opcional)" value={captura.nombre}
          onChange={e => setCaptura(c => ({ ...c, nombre: e.target.value }))} />
        <textarea style={{ ...campo, minHeight: '60px', resize: 'vertical', marginBottom: '8px' }} maxLength={1200} placeholder="Texto que acompaña la imagen (opcional)"
          value={captura.texto} onChange={e => setCaptura(c => ({ ...c, texto: e.target.value }))} />
        <button onClick={subirCaptura} disabled={subiendo || !captura.archivo}
          style={{ ...btn, background: '#27344A', color: 'white', opacity: subiendo || !captura.archivo ? .55 : 1 }}>
          {subiendo ? 'Subiendo…' : 'Subir y publicar'}
        </button>
      </div>

      {/* filtros */}
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }} role="tablist" aria-label="Filtrar testimonios">
        {(['pendiente', 'aprobado', 'oculto', 'todos'] as Filtro[]).map(f => (
          <button key={f} role="tab" aria-selected={filtro === f} onClick={() => setFiltro(f)}
            style={{ ...btn, background: filtro === f ? '#27344A' : 'white', color: filtro === f ? 'white' : '#525252', border: '1px solid ' + (filtro === f ? '#27344A' : '#E5E5E5') }}>
            {{ pendiente: 'Pendientes', aprobado: 'Publicados', oculto: 'Ocultos', todos: 'Todos' }[f]} ({cuenta(f)})
          </button>
        ))}
      </div>

      {carga === 'cargando' && <div style={{ fontSize: '13px', color: '#737373' }}>Cargando…</div>}
      {carga === 'error' && (
        <div style={{ ...tarjeta, borderColor: '#FECACA' }}>
          <div style={{ fontSize: '13px', color: '#B91C1C', marginBottom: '8px' }}>{error}</div>
          <button onClick={cargar} style={{ ...btn, background: '#27344A', color: 'white' }}>Reintentar</button>
        </div>
      )}
      {carga === 'listo' && visibles.length === 0 && <div style={{ fontSize: '13px', color: '#737373' }}>{VACIOS[filtro]}</div>}

      {carga === 'listo' && visibles.map(t => {
        const ocupado = ocupados.has(t.id)
        const pos = publicados.findIndex(x => x.id === t.id)
        const abierto = abiertos.has(t.id)
        return (
          <div key={t.id} style={{ ...tarjeta, opacity: ocupado ? .6 : 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', marginBottom: '6px', fontSize: '12px' }}>
              <span style={{ fontWeight: 700, fontSize: '13px', overflowWrap: 'anywhere' }}>{t.nombre || 'Anónimo'}</span>
              <span style={{ color: '#A3A3A3', flexShrink: 0 }}>
                {{ pendiente: 'Pendiente', aprobado: `Publicado · #${pos + 1}`, oculto: 'Oculto' }[t.estado]} · {new Date(t.created_at).toLocaleDateString('es-AR')}
              </span>
            </div>
            {t.imagen_url && <img src={t.imagen_url} alt="Captura del testimonio" loading="lazy" style={{ display: 'block', maxWidth: '100%', maxHeight: '320px', borderRadius: '10px', border: '1px solid #EEE', marginBottom: '8px' }} />}
            {t.texto && (
              <>
                <div style={{ fontSize: '14px', color: '#404040', lineHeight: 1.55, whiteSpace: 'pre-line', overflowWrap: 'anywhere', ...(abierto ? {} : { display: '-webkit-box', WebkitLineClamp: 6, WebkitBoxOrient: 'vertical' as const, overflow: 'hidden' }) }}>{t.texto}</div>
                {t.texto.length > 300 && (
                  <button onClick={() => setAbiertos(p => { const n = new Set(p); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); return n })}
                    style={{ ...btn, background: 'none', color: '#27344A', padding: '6px 0' }}>{abierto ? 'Ver menos' : 'Ver todo'}</button>
                )}
              </>
            )}
            <div style={{ display: 'flex', gap: '6px', marginTop: '10px', flexWrap: 'wrap' }}>
              {t.estado !== 'aprobado' && <button disabled={ocupado} onClick={() => cambiarEstado(t, 'aprobado')} style={{ ...btn, background: '#ECFDF5', color: '#047857' }}>Publicar</button>}
              {t.estado === 'aprobado' && <>
                <button disabled={ocupado || pos <= 0} aria-label="Subir en el orden" onClick={() => mover(t, -1)} style={{ ...btn, background: '#F1ECF4', color: '#27344A', opacity: pos <= 0 ? .4 : 1 }}>↑</button>
                <button disabled={ocupado || pos >= publicados.length - 1} aria-label="Bajar en el orden" onClick={() => mover(t, 1)} style={{ ...btn, background: '#F1ECF4', color: '#27344A', opacity: pos >= publicados.length - 1 ? .4 : 1 }}>↓</button>
              </>}
              {t.estado !== 'oculto' && <button disabled={ocupado} onClick={() => cambiarEstado(t, 'oculto')} style={{ ...btn, background: '#F5F5F5', color: '#525252' }}>Ocultar</button>}
              <button disabled={ocupado} onClick={() => borrar(t)} style={{ ...btn, background: '#FEF2F2', color: '#EF4444', marginLeft: 'auto' }}>Borrar</button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
