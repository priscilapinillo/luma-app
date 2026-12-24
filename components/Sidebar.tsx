'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { LayoutDashboard, Users, CalendarDays, Sparkles, TrendingUp, Settings, LogOut, HelpCircle, Map, BookOpen, Lock, Lightbulb } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { calcularAcceso, estadoPlan } from '@/lib/acceso'
import { etiquetaPlan } from '@/lib/textoPlan'

export default function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [dark, setDark] = useState(false)
  const [perfil, setPerfil] = useState({ nombre: '', plan: 'Trial activo' })
  // celular o compu: se decide apenas carga (sin mostrar un instante la barra de compu en el celu)
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth < 768)
  const [menuMobile, setMenuMobile] = useState(false)
  const [sub, setSub] = useState<{status: string, trial_ends_at: string | null, current_period_ends_at: string | null, plan: string, mp_subscription_id?: string | null} | null>(null)
  const [cursosPendientes, setCursosPendientes] = useState(0)
  const [hayNovedad, setHayNovedad] = useState(false)

  // al entrar a Novedades se apaga el puntito
  useEffect(() => {
    if (pathname === '/roadmap') setHayNovedad(false)
  }, [pathname])
  useEffect(() => {
    const apagar = () => setHayNovedad(false)
    window.addEventListener('luma-novedades-vistas', apagar)
    return () => window.removeEventListener('luma-novedades-vistas', apagar)
  }, [])

  useEffect(() => {
    const saved = localStorage.getItem('luma-theme')
    if (saved === 'dark') setDark(true)
    cargarPerfil()
    const checkMobile = () => setIsMobile(window.innerWidth < 768)
    checkMobile()
    window.addEventListener('resize', checkMobile)
    // volver con "atrás" (Safari restaura la página congelada) o girar el celu: se vuelve a medir
    window.addEventListener('pageshow', checkMobile)
    window.addEventListener('orientationchange', checkMobile)
    return () => {
      window.removeEventListener('resize', checkMobile)
      window.removeEventListener('pageshow', checkMobile)
      window.removeEventListener('orientationchange', checkMobile)
    }
  }, [])

  async function cargarPerfil() {
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const [{ data: prof }, { data: sub }] = await Promise.all([
        supabase.from('therapist_profiles').select('nombre_profesional').eq('user_id', user.id).maybeSingle(),
        supabase.from('subscriptions').select('status, trial_ends_at, current_period_ends_at, plan, mp_subscription_id').eq('user_id', user.id).maybeSingle(),
      ])
      const est = estadoPlan(sub)
      const planLabel = est.tipo === 'prueba' ? 'Prueba gratis'
        : est.nivel !== 'sin_acceso' ? `Plan ${est.plan === 'premium' ? 'Premium' : 'Básico'}`
        : est.tipo === 'prueba_vencida' ? 'Prueba vencida' : est.tipo === 'sin_plan' ? 'Sin plan' : 'Plan vencido'
      setPerfil({
        nombre: prof?.nombre_profesional || user.email?.split('@')[0] || 'Terapeuta',
        plan: planLabel
      })
      if (sub) setSub(sub)

        const { count } = await supabase
          .from('enrollments')
          .select('id', { count: 'exact', head: true })
          .eq('terapeuta_id', user.id)
          .eq('estado', 'pendiente_pago')
        setCursosPendientes(count || 0)

        // puntito de Novedades: hay alguna más nueva que la última vez que entró
        try {
          const [{ data: ultima }, { data: vistas }] = await Promise.all([
            supabase.from('novedades').select('publicada_at').order('publicada_at', { ascending: false }).limit(1).maybeSingle(),
            supabase.from('therapist_profiles').select('novedades_vistas_at').eq('user_id', user.id).maybeSingle(),
          ])
          if (ultima?.publicada_at && window.location.pathname !== '/roadmap') {
            const vistasAt = vistas?.novedades_vistas_at
            setHayNovedad(!vistasAt || new Date(ultima.publicada_at) > new Date(vistasAt))
          }
        } catch (e) { console.error('Error novedades:', e) }
      } catch (err) {
        console.error('Error perfil:', err)
      }
    }
  function toggleTheme() {
    const newDark = !dark
    setDark(newDark)
    if (newDark) {
      document.documentElement.classList.add('dark')
      localStorage.setItem('luma-theme', 'dark')
    } else {
      document.documentElement.classList.remove('dark')
      localStorage.setItem('luma-theme', 'light')
    }
  }

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/auth/login')
  }

  const iniciales = perfil.nombre.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase() || '?'

  // mientras no se sabe el plan, no se muestra el candado (antes aparecía un instante, o para siempre si fallaba la carga)
  const tieneAccesoCursos = !sub || calcularAcceso(sub) === 'premium'

  const links = [
    { href: '/dashboard', icon: LayoutDashboard, label: 'Inicio' },
    { href: '/calendar', icon: CalendarDays, label: 'Agenda' },
    { href: '/patients', icon: Users, label: 'Pacientes' },
    { href: '/services', icon: Sparkles, label: 'Servicios' },
    { href: '/finances', icon: TrendingUp, label: 'Finanzas' },
    { href: '/settings', icon: Settings, label: 'Ajustes' },
  ]

  if (isMobile) {
    return (
      <>
        <style>{`
          

          /* ── NAV PILL GLASSMORPHISM ── */
          .sb-mobile {
            position: fixed;
            bottom: 12px;
            bottom: calc(12px + env(safe-area-inset-bottom));
            left: 50%;
            transform: translateX(-50%);
            width: calc(100% - 24px);
            max-width: 420px;
            z-index: 50;
            backdrop-filter: blur(16px) saturate(200%) contrast(180%);
            -webkit-backdrop-filter: blur(16px) saturate(200%) contrast(180%);
            background: rgba(var(--accent-rgb),0.25);
            border: 1px solid rgba(var(--accent-2-rgb),0.3);
            box-shadow: 0 10px 40px rgba(0,0,0,0.25), 0 2px 0 rgba(255,255,255,0.05) inset;
            padding: 6px;
            border-radius: 99rem;
            display: flex;
            justify-content: center;
            gap: 4px;
            font-family: 'Inter', sans-serif;
          }
        .sb-mobile {
  position: fixed;
  bottom: 12px;
  bottom: calc(12px + env(safe-area-inset-bottom));
  left: 50%;
  transform: translateX(-50%);
  width: calc(100% - 12px);
  max-width: 480px;
  z-index: 200;
  backdrop-filter: blur(16px) saturate(200%);
  -webkit-backdrop-filter: blur(16px) saturate(200%);
  background: var(--nav-glass);
  border: 1px solid var(--nav-border);
  box-shadow: 0 10px 40px rgba(0,0,0,0.22);
  padding: 6px;
  border-radius: 99rem;
  display: flex;
  justify-content: center;
  gap: 4px;
  font-family: 'Inter', sans-serif;
}
/* el tinte del vidrio sale de las variables del panel (claro: lavanda; oscuro: medianoche) */
body.modal-ficha-abierto .sb-mobile {
  display: none;
}
.sb-mob-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: 1 1 0;
  min-width: 0;
 color: var(--nav-item);
  text-decoration: none;
  padding: 8px 2px;
  border-radius: 999rem;
  font-size: 8.5px;
  font-weight: 600;
  transition: all 0.18s ease;
  -webkit-tap-highlight-color: transparent;
  gap: 3px;
}
.sb-mob-item:hover {
  background: rgba(255,255,255,0.15);
  color: var(--nav-active-text);
}
.sb-mob-item:active { transform: scale(0.96) }
.sb-mob-item.active {
  background: var(--nav-active-bg);
  color: var(--nav-active-text);
}
.sb-mob-icon {
  width: 28px; height: 28px;
  display: flex; align-items: center; justify-content: center;
}
.sb-dot-novedad{width:9px;height:9px;border-radius:50%;background:#EF4444;box-shadow:0 0 0 2px rgba(255,255,255,0.9);flex-shrink:0;animation:sbDotLatido 2s ease-in-out infinite}
@keyframes sbDotLatido{0%,100%{transform:scale(1)}50%{transform:scale(1.25)}}

          /* ── BOTÓN FLOTANTE ── */
          .sb-float-btn {
  position: fixed;
  bottom: calc(96px + env(safe-area-inset-bottom));
  right: 16px;
  z-index: 300;
  width: 40px; height: 40px;
  border-radius: 12px;
  background: var(--gradient-boton);
  border: 1px solid rgba(var(--accent-2-rgb),0.3);
  cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 4px 16px rgba(var(--accent-rgb),0.4);
  color: white;
  transition: all 0.2s;
}
.sb-float-btn:hover { transform: scale(1.05); box-shadow: 0 6px 20px rgba(var(--accent-rgb),0.5) }
.sb-float-btn:active { transform: scale(0.95) }

          /* ── MENÚ DESPLEGABLE ── */
          .sb-dropdown {
            position: fixed;
            bottom: calc(148px + env(safe-area-inset-bottom));
            right: 16px;
            z-index: 300;
            width: 200px;
            background: var(--menu-oscuro);
            border-radius: 14px;
            padding: 12px 0;
            display: flex;
            flex-direction: column;
            gap: 0;
            border: 0.5px solid rgba(var(--accent-rgb),0.25);
            box-shadow: 0 16px 48px rgba(0,0,0,0.5);
            animation: dropIn 0.15s ease;
          }
          html:not(.dark) .sb-dropdown {
            background: var(--menu-claro);
            border-color: rgba(var(--accent-rgb),0.15);
            box-shadow: 0 16px 48px rgba(0,0,0,0.15);
          }
          @keyframes dropIn {
            from { opacity:0; transform:translateY(8px) scale(0.97) }
            to { opacity:1; transform:translateY(0) scale(1) }
          }
          .sb-dropdown-sep {
            border: none;
            border-top: 1px solid rgba(var(--accent-rgb),0.15);
            margin: 6px 0;
          }
          html:not(.dark) .sb-dropdown-sep { border-top-color: rgba(var(--accent-rgb),0.1) }

          .sb-dropdown-list {
            list-style: none;
            display: flex;
            flex-direction: column;
            gap: 2px;
            padding: 0 8px;
          }
          .sb-dropdown-item {
            display: flex;
            align-items: center;
            color: rgba(var(--accent-2-rgb),0.8);
            gap: 10px;
            transition: all 0.2s ease;
            padding: 8px 10px;
            border-radius: 8px;
            cursor: pointer;
            font-size: 13px;
            font-weight: 600;
            font-family: 'Inter', sans-serif;
            text-decoration: none;
            border: none;
            background: transparent;
            width: 100%;
            text-align: left;
          }
          html:not(.dark) .sb-dropdown-item { color: rgba(var(--accent-deep-rgb),0.8) }
          .sb-dropdown-item:hover {
            background: rgba(var(--accent-rgb),0.2);
            color: white;
            transform: translate(1px,-1px);
          }
          html:not(.dark) .sb-dropdown-item:hover {
            background: rgba(var(--accent-rgb),0.12);
            color: var(--accent-deep);
          }
          .sb-dropdown-item:active { transform: scale(0.98) }
          .sb-dropdown-item.danger { color: rgba(252,165,165,0.8) }
          html:not(.dark) .sb-dropdown-item.danger { color: rgba(220,38,38,0.8) }
          .sb-dropdown-item.danger:hover {
            background: rgba(142,42,42,0.6);
            color: white;
          }
          html:not(.dark) .sb-dropdown-item.danger:hover {
            background: rgba(254,226,226,1);
            color: #DC2626;
          }

          /* ── TOGGLE THEME ── */
          .sb-plan-label{font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:rgba(var(--accent-2-rgb),0.6);margin-bottom:3px}
          html:not(.dark) .sb-plan-label{color:rgba(var(--accent-deep-rgb),0.5)}
          .sb-plan-status{font-size:12px;font-weight:600;color:rgba(255,255,255,0.9)}
          html:not(.dark) .sb-plan-status{color:rgba(60,20,100,0.85)}
          .sb-plan-status.ok{color:#6EE7B7}
          html:not(.dark) .sb-plan-status.ok{color:#059669}
          .sb-mob-toggle-wrap {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 8px 10px;
            border-radius: 8px;
            cursor: pointer;
            font-size: 13px;
            font-weight: 600;
            color: rgba(var(--accent-2-rgb),0.8);
            font-family: 'Inter', sans-serif;
            margin: 0 8px;
            transition: all 0.2s;
          }
          html:not(.dark) .sb-mob-toggle-wrap { color: rgba(var(--accent-deep-rgb),0.8) }
          .sb-mob-toggle-wrap:hover {
            background: rgba(var(--accent-rgb),0.15);
            color: white;
          }
          html:not(.dark) .sb-mob-toggle-wrap:hover {
            background: rgba(var(--accent-rgb),0.08);
            color: var(--accent-deep);
          }
          .sb-mob-toggle-left { display:flex;align-items:center;gap:8px }
          .sb-mob-toggle {
            width:36px;height:20px;border-radius:20px;
            background:rgba(var(--accent-rgb),0.3);
            position:relative;transition:background 0.2s;flex-shrink:0;
          }
          .sb-mob-toggle.on { background:var(--gradient-boton) }
          .sb-mob-toggle-dot {
            position:absolute;top:2px;
            width:16px;height:16px;border-radius:50%;
            background:white;transition:left 0.2s;
            box-shadow:0 1px 4px rgba(0,0,0,0.3);
          }
          .sb-mob-toggle.on .sb-mob-toggle-dot { left:18px }
          .sb-mob-toggle.off .sb-mob-toggle-dot { left:2px }
        `}</style>

        {/* NAV BOTTOM */}
        <nav className="sb-mobile">
          {links.slice(0,4).map(({ href, icon: Icon, label }) => (
            <Link key={href} href={href}
              className={`sb-mob-item${pathname === href || pathname.startsWith(href+'/') ? ' active' : ''}`}>
              <div className="sb-mob-icon"><Icon size={15}/></div>
              <span>{label}</span>
            </Link>
          ))}
          <Link href="/courses" className={`sb-mob-item${pathname==='/courses'||pathname.startsWith('/courses/')?' active':''}`} style={{position:'relative'}}>
            <div className="sb-mob-icon"><BookOpen size={15}/></div>
            <span>Cursos</span>
            {!tieneAccesoCursos && <Lock size={8} style={{position:'absolute',top:'4px',right:'22%',opacity:0.7}}/>}
            {tieneAccesoCursos && cursosPendientes > 0 && (
              <span style={{position:'absolute',top:'2px',right:'20%',background:'#EF4444',color:'white',fontSize:'8px',fontWeight:700,borderRadius:'10px',minWidth:'13px',height:'13px',display:'flex',alignItems:'center',justifyContent:'center',lineHeight:1}}>
                {cursosPendientes}
              </span>
            )}
          </Link>
          {links.slice(4).map(({ href, icon: Icon, label }) => (
            <Link key={href} href={href}
              className={`sb-mob-item${pathname === href || pathname.startsWith(href+'/') ? ' active' : ''}`}>
              <div className="sb-mob-icon"><Icon size={15}/></div>
              <span>{label}</span>
            </Link>
          ))}
        </nav>

        {/* BOTÓN FLOTANTE */}
        <button className="sb-float-btn" onClick={() => setMenuMobile(!menuMobile)} style={{position:'fixed'}} aria-label={hayNovedad ? 'Menú (hay novedades)' : 'Menú'}>
  <Settings size={18}/>
  {hayNovedad && <span className="sb-dot-novedad" style={{position:'absolute',top:'-3px',right:'-3px'}}/>}
</button>

        {/* MENÚ DESPLEGABLE */}
        {menuMobile && (<>
          <div className="sb-dropdown">
            {/* TOGGLE THEME */}
            <div className="sb-mob-toggle-wrap" onClick={toggleTheme}>
              <div className="sb-mob-toggle-left">
                <span>{dark ? '🌙' : '☀️'}</span>
                <span>{dark ? 'Modo oscuro' : 'Modo claro'}</span>
              </div>
              <div className={`sb-mob-toggle${dark?' on':' off'}`}>
                <div className="sb-mob-toggle-dot"/>
              </div>
            </div>

            {sub && (() => {
              const et = etiquetaPlan(estadoPlan(sub))
              return (
                <>
                  <hr className="sb-dropdown-sep"/>
                  <div style={{padding:'8px 18px'}}>
                    <div className="sb-plan-label">Mi plan</div>
                    <div className={`sb-plan-status${et.ok ? ' ok' : ''}`}>{et.titulo}</div>
                    <div style={{fontSize:'11px',opacity:0.75,marginTop:'2px'}}>{et.detalle}</div>
                    {et.renovar && (
                      <a href="/suscripcion" onClick={() => setMenuMobile(false)} style={{fontSize:'11px',color:'var(--accent-2)',fontWeight:600,textDecoration:'none',display:'block',marginTop:'4px'}}>
                        Renovar ahora →
                      </a>
                    )}
                  </div>
                </>
              )
            })()}

            <hr className="sb-dropdown-sep"/>

            <ul className="sb-dropdown-list">
              <li>
                <Link href="/altar" className="sb-dropdown-item" onClick={() => setMenuMobile(false)}>
                  <Lightbulb size={16}/> <span>Altar de ideas</span>
                </Link>
              </li>
              <li>
                <Link href="/courses" className="sb-dropdown-item" onClick={() => setMenuMobile(false)} style={{position:'relative'}}>
                  <BookOpen size={16}/> <span>Cursos</span>
                  {!tieneAccesoCursos && <Lock size={11} style={{marginLeft:'auto',opacity:0.6}}/>}
                </Link>
              </li>
              <li>
                <Link href="/roadmap" className="sb-dropdown-item" onClick={() => setMenuMobile(false)}>
                  <Map size={16}/> <span>Novedades</span>
                  {hayNovedad && <span className="sb-dot-novedad" style={{marginLeft:'auto'}}/>}
                </Link>
              </li>
              <li>
                <Link href="/ayuda" className="sb-dropdown-item" onClick={() => setMenuMobile(false)}>
                  <HelpCircle size={16}/> <span>Ayuda</span>
                </Link>
              </li>
            </ul>

            <hr className="sb-dropdown-sep"/>

            <ul className="sb-dropdown-list">
              <li>
                <button className="sb-dropdown-item danger" onClick={() => { setMenuMobile(false); handleLogout() }}>
                  <LogOut size={16}/> <span>Cerrar sesión</span>
                </button>
              </li>
            </ul>
          </div>
          <div onClick={() => setMenuMobile(false)} style={{position:'fixed',inset:0,zIndex:299}}/>
        </>)}
      </>
    )
  }

  // ── SIDEBAR DESKTOP ──
  return (
    <>
      <style>{`
        
        .sb{
          width:200px;height:100vh;height:100dvh;
          background:var(--bg-sidebar);
          border-right:0.5px solid rgba(var(--accent-rgb),0.15);
          display:flex;flex-direction:column;
          padding:16px 10px;gap:2px;
          flex-shrink:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;
          transition:all 0.2s;
          font-family:'Inter',sans-serif;
          position:fixed;top:0;left:0;z-index:200;
        }
        @media(max-width:767px){.sb{display:none !important;}}
        html.dark .sb{ border-right-color:var(--border); }
        .sb-header{padding:4px 8px 18px;display:flex;align-items:center;gap:10px}
        .sb-brand{display:flex;flex-direction:column}
        .sb-brand-name{font-family:'Manrope',sans-serif;font-size:19px;font-weight:800;color:var(--sb-marca);letter-spacing:-0.5px;line-height:1}
        .sb-brand-sub{font-size:9px;color:var(--text-muted);margin-top:2px;font-family:'Inter',sans-serif}
        .sb-section{font-size:9px;font-weight:700;color:var(--text-muted);letter-spacing:1.5px;text-transform:uppercase;padding:8px 10px 4px;font-family:'Inter',sans-serif}
        .sb-link{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;font-size:12.5px;font-weight:500;color:var(--text-secondary);text-decoration:none;transition:all 0.15s;white-space:nowrap;font-family:'Inter',sans-serif}
        .sb-link:hover{background:rgba(var(--accent-rgb),0.08);color:var(--text-primary)}
        .sb-link.active{background:var(--sb-activo-bg);color:var(--sb-activo-texto);font-weight:600;box-shadow:0 2px 12px rgba(var(--accent-rgb),0.15)}
        .sb-div{border:none;border-top:0.5px solid rgba(var(--accent-rgb),0.12);margin:6px 0}
        .sb-spacer{flex:1;min-height:0}
        .sb-theme{display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:10px;margin-bottom:4px;background:rgba(var(--accent-rgb),0.06);cursor:pointer;border:none;width:100%;font-family:'Inter',sans-serif;transition:all 0.15s}
        .sb-theme:hover{background:rgba(var(--accent-rgb),0.1)}
        .sb-theme-left{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:500;color:var(--text-secondary)}
        .sb-toggle{width:32px;height:18px;border-radius:20px;border:none;cursor:pointer;position:relative;transition:background 0.2s;flex-shrink:0;background:var(--border)}
        .sb-toggle.on{background:var(--gradient-boton)}
        .sb-toggle-dot{position:absolute;top:2px;width:14px;height:14px;border-radius:50%;background:white;transition:left 0.2s;box-shadow:0 1px 3px rgba(0,0,0,0.2)}
        .sb-toggle.on .sb-toggle-dot{left:16px}
        .sb-toggle.off .sb-toggle-dot{left:2px}
        .sb-trial{background:rgba(var(--accent-rgb),0.08);border-radius:10px;padding:8px 10px;border:0.5px solid rgba(var(--accent-rgb),0.15);margin-bottom:6px;flex-shrink:0}
        html.dark .sb-trial{background:rgba(var(--accent-rgb),0.15);border-color:rgba(var(--accent-rgb),0.25)}
        .sb-trial-t{font-size:10px;font-weight:700;color:var(--accent);margin-bottom:1px;font-family:'Manrope',sans-serif}
        .sb-trial-s{font-size:9px;color:var(--text-muted);line-height:1.3}
        .sb-bar{height:3px;background:var(--border);border-radius:3px;margin-top:5px;overflow:hidden}
        .sb-fill{height:100%;width:65%;background:linear-gradient(90deg,var(--accent),var(--rosa-viejo));border-radius:3px}
        .sb-user{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.6);border:0.5px solid rgba(var(--accent-rgb),0.15);transition:all 0.15s;font-family:'Inter',sans-serif}
        html.dark .sb-user{background:rgba(255,255,255,0.05);border-color:rgba(var(--accent-rgb),0.2)}
        .sb-avatar{width:28px;height:28px;border-radius:8px;background:linear-gradient(135deg,var(--accent),var(--rosa-viejo));display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:white;flex-shrink:0;font-family:'Manrope',sans-serif}
        .sb-user-info{flex:1;min-width:0}
        .sb-user-name{font-size:11.5px;font-weight:600;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-family:'Manrope',sans-serif}
        .sb-user-plan{font-size:9px;color:var(--text-muted);margin-top:1px}
        .sb-logout{width:20px;height:20px;display:flex;align-items:center;justify-content:center;color:var(--text-muted);flex-shrink:0;cursor:pointer;border-radius:5px;border:none;background:transparent;padding:0}
        .sb-logout:hover{color:#EF4444}
        .sb-dot-novedad{width:8px;height:8px;border-radius:50%;background:#EF4444;flex-shrink:0;animation:sbDotLatido 2s ease-in-out infinite}
        @keyframes sbDotLatido{0%,100%{transform:scale(1)}50%{transform:scale(1.25)}}
        @media(max-width:767px){
       .sb{ display:none !important; }
}
       @media(min-width:768px){
  :root { --sidebar-width: 200px; }
}
@media(max-width:767px){
  .sb { display: none; }
  :root { --sidebar-width: 0px; }
}
      `}</style>

      <aside className="sb">
        <div className="sb-header">
          <div className="sb-brand">
            <div className="sb-brand-name">Luma</div>
            <div className="sb-brand-sub">tu espacio, en orden</div>
          </div>
        </div>

        <div className="sb-section">Principal</div>

        {links.slice(0,1).map(({ href, icon: Icon, label }) => (
          <Link key={href} href={href}
            className={`sb-link${pathname === href || pathname.startsWith(href+'/') ? ' active' : ''}`}>
            <Icon size={13}/>{label}
          </Link>
        ))}

        <Link href="/altar" className={`sb-link${pathname==='/altar'||pathname.startsWith('/altar/')?' active':''}`}>
          <Lightbulb size={13}/>Altar de ideas
        </Link>

        {links.slice(1,4).map(({ href, icon: Icon, label }) => (
          <Link key={href} href={href}
            className={`sb-link${pathname === href || pathname.startsWith(href+'/') ? ' active' : ''}`}>
            <Icon size={13}/>{label}
          </Link>
        ))}

<Link href="/courses" className={`sb-link${pathname==='/courses'||pathname.startsWith('/courses/')?' active':''}`}>
          <BookOpen size={13}/>Cursos
          {!tieneAccesoCursos && <Lock size={10} style={{marginLeft:'auto',opacity:0.6}}/>}
          {tieneAccesoCursos && cursosPendientes > 0 && (
            <span style={{marginLeft:'auto',background:'#EF4444',color:'white',fontSize:'9px',fontWeight:700,borderRadius:'10px',padding:'1px 6px',lineHeight:1.4}}>
              {cursosPendientes}
            </span>
          )}
        </Link>

        {links.slice(4,5).map(({ href, icon: Icon, label }) => (
          <Link key={href} href={href}
            className={`sb-link${pathname === href || pathname.startsWith(href+'/') ? ' active' : ''}`}>
            <Icon size={13}/>{label}
          </Link>
        ))}

        <hr className="sb-div"/>

        <Link href="/settings" className={`sb-link${pathname==='/settings'?' active':''}`}>
          <Settings size={13}/>Configuración
        </Link>

        <Link href="/roadmap" className={`sb-link${pathname==='/roadmap'?' active':''}`}>
          <Map size={13}/>Novedades
          {hayNovedad && <span className="sb-dot-novedad" style={{marginLeft:'auto'}}/>}
        </Link>

        <Link href="/ayuda" className={`sb-link${pathname==='/ayuda'?' active':''}`}>
          <HelpCircle size={13}/>Ayuda
        </Link>

        <div className="sb-spacer"/>

        <button className="sb-theme" onClick={toggleTheme}>
          <span className="sb-theme-left">
            <span>{dark ? '🌙' : '☀️'}</span>
            <span>{dark ? 'Modo oscuro' : 'Modo claro'}</span>
          </span>
          <div className={`sb-toggle${dark?' on':' off'}`}>
            <div className="sb-toggle-dot"/>
          </div>
        </button>

        {sub && (() => {
          const e = estadoPlan(sub)
          const et = etiquetaPlan(e)
          const diasPrueba = e.tipo === 'prueba' ? Math.max(0, e.dias ?? 0) : 0
          const pct = Math.round((Math.min(7, diasPrueba) / 7) * 100)

          return (
            <div className="sb-trial" style={{background: et.ok ? 'rgba(16,185,129,0.08)' : 'rgba(var(--accent-rgb),0.08)', borderColor: et.ok ? 'rgba(16,185,129,0.2)' : 'rgba(var(--accent-rgb),0.15)'}}>
              <div className="sb-trial-t" style={{color: et.ok ? '#059669' : 'var(--accent)'}}>{et.titulo}</div>
              <div className="sb-trial-s">{et.detalle}</div>
              {e.tipo === 'prueba' && <div className="sb-bar"><div className="sb-fill" style={{width:`${pct}%`}}/></div>}
              {et.renovar && (
                <a href="/suscripcion" style={{fontSize:'10px',color:'var(--accent)',fontWeight:600,textDecoration:'none',display:'block',marginTop:'6px'}}>
                  Renovar ahora →
                </a>
              )}
            </div>
          )
        })()}

        <div className="sb-user">
          <div className="sb-avatar">{iniciales}</div>
          <div className="sb-user-info">
            <div className="sb-user-name">{perfil.nombre}</div>
            <div className="sb-user-plan">{perfil.plan}</div>
          </div>
          <button className="sb-logout" onClick={handleLogout} title="Cerrar sesión">
            <LogOut size={11}/>
          </button>
        </div>
      </aside>
    </>
  )
}