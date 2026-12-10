import type { Dataset, MonthPayment, Patient, Session } from '@/lib/domain/types'

/** Onde os dados moram. Em produção: Supabase. No modo demonstração: o navegador. */
export interface Repo {
  load(): Promise<Dataset>
  savePatient(p: Patient): Promise<void>
  deletePatient(id: string): Promise<void>
  saveSessions(ss: Session[]): Promise<void>
  deleteSession(id: string): Promise<void>
  saveMonthPayment(mp: MonthPayment): Promise<void>
  importAll(d: Dataset): Promise<void>
}

export const isDemo = () => process.env.NEXT_PUBLIC_DEMO === '1'
