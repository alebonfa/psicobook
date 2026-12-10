import { brl, currentYM, fmtD, monthsBetween, MONTHS, sum, todayISO, ym as toYM, ymLabel } from './dates'
import { byDate, isExtra, virtualSessions } from './schedule'
import type { Dataset, MonthPayment, Patient, Session } from './types'

const lastDay = (v: string) => {
  const [y, m] = v.split('-').map(Number)
  return `${v}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
}

export const sessionPrice = (p: Patient, s: Session) => Number(s.price ?? p.price ?? 0) || 0

export function findMonthPayment(data: Dataset, patientId: string, month: string): MonthPayment | undefined {
  return data.monthPayments.find((m) => m.patientId === patientId && m.month === month)
}

export interface MonthSummary {
  ss: Session[]
  real: Session[]
  falt: Session[]
  ag: Session[]
  cobr: Session[]
  bon: Session[]
  repor: Session[]
  reposta: Session[]
  charge: Session[]
  billed: number
  paid: number
  forecast: number
  pending: number
  mp?: MonthPayment
  used: number
}

/** Resumo de um paciente num mês (AAAA-MM). */
export function monthSummary(data: Dataset, p: Patient, month: string): MonthSummary {
  const ss = data.sessions.filter((s) => s.patientId === p.id && s.date.slice(0, 7) === month).sort(byDate)
  const by = (st: Session['status']) => ss.filter((s) => s.status === st)
  const real = by('realizada')
  const falt = by('falta')
  const ag = by('agendada').concat(virtualSessions([p], data.sessions, `${month}-01`, lastDay(month)))
  const cobr = falt.filter((s) => s.absence === 'cobrada')
  const bon = falt.filter((s) => s.absence === 'bonificada')
  const repor = falt.filter((s) => s.absence === 'repor')
  const reposta = falt.filter((s) => s.absence === 'reposta')
  const charge = [...real, ...cobr].filter((s) => !s.replacesId).sort(byDate)
  const pr = (s: Session) => sessionPrice(p, s)
  const mp = findMonthPayment(data, p.id, month)
  let billed: number, paid: number, forecast: number
  if (p.billing === 'pacote') {
    const extras = sum(charge.filter(isExtra), (s) => Number(s.price || 0))
    billed = Number(p.packagePrice || 0) + extras
    forecast = billed + sum(ag.filter(isExtra), (s) => Number(s.price || 0))
    paid = mp?.paid ? billed : 0
  } else {
    billed = sum(charge, pr)
    forecast = billed + sum(ag.filter((s) => !s.replacesId), pr)
    paid = p.billing === 'sessao' ? sum(charge.filter((s) => s.paid), pr) : mp?.paid ? billed : 0
  }
  const used = [...real, ...cobr].filter((s) => !(p.billing === 'pacote' && isExtra(s) && Number(s.price))).length
  return { ss, real, falt, ag, cobr, bon, repor, reposta, charge, billed, paid, forecast, pending: Math.max(0, billed - paid), mp, used }
}

export type PendingItem =
  | { key: string; kind: 'sess'; id: string; date: string; amount: number; label: string }
  | { key: string; kind: 'month'; ym: string; date: string; amount: number; label: string }

/** Tudo o que o paciente deve, de qualquer mês, até hoje. */
export function pendingFor(data: Dataset, p: Patient, today = todayISO()): PendingItem[] {
  const cur = today.slice(0, 7)
  const items: PendingItem[] = []
  const mine = data.sessions.filter((s) => s.patientId === p.id)
  if (p.billing === 'sessao') {
    mine
      .filter((s) => !s.replacesId && !s.paid && s.date <= today && (s.status === 'realizada' || (s.status === 'falta' && s.absence === 'cobrada')))
      .sort(byDate)
      .forEach((s) => {
        const amount = sessionPrice(p, s)
        if (amount > 0)
          items.push({
            key: 's:' + s.id, kind: 'sess', id: s.id, date: s.date, amount,
            label: `${fmtD(s.date)}/${s.date.slice(2, 4)} · ${s.status === 'falta' ? 'falta cobrada' : 'sessão'}${isExtra(s) ? ' extra' : ''}`,
          })
      })
  } else {
    let months = [...new Set(mine.map((s) => s.date.slice(0, 7)))]
    if (p.billing === 'pacote' && p.active) months = months.concat(monthsBetween(toYM(new Date(p.createdAt)), cur))
    ;[...new Set(months)].filter((m) => m <= cur).sort().forEach((m) => {
      const r = monthSummary(data, p, m)
      if (r.billed > 0 && !r.mp?.paid)
        items.push({
          key: 'm:' + m, kind: 'month', ym: m, date: m + '-01', amount: r.billed,
          label: `${ymLabel(m)} · ${p.billing === 'pacote' ? 'pacote' : 'fechamento'}${m === cur ? ' (mês atual)' : ''}`,
        })
    })
  }
  return items
}

const firstName = (p: Patient) => (p.name || '').split(' ')[0]

export function pendingText(p: Patient, items: PendingItem[]) {
  return [
    `Olá, ${firstName(p)}! Seguem os valores em aberto:`, '',
    ...items.map((i) => `${i.label} — ${brl(i.amount)}`), '',
    `Total: ${brl(sum(items, (i) => i.amount))}`,
    `Forma de pagamento: ${p.payMethod || ''}`,
  ].join('\n')
}

export function monthSummaryText(data: Dataset, p: Patient, month: string) {
  const [y, m] = month.split('-').map(Number)
  const r = monthSummary(data, p, month)
  const L = [`Olá, ${firstName(p)}! Segue o resumo de ${MONTHS[m - 1]}/${y}:`, '']
  if (r.real.length) L.push(`Sessões realizadas (${r.real.length}): ${r.real.map((s) => fmtD(s.date)).join(', ')}`)
  if (r.cobr.length) L.push(`Faltas cobradas (${r.cobr.length}): ${r.cobr.map((s) => fmtD(s.date)).join(', ')}`)
  if (r.bon.length) L.push(`Faltas não cobradas (${r.bon.length}): ${r.bon.map((s) => fmtD(s.date)).join(', ')}`)
  if (p.billing === 'pacote') {
    L.push(`Pacote mensal (${p.packageSessions || '?'} sessões): ${brl(p.packagePrice)}`)
    r.charge.filter((s) => isExtra(s) && Number(s.price)).forEach((s) => L.push(`Sessão extra ${fmtD(s.date)}: ${brl(s.price)}`))
  } else L.push(`Valor por sessão: ${brl(p.price)}`)
  L.push('', `Total: ${brl(r.billed)}`)
  if (r.paid > 0 && r.paid < r.billed) L.push(`Já pago: ${brl(r.paid)} · Em aberto: ${brl(r.pending)}`)
  if (r.paid >= r.billed && r.billed > 0) L.push('Pagamento recebido. Obrigada!')
  else L.push(`Forma de pagamento: ${p.payMethod || ''}${p.dueDay && p.billing !== 'sessao' ? ` · vencimento dia ${p.dueDay}` : ''}`)
  return L.join('\n')
}

export { currentYM }
