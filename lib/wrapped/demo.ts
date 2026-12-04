// Wrapped Brujil · perfiles de ejemplo. Se usan en los tests y, SOLO en desarrollo, para previsualizar
// cada arquetipo y cada plantilla sin tocar la base (/wrapped-brujil?demo=mago&plantilla=rosa).
// Nunca se usan en producción: la API los ignora si NODE_ENV === 'production'.
import { METRICAS_VACIAS, type Metricas } from './motor.ts'
import type { PlantillaId } from './config.ts'

export type IdDemo = 'emperatriz' | 'mago' | 'carro' | 'loco' | 'vacia' | 'enorme'
export const DEMOS: IdDemo[] = ['emperatriz', 'mago', 'carro', 'loco', 'vacia', 'enorme']

const base = (m: Partial<Metricas>): Metricas => ({ ...METRICAS_VACIAS, ...m })

export const METRICAS_DEMO: Record<IdDemo, Metricas> = {
  emperatriz: base({
    sesiones: 310, minutos: 18000, personas: 142,
    topServicios: [{ nombre: 'Tirada de tarot completa', cantidad: 120 }, { nombre: 'Lectura de carta natal', cantidad: 88 }, { nombre: 'Reiki a distancia', cantidad: 51 }],
    horaBruja: { dia: 1, hora: 19, cantidad: 34 },
    ideas: 87, pizarras: 5, conexiones: 140, guiones: 23, planificados: 60, publicados: 41, semanasActivas: 26,
    finanzas: { cobrado: 2850000, cobradoSesiones: 2410000, cobradoCursos: 440000, usd: 320, mejorMes: { mes: '2026-11', monto: 1620000 }, sesionesCobradas: 96 },
    cursos: { creados: 3, publicados: 2, alumnas: 34, ventas: 41 },
  }),
  mago: base({
    sesiones: 90, minutos: 5400, personas: 40,
    topServicios: [{ nombre: 'Registros akáshicos', cantidad: 50 }, { nombre: 'Tarot evolutivo', cantidad: 40 }],
    horaBruja: { dia: 3, hora: 21, cantidad: 12 },
    ideas: 95, pizarras: 7, conexiones: 210, guiones: 1, planificados: 6, publicados: 1, semanasActivas: 2,
    finanzas: { cobrado: 640000, cobradoSesiones: 640000, cobradoCursos: 0, usd: 0, mejorMes: { mes: '2026-10', monto: 380000 }, sesionesCobradas: 28 },
    cursos: { creados: 1, publicados: 0, alumnas: 0, ventas: 0 },
  }),
  carro: base({
    sesiones: 200, minutos: 12000, personas: 75,
    topServicios: [{ nombre: 'Consulta de tarot', cantidad: 200 }],
    horaBruja: { dia: 0, hora: 10, cantidad: 40 },
    ideas: 4, pizarras: 0, conexiones: 0, guiones: 14, planificados: 52, publicados: 48, semanasActivas: 30,
    finanzas: { cobrado: 1380000, cobradoSesiones: 1380000, cobradoCursos: 0, usd: 0, mejorMes: { mes: '2026-11', monto: 790000 }, sesionesCobradas: 61 },
    cursos: { creados: 0, publicados: 0, alumnas: 0, ventas: 0 },
  }),
  loco: base({
    sesiones: 12, minutos: 720, personas: 9,
    topServicios: [{ nombre: 'Lectura express', cantidad: 8 }, { nombre: 'Péndulo', cantidad: 4 }],
    horaBruja: { dia: 5, hora: 16, cantidad: 4 },
    ideas: 3, pizarras: 1, conexiones: 2, guiones: 0, planificados: 2, publicados: 0, semanasActivas: 1,
    finanzas: { cobrado: 0, cobradoSesiones: 0, cobradoCursos: 0, usd: 150, mejorMes: null, sesionesCobradas: 0 },
    cursos: { creados: 1, publicados: 1, alumnas: 6, ventas: 6 },
  }),
  vacia: base({}),
  enorme: base({
    sesiones: 99999, minutos: 9876543, personas: 123456,
    topServicios: [
      { nombre: 'Lecturadetarotevolutivaconregistrosakashicosyconstelacionesfamiliaresintegrales', cantidad: 99999 },
      { nombre: 'Una sesión con un nombre larguísimo que no entra en ningún lado de la pantalla del celular', cantidad: 88888 },
      { nombre: 'X', cantidad: 77777 },
    ],
    horaBruja: { dia: 6, hora: 23, cantidad: 9999 },
    ideas: 999999, pizarras: 9999, conexiones: 999999, guiones: 99999, planificados: 999999, publicados: 999999, semanasActivas: 53,
    finanzas: { cobrado: 987654321, cobradoSesiones: 900000000, cobradoCursos: 87654321, usd: 99999, mejorMes: { mes: '2026-12', monto: 123456789 }, sesionesCobradas: 99999 },
    cursos: { creados: 999, publicados: 999, alumnas: 99999, ventas: 99999 },
  }),
}

export const esDemo = (v: unknown): v is IdDemo => DEMOS.includes(v as IdDemo)
export const usoDemo = (plantilla: PlantillaId, modo: 'claro' | 'oscuro') => ({ paginaReservas: { template: plantilla, modo }, lumaLinks: null })
