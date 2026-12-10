'use client'

import { useState } from 'react'
import { useStore } from '@/lib/store'
import { brl, fmtD, iso, plural, WD } from '@/lib/domain/dates'
import { BILL_LABEL, MODE_LABEL, type Patient } from '@/lib/domain/types'

export function billText(p: Patient) {
  if (p.billing === 'pacote') return `${brl(p.packagePrice)}/mês · ${p.packageSessions || '?'} sessões`
  if (p.billing === 'mensal') return `${brl(p.price)}/sessão · fecha no fim do mês`
  return `${brl(p.price)}/sessão`
}

export function slotText(p: Patient) {
  const t = iso(new Date())
  return p.slots
    .filter((s) => !s.endDate || s.endDate >= t)
    .sort((a, b) => a.weekday - b.weekday || a.time.localeCompare(b.time))
    .map((s) => `${WD[s.weekday]} ${s.time}${s.mode === 'online' ? ' (online)' : ''}${s.every === 2 ? ' quinzenal' : ''}${s.startDate && s.startDate > t ? ` a partir de ${fmtD(s.startDate)}` : ''}${s.endDate ? ` até ${fmtD(s.endDate)}` : ''}`)
    .join(' · ')
}

export default function PatientsView() {
  const { patients, openModal } = useStore()
  const [q, setQ] = useState('')
  const term = q.trim().toLowerCase()
  const list = patients.filter((p) => !term || p.name.toLowerCase().includes(term))
  const act = list.filter((p) => p.active)
  const ina = list.filter((p) => !p.active)

  const card = (p: Patient) => (
    <div key={p.id} className={`pcard ${p.active ? '' : 'inactive'}`} role="button" tabIndex={0}
      onClick={() => openModal({ kind: 'patient', id: p.id })} onKeyDown={(e) => { if (e.key === 'Enter') openModal({ kind: 'patient', id: p.id }) }}>
      <div className="nm">{p.name}</div>
      <div className="meta"><span className={`badge ${p.mode === 'online' ? 'onl' : 'pres'}`}>{MODE_LABEL[p.mode]}</span><span className="badge">{BILL_LABEL[p.billing]}</span></div>
      <div className="ln">{billText(p)} · {p.payMethod}</div>
      <div className="ln">{slotText(p) || 'Sem horário fixo'}</div>
      {p.active && (
        <div className="factions">
          <button className="btn sm" onClick={(e) => { e.stopPropagation(); openModal({ kind: 'session', id: null, preset: { patientId: p.id } }) }}>+ Sessão extra</button>
        </div>
      )}
    </div>
  )

  return (
    <>
      <div className="bar">
        <h2>Pacientes</h2>
        <span className="muted sm">{plural(patients.filter((p) => p.active).length, 'ativo', 'ativos')}</span>
        <div className="grow" />
        <input className="search" type="search" placeholder="Buscar paciente" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar paciente" />
        <button className="btn pri" onClick={() => openModal({ kind: 'patient', id: null })}>+ Paciente</button>
      </div>
      {!patients.length ? (
        <div className="empty">
          <h3>Nenhum paciente cadastrado</h3>
          Cadastre nome, modalidade, forma de cobrança e horários fixos.<br />Com os horários fixos, a agenda se preenche sozinha.<br /><br />
          <button className="btn pri" onClick={() => openModal({ kind: 'patient', id: null })}>Cadastrar paciente</button>
        </div>
      ) : (
        <>
          {act.length ? <div className="pgrid">{act.map(card)}</div> : <div className="empty sm">Nenhum paciente encontrado.</div>}
          {ina.length > 0 && <><div className="section-t">Inativos</div><div className="pgrid">{ina.map(card)}</div></>}
        </>
      )}
    </>
  )
}
