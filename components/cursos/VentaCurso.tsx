'use client'
// DÓNDE SE OFRECE EL CURSO (pedido del 2026-12-15): suelto para todo el público, solo para la membresía, o las dos cosas.
// QUÉ HACE, PASO A PASO:
//  1) lee las membresías de la terapeuta y en cuáles está este curso (membresia_cursos);
//  2) muestra una fila "Dónde se ofrece: …" con el botón Cambiar (solo cursos, no descargables: esos no van en membresías);
//  3) al tocar Publicar (si tiene membresías) o Cambiar, abre una hoja desde abajo con las 3 opciones; si elige membresía o
//     las dos, marca en cuáles (con una sola, ya viene marcada);
//  4) al confirmar: primero guarda si se vende suelto (antes de publicar, así un curso "solo membresía" nunca queda a la venta
//     ni un segundo), después publica si venía de Publicar, y al final suma o saca el curso de cada membresía.
// CÓMO SE ROMPE Y CÓMO SE EVITA:
//  · doble toque o 100 toques en Confirmar → candado + botón apagado con "Guardando…"
//  · todavía cargando las membresías → la fila dice "Cargando…" y Publicar espera (no publica sin preguntar)
//  · no se pudieron leer las membresías (sin internet, tabla sin SQL) → se publica como siempre (para todo el público) y no se pregunta
//  · sin membresías → no se pregunta nada; la fila explica que puede crear una para ofrecerlo ahí
//  · SQL sin correr (no existe courses.visibilidad) → "solo membresía" queda apagada con el aviso; "las dos" sí funciona
//  · elige membresía pero ninguna marcada → Confirmar apagado con el motivo
//  · pasa a "Para todo el público" estando en membresías → aviso de que se saca de ellas (sus miembras actuales no pierden acceso)
//  · falla a mitad (se guardó la venta pero no una membresía) → mensaje claro, se vuelve a leer el estado real y se puede reintentar
//  · nombres de membresía larguísimos → se cortan con puntos suspensivos, sin romper la hoja
//  · sesión vencida o sin Premium → el error de la base se muestra en palabras
//  · teclado y lector → opciones como radio y membresías como checkbox, con nombre; Esc cierra la hoja
import { useCallback, useEffect, useRef, useState } from 'react'
import HojaInferior from '@/components/HojaInferior'
import { createClient } from '@/lib/supabase'
import { toast } from '@/components/ToastProvider'
import { OPCIONES_VENTA, opcionActual, aplicarOpcion, textoVenta, visibilidadValida, type OpcionVenta } from '@/lib/cursoVisibilidad'

type Memb = { id: string; nombre: string; estado: string }
export type EstadoVenta = { cargando: boolean; membresias: Memb[] }

export default function VentaCurso({ curso, modo, onAbrir, onCerrar, publicar, onCambio, onEstado }: {
  curso: { id: string; estado: string; tipo?: string; visibilidad?: string }
  modo: null | 'publicar' | 'cambiar'
  onAbrir: () => void
  onCerrar: () => void
  publicar: () => Promise<boolean>
  onCambio: (visibilidad: 'publico' | 'membresia') => void
  onEstado?: (e: EstadoVenta) => void
}) {
  const [membresias, setMembresias] = useState<Memb[] | null>(null) // null = cargando
  const [incluida, setIncluida] = useState<Set<string>>(new Set())
  const [op, setOp] = useState<OpcionVenta>('publico')
  const [elegidas, setElegidas] = useState<string[]>([])
  const [ocupado, setOcupado] = useState(false)
  const candado = useRef(false)
  const hayColumna = 'visibilidad' in curso

  const leer = useCallback(async () => {
    try {
      const s = createClient()
      const [m, mc] = await Promise.all([
        s.from('membresias').select('id, nombre, estado').order('created_at'),
        s.from('membresia_cursos').select('membresia_id').eq('course_id', curso.id),
      ])
      if (m.error || mc.error) throw m.error || mc.error
      const lista = (m.data || []).map(x => ({ id: String(x.id), nombre: String(x.nombre || 'Membresía sin nombre'), estado: String(x.estado || '') }))
      setMembresias(lista)
      setIncluida(new Set((mc.data || []).map(x => String(x.membresia_id))))
    } catch (e) {
      console.warn('VentaCurso: no se pudieron leer las membresías', e)
      setMembresias([])
    }
  }, [curso.id])
  useEffect(() => { leer() }, [leer])
  useEffect(() => { onEstado?.({ cargando: membresias === null, membresias: membresias || [] }) }, [membresias, onEstado])

  // al abrir la hoja, arranca en cómo está hoy el curso
  useEffect(() => {
    if (!modo || !membresias) return
    const actual = opcionActual(curso.visibilidad, incluida.size)
    setOp(actual)
    setElegidas(incluida.size ? [...incluida] : membresias.length === 1 ? [membresias[0].id] : [])
  }, [modo]) // eslint-disable-line react-hooks/exhaustive-deps

  const plan = aplicarOpcion(op, elegidas)
  const sinColumnaYSolo = op === 'membresia' && !hayColumna
  const seSaca = op === 'publico' && incluida.size > 0

  async function confirmar(cerrar: () => void) {
    if (candado.current || !plan || sinColumnaYSolo) return
    candado.current = true; setOcupado(true)
    const s = createClient()
    try {
      // 1) venta suelta (antes de publicar)
      if (hayColumna && visibilidadValida(curso.visibilidad) !== plan.visibilidad) {
        const { error } = await s.from('courses').update({ visibilidad: plan.visibilidad }).eq('id', curso.id)
        if (error) throw error
        onCambio(plan.visibilidad)
      }
      // 2) publicar, si venía de ese botón
      if (modo === 'publicar') {
        const ok = await publicar()
        if (!ok) return // publicar ya mostró el motivo
      }
      // 3) membresías: sumar las elegidas y sacar las que no
      const quiero = new Set(plan.membresias)
      const sumar = [...quiero].filter(id => !incluida.has(id))
      const sacar = [...incluida].filter(id => !quiero.has(id))
      if (sumar.length) {
        const { error } = await s.from('membresia_cursos').insert(sumar.map(membresia_id => ({ membresia_id, course_id: curso.id })))
        if (error && error.code !== '23505') throw error
      }
      for (const id of sacar) {
        const { error } = await s.from('membresia_cursos').delete().eq('membresia_id', id).eq('course_id', curso.id)
        if (error) throw error
      }
      setIncluida(quiero)
      toast(plan.visibilidad === 'membresia' ? 'Listo: este curso es solo para tu membresía. No aparece a la venta en tu página.'
        : quiero.size ? 'Listo: se vende suelto y también está en tu membresía.' : 'Listo: se vende suelto en tu página.', 'success')
      cerrar()
    } catch (e) {
      console.error('VentaCurso', e)
      const m = String((e as { message?: string })?.message || '')
      toast(/premium/i.test(m) ? 'Las membresías son parte de Luma Premium.' : 'No se pudo guardar del todo. Revisá tu conexión y volvé a intentar.', 'error')
      leer() // se vuelve a mostrar cómo quedó de verdad
    } finally { candado.current = false; setOcupado(false) }
  }

  if (curso.tipo === 'descargable') return null
  const n = incluida.size
  return (<>
    <style>{`
      .vc-fila{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--bg-card);border:0.5px solid var(--border-light);border-radius:14px;padding:12px 14px;margin-bottom:16px}
      .vc-fila b{font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.5px;display:block}
      .vc-fila span{font-size:13.5px;font-weight:700;color:var(--text-primary)}
      .vc-btn{margin-left:auto;min-height:36px;padding:0 14px;border-radius:999px;border:0.5px solid var(--accent);background:transparent;color:var(--accent);font:700 12.5px inherit;font-family:inherit;cursor:pointer}
      .vc-op{display:flex;gap:10px;align-items:flex-start;width:100%;text-align:left;padding:12px 14px;border-radius:14px;border:1.5px solid var(--border-light);background:var(--bg-card);color:var(--text-primary);font-family:inherit;cursor:pointer;margin-bottom:8px}
      .vc-op[aria-checked=true]{border-color:var(--accent);background:var(--accent-light)}
      .vc-op:disabled{opacity:.5;cursor:default}
      .vc-op i{width:18px;height:18px;border-radius:50%;border:2px solid var(--border);flex-shrink:0;margin-top:1px}
      .vc-op[aria-checked=true] i{border:5px solid var(--accent)}
      .vc-op strong{display:block;font-size:14px}.vc-op small{display:block;font-size:12px;color:var(--text-muted);margin-top:2px;line-height:1.4}
      .vc-memb{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 4px;font-size:13.5px;font-weight:600;cursor:pointer;color:var(--text-primary)}
      .vc-memb span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
      .vc-memb input{width:18px;height:18px;accent-color:var(--accent);flex-shrink:0}
      .vc-aviso{font-size:12.5px;line-height:1.45;border-radius:12px;padding:10px 12px;background:#F7ECD3;color:#5A4416;margin-top:6px}
    `}</style>
    <div className="vc-fila">
      <div><b>Dónde se ofrece</b><span>{membresias === null ? 'Cargando…' : textoVenta(curso.visibilidad, n)}</span></div>
      {membresias !== null && (membresias.length > 0 || visibilidadValida(curso.visibilidad) === 'membresia')
        ? <button type="button" className="vc-btn" onClick={() => modo === null && onAbrir()}>Cambiar</button>
        : membresias !== null && <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-muted)', flexBasis: '100%' }}>Si creás una membresía, vas a poder ofrecer este curso solo ahí.</span>}
    </div>
    {modo && membresias && (
      <HojaInferior onCerrar={onCerrar} titulo={<div style={{ fontSize: 18, fontWeight: 800 }}>¿Dónde va a estar este curso?</div>}
        pie={cerrar => <>
          <button type="button" className="vc-btn" style={{ marginLeft: 0 }} onClick={cerrar} disabled={ocupado}>Cancelar</button>
          <button type="button" disabled={ocupado || !plan || sinColumnaYSolo} onClick={() => confirmar(cerrar)}
            style={{ marginLeft: 'auto', minHeight: 40, padding: '0 18px', borderRadius: 999, border: 'none', background: 'var(--accent)', color: '#fff', fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', opacity: ocupado || !plan || sinColumnaYSolo ? .5 : 1 }}>
            {ocupado ? 'Guardando…' : modo === 'publicar' ? 'Publicar' : 'Guardar'}
          </button>
        </>}>
        <div role="radiogroup" aria-label="Dónde se ofrece el curso">
          {OPCIONES_VENTA.map(o => {
            const apagada = o.id !== 'publico' && membresias.length === 0
            return (
              <button key={o.id} type="button" role="radio" aria-checked={op === o.id} className="vc-op" disabled={apagada || ocupado} onClick={() => setOp(o.id)}>
                <i/><span><strong>{o.titulo}</strong><small>{apagada ? 'Primero creá una membresía en Cursos → Membresías.' : o.texto}</small></span>
              </button>
            )
          })}
        </div>
        {op !== 'publico' && membresias.length > 0 && (
          <div style={{ marginTop: 4 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.5px', margin: '4px 4px 2px' }}>
              {membresias.length === 1 ? 'Tu membresía' : '¿En cuáles membresías?'}
            </div>
            {membresias.map(m => (
              <label key={m.id} className="vc-memb">
                <input type="checkbox" checked={elegidas.includes(m.id)} disabled={ocupado}
                  onChange={e => setElegidas(x => e.target.checked ? [...x, m.id] : x.filter(y => y !== m.id))}/>
                <span>{m.nombre}{m.estado !== 'publicada' ? ' · borrador' : ''}</span>
              </label>
            ))}
            {!plan && <div className="vc-aviso">Marcá al menos una membresía: si no, nadie podría ver este curso.</div>}
          </div>
        )}
        {sinColumnaYSolo && <div className="vc-aviso">Falta preparar la base para esto (SQL «curso solo membresía»). Mientras tanto podés elegir «Las dos cosas».</div>}
        {seSaca && <div className="vc-aviso">Se va a sacar de {n === 1 ? 'tu membresía' : `tus ${n} membresías`}. Las miembras que ya lo tienen no lo pierden.</div>}
      </HojaInferior>
    )}
  </>)

}
