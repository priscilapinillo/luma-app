'use client'
// Altar › Mi estrategia (solo Premium). Hay UNA por cuenta: esta página abre la que existe o la crea la primera vez.
// También abre (o crea) el Contenido, porque pilares, ideas del mapa y ganchos viven ahí.
//
// Se rompe si / cómo se evita:
// · Básico o plan vencido → candado con «Ver Premium» (y la base tampoco deja leer ni escribir; nada se borra).
// · Falta correr el SQL (tabla inexistente) → lo dice claro, sin pantalla rota.
// · Red caída o error → mensaje con Reintentar.
// · Dos pestañas creando a la vez → la base tiene una sola por cuenta (unique): si choca, se lee la que ya existe.
// · Cargando → esqueleto.
import { useContext, useEffect, useState } from 'react'
import Link from 'next/link'
import { Lock } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { PlanAltar } from '@/components/altar/PlanAltar'
import { datosIniciales, LIMITES, NOMBRES_PLANTILLA } from '@/lib/altar'
import { mensajeEstrategia } from '@/lib/estrategia'
import { EstilosAltar } from '@/components/altar/NavAltar'
import CuadernoEstrategia, { type FilaEstrategia, type FilaContenido } from '@/components/altar/CuadernoEstrategia'

type Estado = { tipo: 'cargando' } | { tipo: 'error'; texto: string; falta?: boolean } | { tipo: 'listo'; e: FilaEstrategia; c: FilaContenido }

async function traer(): Promise<Estado> {
  const s = createClient()
  // 1) la estrategia (o crearla)
  const primera = await s.from('luma_estrategia').select('*').maybeSingle()
  let e = primera.data; const err = primera.error
  if (err) { const m = mensajeEstrategia(err); return { tipo: 'error', texto: m.texto, falta: m.tipo === 'falta' } }
  if (!e) {
    const r = await s.from('luma_estrategia').insert({ datos: {} }).select('*').single()
    if (r.error && r.error.code !== '23505') { const m = mensajeEstrategia(r.error); return { tipo: 'error', texto: m.texto, falta: m.tipo === 'falta' } }
    e = r.data ?? (await s.from('luma_estrategia').select('*').maybeSingle()).data
    if (!e) return { tipo: 'error', texto: 'No pudimos crear tu estrategia. Probá de nuevo.' }
  }
  // 2) el Contenido (uno por cuenta)
  const pc = await s.from('pizarras').select('id, nombre, datos, version').eq('plantilla', 'planner').is('borrada_en', null).order('updated_at', { ascending: false }).limit(1).maybeSingle()
  let c = pc.data; const errC = pc.error
  if (errC) return { tipo: 'error', texto: 'No pudimos abrir tu Contenido. Probá de nuevo.' }
  if (!c) {
    const r = await s.from('pizarras').insert({ nombre: NOMBRES_PLANTILLA.planner, plantilla: 'planner', datos: datosIniciales('planner') }).select('id, nombre, datos, version').single()
    if (r.error || !r.data) return { tipo: 'error', texto: 'No pudimos crear tu Contenido. Probá de nuevo.' }
    c = r.data
  }
  return { tipo: 'listo', e: e as FilaEstrategia, c: c as FilaContenido }
}

export default function PaginaEstrategia() {
  const { nivel } = useContext(PlanAltar)
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    if (nivel !== 'premium') return
    let vivo = true
    traer().then(r => { if (vivo) setEstado(r) }, () => { if (vivo) setEstado({ tipo: 'error', texto: 'No pudimos abrir tu estrategia. Revisá tu conexión.' }) })
    return () => { vivo = false }
  }, [nivel, intento])

  const centro: React.CSSProperties = { maxWidth: 460, margin: '0 auto', padding: '70px 20px', textAlign: 'center' }
  const boton: React.CSSProperties = { height: 46, padding: '0 20px', borderRadius: 23, background: 'var(--al-acento)', color: 'var(--al-sobre-acento)', font: '900 14.5px Nunito,sans-serif', display: 'inline-flex', alignItems: 'center', textDecoration: 'none', border: 'none', cursor: 'pointer' }

  // todos los estados cargan los estilos base del Altar (botones, campos y títulos), como las otras páginas del Altar
  if (nivel !== 'premium') return (
    <div style={centro}>
      <EstilosAltar/>
      <span style={{ width: 60, height: 60, borderRadius: 20, background: 'var(--al-suave)', color: 'var(--al-acento)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Lock size={26}/></span>
      <div className="al-f" style={{ fontSize: 26, margin: '14px 0 8px' }}>La estrategia de contenido es de Premium</div>
      <div style={{ color: 'var(--al-texto2)', fontWeight: 700, marginBottom: 22, lineHeight: 1.5 }}>Siete pasos guiados para saber qué publicar, para quién y con qué ritmo. Tu calendario de Contenido sigue disponible.</div>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
        <Link href="/suscripcion" style={boton}>Ver Premium</Link>
        <Link href="/altar/contenido" style={{ ...boton, background: 'transparent', color: 'var(--al-texto)', border: '1.5px solid var(--al-borde)' }}>Ir a Contenido</Link>
      </div>
    </div>
  )
  if (estado.tipo === 'error') return (
    <div style={centro}>
      <EstilosAltar/>
      <div className="al-f" style={{ fontSize: 24, margin: '10px 0 8px' }}>{estado.falta ? 'Tu estrategia todavía no está lista' : 'No pudimos abrir tu estrategia'}</div>
      <div style={{ color: 'var(--al-texto2)', fontWeight: 700, marginBottom: 20 }}>{estado.texto}</div>
      {!estado.falta && <button style={boton} onClick={() => { setEstado({ tipo: 'cargando' }); setIntento(n => n + 1) }}>Reintentar</button>}
      <div style={{ marginTop: 14 }}><Link href="/altar" style={{ color: 'var(--al-acento)', fontWeight: 900 }}>Volver al Altar</Link></div>
    </div>
  )
  if (estado.tipo === 'cargando') return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '18px 16px' }} aria-busy="true" aria-label="Cargando tu estrategia">
      <style>{`.es-esq{background:var(--al-suave);border-radius:22px;animation:esEsq 1.2s ease-in-out infinite}@keyframes esEsq{50%{opacity:.5}}@media (prefers-reduced-motion:reduce){.es-esq{animation:none}}`}</style>
      <div className="es-esq" style={{ height: 40, width: '55%', marginBottom: 14 }}/>
      <div className="es-esq" style={{ height: 48, marginBottom: 14 }}/>
      <div className="es-esq" style={{ height: 300 }}/>
    </div>
  )
  return <><EstilosAltar/><CuadernoEstrategia key={estado.e.id} filaE={estado.e} filaC={estado.c} limitePiezas={LIMITES[nivel].piezas}/></>
}
