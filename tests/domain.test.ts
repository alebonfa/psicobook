import { describe, expect, it } from 'vitest'
import { monthSummary, pendingFor, pendingText } from '@/lib/domain/finance'
import { importPrototype } from '@/lib/domain/importPrototype'
import { isExtra, virtualSessions } from '@/lib/domain/schedule'
import type { Dataset, Patient, Session, Slot } from '@/lib/domain/types'

let n = 0
const id = () => `id${++n}`

function patient(over: Partial<Patient> = {}, slots: Partial<Slot>[] = []): Patient {
  return {
    id: id(), name: 'Ana Souza', phone: '', mode: 'presencial', dur: 50, billing: 'sessao', price: 250,
    packagePrice: null, packageSessions: null, payMethod: 'Pix', dueDay: null, notes: '', active: true,
    createdAt: '2026-10-01T12:00:00.000Z',
    slots: slots.map((s) => ({ id: id(), weekday: 0, time: '09:00', mode: 'presencial', every: 1, startDate: null, endDate: null, ...s })),
    ...over,
  }
}
function session(p: Patient, over: Partial<Session>): Session {
  return {
    id: id(), patientId: p.id, date: '2026-11-02', time: '09:00', dur: 50, mode: 'presencial', status: 'realizada',
    absence: null, price: null, paid: false, paidAt: null, notes: '', fromSlot: false, slotId: null, slotDate: null,
    replacesId: null, replacedById: null, ...over,
  }
}
const data = (patients: Patient[], sessions: Session[] = [], monthPayments: Dataset['monthPayments'] = []): Dataset => ({ patients, sessions, monthPayments })
const dates = (vs: Session[]) => vs.map((v) => v.date)

describe('horários fixos', () => {
  it('semanal aparece toda semana a partir da data inicial', () => {
    const p = patient({}, [{ weekday: 0, startDate: '2026-11-02' }])
    expect(dates(virtualSessions([p], [], '2026-10-26', '2026-11-22'))).toEqual(['2026-11-02', '2026-11-09', '2026-11-16'])
  })

  it('respeita a data final (troca de dia)', () => {
    const p = patient({}, [
      { weekday: 0, startDate: '2026-11-01', endDate: '2026-11-10' },
      { weekday: 2, startDate: '2026-11-11' },
    ])
    expect(dates(virtualSessions([p], [], '2026-11-09', '2026-11-22'))).toEqual(['2026-11-09', '2026-11-11', '2026-11-18'])
  })

  it('quinzenal: semana sim, semana não, ancorado na data inicial', () => {
    const p = patient({}, [{ weekday: 1, every: 2, startDate: '2026-11-03' }])
    expect(dates(virtualSessions([p], [], '2026-10-26', '2026-11-29'))).toEqual(['2026-11-03', '2026-11-17'])
  })

  it('não duplica quando a sessão já foi salva (mesmo se mudou de horário)', () => {
    const p = patient({}, [{ weekday: 0, startDate: '2026-11-02' }])
    const moved = session(p, { date: '2026-11-02', time: '10:30', fromSlot: true, slotId: p.slots[0].id, slotDate: '2026-11-02', status: 'agendada' })
    expect(dates(virtualSessions([p], [moved], '2026-11-02', '2026-11-08'))).toEqual([])
  })

  it('paciente inativo não gera horários', () => {
    const p = patient({ active: false }, [{ weekday: 0 }])
    expect(virtualSessions([p], [], '2026-11-02', '2026-11-30')).toEqual([])
  })

  it('sessão extra = fora do horário fixo e não é reposição', () => {
    expect(isExtra({ fromSlot: false, replacesId: null })).toBe(true)
    expect(isExtra({ fromSlot: true, replacesId: null })).toBe(false)
    expect(isExtra({ fromSlot: false, replacesId: 'x' })).toBe(false)
  })
})

describe('financeiro', () => {
  it('por sessão: cobra realizadas e faltas cobradas; reposição e bonificada não', () => {
    const p = patient()
    const falta = session(p, { date: '2026-11-03', status: 'falta', absence: 'repor' })
    const ss = [
      session(p, { date: '2026-11-02' }),
      session(p, { date: '2026-11-04', status: 'falta', absence: 'cobrada' }),
      session(p, { date: '2026-11-05', status: 'falta', absence: 'bonificada' }),
      falta,
      session(p, { date: '2026-11-06', replacesId: falta.id }),
    ]
    const r = monthSummary(data([p], ss), p, '2026-11')
    expect(r.billed).toBe(500)
    expect(r.pending).toBe(500)
  })

  it('pacote com sessão extra cobrada à parte', () => {
    const p = patient({ billing: 'pacote', price: null, packagePrice: 800, packageSessions: 4 })
    const ss = [session(p, { date: '2026-11-05', price: 200 }), session(p, { date: '2026-11-02', fromSlot: true })]
    const r = monthSummary(data([p], ss), p, '2026-11')
    expect(r.billed).toBe(1000)
    expect(r.used).toBe(1) // a extra paga à parte não consome o pacote
  })

  it('pendências juntam meses diferentes e somem quando pagas', () => {
    const p = patient()
    const a = session(p, { date: '2026-10-27' })
    const b = session(p, { date: '2026-11-03' })
    const future = session(p, { date: '2026-12-20' })
    let items = pendingFor(data([p], [a, b, future]), p, '2026-11-10')
    expect(items.map((i) => i.amount)).toEqual([250, 250])
    expect(pendingText(p, items)).toContain('Total: R$')
    items = pendingFor(data([p], [{ ...a, paid: true }, b]), p, '2026-11-10')
    expect(items).toHaveLength(1)
  })

  it('pacote: cada mês desde o cadastro até o atual, até ser pago', () => {
    const p = patient({ billing: 'pacote', price: null, packagePrice: 900, packageSessions: 4, createdAt: '2026-10-05T12:00:00Z' })
    const items = pendingFor(data([p], [], [{ patientId: p.id, month: '2026-10', paid: true, amount: 900, paidAt: null }]), p, '2026-12-10')
    expect(items.map((i) => (i.kind === 'month' ? i.ym : ''))).toEqual(['2026-11', '2026-12'])
  })

  it('fechamento mensal: soma do mês', () => {
    const p = patient({ billing: 'mensal', price: 200 })
    const items = pendingFor(data([p], [session(p, { date: '2026-10-14' }), session(p, { date: '2026-10-21' })]), p, '2026-11-01')
    expect(items).toHaveLength(1)
    expect(items[0].amount).toBe(400)
  })
})

describe('importação do protótipo', () => {
  it('converte pacientes, horários, sessões e pagamentos', () => {
    let k = 0
    const out = importPrototype([
      { kind: 'patient', id: 'p_1', name: 'Bruno', billing: 'pacote', packagePrice: 900, slots: [{ wd: 1, time: '10:00', mode: 'online', every: 2, from: '2026-11-03' }], createdAt: Date.parse('2026-10-01') },
      { kind: 'session', id: 's_1', patientId: 'p_1', date: '2026-11-03', time: '10:00', status: 'realizada', fromSlot: true, slotKey: '1|10:00', slotDate: '2026-11-03' },
      { kind: 'session', id: 's_2', patientId: 'p_x', date: '2026-11-03', time: '10:00' },
      { kind: 'monthpay', patientId: 'p_1', month: '2026-11', paid: true, amount: 900 },
      'lixo',
    ], () => `u${++k}`)
    expect(out.patients).toHaveLength(1)
    expect(out.patients[0].slots[0]).toMatchObject({ weekday: 1, every: 2, mode: 'online' })
    expect(out.sessions).toHaveLength(1)
    expect(out.sessions[0].slotId).toBe(out.patients[0].slots[0].id)
    expect(out.monthPayments[0]).toMatchObject({ month: '2026-11', paid: true })
  })
})
