'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { dibujarCertificadoLuma } from '@/lib/dibujos'
import { pdfDeCanvas, descargarBlob } from '@/lib/pdfImagenes'
import { estiloCertificado } from '@/lib/certificado'

// Colores: los de la plantilla de la página de reservas de la terapeuta (claro u oscuro, y la estampa aura si la usa).
// lib/certificado.ts cuida que todos los textos contrasten; el PDF se dibuja con los mismos valores.

type Cert = {
  codigo_unico: string; fecha_emision: string
  curso_titulo: string
  alumna_nombre: string
  terapeuta_nombre: string
  template: string
  template_modo: string | null // null si la base todavía no tiene la SQL nueva
  fondo_estilo: string | null
}

export default function CertificadoPage() {
  const params = useParams()
  const codigo = (params.codigo as string || '').toUpperCase()

  const [cert, setCert] = useState<Cert | null>(null)
  const [loading, setLoading] = useState(true)
  const [noEncontrado, setNoEncontrado] = useState(false)
  const [armandoPdf, setArmandoPdf] = useState(false)

  useEffect(() => { cargar() }, [codigo])

  async function cargar() {
    try {
      const supabase = createClient()
      const { data, error } = await supabase.rpc('verificar_certificado', { p_codigo: codigo })
      if (error) console.error('Error verificando certificado:', error)
      const c = data?.[0]

      if (!c) { setNoEncontrado(true); setLoading(false); return }

      setCert({
        codigo_unico: c.codigo_unico,
        fecha_emision: c.fecha_emision,
        curso_titulo: c.curso_titulo || 'Curso',
        alumna_nombre: c.alumna_nombre || 'Alumna',
        terapeuta_nombre: c.terapeuta_nombre || 'Instructora',
        template: c.template || 'luna',
        template_modo: c.template_modo ?? null,
        fondo_estilo: c.fondo_estilo ?? null,
      })
    } catch (e) { console.error(e); setNoEncontrado(true) }
    finally { setLoading(false) }
  }

  if (loading) return (
    <div style={{minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',background:'#141B28',color:'#C4B8DE',fontFamily:'sans-serif',fontSize:'14px'}}>
      Verificando...
    </div>
  )

  if (noEncontrado || !cert) return (
    <div style={{minHeight:'100vh',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',background:'#141B28',color:'#F0E8D5',fontFamily:'sans-serif',gap:'12px',padding:'20px',textAlign:'center'}}>
      <div style={{fontSize:'32px'}}>✦</div>
      <div style={{fontSize:'16px',fontWeight:700}}>Certificado no encontrado</div>
      <div style={{fontSize:'13px',color:'#8B7BA8'}}>El código "{codigo}" no corresponde a ningún certificado emitido por Luma.</div>
    </div>
  )

  const t = estiloCertificado(cert.template, cert.template_modo, cert.fondo_estilo)
  const fecha = new Date(cert.fecha_emision).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })

  // El PDF se dibuja igual que en pantalla (con el fondo y los colores), sin depender
  // de la opción "gráficos de fondo" del navegador. Si algo falla, queda la impresión de siempre.
  async function descargarPdf() {
    if (!cert || armandoPdf) return
    setArmandoPdf(true)
    try {
      const hoja = await dibujarCertificadoLuma(t, {
        codigo: cert.codigo_unico, fecha, curso: cert.curso_titulo, alumna: cert.alumna_nombre, terapeuta: cert.terapeuta_nombre,
      })
      const blob = await pdfDeCanvas([hoja], 842, 595, 0.92)
      descargarBlob(blob, `Certificado ${cert.codigo_unico}.pdf`)
    } catch (e) {
      console.error('PDF del certificado:', e)
      document.title = `Certificado ${cert.codigo_unico}`
      window.print()
    } finally { setArmandoPdf(false) }
  }

  return (
    <div className="cert-pagina" style={{minHeight:'100vh',background:t.hoja,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:'40px 20px',fontFamily:"'Jost',sans-serif"}}>
      <style>{`
        
        :root{
          --bg:${t.bg};--bg2:${t.bg2};--primary:${t.primary};--primary-light:${t.primaryLight};--primary-dim:${t.primaryDim};
          --accent:${t.accent};--accent-light:${t.accentLight};--accent-dim:${t.accentDim};
          --cream:${t.cream};--text-dim:${t.textDim};--border:${t.border};
        }
        .cert{position:relative;width:100%;max-width:720px;aspect-ratio:1.55/1;border-radius:20px;overflow:hidden;
          background:var(--bg);box-shadow:0 40px 100px rgba(0,0,0,${t.claro ? 0.18 : 0.6});padding:6px}
        .cert-aura{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0}
        .cert-velo{position:absolute;inset:0;z-index:0;background:var(--bg);opacity:.42}
        .cert-fondo{position:absolute;inset:0;width:100%;height:100%;z-index:0;display:block}
        .cert-inner{z-index:1}
        .cert-inner{position:relative;height:100%;border-radius:15px;border:1.5px solid var(--primary-dim);
          display:flex;flex-direction:column;align-items:center;justify-content:center;padding:44px 40px;text-align:center;overflow:hidden}
        .cert-inner::before{content:'';position:absolute;inset:14px;border:0.5px solid var(--primary-dim);border-radius:8px;pointer-events:none}
        .mandala{position:absolute;top:50%;left:50%;width:480px;height:480px;transform:translate(-50%,-50%);opacity:0.08;pointer-events:none;z-index:0}
        .cert-sello{width:52px;height:52px;border-radius:50%;border:1.5px solid var(--primary);display:flex;align-items:center;justify-content:center;margin-bottom:16px;position:relative;z-index:1;box-shadow:0 0 24px var(--primary-dim);color:var(--primary);font-size:20px}
        .cert-tag{font-size:10px;letter-spacing:4px;text-transform:uppercase;color:var(--primary);margin-bottom:6px;position:relative;z-index:1;font-weight:600}
        .cert-titulo{font-family:'Cormorant Garamond',serif;font-size:28px;font-weight:500;color:var(--cream);letter-spacing:1px;margin-bottom:24px;position:relative;z-index:1}
        .cert-otorgado{font-size:11px;color:var(--text-dim);letter-spacing:1px;margin-bottom:10px;position:relative;z-index:1}
        .cert-nombre{font-family:'Cormorant Garamond',serif;font-size:clamp(28px,5vw,44px);font-weight:600;color:var(--primary-light);margin-bottom:20px;position:relative;z-index:1;font-style:italic}
        .cert-desc{font-size:13px;color:var(--cream);line-height:1.7;max-width:440px;margin-bottom:8px;position:relative;z-index:1}
        .cert-curso{font-weight:700;color:var(--primary)}
        .cert-footer{display:flex;justify-content:space-between;align-items:flex-end;width:100%;max-width:560px;margin-top:24px;position:relative;z-index:1}
        .cert-footer-col.right{text-align:right}
        .cert-footer-label{font-size:9px;letter-spacing:1.5px;text-transform:uppercase;color:var(--text-dim);margin-bottom:3px}
        .cert-footer-val{font-size:12px;color:var(--cream);font-weight:600}
        .cert-firma{font-family:'Cormorant Garamond',serif;font-style:italic;font-size:18px;color:var(--primary-light);border-bottom:1px solid var(--primary-dim);padding-bottom:4px;margin-bottom:4px}
        .verificado{margin-top:24px;display:flex;align-items:center;gap:8px;font-size:12px;color:${t.verificado}}
        .btn-descargar{margin-top:16px;padding:12px 24px;border-radius:50px;border:1px solid var(--primary);background:transparent;color:var(--primary-light);font-family:'Jost',sans-serif;font-size:13px;font-weight:600;letter-spacing:1px;cursor:pointer}
        @media print{
          @page{size:A4 landscape;margin:0}
          *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
          html,body{background:#FFFFFF !important}
          .cert-pagina{background:#FFFFFF !important;min-height:auto !important;height:100vh;padding:0 24px !important;box-sizing:border-box;overflow:hidden}
          .cert-pagina::after{content:'Verificá la autenticidad en lumaapp.lat/certificado';display:block;margin-top:14px;font-size:10px;letter-spacing:1px;color:#8A8299}
          .cert{box-shadow:none}
          .no-print{display:none !important}
        }
        @media (max-width:640px){
          .cert{aspect-ratio:auto;border-radius:16px}
          .cert-inner{padding:40px 22px 32px}
          .cert-inner::before{inset:10px}
          .mandala{width:320px;height:320px}
          .cert-sello{width:44px;height:44px;font-size:17px;margin-bottom:12px}
          .cert-tag{font-size:9px;letter-spacing:3px}
          .cert-titulo{font-size:22px;margin-bottom:18px}
          .cert-nombre{font-size:30px;margin-bottom:16px;line-height:1.15}
          .cert-desc{font-size:12.5px;line-height:1.6}
          .cert-footer{flex-direction:column;align-items:center;gap:18px;margin-top:22px}
          .cert-footer-col.right{text-align:center}
          .cert-footer-label{letter-spacing:1px}
        }
      `}</style>

<div className="cert">
        <svg className="cert-fondo" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="certBase" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={t.bg2}/>
              <stop offset="1" stopColor={t.bg}/>
            </linearGradient>
            <radialGradient id="certLuz1" cx="0.12" cy="0.15" r="0.45">
              <stop offset="0" stopColor={t.accentDim}/>
              <stop offset="1" stopColor={t.accentDim} stopOpacity="0"/>
            </radialGradient>
            <radialGradient id="certLuz2" cx="0.9" cy="0.85" r="0.45">
              <stop offset="0" stopColor={t.primaryDim}/>
              <stop offset="1" stopColor={t.primaryDim} stopOpacity="0"/>
            </radialGradient>
          </defs>
          <rect width="100" height="100" fill="url(#certBase)"/>
          <rect width="100" height="100" fill="url(#certLuz1)"/>
          <rect width="100" height="100" fill="url(#certLuz2)"/>
        </svg>
        {/* estampa aura: la imagen de su plantilla con un velo del color de fondo (así los textos se leen). Si no carga, queda el degradé */}
        {t.aura && <><img className="cert-aura" src={t.aura} alt="" onError={e => { e.currentTarget.style.display = 'none' }}/><div className="cert-velo" aria-hidden="true"/></>}
        <div className="cert-inner">
          <svg className="mandala" viewBox="0 0 200 200" fill="none">
            <circle cx="100" cy="100" r="98" stroke={t.primary} strokeWidth="0.5"/>
            <circle cx="100" cy="100" r="76" stroke={t.accentLight} strokeWidth="0.5"/>
            <circle cx="100" cy="100" r="54" stroke={t.primary} strokeWidth="0.5"/>
          </svg>

          <div className="cert-sello">✦</div>
          <div className="cert-tag">Certificado de finalización</div>
          <div className="cert-titulo">Luma</div>

          <div className="cert-otorgado">Este certificado se otorga a</div>
          <div className="cert-nombre">{cert.alumna_nombre}</div>

          <div className="cert-desc">
            por completar exitosamente el curso <span className="cert-curso">{cert.curso_titulo}</span>,
            aprobando el examen final.
          </div>

          <div className="cert-footer">
            <div className="cert-footer-col">
              <div className="cert-firma">{cert.terapeuta_nombre}</div>
              <div className="cert-footer-label">Instructora</div>
            </div>
            <div className="cert-footer-col right">
              <div className="cert-footer-val">{fecha}</div>
              <div className="cert-footer-label">Código {cert.codigo_unico}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="verificado no-print">✓ Certificado verificado por Luma</div>
      <button className="btn-descargar no-print" onClick={descargarPdf} disabled={armandoPdf}>
        {armandoPdf ? 'Armando el PDF…' : 'Descargar PDF'}
      </button>
    </div>
  )
}