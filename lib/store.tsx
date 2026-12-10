'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { localRepo } from '@/lib/data/localRepo'
import { isDemo, type Repo } from '@/lib/data/repo'
import { supabaseRepo } from '@/lib/data/supabaseRepo'
import { brl, sum } from '@/lib/domain/dates'
import { monthSummary, type PendingItem } from '@/lib/domain/finance'
import type { Dataset, MonthPayment, Patient, Session } from '@/lib/domain/types'

export type ModalState =
  | null
  | { kind: 'session'; id: string | null; preset?: Partial<Session> }
  | { kind: 'patient'; id: string | null }
  | { kind: 'pending' }
  | { kind: 'copy'; text: string }

interface Store {
  data: Dataset
  loading: boolean
  error: string | null
  patients: Patient[]
  getP: (id: string | null | undefined) => Patient | undefined
  getS: (id: string | null | undefined) => Session | undefined
  savePatient: (p: Patient) => void
  deletePatient: (id: string) => void
  saveSession: (s: Session, isNew: boolean) => void
  removeSession: (s: Session) => void
  receive: (p: Patient, items: PendingItem[]) => void
  toggleMonthPaid: (p: Patient, month: string) => void
  importData: (d: Dataset) => Promise<void>
  modal: ModalState
  openModal: (m: ModalState) => void
  closeModal: () => void
  toast: (msg: string) => void
  toastMsg: string
  copy: (text: string) => Promise<void>
}

const Ctx = createContext<Store | null>(null)
export const useStore = () => {
  const c = useContext(Ctx)
  if (!c) throw new Error('useStore fora do StoreProvider')
  return c
}

const empty: Dataset = { patients: [], sessions: [], monthPayments: [] }
const strip = (s: Session): Session => { const { virtual: _v, ...rest } = s; return rest }

export function StoreProvider({ children }: { children: ReactNode }) {
  const repo = useRef<Repo | null>(null)
  const [data, setData] = useState<Dataset>(empty)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modal, setModal] = useState<ModalState>(null)
  const [toastMsg, setToastMsg] = useState('')
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastMsg(''), 2600)
  }, [])

  const reload = useCallback(async () => {
    try {
      const d = await repo.current!.load()
      setData(d)
      setError(null)
    } catch (e) {
      setError('Não foi possível carregar os dados. Verifique a conexão e recarregue a página.')
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    repo.current = isDemo() ? localRepo : supabaseRepo()
    reload()
  }, [reload])

  /** Aplica a mudança na tela na hora e grava em seguida; se falhar, recarrega do banco. */
  const persist = useCallback((apply: (d: Dataset) => Dataset, write: (r: Repo) => Promise<void>) => {
    setData(apply)
    write(repo.current!).catch((e) => {
      console.error(e)
      toast('Não foi possível salvar. Tente de novo.')
      reload()
    })
  }, [reload, toast])

  const upsertSessions = (d: Dataset, ss: Session[]): Dataset => {
    const map = new Map(d.sessions.map((s) => [s.id, s]))
    ss.forEach((s) => map.set(s.id, s))
    return { ...d, sessions: [...map.values()] }
  }

  const savePatient = useCallback((p: Patient) => {
    persist((d) => ({ ...d, patients: d.patients.some((x) => x.id === p.id) ? d.patients.map((x) => (x.id === p.id ? p : x)) : [...d.patients, p] }),
      (r) => r.savePatient(p))
  }, [persist])

  const deletePatient = useCallback((id: string) => {
    persist((d) => ({ ...d, patients: d.patients.filter((x) => x.id !== id) }), (r) => r.deletePatient(id))
  }, [persist])

  const saveSession = useCallback((input: Session, isNew: boolean) => {
    const s = strip(input)
    const batch = [s]
    if (isNew && s.replacesId) {
      const orig = data.sessions.find((x) => x.id === s.replacesId)
      if (orig) batch.push({ ...orig, absence: 'reposta', replacedById: s.id })
    }
    persist((d) => upsertSessions(d, batch), (r) => r.saveSessions(batch))
  }, [data.sessions, persist])

  const removeSession = useCallback((s: Session) => {
    if (s.fromSlot) {
      const c: Session = { ...s, status: 'cancelada', absence: null }
      persist((d) => upsertSessions(d, [c]), (r) => r.saveSessions([c]))
      toast('Sessão cancelada (o horário fixo continua nas outras semanas)')
      return
    }
    const orig = s.replacesId ? data.sessions.find((x) => x.id === s.replacesId) : undefined
    const back: Session[] = orig && orig.replacedById === s.id ? [{ ...orig, absence: 'repor', replacedById: null }] : []
    persist(
      (d) => upsertSessions({ ...d, sessions: d.sessions.filter((x) => x.id !== s.id) }, back),
      async (r) => { if (back.length) await r.saveSessions(back); await r.deleteSession(s.id) },
    )
    toast('Sessão excluída')
  }, [data.sessions, persist, toast])

  const receive = useCallback((p: Patient, items: PendingItem[]) => {
    const now = new Date().toISOString()
    const ss: Session[] = []
    const mps: MonthPayment[] = []
    items.forEach((i) => {
      if (i.kind === 'sess') { const s = data.sessions.find((x) => x.id === i.id); if (s) ss.push({ ...s, paid: true, paidAt: now }) }
      else mps.push({ patientId: p.id, month: i.ym, paid: true, amount: i.amount, paidAt: now })
    })
    persist(
      (d) => {
        const n = upsertSessions(d, ss)
        const key = (m: MonthPayment) => `${m.patientId}|${m.month}`
        const keys = new Set(mps.map(key))
        return { ...n, monthPayments: [...n.monthPayments.filter((m) => !keys.has(key(m))), ...mps] }
      },
      async (r) => { if (ss.length) await r.saveSessions(ss); for (const m of mps) await r.saveMonthPayment(m) },
    )
    toast(`${brl(sum(items, (i) => i.amount))} recebido de ${(p.name || '').split(' ')[0]}`)
  }, [data.sessions, persist, toast])

  const toggleMonthPaid = useCallback((p: Patient, month: string) => {
    const r = monthSummary(data, p, month)
    const allPaid = r.billed > 0 && r.paid >= r.billed
    if (p.billing === 'sessao') {
      const ss = r.charge.filter((s) => s.paid === allPaid).map((s) => ({ ...s, paid: !allPaid, paidAt: allPaid ? null : new Date().toISOString() }))
      persist((d) => upsertSessions(d, ss), (rp) => rp.saveSessions(ss))
    } else {
      const mp: MonthPayment = { patientId: p.id, month, paid: !allPaid, amount: r.billed, paidAt: allPaid ? null : new Date().toISOString() }
      persist(
        (d) => ({ ...d, monthPayments: [...d.monthPayments.filter((m) => !(m.patientId === p.id && m.month === month)), mp] }),
        (rp) => rp.saveMonthPayment(mp),
      )
    }
    toast(allPaid ? 'Pagamento desfeito' : 'Marcado como pago')
  }, [data, persist, toast])

  const importData = useCallback(async (d: Dataset) => {
    await repo.current!.importAll(d)
    await reload()
  }, [reload])

  const copy = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast('Copiado — é só colar no WhatsApp')
    } catch {
      setModal({ kind: 'copy', text })
    }
  }, [toast])

  const patients = useMemo(() => [...data.patients].sort((a, b) => a.name.localeCompare(b.name, 'pt')), [data.patients])
  const pIndex = useMemo(() => new Map(data.patients.map((p) => [p.id, p])), [data.patients])
  const sIndex = useMemo(() => new Map(data.sessions.map((s) => [s.id, s])), [data.sessions])

  const value: Store = {
    data, loading, error, patients,
    getP: (id) => (id ? pIndex.get(id) : undefined),
    getS: (id) => (id ? sIndex.get(id) : undefined),
    savePatient, deletePatient, saveSession, removeSession, receive, toggleMonthPaid, importData,
    modal, openModal: setModal, closeModal: () => setModal(null), toast, toastMsg, copy,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
