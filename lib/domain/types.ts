export type Mode = 'presencial' | 'online'
export type Billing = 'sessao' | 'pacote' | 'mensal'
export type Status = 'agendada' | 'realizada' | 'falta' | 'cancelada'
export type Absence = 'cobrada' | 'bonificada' | 'repor' | 'reposta'

/** Horário fixo do paciente. weekday: 0 = segunda … 6 = domingo. Datas em ISO (AAAA-MM-DD). */
export interface Slot {
  id: string
  weekday: number
  time: string // HH:MM
  mode: Mode
  every: 1 | 2
  startDate: string | null
  endDate: string | null
}

export interface Patient {
  id: string
  name: string
  phone: string
  mode: Mode
  dur: number
  billing: Billing
  price: number | null
  packagePrice: number | null
  packageSessions: number | null
  payMethod: string
  dueDay: number | null
  notes: string
  active: boolean
  createdAt: string // ISO timestamp
  slots: Slot[]
}

export interface Session {
  id: string
  patientId: string
  date: string // AAAA-MM-DD
  time: string // HH:MM
  dur: number
  mode: Mode
  status: Status
  absence: Absence | null
  price: number | null
  paid: boolean
  paidAt: string | null
  notes: string
  fromSlot: boolean
  slotId: string | null
  slotDate: string | null
  replacesId: string | null
  replacedById: string | null
  /** true quando a sessão ainda não foi salva (gerada a partir de um horário fixo) */
  virtual?: boolean
}

export interface MonthPayment {
  patientId: string
  month: string // AAAA-MM
  paid: boolean
  amount: number
  paidAt: string | null
}

export interface Dataset {
  patients: Patient[]
  sessions: Session[]
  monthPayments: MonthPayment[]
}

export const PAY_METHODS = ['Pix', 'Dinheiro', 'Cartão', 'Transferência', 'Convênio/Reembolso', 'Outro']
export const MODE_LABEL: Record<Mode, string> = { presencial: 'Consultório', online: 'Online' }
export const BILL_LABEL: Record<Billing, string> = { sessao: 'Por sessão', pacote: 'Pacote mensal', mensal: 'Fechamento mensal' }
export const ABS_LABEL: Record<Absence, string> = { cobrada: 'cobrada', bonificada: 'bonificada', repor: 'a repor', reposta: 'reposta' }
