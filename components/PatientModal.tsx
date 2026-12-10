'use client'

import { useState } from 'react'
import { useStore } from '@/lib/store'
import { iso, WDL } from '@/lib/domain/dates'
import { PAY_METHODS, type Billing, type Mode, type Patient, type Slot } from '@/lib/domain/types'
import { ConfirmButton, durationOptions, Modal, Seg } from './ui'

const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v))
const str = (v: number | null) => (v == null ? '' : String(v))

export default function PatientModal({ id }: { id: string | null }) {
  const { data, getP, savePatient, deletePatient, openModal, closeModal, toast } = useStore()
  const ex = getP(id)
  const [name, setName] = useState(ex?.name ?? '')
  const [phone, setPhone] = useState(ex?.phone ?? '')
  const [dur, setDur] = useState(ex?.dur ?? 50)
  const [mode, setMode] = useState<Mode>(ex?.mode ?? 'presencial')
  const [billing, setBilling] = useState<Billing>(ex?.billing ?? 'sessao')
  const [price, setPrice] = useState(str(ex?.price ?? null))
  const [pkg, setPkg] = useState(str(ex?.packagePrice ?? null))
  const [pkgN, setPkgN] = useState(str(ex?.packageSessions ?? 4))
  const [pay, setPay] = useState(ex?.payMethod ?? 'Pix')
  const [due, setDue] = useState(str(ex?.dueDay ?? null))
  const [slots, setSlots] = useState<Slot[]>(ex?.slots ?? [])
  const [notes, setNotes] = useState(ex?.notes ?? '')
  const [active, setActive] = useState(ex?.active ?? true)
  const [err, setErr] = useState('')
  const today = iso(new Date())

  const setSlot = (i: number, patch: Partial<Slot>) => setSlots((l) => l.map((s, k) => (k === i ? { ...s, ...patch } : s)))
  const addSlot = () => setSlots((l) => {
    const last = l[l.length - 1]
    return [...l, { id: crypto.randomUUID(), weekday: last ? (last.weekday + 1) % 6 : 0, time: last?.time ?? '09:00', mode, every: 1, startDate: today, endDate: null }]
  })

  const save = () => {
    if (!name.trim()) return setErr('Informe o nome do paciente.')
    if (slots.some((s) => s.startDate && s.endDate && s.endDate < s.startDate)) return setErr('Num dos horários fixos, a data final está antes da inicial.')
    const p: Patient = {
      id: ex?.id ?? crypto.randomUUID(), createdAt: ex?.createdAt ?? new Date().toISOString(),
      name: name.trim(), phone: phone.trim(), dur, mode, billing,
      price: numOrNull(price), packagePrice: numOrNull(pkg), packageSessions: numOrNull(pkgN),
      payMethod: pay, dueDay: numOrNull(due), slots, notes: notes.trim(), active,
    }
    savePatient(p)
    closeModal()
    toast(ex ? 'Paciente atualizado' : 'Paciente cadastrado')
  }
  const remove = () => {
    if (!ex) return
    if (data.sessions.some((s) => s.patientId === ex.id)) return setErr('Este paciente tem sessões registradas. Desmarque “Paciente ativo” para arquivá-lo sem perder o histórico.')
    deletePatient(ex.id)
    closeModal()
    toast('Paciente excluído')
  }

  const hint = billing === 'sessao' ? 'Cada sessão realizada (ou falta cobrada) é paga individualmente.'
    : billing === 'pacote' ? 'Valor fixo por mês. O app mostra quantas sessões do pacote já foram usadas no mês.'
      : 'Soma as sessões realizadas e faltas cobradas do mês e cobra de uma vez.'
  const title = ex ? 'Editar paciente' : 'Novo paciente'

  return (
    <Modal onClose={closeModal} label={title}>
      <h3>{title}</h3>
      <label><span className="l">Nome</span><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" autoFocus={!ex} /></label>
      <div className="row2">
        <label><span className="l">Telefone / WhatsApp</span><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label><span className="l">Duração padrão</span>
          <select value={dur} onChange={(e) => setDur(Number(e.target.value))}>{durationOptions(dur).map((d) => <option key={d} value={d}>{d} min</option>)}</select>
        </label>
      </div>
      <Seg name="pmode" label="Modalidade principal" value={mode} onChange={setMode} options={[['presencial', 'Consultório'], ['online', 'Online']]} />
      <Seg name="billing" label="Forma de cobrança" value={billing} onChange={setBilling} options={[['sessao', 'Por sessão'], ['pacote', 'Pacote mensal'], ['mensal', 'Fecha no mês']]} />
      <div className="row2">
        {billing !== 'pacote' && <label><span className="l">Valor por sessão (R$)</span><input type="number" inputMode="decimal" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} /></label>}
        {billing === 'pacote' && <>
          <label><span className="l">Valor do pacote (R$/mês)</span><input type="number" inputMode="decimal" min={0} step="0.01" value={pkg} onChange={(e) => setPkg(e.target.value)} /></label>
          <label><span className="l">Sessões no pacote</span><input type="number" inputMode="numeric" min={1} value={pkgN} onChange={(e) => setPkgN(e.target.value)} /></label>
        </>}
        <label><span className="l">Forma de pagamento</span>
          <select value={pay} onChange={(e) => setPay(e.target.value)}>{[...new Set([...PAY_METHODS, pay])].map((x) => <option key={x}>{x}</option>)}</select>
        </label>
        {billing !== 'sessao' && <label><span className="l">Vencimento (dia do mês)</span><input type="number" inputMode="numeric" min={1} max={31} placeholder="ex.: 10" value={due} onChange={(e) => setDue(e.target.value)} /></label>}
      </div>
      <p className="muted sm" style={{ margin: '-4px 0 12px' }}>{hint}</p>

      <div className="field">
        <span className="lbl">Horários fixos</span>
        <p className="muted sm" style={{ margin: '0 0 6px' }}>No quinzenal, a primeira sessão é na semana da data “De”; depois, semana sim, semana não.</p>
        {slots.length ? slots.map((sl, i) => (
          <div key={sl.id} className={`slotbox ${sl.endDate && sl.endDate < today ? 'ended' : ''}`}>
            <div className="slot">
              <select aria-label="Dia da semana" value={sl.weekday} onChange={(e) => setSlot(i, { weekday: Number(e.target.value) })}>
                {WDL.map((w, j) => <option key={j} value={j}>{w}</option>)}
              </select>
              <input aria-label="Horário" type="time" step={300} value={sl.time} onChange={(e) => setSlot(i, { time: e.target.value || '09:00' })} />
              <select aria-label="Modalidade" className="sl-mode" value={sl.mode} onChange={(e) => setSlot(i, { mode: e.target.value as Mode })}>
                <option value="presencial">Consultório</option><option value="online">Online</option>
              </select>
              <select aria-label="Frequência" className="sl-freq" value={sl.every} onChange={(e) => setSlot(i, { every: Number(e.target.value) === 2 ? 2 : 1 })}>
                <option value={1}>Toda semana</option><option value={2}>Quinzenal</option>
              </select>
              <button type="button" className="btn icon ghost" aria-label="Remover horário" onClick={() => setSlots((l) => l.filter((_, k) => k !== i))}>×</button>
            </div>
            <div className="slotd">
              <label><span>De</span><input type="date" value={sl.startDate ?? ''} onChange={(e) => setSlot(i, { startDate: e.target.value || null })} /></label>
              <label><span>Até (opcional)</span><input type="date" value={sl.endDate ?? ''} onChange={(e) => setSlot(i, { endDate: e.target.value || null })} /></label>
            </div>
          </div>
        )) : <p className="muted sm" style={{ margin: '0 0 6px' }}>Nenhum horário fixo.</p>}
        <button type="button" className="btn sm" onClick={addSlot}>+ Horário</button>
      </div>

      <label><span className="l">Observação (opcional)</span><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <label className="check" style={{ padding: 0, marginBottom: 12 }}><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Paciente ativo</label>
      <div className="err">{err}</div>
      <div className="actions">
        {ex && <ConfirmButton confirmText="Confirmar exclusão" onConfirm={remove}>Excluir</ConfirmButton>}
        {ex && <button className="btn wide" onClick={() => openModal({ kind: 'session', id: null, preset: { patientId: ex.id } })}>+ Sessão extra</button>}
        <div className="grow" />
        <button className="btn ghost" onClick={closeModal}>Cancelar</button>
        <button className="btn pri" onClick={save}>Salvar</button>
      </div>
    </Modal>
  )
}
