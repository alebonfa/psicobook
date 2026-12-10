import { addDays, iso, parseISO, startOfWeek, toMin, weeksBetween } from './dates'
import type { Patient, Session, Slot } from './types'

export const byDate = (a: Session, b: Session) => (a.date + a.time).localeCompare(b.date + b.time)

/** Sessão fora dos horários fixos e que não é reposição. */
export const isExtra = (s: Pick<Session, 'fromSlot' | 'replacesId'>) => !s.fromSlot && !s.replacesId

/** Primeira data em que o horário fixo vale. */
export function slotStart(p: Patient, sl: Slot) {
  if (sl.startDate) return sl.startDate
  return iso(startOfWeek(new Date(p.createdAt)))
}

/** O horário fixo acontece nesta data? (ignora se já existe sessão salva) */
export function slotOccursOn(p: Patient, sl: Slot, date: string) {
  const d = parseISO(date)
  if ((d.getDay() + 6) % 7 !== sl.weekday) return false
  const start = slotStart(p, sl)
  if (date < start) return false
  if (sl.endDate && date > sl.endDate) return false
  if (sl.every === 2 && weeksBetween(start, date) % 2 !== 0) return false
  return true
}

export const virtualId = (slotId: string, date: string) => `v:${slotId}:${date}`

/**
 * Sessões "virtuais": ocorrências dos horários fixos entre `from` e `to` (inclusive)
 * que ainda não foram salvas como sessão. Aparecem na agenda até a Lu abrir e salvar.
 */
export function virtualSessions(patients: Patient[], sessions: Session[], from: string, to: string): Session[] {
  const out: Session[] = []
  const saved = new Set<string>()
  const savedAt = new Set<string>()
  for (const s of sessions) {
    if (s.slotId && s.slotDate) saved.add(`${s.slotId}|${s.slotDate}`)
    savedAt.add(`${s.patientId}|${s.date}|${s.time}`)
  }
  for (const p of patients) {
    if (!p.active || !p.slots.length) continue
    for (let d = startOfWeek(parseISO(from)); iso(d) <= to; d = addDays(d, 7)) {
      for (const sl of p.slots) {
        const date = iso(addDays(d, sl.weekday))
        if (date < from || date > to) continue
        if (!slotOccursOn(p, sl, date)) continue
        if (saved.has(`${sl.id}|${date}`) || savedAt.has(`${p.id}|${date}|${sl.time}`)) continue
        out.push({
          id: virtualId(sl.id, date),
          virtual: true,
          patientId: p.id,
          date,
          time: sl.time,
          dur: p.dur || 50,
          mode: sl.mode || p.mode,
          status: 'agendada',
          absence: null,
          price: p.billing === 'pacote' ? null : p.price,
          paid: false,
          paidAt: null,
          notes: '',
          fromSlot: true,
          slotId: sl.id,
          slotDate: date,
          replacesId: null,
          replacedById: null,
        })
      }
    }
  }
  return out
}

/** Distribui sessões sobrepostas em colunas lado a lado. */
export function layoutLanes(list: Session[]) {
  const items = list
    .map((s) => ({ id: s.id, a: toMin(s.time), b: toMin(s.time) + (s.dur || 50), lane: 0 }))
    .sort((x, y) => x.a - y.a)
  const res = new Map<string, { i: number; n: number }>()
  let cluster: typeof items = []
  let lanes: number[] = []
  let end = -1
  const flush = () => {
    const n = lanes.length
    cluster.forEach((c) => res.set(c.id, { i: c.lane, n }))
    cluster = []
    lanes = []
  }
  for (const it of items) {
    if (cluster.length && it.a >= end) flush()
    let li = lanes.findIndex((e) => e <= it.a)
    if (li < 0) { li = lanes.length; lanes.push(it.b) } else lanes[li] = it.b
    it.lane = li
    cluster.push(it)
    end = Math.max(end, it.b)
  }
  flush()
  return res
}
