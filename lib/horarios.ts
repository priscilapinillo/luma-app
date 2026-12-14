// Horarios de atención de la terapeuta (tabla availability): una sola lógica para la ventana "Disponibilidad",
// la página pública de reservas, el sombreado de la Agenda y el servidor que crea la reserva.
//
// EL BUG QUE ORIGINÓ ESTO (14/12/2026): una terapeuta quiso atender "de 9 a 1" y su página ofrecía turnos a las 4 de la mañana.
// Causas encontradas en los datos:
//  1) El campo de hora del navegador muestra AM/PM en muchos celulares: escribir "4" (pensando en las 4 de la tarde)
//     guardaba 04:00, y "1" (la 1 de la tarde) guardaba 01:00.
//  2) Se podían guardar dos franjas que se pisan (07–13 y 04–19 el mismo día): la página mostraba la suma.
//  3) Una franja que termina "antes" de empezar (15:00 a 00:00, 11:00 a 01:00) no daba ningún turno, sin avisar.
// Arreglo: horas elegidas de una lista de 24 h con la aclaración en palabras ("16:00 · 4 de la tarde"), validación antes de
// guardar (no se guarda nada que se pise o termine antes de empezar), "00:00" como fin = medianoche, y el servidor revisa
// que el turno pedido caiga dentro del horario.
//
// FORMAS DE ROMPERSE Y CÓMO SE EVITA
// · hora vacía, mal escrita o NaN → horaValida() la rechaza; minDe() devuelve null y esa franja no da turnos
// · fin 00:00 o 24:00 → medianoche (1440), no "cero minutos"
// · fin antes o igual al inicio → error al guardar; si ya estaba guardada así, no da turnos y la Agenda avisa
// · franjas superpuestas → error al guardar; en la página igual se ofrece cada horario una sola vez
// · madrugada (antes de las 6) → se permite pero se pide confirmación (puede ser a propósito)
// · día desactivado → sus franjas no cuentan
// · servicio más largo que la franja → esa franja no da turnos (nunca un turno que termine fuera del horario)

export type Franja = { dia_semana: number; hora_inicio: string; hora_fin: string; activo: boolean }

const RE = /^([01]\d|2[0-4]):([0-5]\d)$/

export function horaValida(h: unknown): h is string {
  if (typeof h !== 'string' || !RE.test(h)) return false
  return !(h.startsWith('24') && h !== '24:00')
}

/** minutos desde las 00:00; null si la hora no es válida */
export function minDe(h: unknown): number | null {
  if (!horaValida(h)) return null
  const [a, b] = h.split(':').map(Number)
  return a * 60 + b
}

/** minuto de fin de una franja: 00:00 (o 24:00) al final quiere decir medianoche */
export function finDe(h: unknown): number | null {
  const m = minDe(h)
  return m === 0 ? 1440 : m
}

export function aHora(min: number): string {
  const m = Math.max(0, Math.min(1440, Math.round(min)))
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** "16:00" → "4 de la tarde" (para que nadie confunda mañana con tarde) */
export function enPalabras(h: string): string {
  const m = minDe(h)
  if (m === null) return ''
  if (m === 0 || m === 1440) return 'medianoche'
  const hh = Math.floor(m / 60), mm = m % 60
  if (hh === 12 && mm === 0) return 'mediodía'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  const min = mm ? `:${String(mm).padStart(2, '0')}` : ''
  const parte = hh < 6 ? 'de la madrugada' : hh < 12 ? 'de la mañana' : hh < 13 ? 'del mediodía' : hh < 20 ? 'de la tarde' : 'de la noche'
  return `${h12}${min} ${parte}`
}

/** opciones para elegir hora, de 30 en 30. Para el fin se suma la medianoche al final. */
export function opcionesHora(paraFin = false): { valor: string; texto: string }[] {
  const out: { valor: string; texto: string }[] = []
  for (let m = paraFin ? 30 : 0; m <= (paraFin ? 1440 : 1410); m += 30) {
    const valor = m === 1440 ? '24:00' : aHora(m)
    out.push({ valor, texto: `${m === 1440 ? '24:00' : valor} · ${enPalabras(valor)}` })
  }
  return out
}

export type Problema = { dia: number; tipo: 'invertida' | 'se_pisan' | 'invalida' | 'madrugada'; texto: string; bloquea: boolean }

/** Revisa las franjas activas de cada día. Las que "bloquean" no se pueden guardar; "madrugada" solo pide confirmación. */
export function problemasHorario(franjas: Franja[]): Problema[] {
  const out: Problema[] = []
  for (let dia = 0; dia < 7; dia++) {
    const del = franjas.filter(f => f.dia_semana === dia && f.activo)
    const rangos: { i: number; f: number; t: string }[] = []
    for (const fr of del) {
      const i = minDe(fr.hora_inicio), f = finDe(fr.hora_fin)
      if (i === null || f === null) { out.push({ dia, tipo: 'invalida', texto: 'Falta elegir una hora.', bloquea: true }); continue }
      if (f <= i) {
        // si sumándole 12 horas tiene sentido (eligió "1" pensando en la 1 de la tarde), se sugiere esa hora
        const sugerida = f + 720 > i && f + 720 <= 1440 ? ` ¿Quisiste decir hasta las ${aHora(f + 720)}?` : ''
        out.push({ dia, tipo: 'invertida', bloquea: true, texto: `De ${fr.hora_inicio} a ${fr.hora_fin} termina antes de empezar.${sugerida}` })
        continue
      }
      if (i < 360) out.push({ dia, tipo: 'madrugada', bloquea: false, texto: `Empieza a las ${fr.hora_inicio} (${enPalabras(fr.hora_inicio)}).` })
      rangos.push({ i, f, t: `${fr.hora_inicio}–${aHora(f)}` })
    }
    rangos.sort((a, b) => a.i - b.i)
    for (let k = 1; k < rangos.length; k++) {
      if (rangos[k].i < rangos[k - 1].f) {
        out.push({ dia, tipo: 'se_pisan', bloquea: true, texto: `Las franjas ${rangos[k - 1].t} y ${rangos[k].t} se pisan. Dejá una sola o separalas.` })
      }
    }
  }
  return out
}

/** horarios de inicio posibles de un día (sin mirar turnos ocupados): de 30 en 30 y sin pasarse del fin de la franja */
export function iniciosDelDia(franjas: Franja[], dia: number, duracion: number, paso = 30): number[] {
  const dur = Number(duracion) > 0 ? Number(duracion) : 60
  const set = new Set<number>()
  for (const fr of franjas) {
    if (fr.dia_semana !== dia || !fr.activo) continue
    const i = minDe(fr.hora_inicio), f = finDe(fr.hora_fin)
    if (i === null || f === null || f <= i) continue
    for (let m = i; m + dur <= f; m += paso) set.add(m)
  }
  return [...set].sort((a, b) => a - b)
}

/** ¿un turno de [inicio, inicio+duracion) entra completo en alguna franja activa de ese día? (lo usa el servidor) */
export function entraEnHorario(franjas: Franja[], dia: number, inicio: number, duracion: number): boolean {
  const dur = Number(duracion) > 0 ? Number(duracion) : 60
  return franjas.some(fr => {
    if (fr.dia_semana !== dia || !fr.activo) return false
    const i = minDe(fr.hora_inicio), f = finDe(fr.hora_fin)
    return i !== null && f !== null && f > i && inicio >= i && inicio + dur <= f
  })
}

/** ¿ese minuto del día está dentro del horario? (sombreado de la Agenda) */
export function dentroDeHorario(franjas: Franja[], dia: number, minuto: number): boolean {
  return franjas.some(fr => {
    if (fr.dia_semana !== dia || !fr.activo) return false
    const i = minDe(fr.hora_inicio), f = finDe(fr.hora_fin)
    return i !== null && f !== null && minuto >= i && minuto < f
  })
}
