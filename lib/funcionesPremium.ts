// Frases de las funciones de Premium, en un solo lugar: se usan en la landing, el checkout (/suscripcion),
// el pase desde Luma Links (/pasar-a-luma) y el diagnóstico. Para cambiar una frase, se cambia acá.
// "NUEVAS" son las que se destacan con la etiqueta «Nuevo».
export const F_CURSOS = 'Vendé cursos con aula, exámenes y certificados automáticos'
export const F_EBOOKS = 'Vendé ebooks y archivos descargables (PDF, EPUB, audios)'
export const F_DOCUMENTOS = 'Escribí guiones y documentos en hojas A4 y bajalos en PDF'
export const F_PLANNER = 'Planificá tu contenido de redes (reels, carruseles, historias) en un calendario semanal'
export const F_PIZARRA = 'Pizarra libre sin límite para tus ideas, con todos los stickers'
export const F_AUDIOS = '15 testimonios en audio en tu página'
export const F_ZOOM = 'Encuentros por Zoom con tus alumnas'
export const F_CUPONES = 'Cupones de descuento sin límite'
export const F_CUADERNO_CURSO = 'Cuaderno para crear tu curso: de las ideas sueltas al curso armado'

export const NUEVAS = new Set<string>([F_EBOOKS, F_DOCUMENTOS, F_PLANNER, F_PIZARRA, F_AUDIOS, F_CUADERNO_CURSO])
export const esNueva = (f: string) => NUEVAS.has(f)

// Lista para las tarjetas del plan Premium (checkout y pase desde Links)
export const PREMIUM_TARJETA = ['Todo lo del plan Básico', F_CURSOS, F_CUADERNO_CURSO, F_EBOOKS, F_DOCUMENTOS, F_PLANNER, F_PIZARRA, F_AUDIOS, F_ZOOM, F_CUPONES, 'Soporte prioritario']
