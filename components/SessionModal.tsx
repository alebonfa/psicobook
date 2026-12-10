'use client'

import { useState } from 'react'
import { useStore } from '@/lib/store'
import { fmtD, iso } from '@/lib/domain/dates'
import { isExtra } from '@/lib/domain/schedule'
import type { Absence, Mode, Session, Status } from '@/lib/domain/types'
import { ConfirmButton, durationOptions, Modal, Seg } from './ui'

export default function SessionModal({ id, preset = {} }: { id: string | null; preset?: Partial<Session> }) {
  const { patients, getP, getS, saveSession, removeSession, openModal, closeModal, toast } = useStore()
  const ex = getS(id)

  const [base] = useState<Session>(() => {
    if (ex) return ex
    const s: Session = {
      id: crypto.randomUUID(), patientId: '', date: iso(new Date()), time: '09:00', dur: 50, mode: 'presencial',
      status: 'agendada', absence: null, price: null, paid: false, paidAt: null, notes: '', fromSlot: false,
      slotId: null, slotDate: null, replacesId: null, replacedById: null,
      ...preset,
    }
    s.id = crypto.randomUUID()
    delete s.virtual
    const p = getP(s.patientId)
    if (p && !preset.virtual) {
      s.mode = preset.mode ?? p.mode
      s.dur = preset.dur ?? p.dur
      if (s.price == null && !s.replacesId && p.billing !== 'pacote') s.price = p.price
    }
    return s
  })

  const [patientId, setPatientId] = useState(base.patientId)
  const [date, setDate] = useState(base.date)
  const [time, setTime] = useState(base.time)
  const [dur, setDur] = useState(base.dur)
  const [mode, setMode] = useState<Mode>(base.mode)
  const [status, setStatus] = useState<Status>(base.status)
  const [abs, setAbs] = useState<Absence | null>(base.absence === 'reposta' ? 'repor' : base.absence)
  const [price, setPrice] = useState(base.price == null ? '' : String(base.price))
  const [paid, setPaid] = useState(base.paid)
  const [notes, setNotes] = useState(base.notes)
  const [err, setErr] = useState('')

  const options = patients.filter((p) => p.active || p.id === base.patientId)
  if (!options.length) {
    return (
      <Modal onClose={closeModal} label="Nenhum paciente">
        <h3>Nenhum paciente ainda</h3>
        <p className="muted">Cadastre um paciente antes de marcar sessões.</p>
        <div className="actions"><div className="grow" />
          <button className="btn ghost" onClick={closeModal}>Fechar</button>
          <button className="btn pri" onClick={() => openModal({ kind: 'patient', id: null })}>Cadastrar paciente</button>
        </div>
      </Modal>
    )
  }

  const p = getP(patientId)
  const orig = getS(base.replacesId)
  const isRep = base.absence === 'reposta' && status === 'falta'
  const pkgExtra = !!p && p.billing === 'pacote' && isExtra(base)
  const chargeable = !base.replacesId && !!p && (p.billing !== 'pacote' || pkgExtra) &&
    (status === 'realizada' || status === 'agendada' || (status === 'falta' && abs === 'cobrada'))

  const onPatient = (pid: string) => {
    setPatientId(pid)
    const np = getP(pid)
    if (np && !ex) {
      setMode(np.mode)
      setDur(np.dur)
      if (!base.replacesId) setPrice(np.billing === 'pacote' || np.price == null ? '' : String(np.price))
    }
  }

  const build = (): Session | null => {
    const absence: Absence | null = status === 'falta' ? (isRep ? 'reposta' : abs) : null
    const e = !patientId ? 'Escolha o paciente.' : !date || !time ? 'Informe data e horário.' : status === 'falta' && !absence ? 'Escolha o que fazer com a falta: cobrar, bonificar ou repor.' : ''
    if (e) { setErr(e); return null }
    return {
      ...base, patientId, date, time, dur, mode, status, absence,
      price: base.replacesId ? null : price === '' ? null : Number(price),
      paid, paidAt: paid ? base.paidAt ?? new Date().toISOString() : null, notes: notes.trim(),
    }
  }
  const save = () => {
    const s = build()
    if (!s) return null
    saveSession(s, !ex)
    closeModal()
    toast('Sessão salva')
    return s
  }
  const saveAndReplace = () => {
    const s = save()
    if (s) openModal({ kind: 'session', id: null, preset: { patientId: s.patientId, replacesId: s.id, mode: s.mode, dur: s.dur, time: s.time, date: iso(new Date()) } })
  }
  const replacement = getS(base.replacedById)
  const title = ex ? 'Sessão' : base.fromSlot ? 'Sessão (horário fixo)' : 'Nova sessão'

  return (
    <Modal onClose={closeModal} label={title}>
      <h3>{title}</h3>
      {base.replacesId && <div className="note">Reposição{orig ? ` da falta de ${fmtD(orig.date)}` : ''} — não entra na cobrança.</div>}
      <label><span className="l">Paciente</span>
        <select value={patientId} onChange={(e) => onPatient(e.target.value)}>
          <option value="">Selecione…</option>
          {options.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </label>
      <div className="row3">
        <label><span className="l">Data</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label><span className="l">Horário</span><input type="time" value={time} step={300} onChange={(e) => setTime(e.target.value)} /></label>
        <label><span className="l">Duração</span>
          <select value={dur} onChange={(e) => setDur(Number(e.target.value))}>
            {durationOptions(dur).map((d) => <option key={d} value={d}>{d} min</option>)}
          </select>
        </label>
      </div>
      <Seg name="mode" label="Modalidade" value={mode} onChange={setMode} options={[['presencial', 'Consultório'], ['online', 'Online']]} />
      <Seg name="status" label="Status" className="status" value={status} onChange={setStatus}
        options={[['agendada', 'Agendada'], ['realizada', 'Realizada'], ['falta', 'Falta'], ['cancelada', 'Cancelada']]} />
      {status === 'falta' && (
        <div className="abox">
          {!isRep && <Seg name="abs" label="O que fazer com esta falta?" value={abs} onChange={setAbs}
            options={[['cobrada', 'Cobrar'], ['bonificada', 'Bonificar'], ['repor', 'Repor']]} />}
          {isRep ? (
            <p className="sm" style={{ margin: '0 0 10px' }}>
              Falta já reposta{replacement && <> em <b>{fmtD(replacement.date)} às {replacement.time}</b>{' '}
                <button type="button" className="btn sm" onClick={() => openModal({ kind: 'session', id: replacement.id })}>Ver reposição</button></>}
            </p>
          ) : abs === 'repor' ? (
            ex ? <p style={{ margin: '0 0 10px' }}><button type="button" className="btn sm" onClick={saveAndReplace}>Salvar e agendar a reposição</button></p>
              : <p className="muted sm" style={{ margin: '0 0 10px' }}>Depois de salvar, a falta aparece em “reposições pendentes”.</p>
          ) : abs === 'bonificada' ? <p className="muted sm" style={{ margin: '0 0 10px' }}>Não será cobrada nem reposta.</p> : null}
        </div>
      )}
      {chargeable && (
        <div className="row2">
          <label><span className="l">{pkgExtra ? 'Cobrar à parte do pacote (R$, opcional)' : 'Valor da sessão (R$)'}</span>
            <input type="number" inputMode="decimal" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          {p?.billing === 'sessao' && <label className="check"><input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> Pago</label>}
        </div>
      )}
      <label><span className="l">Observação (opcional)</span><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <div className="err">{err}</div>
      <div className="actions">
        {ex && <ConfirmButton confirmText="Confirmar exclusão" onConfirm={() => { removeSession(ex); closeModal() }}>Excluir</ConfirmButton>}
        <div className="grow" />
        <button className="btn ghost" onClick={closeModal}>Cancelar</button>
        <button className="btn pri" onClick={save}>Salvar</button>
      </div>
    </Modal>
  )
}
