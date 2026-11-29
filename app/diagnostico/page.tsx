'use client'

// Diagnóstico de la landing: "¿Qué le falta a tu consultorio para llenarse?"
// 8 preguntas (opción múltiple) → animación "tirando las cartas" → qué Luma le sirve. No pide ningún dato.
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import MetaPixel from '@/components/MetaPixel'
import { eventoMeta, eventoMetaPropio } from '@/lib/metaPixel'
import { PREGUNTAS, CLAVE_DIAGNOSTICO, calcularResultado, type Respuestas } from '@/lib/diagnostico'
import VideoLinks from '@/components/diagnostico/VideoLinks'

type Pantalla = 'intro' | 'pregunta' | 'cartas' | 'resultado'
const FRASES_CARTAS = ['Mirando cómo llevás tus turnos…', 'Revisando lo que anotás de cada sesión…', 'Armando tu diagnóstico…']
const CARTAS = ['Turnos', 'Sesiones', 'Cobros']

export default function DiagnosticoPage() {
  const [pantalla, setPantalla] = useState<Pantalla>('intro')
  const [indice, setIndice] = useState(0)
  const [respuestas, setRespuestas] = useState<Respuestas>({})
  const [elegida, setElegida] = useState<string | null>(null)
  const [frase, setFrase] = useState(0)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const pausa = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)) }
  useEffect(() => () => { timers.current.forEach(clearTimeout) }, [])

  const reducido = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } }

  function empezar() {
    eventoMeta('ViewContent', { content_name: 'Diagnóstico' })
    eventoMetaPropio('DiagnosticoIniciado')
    setRespuestas({}); setIndice(0); setElegida(null); setPantalla('pregunta')
    window.scrollTo({ top: 0 })
  }

  function elegir(opcionId: string) {
    if (elegida) return
    const p = PREGUNTAS[indice]
    const nuevas = { ...respuestas, [p.id]: opcionId }
    setRespuestas(nuevas); setElegida(opcionId)
    pausa(() => {
      setElegida(null)
      if (indice + 1 < PREGUNTAS.length) { setIndice(indice + 1); return }
      setPantalla('cartas'); setFrase(0)
      const corto = reducido()
      pausa(() => setFrase(1), corto ? 400 : 1200)
      pausa(() => setFrase(2), corto ? 800 : 2400)
      pausa(() => {
        try { localStorage.setItem(CLAVE_DIAGNOSTICO, JSON.stringify({ plan: calcularResultado(nuevas).plan, fecha: new Date().toISOString() })) } catch {}
        const planRes = calcularResultado(nuevas).plan
        eventoMeta('ViewContent', { content_name: `Diagnóstico resultado ${planRes}` })
        eventoMetaPropio('DiagnosticoCompleto', { plan: planRes })
        setPantalla('resultado'); window.scrollTo({ top: 0 })
      }, corto ? 1200 : 3700)
    }, 320)
  }

  function volver() {
    if (elegida) return
    if (indice === 0) setPantalla('intro'); else setIndice(indice - 1)
  }

  const p = PREGUNTAS[indice]
  const res = pantalla === 'resultado' ? calcularResultado(respuestas) : null

  return (
    <div className="dg">
      <MetaPixel medirClicsRegistro />
      <style>{ESTILOS}</style>
      <header className="dg-top">
        <Link href="/" className="dg-logo">Luma<span>.</span></Link>
        {pantalla === 'pregunta' && (
          <button type="button" className="dg-volver" onClick={volver} aria-label="Volver a la pregunta anterior">← Volver</button>
        )}
      </header>

      <main className="dg-main">
        {pantalla === 'intro' && (
          <section className="dg-card dg-in">
            <span className="dg-kicker">DIAGNÓSTICO GRATIS</span>
            <h1 className="dg-h1">¿Qué le falta a tu consultorio <em>para llenarse?</em></h1>
            <p className="dg-p">Respondé 8 preguntas, tocando una opción en cada una, y descubrí cuál de las tres Lumas te sirve.</p>
            <button type="button" className="dg-btn" onClick={empezar}>Empezar el diagnóstico</button>
            <span className="dg-nota">Sin registrarte y sin dejar ningún dato.</span>
          </section>
        )}

        {pantalla === 'pregunta' && (
          <section className="dg-card" key={p.id}>
            <div className="dg-prog" role="progressbar" aria-valuemin={1} aria-valuemax={PREGUNTAS.length} aria-valuenow={indice + 1} aria-label={`Pregunta ${indice + 1} de ${PREGUNTAS.length}`}>
              <i style={{ width: `${((indice + 1) / PREGUNTAS.length) * 100}%` }} />
            </div>
            <span className="dg-kicker">PREGUNTA {indice + 1} DE {PREGUNTAS.length}</span>
            <h2 className="dg-q dg-in">{p.texto}</h2>
            <div className="dg-ops dg-in">
              {p.opciones.map(o => (
                <button key={o.id} type="button" className={`dg-op${elegida === o.id ? ' on' : ''}`} aria-pressed={elegida === o.id} onClick={() => elegir(o.id)}>{o.texto}</button>
              ))}
            </div>
          </section>
        )}

        {pantalla === 'cartas' && (
          <section className="dg-card dg-centro" aria-live="polite">
            <div className="dg-cartas" aria-hidden="true">
              {CARTAS.map((c, i) => (
                <div key={c} className="dg-carta" style={{ animationDelay: `${0.25 + i * 0.9}s` }}>
                  <div className="dg-cara dg-dorso">✦</div>
                  <div className="dg-cara dg-frente"><span>✦</span><b>{c}</b></div>
                </div>
              ))}
            </div>
            <p className="dg-tirando">Tirando las cartas…</p>
            <p className="dg-p dg-frase" key={frase}>{FRASES_CARTAS[frase]}</p>
          </section>
        )}

        {res && (
          <section className="dg-res">
            <div className="dg-card dg-in">
              <span className="dg-kicker">TU DIAGNÓSTICO</span>
              <div className="dg-cartaRes" aria-hidden="true"><span>✦</span></div>
              <h1 className="dg-h1 chico">Tu Luma es <em>{res.nombre}</em></h1>
              <p className="dg-p">{res.frase}</p>
              <div className="dg-precio"><b>{res.precio}</b><span>{res.prueba}</span></div>
            </div>

            {res.plan === 'links' && (
              <div className="dg-card dg-in">
                <span className="dg-kicker">ASÍ SE VE LUMA LINKS</span>
                <VideoLinks />
              </div>
            )}

            <div className="dg-card dg-in">
              <span className="dg-kicker">LO QUE ENCONTRAMOS</span>
              <ul className="dg-lista">
                {res.hallazgos.map(h => (
                  <li key={h.titulo}><b>{h.titulo}</b><span>{h.texto}</span></li>
                ))}
              </ul>
              <Link href={res.href} className="dg-btn">{res.boton}</Link>
              <Link href="/#precio" className="dg-sec">Ver todos los planes</Link>
              <button type="button" className="dg-sec" onClick={empezar}>Volver a hacer el diagnóstico</button>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

const ESTILOS = `
@font-face{font-family:'Avigea';src:url('/fonts/Avigea.ttf') format('truetype');font-display:swap}
.dg{--tinta:#27344A;--crema:#F0E6D8;--rosa:#D6A6A5;--lav:#C9C0D9;min-height:100svh;color:var(--crema);font-family:'Inter',sans-serif;letter-spacing:-0.01em;
  background:radial-gradient(800px 480px at 80% 0%,rgba(98,107,145,.5),transparent 70%),radial-gradient(560px 380px at 0% 100%,rgba(214,166,165,.22),transparent 70%),#1F2A3D}
.dg *{box-sizing:border-box}
.dg-top{display:flex;align-items:center;justify-content:space-between;padding:18px 22px;max-width:560px;margin:0 auto}
.dg-logo{font-family:'Avigea','Cormorant Garamond',serif;font-size:34px;line-height:.9;color:var(--crema);text-decoration:none}
.dg-logo span{color:var(--rosa)}
.dg-volver{border:none;background:transparent;color:var(--lav);font:700 14px 'Inter',sans-serif;cursor:pointer;padding:10px 4px}
.dg-main{max-width:560px;margin:0 auto;padding:6px 18px 60px;display:flex;flex-direction:column;gap:16px}
.dg-card{background:rgba(240,230,216,.07);border:1px solid rgba(240,230,216,.14);border-radius:26px;padding:26px 22px;display:flex;flex-direction:column;gap:16px}
.dg-centro{align-items:center;text-align:center;min-height:420px;justify-content:center}
.dg-kicker{font-size:12px;font-weight:800;letter-spacing:1.6px;color:var(--lav)}
.dg-h1{margin:0;font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;font-size:clamp(42px,11vw,60px);line-height:.92;letter-spacing:-0.025em}
.dg-h1.chico{font-size:clamp(38px,10vw,52px)}
.dg-h1 em{font-style:normal;color:var(--rosa)}
.dg-p{margin:0;font-size:16.5px;line-height:1.4;color:#D9D1E4}
.dg-nota{font-size:13px;color:#A99BB8;text-align:center}
.dg-btn{display:flex;align-items:center;justify-content:center;min-height:56px;padding:0 24px;border-radius:18px;border:none;background:var(--crema);color:var(--tinta) !important;font:800 16px 'Inter',sans-serif;text-decoration:none;cursor:pointer;text-align:center}
.dg-btn:active{transform:scale(.98)}
.dg-sec{display:block;text-align:center;border:none;background:transparent;color:var(--lav) !important;font:700 14px 'Inter',sans-serif;text-decoration:underline;cursor:pointer;padding:6px}
.dg-prog{height:6px;border-radius:99px;background:rgba(240,230,216,.14);overflow:hidden}
.dg-prog i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--rosa),var(--crema));transition:width .35s ease}
.dg-q{margin:0;font-family:'Avigea','Cormorant Garamond',serif;font-weight:400;font-size:clamp(34px,9vw,46px);line-height:.95;letter-spacing:-0.02em}
.dg-ops{display:flex;flex-direction:column;gap:10px}
.dg-op{min-height:58px;padding:14px 18px;border-radius:16px;border:1.5px solid rgba(240,230,216,.2);background:rgba(240,230,216,.05);color:var(--crema);font:600 16px 'Inter',sans-serif;text-align:left;cursor:pointer;transition:background .15s,border-color .15s,transform .15s}
.dg-op:hover{background:rgba(240,230,216,.1);border-color:rgba(240,230,216,.4)}
.dg-op.on{background:var(--crema);color:var(--tinta);border-color:var(--crema);transform:scale(.99)}
.dg-op:focus-visible,.dg-btn:focus-visible,.dg-volver:focus-visible,.dg-sec:focus-visible{outline:2px solid var(--rosa);outline-offset:3px}
.dg-in{animation:dgEntrar .5s cubic-bezier(.2,.8,.2,1) both}
@keyframes dgEntrar{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
.dg-cartas{display:flex;gap:14px;justify-content:center;perspective:900px;margin-bottom:10px}
.dg-carta{position:relative;width:92px;height:140px;transform-style:preserve-3d;animation:dgGirar .9s cubic-bezier(.3,.7,.2,1) forwards}
@keyframes dgGirar{0%{transform:translateY(0) rotateY(0)}40%{transform:translateY(-14px) rotateY(0)}100%{transform:translateY(0) rotateY(180deg)}}
.dg-cara{position:absolute;inset:0;border-radius:14px;backface-visibility:hidden;border:1.5px solid rgba(240,230,216,.5);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px}
.dg-dorso{background:repeating-linear-gradient(45deg,#2E3B57,#2E3B57 8px,#27344A 8px,#27344A 16px);color:var(--rosa);font-size:28px}
.dg-frente{transform:rotateY(180deg);background:linear-gradient(160deg,#F0E6D8,#E3D3C2);color:var(--tinta)}
.dg-frente span{color:var(--rosa);font-size:22px}.dg-frente b{font:800 13px 'Inter',sans-serif}
.dg-tirando{margin:0;font-family:'Avigea','Cormorant Garamond',serif;font-size:36px;line-height:.95}
.dg-frase{animation:dgEntrar .5s ease both;min-height:24px}
.dg-res{display:flex;flex-direction:column;gap:16px}
.dg-cartaRes{align-self:flex-start;width:70px;height:104px;border-radius:12px;border:1.5px solid rgba(240,230,216,.5);background:linear-gradient(160deg,#F0E6D8,#E3D3C2);color:var(--rosa);font-size:30px;display:flex;align-items:center;justify-content:center;transform:rotate(-6deg)}
.dg-precio{display:flex;flex-direction:column;gap:2px}
.dg-precio b{font:800 22px 'Inter',sans-serif}.dg-precio span{font-size:13.5px;color:#A99BB8}
.dg-lista{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:14px}
.dg-lista li{display:flex;flex-direction:column;gap:3px;padding-left:14px;border-left:2px solid var(--rosa)}
.dg-lista b{font:700 15.5px 'Inter',sans-serif}.dg-lista span{font-size:14.5px;line-height:1.45;color:#D9D1E4}
@media (prefers-reduced-motion:reduce){.dg-in,.dg-frase{animation:none}.dg-carta{animation:none;transform:rotateY(180deg)}.dg-prog i{transition:none}}
`
