'use client'
// Editor de "Sobre mí": un video O hasta 3 fotos (idea 8). Se guarda solo, con el resto de Ajustes.
// QUÉ HACE: 1) elegir Video o Fotos; 2) en Fotos, subir hasta 3 (se pueden elegir varias juntas); 3) cada una muestra el
// recorte exacto que se va a ver, con su texto; 4) ordenar con flechas, cambiar y quitar (con confirmación).
// CÓMO SE PUEDE ROMPER Y CÓMO SE EVITA: pasar a fotos → el link del video queda guardado, y al revés · elegir 10 fotos → se
// suben las que entran y se avisa · doble toque o dos subidas a la vez → se bloquea mientras sube · se corta internet a la
// mitad → quedan las que terminaron, mensaje claro · escribir mientras sube → la foto se suma a lo último escrito, no lo
// pisa · cambiar una foto que se quitó mientras subía → no revive · foto vertical → se ve el recorte centrado · texto largo →
// tope de 60 con contador · link roto → cuadro con aviso, se puede cambiar · quitar sin querer → pide un segundo toque y se
// olvida a los 4 s · flechas en los bordes → deshabilitadas · sale de la pantalla → no se rompe · 320 px → botones de 44 px
// que bajan de renglón · teclado y lector → todo con nombre · privacidad → avisa que las fotos son públicas.
import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Image as IconoFoto, Plus, Trash2, Video } from 'lucide-react'
import { MAX_FOTOS, MAX_TEXTO_FOTO, mover, textoFoto, type FotoSobreMi, type MedioSobreMi } from '@/lib/galeria'
import { subirImagenPerfil } from '@/lib/imagenesPerfil'
import { toast } from '@/components/ToastProvider'

type Props = { medio: MedioSobreMi; fotos: FotoSobreMi[]; alCambiarMedio: (m: MedioSobreMi) => void; alCambiarFotos: (f: (antes: FotoSobreMi[]) => FotoSobreMi[]) => void; children: React.ReactNode }

export default function GaleriaSobreMi({ medio, fotos, alCambiarMedio, alCambiarFotos, children }: Props) {
  const [subiendo, setSubiendo] = useState('') // '' | 'nueva' | url de la foto que se está cambiando
  const [confirmar, setConfirmar] = useState('')
  const [rotas, setRotas] = useState<string[]>([])
  const candado = useRef(false), vivo = useRef(true)
  useEffect(() => { vivo.current = true; return () => { vivo.current = false } }, [])
  useEffect(() => { if (!confirmar) return; const id = setTimeout(() => setConfirmar(''), 4000); return () => clearTimeout(id) }, [confirmar])

  async function subir(e: React.ChangeEvent<HTMLInputElement>, reemplaza = '') {
    const elegidas = Array.from(e.target.files || [])
    e.target.value = ''
    if (!elegidas.length || candado.current) return
    const lugar = reemplaza ? 1 : MAX_FOTOS - fotos.length
    if (elegidas.length > lugar) toast(`Entran hasta ${MAX_FOTOS} fotos: subimos ${lugar === 1 ? 'la primera' : `las primeras ${lugar}`}.`, 'success')
    candado.current = true; setSubiendo(reemplaza || 'nueva')
    try {
      for (const file of elegidas.slice(0, lugar)) {
        const url = await subirImagenPerfil(file, 'galeria')
        if (!vivo.current) return
        alCambiarFotos(antes => reemplaza ? antes.map(f => f.url === reemplaza ? { ...f, url } : f) : [...antes, { url, texto: '' }].slice(0, MAX_FOTOS))
      }
    } catch (err) { toast(err instanceof Error ? err.message : 'No se pudo subir la foto.', 'error') }
    finally { candado.current = false; if (vivo.current) setSubiendo('') }
  }

  return (
    <div className="gs">
      <style>{`
        .gs{margin-bottom:14px}
        .gs-sel{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:15px;background:var(--bg-card);border:1px solid var(--border);margin-bottom:12px}
        .gs-sel button{min-height:44px;display:flex;align-items:center;justify-content:center;gap:7px;border:none;border-radius:11px;background:none;color:var(--text-secondary);font:inherit;font-size:13px;font-weight:800;cursor:pointer;transition:background .2s,color .2s}
        .gs-sel button[aria-checked=true]{background:var(--accent-deep);color:#fff}
        .gs button:focus-visible,.gs label:focus-within{outline:2px solid var(--accent);outline-offset:2px}
        .gs-lista{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:10px}
        .gs-foto{background:var(--bg-card);border:1px solid var(--border);border-radius:18px;padding:8px;animation:gsEntra .28s ease both;min-width:0}
        @keyframes gsEntra{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}
        .gs-marco{position:relative;aspect-ratio:4/3;border-radius:13px;overflow:hidden;background:var(--bg-input);display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--text-secondary);text-align:center;padding:0 12px}
        .gs-marco img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
        .gs-burbuja{position:absolute;left:10px;bottom:12px;max-width:78%;padding:7px 11px;border-radius:16px 16px 16px 4px;background:#FFFCF7;color:#27344A;font-size:12px;font-weight:700;line-height:1.3;text-align:left;box-shadow:0 4px 14px rgba(0,0,0,.18);overflow-wrap:anywhere}
        .gs-sube{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(39,52,74,.55);color:#fff;font-weight:800;font-size:12.5px}
        .gs-txt{display:flex;align-items:center;gap:6px;margin-top:8px;border:1px solid var(--border);border-radius:12px;background:var(--bg-input);padding-right:9px}
        .gs-txt input{flex:1;min-width:0;min-height:42px;border:none;background:none;outline:none;padding:0 11px;font:inherit;font-size:16px;color:var(--text-primary)}
        .gs-txt span{font-size:10.5px;color:var(--text-secondary);white-space:nowrap}
        @media(min-width:768px){.gs-txt input{font-size:13px}}
        .gs-acc{display:flex;gap:4px;margin-top:6px;align-items:center}
        .gs-acc button,.gs-acc label{min-width:44px;height:44px;border-radius:12px;border:none;background:none;color:var(--text-primary);display:flex;align-items:center;justify-content:center;gap:6px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;padding:0 8px;margin:0}
        .gs-acc button:disabled{opacity:.28;cursor:default}
        .gs-acc .gs-q{margin-left:auto;color:#A24B47}
        html.dark .gs-acc .gs-q{color:#F0B0AB}
        .gs-acc .gs-q.seguro{background:#A24B47;color:#fff}
        .gs-mas{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:120px;border-radius:18px;border:1.5px dashed var(--accent-2);color:var(--text-primary);font-size:13px;font-weight:800;cursor:pointer;background:var(--bg-card);margin:0}
        .gs input[type=file]{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
        .gs-nota{font-size:11.5px;line-height:1.45;color:var(--text-secondary);margin-top:8px}
        @media (prefers-reduced-motion:reduce){.gs-foto{animation:none}.gs-sel button{transition:none}}
      `}</style>
      <div className="gs-sel" role="radiogroup" aria-label="Qué mostrar en Sobre mí">
        <button type="button" role="radio" aria-checked={medio === 'video'} onClick={() => medio !== 'video' && alCambiarMedio('video')}><Video size={15}/> Video</button>
        <button type="button" role="radio" aria-checked={medio === 'fotos'} onClick={() => medio !== 'fotos' && alCambiarMedio('fotos')}><IconoFoto size={15}/> Fotos</button>
      </div>
      {medio === 'video' ? children : (<>
        <div className="gs-lista">
          {fotos.map((f, i) => (
            <div key={f.url} className="gs-foto">
              <div className="gs-marco">
                {rotas.includes(f.url) ? 'Esta foto no se pudo cargar. Cambiala por otra.' : <img src={f.url} alt={f.texto || `Foto ${i + 1}`} onError={() => setRotas(r => [...r, f.url])}/>}
                {f.texto.trim() && <span className="gs-burbuja">{f.texto}</span>}
                {subiendo === f.url && <span className="gs-sube" role="status">Subiendo…</span>}
              </div>
              <div className="gs-txt">
                <input value={f.texto} placeholder="Texto en la foto (opcional)" aria-label={`Texto en la foto ${i + 1}, opcional`}
                  onChange={e => { const texto = textoFoto(e.target.value); alCambiarFotos(antes => antes.map(x => x.url === f.url ? { ...x, texto } : x)) }}/>
                <span>{[...f.texto].length}/{MAX_TEXTO_FOTO}</span>
              </div>
              <div className="gs-acc">
                {fotos.length > 1 && <>
                  <button type="button" disabled={i === 0} aria-label={`Subir la foto ${i + 1} un lugar`} onClick={() => alCambiarFotos(a => mover(a, i, -1))}><ArrowUp size={17}/></button>
                  <button type="button" disabled={i === fotos.length - 1} aria-label={`Bajar la foto ${i + 1} un lugar`} onClick={() => alCambiarFotos(a => mover(a, i, 1))}><ArrowDown size={17}/></button>
                </>}
                <label>Cambiar<input type="file" accept="image/*" disabled={!!subiendo} onChange={e => subir(e, f.url)}/></label>
                <button type="button" className={`gs-q${confirmar === f.url ? ' seguro' : ''}`} disabled={subiendo === f.url} aria-label={confirmar === f.url ? `Confirmar: quitar la foto ${i + 1}` : `Quitar la foto ${i + 1}`}
                  onClick={() => { if (confirmar !== f.url) { setConfirmar(f.url); return } setConfirmar(''); alCambiarFotos(a => a.filter(x => x.url !== f.url)) }}>
                  {confirmar === f.url ? '¿Quitar?' : <Trash2 size={17}/>}
                </button>
              </div>
            </div>
          ))}
          {fotos.length < MAX_FOTOS && (
            <label className="gs-mas" aria-busy={subiendo === 'nueva'}>
              <Plus size={20}/>{subiendo === 'nueva' ? 'Subiendo…' : fotos.length ? 'Sumar otra foto' : 'Subir fotos'}
              <input type="file" accept="image/*" multiple disabled={!!subiendo} onChange={e => subir(e)}/>
            </label>
          )}
        </div>
        <div className="gs-nota">{fotos.length === 0 ? 'De 1 a 3 fotos. Sin fotos, este espacio no aparece en tu página. ' : ''}Estas fotos las ve cualquier persona que entre a tu página.</div>
      </>)}
    </div>
  )
}
