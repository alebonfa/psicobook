'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, type ReactNode } from 'react'
import { isDemo } from '@/lib/data/repo'
import { fmtD } from '@/lib/domain/dates'
import { byDate } from '@/lib/domain/schedule'
import { StoreProvider, useStore, type ModalState } from '@/lib/store'
import PatientModal from './PatientModal'
import SessionModal from './SessionModal'
import { Modal } from './ui'

const TABS = [
  { href: '/agenda', label: 'Agenda' },
  { href: '/pacientes', label: 'Pacientes' },
  { href: '/financeiro', label: 'Financeiro' },
]

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <StoreProvider>
      <Shell>{children}</Shell>
    </StoreProvider>
  )
}

function Shell({ children }: { children: ReactNode }) {
  const path = usePathname()
  const { loading, error, modal, toastMsg } = useStore()
  const tab = (href: string) => (path.startsWith(href) ? 'on' : '')
  // cada modal aberto ganha uma chave nova, para o formulário começar do zero
  const seq = useRef(0)
  const last = useRef<ModalState>(null)
  if (modal !== last.current) { seq.current++; last.current = modal }

  return (
    <>
      <header className="top">
        <Link href="/agenda" className="logo">Psico<b>Book</b></Link>
        <nav className="tabs">{TABS.map((t) => <Link key={t.href} href={t.href} className={tab(t.href)}>{t.label}</Link>)}</nav>
        <Link href="/dados" className={`btn ghost sm more ${tab('/dados')}`}>Conta e dados</Link>
      </header>
      {(error || isDemo()) && (
        <div className="banner">
          {error ? <div className="bad">{error}</div> : <div>Modo demonstração: os dados ficam só neste navegador.</div>}
        </div>
      )}
      <main>{loading ? <div className="empty">Carregando…</div> : children}</main>
      <nav className="bottom">{TABS.map((t) => <Link key={t.href} href={t.href} className={tab(t.href)}>{t.label}</Link>)}</nav>
      {modal && <ModalRenderer key={seq.current} modal={modal} />}
      <div className={`toast ${toastMsg ? 'on' : ''}`} role="status" aria-live="polite">{toastMsg}</div>
    </>
  )
}

function ModalRenderer({ modal }: { modal: NonNullable<ModalState> }) {
  switch (modal.kind) {
    case 'session': return <SessionModal id={modal.id} preset={modal.preset} />
    case 'patient': return <PatientModal id={modal.id} />
    case 'pending': return <PendingReplacements />
    case 'copy': return <CopyModal text={modal.text} />
  }
}

function PendingReplacements() {
  const { data, getP, openModal, closeModal } = useStore()
  const pend = data.sessions.filter((s) => s.status === 'falta' && s.absence === 'repor').sort(byDate)
  return (
    <Modal onClose={closeModal} label="Reposições pendentes">
      <h3>Reposições pendentes</h3>
      <div className="plist">
        {pend.length ? pend.map((s) => (
          <div key={s.id} className="row">
            <div className="grow"><b>{getP(s.patientId)?.name ?? '(removido)'}</b><div className="muted sm">Faltou em {fmtD(s.date)} às {s.time}</div></div>
            <button className="btn sm ghost" onClick={() => openModal({ kind: 'session', id: s.id })}>Ver</button>
            <button className="btn sm pri" onClick={() => openModal({ kind: 'session', id: null, preset: { patientId: s.patientId, replacesId: s.id, mode: s.mode, dur: s.dur, time: s.time } })}>Agendar</button>
          </div>
        )) : <p className="muted">Nenhuma reposição pendente.</p>}
      </div>
      <div className="actions"><div className="grow" /><button className="btn ghost" onClick={closeModal}>Fechar</button></div>
    </Modal>
  )
}

function CopyModal({ text }: { text: string }) {
  const { closeModal } = useStore()
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { ref.current?.focus(); ref.current?.select() }, [])
  return (
    <Modal onClose={closeModal} label="Copiar">
      <h3>Copiar</h3>
      <textarea ref={ref} rows={10} readOnly defaultValue={text} style={{ width: '100%' }} />
      <p className="muted sm">Selecione o texto e copie.</p>
      <div className="actions"><div className="grow" /><button className="btn ghost" onClick={closeModal}>Fechar</button></div>
    </Modal>
  )
}
