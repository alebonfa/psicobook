import type { Absence, Billing, Dataset, Mode, Patient, Session, Slot, Status } from './types'

/**
 * Converte o texto do botão "Backup" do protótipo (artefato do Claude) para o formato do app.
 * Gera ids novos (UUID) e liga as sessões aos horários fixos correspondentes.
 */
export function importPrototype(raw: unknown, newId: () => string = () => crypto.randomUUID()): Dataset {
  if (!Array.isArray(raw)) throw new Error('O backup precisa ser uma lista.')
  const items = raw.filter((x): x is Record<string, any> => !!x && typeof x === 'object')
  const pid = new Map<string, string>()
  const sid = new Map<string, string>()
  const slotByKey = new Map<string, string>() // `${oldPatientId}|${wd}|${time}` -> slot id

  const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d)
  const num = (v: unknown) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
  const mode = (v: unknown): Mode => (v === 'online' ? 'online' : 'presencial')
  const tsISO = (v: unknown) => (typeof v === 'number' ? new Date(v).toISOString() : typeof v === 'string' ? v : null)

  const patients: Patient[] = items.filter((i) => i.kind === 'patient' && i.id && i.name).map((o) => {
    const id = newId()
    pid.set(o.id, id)
    const slots: Slot[] = (Array.isArray(o.slots) ? o.slots : []).map((s: any) => {
      const sl: Slot = {
        id: newId(), weekday: Math.min(6, Math.max(0, Number(s.wd) || 0)), time: str(s.time, '09:00').slice(0, 5),
        mode: mode(s.mode), every: Number(s.every) === 2 ? 2 : 1, startDate: s.from || null, endDate: s.to || null,
      }
      slotByKey.set(`${o.id}|${sl.weekday}|${sl.time}`, sl.id)
      return sl
    })
    return {
      id, name: str(o.name).trim(), phone: str(o.phone), mode: mode(o.mode), dur: Number(o.dur) || 50,
      billing: (['sessao', 'pacote', 'mensal'].includes(o.billing) ? o.billing : 'sessao') as Billing,
      price: num(o.price), packagePrice: num(o.packagePrice), packageSessions: num(o.packageSessions),
      payMethod: str(o.payMethod, 'Pix'), dueDay: num(o.dueDay), notes: str(o.notes), active: o.active !== false,
      createdAt: tsISO(o.createdAt) || new Date().toISOString(), slots,
    }
  })

  const rawSessions = items.filter((i) => i.kind === 'session' && i.id && pid.has(i.patientId) && /^\d{4}-\d{2}-\d{2}$/.test(i.date))
  rawSessions.forEach((o) => sid.set(o.id, newId()))
  const sessions: Session[] = rawSessions.map((o) => {
    const status = (['agendada', 'realizada', 'falta', 'cancelada'].includes(o.status) ? o.status : 'agendada') as Status
    const absence = status === 'falta' ? ((['cobrada', 'bonificada', 'repor', 'reposta'].includes(o.absence) ? o.absence : 'cobrada') as Absence) : null
    let slotId: string | null = null
    if (o.fromSlot && typeof o.slotKey === 'string') {
      const [wd, time] = o.slotKey.split('|')
      slotId = slotByKey.get(`${o.patientId}|${wd}|${time}`) ?? null
    }
    return {
      id: sid.get(o.id)!, patientId: pid.get(o.patientId)!, date: o.date, time: str(o.time, '09:00').slice(0, 5),
      dur: Number(o.dur) || 50, mode: mode(o.mode), status, absence, price: num(o.price), paid: !!o.paid,
      paidAt: tsISO(o.paidAt), notes: str(o.notes), fromSlot: !!o.fromSlot, slotId, slotDate: slotId ? o.slotDate || o.date : null,
      replacesId: o.replacesId ? sid.get(o.replacesId) ?? null : null,
      replacedById: o.replacedById ? sid.get(o.replacedById) ?? null : null,
    }
  })

  const monthPayments = items
    .filter((i) => i.kind === 'monthpay' && pid.has(i.patientId) && /^\d{4}-\d{2}$/.test(i.month))
    .map((o) => ({ patientId: pid.get(o.patientId)!, month: o.month as string, paid: !!o.paid, amount: Number(o.amount) || 0, paidAt: tsISO(o.paidAt) }))

  return { patients, sessions, monthPayments }
}
