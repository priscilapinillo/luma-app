import { NextRequest, NextResponse } from 'next/server'
import { usuarioDelPedido } from '@/lib/sesionServidor'
import { armarResumen, esPlantilla } from '@/lib/wrapped/motor'
import { METRICAS_DEMO, esDemo, usoDemo } from '@/lib/wrapped/demo'
import { esProfesional, resumenDeUsuaria, ventanaYPeriodo } from '@/lib/wrapped/servidor'

// GET /api/wrapped-brujil → el resumen del año de la profesional que pide (solo números agregados).
//
// QUÉ DEBE HACER
// 1. Validar la sesión (Bearer). 2. Revisar que la ventana esté abierta. 3. Revisar que sea profesional.
// 4. Calcular el resumen con sus datos reales y devolverlo. En desarrollo, además: ?demo=… y ?debug=1.
//
// CÓMO SE ROMPE Y CÓMO SE EVITA
// - Sin sesión o vencida → 401 con motivo "sesion" (la página ofrece volver a entrar).
// - Alumna u otra cuenta sin plan de profesional → 403 "sin-permiso".
// - Ventana cerrada (o se cerró mientras miraba) → 403 "cerrado" (la página se despide con cariño).
// - La base falla → 503 "error" (la página muestra reintentar). Nunca se expone el error interno.
// - Recargas en ráfaga → el servidor guarda el resumen 2 minutos en memoria (servidor.ts).
// - Demo y debug en producción → ignorados: solo existen si NODE_ENV !== 'production'.
// - Privacidad → el resumen no tiene ids ni nombres de pacientes; el desglose de debug sale solo en desarrollo.
export const dynamic = 'force-dynamic'
const DEV = process.env.NODE_ENV !== 'production'

export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams
    const demo = DEV ? q.get('demo') : null
    const { ventana, periodo } = ventanaYPeriodo()

    // Demo (solo desarrollo): datos de ejemplo, sin tocar la base ni pedir sesión.
    if (DEV && esDemo(demo)) {
      const plantilla = esPlantilla(q.get('plantilla')) ? q.get('plantilla')! : 'luna'
      const modo = q.get('modo') === 'claro' ? 'claro' : 'oscuro'
      const resumen = armarResumen({ anio: periodo.anio, nombre: 'Luna Estrella', metricas: METRICAS_DEMO[demo], refs: null, usos: usoDemo(plantilla as never, modo) })
      return NextResponse.json({ ok: true, resumen, edicion: String(periodo.anio), finMs: ventana.activa ? ventana.finMs : Date.now() + 86400000, demo: true, debug: true })
    }

    const user = await usuarioDelPedido(req)
    if (!user) return NextResponse.json({ ok: false, motivo: 'sesion' }, { status: 401 })
    if (!ventana.activa) return NextResponse.json({ ok: false, motivo: 'cerrado' }, { status: 403 })
    if (!(await esProfesional(user.id))) return NextResponse.json({ ok: false, motivo: 'sin-permiso' }, { status: 403 })

    const resumen = await resumenDeUsuaria(user.id, periodo)
    const salida = DEV ? resumen : { ...resumen, desglose: undefined }
    return NextResponse.json({ ok: true, resumen: salida, edicion: String(periodo.anio), finMs: ventana.finMs, debug: DEV },
      { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (err) {
    console.error('wrapped-brujil:', err)
    return NextResponse.json({ ok: false, motivo: 'error' }, { status: 503 })
  }
}
