// Orden de los servicios (lo elige la terapeuta en Servicios y se respeta en su página pública y al agendar).
// Lógica pura: npm run test:orden-servicios
//
// QUÉ HACE
// 1. ordenarServicios: primero los que tienen `orden` (de menor a mayor), después los que no tienen (los nuevos o
//    los de antes de que existiera la columna), por fecha de creación. Empate → por nombre, así el orden nunca "baila".
// 2. moverServicio: sube o baja uno entre los ACTIVOS y devuelve la lista completa con `orden` 1..n para los activos;
//    los inactivos quedan después, con su orden de siempre (no se ven en la página).
// 3. cambiosDeOrden: qué filas cambiaron de `orden` (para guardar solo esas).
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITAN
// · orden null / undefined / NaN / texto / negativo → cuenta como "sin orden" (va al final, por fecha).
// · Dos con el mismo orden (dos pestañas guardando a la vez) → desempata por fecha y nombre; al mover se renumera todo 1..n.
// · Subir el primero o bajar el último → devuelve null (el botón está deshabilitado igual).
// · Id que no existe (se borró en otra pestaña) → null.
// · Lista vacía o de uno → nada que mover.
// · created_at faltante o roto → se trata como muy viejo, sin romper el sort.
export type ConOrden = { id: string; orden?: number | null; created_at?: string | null; nombre?: string | null; activo?: boolean | null }

const ordenDe = (s: ConOrden) => { const n = Number(s.orden); return s.orden !== null && s.orden !== undefined && Number.isFinite(n) && n >= 0 ? n : null }
const tiempo = (s: ConOrden) => { const t = Date.parse(String(s.created_at || '')); return Number.isFinite(t) ? t : 0 }

export function ordenarServicios<T extends ConOrden>(lista: readonly T[] | null | undefined): T[] {
  return [...(lista || [])].sort((a, b) => {
    const oa = ordenDe(a), ob = ordenDe(b)
    if (oa !== null && ob !== null && oa !== ob) return oa - ob
    if (oa !== null && ob === null) return -1
    if (oa === null && ob !== null) return 1
    return tiempo(a) - tiempo(b) || String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es')
  })
}

export function moverServicio<T extends ConOrden>(lista: readonly T[], id: string, dir: -1 | 1): T[] | null {
  const ord = ordenarServicios(lista)
  const activos = ord.filter(s => s.activo !== false)
  const inactivos = ord.filter(s => s.activo === false)
  const i = activos.findIndex(s => s.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= activos.length) return null
  ;[activos[i], activos[j]] = [activos[j], activos[i]]
  // activos 1..n; inactivos siguen después (n+1..), así si se reactivan aparecen al final y no "saltan" arriba
  return [...activos, ...inactivos].map((s, k) => ({ ...s, orden: k + 1 }))
}

export function cambiosDeOrden<T extends ConOrden>(antes: readonly T[], despues: readonly T[]): { id: string; orden: number }[] {
  const previo = new Map(antes.map(s => [s.id, ordenDe(s)]))
  return despues.filter(s => previo.has(s.id) && previo.get(s.id) !== ordenDe(s)).map(s => ({ id: s.id, orden: ordenDe(s)! }))
}

/** Orden para un servicio nuevo: al final de todos. */
export function ordenNuevo(lista: readonly ConOrden[]): number {
  return lista.reduce((m, s) => Math.max(m, ordenDe(s) ?? 0), 0) + 1
}
