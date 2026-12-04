// Estilos del Wrapped Brujil (como en el resto de Luma: un <style> en la página, sin archivos CSS sueltos).
// Mobile-first. Alturas con dvh (respaldo vh) para que la barra del navegador del celular no corte nada.
// Animaciones: solo transform/opacity (no hacen recalcular el diseño) y se apagan con prefers-reduced-motion.
export const ESTILOS_WRAPPED = `
@font-face{font-family:'Avigea';src:url('/fonts/Avigea.ttf') format('truetype');font-display:swap}
.wb-raiz{position:fixed;inset:0;z-index:3000;background:var(--wb-fondo,#DCD3E6);color:var(--wb-texto,#27344A);font-family:Inter,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased}
.wb-raiz *,.wb-raiz *::before,.wb-raiz *::after{box-sizing:border-box;transition:none}
.wb-app{position:absolute;inset:0;background:var(--wb-fondo)}
.wb-serif{font-family:'Avigea','Cormorant Garamond',Georgia,serif;font-weight:400}

/* barra superior: progreso + cerrar */
.wb-barra{position:absolute;z-index:20;top:0;left:0;right:0;display:flex;align-items:center;gap:12px;padding:calc(10px + env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) 10px max(14px,env(safe-area-inset-left));pointer-events:none}
.wb-progreso{flex:1;display:flex;gap:4px}
.wb-progreso i{flex:1;height:3px;border-radius:3px;background:color-mix(in srgb,var(--wb-texto) 22%,transparent);overflow:hidden;position:relative}
.wb-progreso i.hecho{background:var(--wb-acento)}
.wb-progreso i.actual::after{content:'';position:absolute;inset:0;background:var(--wb-acento);transform-origin:left;animation:wb-barra 1.2s ease-out both}
.wb-cerrar{pointer-events:auto;width:44px;height:44px;border-radius:50%;border:1px solid color-mix(in srgb,var(--wb-texto) 30%,transparent);background:color-mix(in srgb,var(--wb-fondo) 55%,transparent);color:var(--wb-texto);display:grid;place-items:center;cursor:pointer;backdrop-filter:blur(6px)}
.wb-cerrar:focus-visible,.wb-btn:focus-visible,.wb-seguir:focus-visible{outline:3px solid var(--wb-acento);outline-offset:3px}

/* scroll tipo reels */
.wb-scroll{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;scroll-snap-type:y mandatory;overscroll-behavior-y:contain;scrollbar-width:none;outline:none;-webkit-overflow-scrolling:touch}
.wb-scroll::-webkit-scrollbar{display:none}
.wb-tarjeta{position:relative;min-height:100vh;min-height:100dvh;scroll-snap-align:start;scroll-snap-stop:always;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;padding:calc(72px + env(safe-area-inset-top)) max(22px,env(safe-area-inset-right)) calc(92px + env(safe-area-inset-bottom)) max(22px,env(safe-area-inset-left))}
.wb-fondo{position:absolute;inset:0;z-index:0;pointer-events:none}
.wb-grano{position:absolute;inset:0;opacity:.42;mix-blend-mode:overlay;background-size:160px}
.wb-destello{position:absolute;filter:drop-shadow(0 0 8px rgba(255,252,247,.9))}
.wb-estrellas{position:absolute;inset:0;width:100%;height:100%}
.wb-titila{animation:wb-titilar 3.6s ease-in-out infinite}

/* contenido de cada tarjeta */
.wb-contenido{position:relative;z-index:1;width:100%;max-width:620px;display:flex;flex-direction:column;align-items:center;text-align:center}
.wb-eyebrow{display:inline-flex;align-items:center;gap:8px;margin:0 0 18px;font-size:12px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--wb-label)}
.wb-deco{margin-bottom:8px}
.wb-titulo-num{margin:0;display:flex;flex-direction:column;align-items:center;font-weight:400}
.wb-numero{display:block;font-family:'Avigea','Cormorant Garamond',Georgia,serif;font-weight:400;line-height:.86;letter-spacing:-.03em;color:var(--wb-texto);overflow-wrap:anywhere;max-width:100%;text-shadow:0 0 36px rgba(255,252,247,.9)}
.wb-num-xl{font-size:clamp(96px,34vw,220px)}
.wb-num-l{font-size:clamp(76px,24vw,180px)}
.wb-num-m{font-size:clamp(56px,17vw,140px)}
.wb-num-s{font-size:clamp(42px,12vw,110px)}
.wb-num-texto{font-size:clamp(56px,17vw,128px);line-height:.92}
.wb-etiqueta{display:block;margin-top:14px;font-family:'Avigea','Cormorant Garamond',Georgia,serif;font-size:clamp(28px,8vw,50px);line-height:1;color:var(--wb-acento);overflow-wrap:anywhere}
.wb-etiqueta-sola{margin:6px 0 0;font-family:'Avigea','Cormorant Garamond',Georgia,serif;font-weight:400;font-size:clamp(42px,12vw,84px);line-height:.95;color:var(--wb-texto);overflow-wrap:anywhere;max-width:15ch}
.wb-portada{font-size:clamp(50px,14vw,104px);max-width:12ch}
.wb-simbolo-grande{margin-bottom:12px;filter:drop-shadow(0 0 18px rgba(255,252,247,.95))}
.wb-frase{margin:20px 0 0;max-width:30ch;font-size:clamp(17px,4.6vw,23px);line-height:1.45;color:var(--wb-texto);overflow-wrap:anywhere}
.wb-detalle{white-space:pre-line;margin:14px 0 0;font-size:14px;line-height:1.5;color:var(--wb-suave);letter-spacing:.02em}
.wb-privada{display:inline-flex;align-items:center;gap:7px;margin:18px 0 0;padding:8px 14px;border-radius:999px;background:rgba(255,252,247,.7);border:1px solid rgba(255,252,247,.95);font-size:12.5px;font-weight:600;color:var(--wb-acento)}
.wb-lista{list-style:none;margin:22px 0 0;padding:0;width:100%;max-width:440px;text-align:left}
.wb-lista li{display:grid;grid-template-columns:40px minmax(0,1fr) auto;align-items:center;gap:10px;padding:12px 2px;border-bottom:1px solid color-mix(in srgb,var(--wb-texto) 16%,transparent)}
.wb-lista b{font-family:'Avigea','Cormorant Garamond',Georgia,serif;font-weight:400;font-size:34px;line-height:1;color:var(--wb-acento)}
.wb-lista-nombre{font-size:16px;font-weight:600;line-height:1.3;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.wb-lista small{font-size:12.5px;color:var(--wb-suave);white-space:nowrap}
.wb-muestras{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:22px}
.wb-muestras i{width:38px;height:38px;border-radius:50%;border:2px solid color-mix(in srgb,var(--wb-texto) 45%,transparent);box-shadow:0 4px 14px rgba(0,0,0,.3)}
.wb-marco-arq{width:min(62vw,38vh,300px);margin-bottom:6px}
.wb-nombre{margin:6px 0 0;font-family:'Avigea','Cormorant Garamond',Georgia,serif;font-weight:400;font-size:clamp(50px,15vw,96px);line-height:.9;color:var(--wb-texto);overflow-wrap:anywhere}

/* "Deslizá para seguir" */
.wb-seguir{position:absolute;z-index:2;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:2px;min-height:48px;min-width:200px;white-space:nowrap;padding:6px 16px;border:0;background:transparent;color:var(--wb-suave);font:600 12px Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;cursor:pointer}
.wb-seguir svg{color:var(--wb-acento);animation:wb-rebote 1.6s ease-in-out infinite}

/* tarjeta final compartible: carta en arco arriba, nombre grande, frase y "lo que dice mi trabajo de mí" */
.wb-final{position:relative;z-index:1;width:100%;display:flex;flex-direction:column;align-items:center;gap:16px}
.wb-card{position:relative;width:min(92vw,440px);border-radius:28px;overflow:hidden;display:flex;flex-direction:column;align-items:center;padding:20px 18px 16px;text-align:center;border:1px solid rgba(255,252,247,.7);box-shadow:0 24px 60px rgba(39,52,74,.28)}
.wb-card-grano{position:absolute;inset:0;opacity:.42;mix-blend-mode:overlay;background-size:160px;pointer-events:none}
.wb-card>*:not(.wb-card-grano){position:relative}
.wb-card-frase{margin:0 0 10px;font-size:10.5px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--wb-label)}
.wb-card-marco{height:min(36vh,330px);display:flex;justify-content:center}
.wb-card-nombre{margin:12px 0 0;font-family:'Avigea','Cormorant Garamond',Georgia,serif;font-weight:400;font-size:clamp(42px,12.5vw,60px);line-height:.9;color:var(--wb-texto);overflow-wrap:anywhere}
.wb-card-energia{margin:4px 0 0;font-family:'Avigea','Cormorant Garamond',Georgia,serif;font-size:clamp(19px,5.2vw,25px);line-height:1;color:var(--wb-acento)}
.wb-card-cita{margin:10px 0 0;max-width:32ch;font-size:14.5px;line-height:1.45;color:var(--wb-texto)}
.wb-card-titulo{margin:14px 0 8px;font-size:10.5px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:var(--wb-label)}
.wb-logros{list-style:none;margin:0;padding:0;width:100%;display:flex;flex-direction:column;gap:7px}
.wb-logros li{display:flex;align-items:center;gap:9px;padding:9px 14px;border-radius:999px;background:rgba(255,252,247,.68);border:1px solid rgba(255,252,247,.9);text-align:left;font-size:13px;font-weight:600;line-height:1.3;color:var(--wb-texto);box-shadow:0 4px 14px rgba(39,52,74,.08)}
.wb-logros li svg{flex-shrink:0}
.wb-logros li span{overflow-wrap:anywhere}
.wb-hecho{margin:12px 0 0;display:flex;align-items:center;gap:6px;color:var(--wb-suave)}
.wb-hecho small{font-size:10px;font-weight:600;letter-spacing:.18em}
.wb-hecho b{font-family:'Avigea','Cormorant Garamond',Georgia,serif;font-weight:400;font-size:22px;color:var(--wb-texto)}
.wb-final-acciones{width:min(92vw,440px);display:flex;flex-direction:column;gap:8px}
.wb-compartir{display:flex;flex-direction:column;gap:8px}
.wb-comp-fila{display:flex;gap:8px}
.wb-btn{flex:1;min-height:48px;padding:0 18px;border-radius:999px;border:1px solid color-mix(in srgb,var(--wb-texto) 30%,transparent);background:color-mix(in srgb,var(--wb-texto) 8%,transparent);color:var(--wb-texto);font:700 14px Inter,sans-serif;cursor:pointer}
.wb-btn-principal{border:0;background:var(--wb-texto);color:var(--wb-sobre-acento,#FFFCF7)}
.wb-btn-icono{flex:0 0 48px;padding:0;display:grid;place-items:center}
.wb-btn-texto{border:0;background:transparent;color:var(--wb-suave);font-weight:600;text-decoration:underline;text-underline-offset:4px}
.wb-btn:disabled{opacity:.55;cursor:progress}
.wb-aviso{margin:0;min-height:1em;font-size:13px;line-height:1.45;color:var(--wb-suave);text-align:center}

/* estados de carga / error / despedida */
.wb-estado{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:32px;text-align:center;background:radial-gradient(ellipse at 50% 25%,rgba(255,252,247,.85),transparent 60%),linear-gradient(170deg,#C9BEDA,#DCD3E6 35%,#F5EEE4 65%,#8E95BE)}
.wb-estado h1{margin:0;font-family:'Avigea','Cormorant Garamond',Georgia,serif;font-weight:400;font-size:clamp(36px,10vw,58px);line-height:.95;color:#27344A}
.wb-estado p{margin:0;max-width:34ch;font-size:16px;line-height:1.5;color:#4C5580}
.wb-estado .wb-btn{flex:0 0 auto;min-width:200px;--wb-texto:#27344A}
.wb-estado .wb-btn-principal{background:#27344A;color:#FFFCF7}
.wb-luna-carga{animation:wb-latido 1.8s ease-in-out infinite}
.wb-aviso-cierre{position:absolute;z-index:25;left:50%;top:calc(62px + env(safe-area-inset-top));transform:translateX(-50%);width:min(92vw,420px);padding:10px 14px;border-radius:14px;background:color-mix(in srgb,var(--wb-fondo) 85%,transparent);border:1px solid color-mix(in srgb,var(--wb-texto) 22%,transparent);font-size:13px;line-height:1.4;text-align:center;color:var(--wb-texto);backdrop-filter:blur(6px)}
.wb-solo-lector{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

/* aparición escalonada (guía de lectura): se dispara cuando la tarjeta entra en pantalla */
.wb-a0,.wb-a1,.wb-a2,.wb-a3,.wb-a4,.wb-a5{opacity:0}
[data-visible="1"] .wb-a0{animation:wb-entrar .6s cubic-bezier(.2,.7,.2,1) .05s both}
[data-visible="1"] .wb-a1{animation:wb-numero .8s cubic-bezier(.2,.7,.2,1) .2s both}
[data-visible="1"] .wb-a2{animation:wb-entrar .7s cubic-bezier(.2,.7,.2,1) .75s both}
[data-visible="1"] .wb-a3{animation:wb-entrar .7s cubic-bezier(.2,.7,.2,1) 1.25s both}
[data-visible="1"] .wb-a4{animation:wb-entrar .7s cubic-bezier(.2,.7,.2,1) 1.65s both}
[data-visible="1"] .wb-a5{animation:wb-aparecer .6s ease 2.2s both}
@keyframes wb-entrar{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
@keyframes wb-numero{from{opacity:0;transform:scale(.86);filter:blur(6px)}to{opacity:1;transform:none;filter:none}}
@keyframes wb-aparecer{from{opacity:0}to{opacity:1}}
@keyframes wb-rebote{0%,100%{transform:translateY(0)}50%{transform:translateY(6px)}}
@keyframes wb-titilar{0%,100%{opacity:.2}50%{opacity:.95}}
@keyframes wb-latido{0%,100%{transform:scale(1);opacity:.8}50%{transform:scale(1.08);opacity:1}}
@keyframes wb-barra{from{transform:scaleX(0)}to{transform:scaleX(1)}}
/* el chevron se centra con translateX: la animación de aparición no debe pisar ese transform */
.wb-seguir.wb-a5{transform:translateX(-50%)}

/* pantallas bajitas (celular acostado): todo más compacto */
@media (max-height:560px){
  .wb-tarjeta{padding-top:calc(60px + env(safe-area-inset-top));padding-bottom:76px}
  .wb-num-xl{font-size:clamp(72px,22vh,150px)}.wb-num-l{font-size:clamp(60px,18vh,120px)}
  .wb-frase{margin-top:12px;font-size:16px}.wb-deco,.wb-simbolo-grande{display:none}
  .wb-card-marco{height:180px}
}
@media (min-width:900px){.wb-frase{font-size:22px}}

/* sin movimiento: todo aparece de una, sin desplazamientos ni titileos */
@media (prefers-reduced-motion:reduce){
  .wb-raiz *{animation:none!important;scroll-behavior:auto!important}
  .wb-a0,.wb-a1,.wb-a2,.wb-a3,.wb-a4,.wb-a5{opacity:1}
  .wb-scroll{scroll-snap-type:y proximity}
}
`
