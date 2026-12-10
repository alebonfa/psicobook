'use client'

import { useMemo, useState } from 'react'
import { useStore } from '@/lib/store'
import { brl, cap, currentYM, MONTHS, plural, sum } from '@/lib/domain/dates'
import { monthSummary, monthSummaryText, pendingFor, pendingText, type PendingItem } from '@/lib/domain/finance'
import { BILL_LABEL, type Patient } from '@/lib/domain/types'
import { Seg } from './ui'

export default function FinanceView() {
  const [view, setView] = useState<'pend' | 'mes'>('pend')
  return (
    <>
      <Seg name="finv" className="finseg" value={view} onChange={setView} options={[['pend', 'Pendências'], ['mes', 'Mês a mês']]} />
      {view === 'pend' ? <Pending /> : <Monthly />}
    </>
  )
}

function Pending() {
  const { data, patients } = useStore()
  const rows = useMemo(
    () => patients.map((p) => ({ p, items: pendingFor(data, p) })).filter((x) => x.items.length).sort((a, b) => a.items[0].date.localeCompare(b.items[0].date)),
    [data, patients],
  )
  const total = sum(rows, (x) => sum(x.items, (i) => i.amount))
  return (
    <>
      <div className="kpis kp2">
        <div className="kpi warn"><div className="l">Total em aberto</div><div className="v">{brl(total)}</div></div>
        <div className="kpi"><div className="l">Pacientes com pendência</div><div className="v">{rows.length}</div></div>
      </div>
      {!rows.length ? (
        <div className="empty"><h3>Nada em aberto</h3>Todas as sessões realizadas e faltas cobradas estão pagas.</div>
      ) : (
        <>
          <div className="fgrid">{rows.map(({ p, items }) => <PendingCard key={p.id} p={p} items={items} />)}</div>
          <p className="muted sm" style={{ marginTop: 12 }}>Desmarque o que o paciente não vai pagar agora. Um pagamento registrado por engano pode ser desfeito na visão “Mês a mês”.</p>
        </>
      )}
    </>
  )
}

function PendingCard({ p, items }: { p: Patient; items: PendingItem[] }) {
  const { receive, copy, toast } = useStore()
  const [off, setOff] = useState<Set<string>>(new Set())
  const sel = items.filter((i) => !off.has(i.key))
  const t = sum(sel, (i) => i.amount)
  const toggle = (k: string) => setOff((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n })
  return (
    <div className="fcard pend">
      <div className="fhead">
        <div><div className="nm">{p.name}</div><div className="muted sm">{BILL_LABEL[p.billing]} · {p.payMethod}</div></div>
        <div className="amt">{brl(sum(items, (i) => i.amount))}<span className="badge warn">{plural(items.length, 'item', 'itens')}</span></div>
      </div>
      <div className="plines">
        {items.map((i) => (
          <label key={i.key} className="pline">
            <input type="checkbox" checked={!off.has(i.key)} onChange={() => toggle(i.key)} />
            <span className="grow">{i.label}</span><b>{brl(i.amount)}</b>
          </label>
        ))}
      </div>
      <div className="factions">
        <button className="btn sm pri" disabled={!t} onClick={() => receive(p, sel)}>{t ? `Receber ${brl(t)}` : 'Receber'}</button>
        <button className="btn sm" onClick={() => (sel.length ? copy(pendingText(p, sel)) : toast('Marque ao menos um item'))}>Copiar cobrança</button>
      </div>
    </div>
  )
}

function Monthly() {
  const { data, patients, toggleMonthPaid, copy } = useStore()
  const [month, setMonth] = useState(currentYM)
  const [y, m] = month.split('-').map(Number)
  const shift = (n: number) => { const d = new Date(y, m - 1 + n, 1); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`) }

  const rows = useMemo(
    () => patients.map((p) => ({ p, r: monthSummary(data, p, month) })).filter((x) => x.r.ss.length || (x.p.billing === 'pacote' && x.p.active))
      .sort((a, b) => Number(b.r.pending > 0) - Number(a.r.pending > 0) || a.p.name.localeCompare(b.p.name, 'pt')),
    [data, patients, month],
  )
  const T = { billed: sum(rows, (x) => x.r.billed), paid: sum(rows, (x) => x.r.paid), pending: sum(rows, (x) => x.r.pending), forecast: sum(rows, (x) => x.r.forecast) }
  const realAll = rows.flatMap((x) => x.r.real)
  const pres = realAll.filter((s) => s.mode !== 'online').length
  const fx = rows.flatMap((x) => x.r.falt)

  return (
    <>
      <div className="bar">
        <div className="weeknav">
          <button className="btn icon" onClick={() => shift(-1)} aria-label="Mês anterior">‹</button>
          <button className="btn icon" onClick={() => shift(1)} aria-label="Próximo mês">›</button>
        </div>
        <h2>{cap(MONTHS[m - 1])} {y}</h2>
      </div>
      <div className="kpis">
        <div className="kpi"><div className="l">A cobrar no mês</div><div className="v">{brl(T.billed)}</div></div>
        <div className="kpi ok"><div className="l">Recebido</div><div className="v">{brl(T.paid)}</div></div>
        <div className="kpi warn"><div className="l">Em aberto</div><div className="v">{brl(T.pending)}</div></div>
        <div className="kpi"><div className="l">Previsto (com agendadas)</div><div className="v">{brl(T.forecast)}</div></div>
      </div>
      <div className="chips">
        <span className="chip"><b>{realAll.length}</b> realizadas</span>
        <span className="chip pres">● {pres} consultório</span>
        <span className="chip onl">● {realAll.length - pres} online</span>
        {fx.length > 0 && <span className="chip warn">{plural(fx.length, 'falta', 'faltas')}: {fx.filter((s) => s.absence === 'cobrada').length} cobradas · {fx.filter((s) => s.absence === 'bonificada').length} bonificadas · {fx.filter((s) => s.absence === 'repor' || s.absence === 'reposta').length} repostas/a repor</span>}
      </div>
      {!rows.length ? <div className="empty">Nenhuma sessão neste mês.</div> : (
        <div className="fgrid">
          {rows.map(({ p, r }) => {
            const [cls, label] = r.billed <= 0 ? ['', 'Sem cobrança'] : r.paid >= r.billed ? ['ok', 'Pago'] : r.paid > 0 ? ['amber', 'Parcial'] : ['warn', 'Em aberto']
            const parts = [plural(r.real.length, 'realizada', 'realizadas')]
            if (r.cobr.length) parts.push(plural(r.cobr.length, 'falta cobrada', 'faltas cobradas'))
            if (r.bon.length) parts.push(plural(r.bon.length, 'bonificada', 'bonificadas'))
            if (r.repor.length) parts.push(`${r.repor.length} a repor`)
            if (r.reposta.length) parts.push(plural(r.reposta.length, 'reposta', 'repostas'))
            if (r.ag.length) parts.push(plural(r.ag.length, 'agendada', 'agendadas'))
            const allPaid = r.billed > 0 && r.paid >= r.billed
            const n = p.packageSessions || 0
            return (
              <div key={p.id} className="fcard">
                <div className="fhead">
                  <div><div className="nm">{p.name}</div>
                    <div className="muted sm">{BILL_LABEL[p.billing]} · {p.payMethod}{p.dueDay && p.billing !== 'sessao' ? ` · vence dia ${p.dueDay}` : ''}</div></div>
                  <div className="amt">{brl(r.billed)}<span className={`badge ${cls}`}>{label}</span></div>
                </div>
                <div className="fstats">{parts.join(' · ')}{p.billing === 'sessao' && r.paid > 0 && !allPaid ? ` · recebido ${brl(r.paid)}` : ''}</div>
                {p.billing === 'pacote' && <>
                  <div className={`meter ${n && r.used > n ? 'over' : ''}`}><span style={{ width: `${n ? Math.min(100, (r.used / n) * 100) : 0}%` }} /></div>
                  <div className="sm muted" style={{ marginTop: 4 }}>{r.used} de {n || '?'} sessões do pacote{n && r.used > n ? ` · ${r.used - n} além do pacote` : ''}</div>
                </>}
                <div className="factions">
                  {r.billed > 0 && <button className={`btn sm ${allPaid ? '' : 'pri'}`} onClick={() => toggleMonthPaid(p, month)}>{allPaid ? 'Desfazer pagamento' : 'Marcar como pago'}</button>}
                  <button className="btn sm" onClick={() => copy(monthSummaryText(data, p, month))}>Copiar resumo</button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
