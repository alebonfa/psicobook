import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import type { Dataset, MonthPayment, Patient, Session, Slot } from '@/lib/domain/types'
import type { Repo } from './repo'

type Row = Record<string, any>
const n = (v: unknown) => (v === null || v === undefined ? null : Number(v))
const hhmm = (t: string) => (t || '09:00').slice(0, 5)

// ---------------------------------------------------------------- mapeamento banco <-> app
const slotFromRow = (r: Row): Slot => ({
  id: r.id, weekday: r.weekday, time: hhmm(r.start_time), mode: r.mode, every: r.every_weeks === 2 ? 2 : 1,
  startDate: r.start_date, endDate: r.end_date,
})
const slotToRow = (s: Slot, patientId: string) => ({
  id: s.id, patient_id: patientId, weekday: s.weekday, start_time: s.time, mode: s.mode, every_weeks: s.every,
  start_date: s.startDate, end_date: s.endDate,
})
const patientFromRow = (r: Row, slots: Slot[]): Patient => ({
  id: r.id, name: r.name, phone: r.phone, mode: r.mode, dur: r.duration_min, billing: r.billing, price: n(r.price),
  packagePrice: n(r.package_price), packageSessions: n(r.package_sessions), payMethod: r.pay_method, dueDay: n(r.due_day),
  notes: r.notes, active: r.active, createdAt: r.created_at, slots,
})
const patientToRow = (p: Patient) => ({
  id: p.id, name: p.name, phone: p.phone, mode: p.mode, duration_min: p.dur, billing: p.billing, price: p.price,
  package_price: p.packagePrice, package_sessions: p.packageSessions, pay_method: p.payMethod, due_day: p.dueDay,
  notes: p.notes, active: p.active, created_at: p.createdAt,
})
const sessionFromRow = (r: Row): Session => ({
  id: r.id, patientId: r.patient_id, date: r.date, time: hhmm(r.start_time), dur: r.duration_min, mode: r.mode,
  status: r.status, absence: r.absence, price: n(r.price), paid: r.paid, paidAt: r.paid_at, notes: r.notes,
  fromSlot: r.from_slot, slotId: r.slot_id, slotDate: r.slot_date, replacesId: r.replaces_id, replacedById: r.replaced_by_id,
})
const sessionToRow = (s: Session) => ({
  id: s.id, patient_id: s.patientId, date: s.date, start_time: s.time, duration_min: s.dur, mode: s.mode, status: s.status,
  absence: s.status === 'falta' ? s.absence : null, price: s.price, paid: s.paid, paid_at: s.paidAt, notes: s.notes,
  from_slot: s.fromSlot, slot_id: s.slotId, slot_date: s.slotDate, replaces_id: s.replacesId, replaced_by_id: s.replacedById,
})
const mpFromRow = (r: Row): MonthPayment => ({
  patientId: r.patient_id, month: String(r.month).slice(0, 7), paid: r.paid, amount: Number(r.amount) || 0, paidAt: r.paid_at,
})
const mpToRow = (m: MonthPayment) => ({ patient_id: m.patientId, month: `${m.month}-01`, paid: m.paid, amount: m.amount, paid_at: m.paidAt })

// ---------------------------------------------------------------- helpers
function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}
/** O PostgREST devolve no máximo 1000 linhas por vez: busca em páginas. */
async function fetchAll(db: SupabaseClient, table: string, order: string): Promise<Row[]> {
  const out: Row[] = []
  for (let from = 0; ; from += 1000) {
    const page = check(await db.from(table).select('*').order(order).range(from, from + 999)) as Row[]
    out.push(...page)
    if (page.length < 1000) return out
  }
}

export function supabaseRepo(db: SupabaseClient = createClient()): Repo {
  return {
    async load(): Promise<Dataset> {
      const [pRows, slRows, sRows, mRows] = await Promise.all([
        fetchAll(db, 'patients', 'id'), fetchAll(db, 'patient_slots', 'id'),
        fetchAll(db, 'sessions', 'id'), fetchAll(db, 'month_payments', 'month'),
      ])
      const slots = new Map<string, Slot[]>()
      slRows.forEach((r) => { const l = slots.get(r.patient_id) ?? []; l.push(slotFromRow(r)); slots.set(r.patient_id, l) })
      return {
        patients: pRows.map((r) => patientFromRow(r, slots.get(r.id) ?? [])),
        sessions: sRows.map(sessionFromRow),
        monthPayments: mRows.map(mpFromRow),
      }
    },

    async savePatient(p) {
      check(await db.from('patients').upsert(patientToRow(p)))
      const ids = p.slots.map((s) => s.id)
      const del = db.from('patient_slots').delete().eq('patient_id', p.id)
      check(await (ids.length ? del.not('id', 'in', `(${ids.join(',')})`) : del))
      if (p.slots.length) check(await db.from('patient_slots').upsert(p.slots.map((s) => slotToRow(s, p.id))))
    },

    async deletePatient(id) {
      check(await db.from('patients').delete().eq('id', id))
    },

    async saveSessions(ss) {
      // em ordem: uma reposição nova precisa existir antes de a falta apontar para ela
      for (const s of ss) check(await db.from('sessions').upsert(sessionToRow(s)))
    },

    async deleteSession(id) {
      check(await db.from('sessions').delete().eq('id', id))
    },

    async saveMonthPayment(mp) {
      check(await db.from('month_payments').upsert(mpToRow(mp)))
    },

    async importAll(d) {
      if (d.patients.length) check(await db.from('patients').insert(d.patients.map(patientToRow)))
      const slots = d.patients.flatMap((p) => p.slots.map((s) => slotToRow(s, p.id)))
      if (slots.length) check(await db.from('patient_slots').insert(slots))
      if (d.sessions.length) {
        // primeiro sem as ligações entre sessões, depois com elas
        check(await db.from('sessions').insert(d.sessions.map((s) => ({ ...sessionToRow(s), replaces_id: null, replaced_by_id: null }))))
        const linked = d.sessions.filter((s) => s.replacesId || s.replacedById)
        if (linked.length) check(await db.from('sessions').upsert(linked.map(sessionToRow)))
      }
      if (d.monthPayments.length) check(await db.from('month_payments').upsert(d.monthPayments.map(mpToRow)))
    },
  }
}
