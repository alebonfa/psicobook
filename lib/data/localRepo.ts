import type { Dataset } from '@/lib/domain/types'
import type { Repo } from './repo'

const KEY = 'psicobook-demo-v2'
const empty = (): Dataset => ({ patients: [], sessions: [], monthPayments: [] })

function read(): Dataset {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null')
    return d && Array.isArray(d.patients) ? d : empty()
  } catch {
    return empty()
  }
}
function write(d: Dataset) {
  try { localStorage.setItem(KEY, JSON.stringify(d)) } catch { /* sem armazenamento */ }
}
const upsert = <T,>(list: T[], item: T, same: (a: T) => boolean) => {
  const i = list.findIndex(same)
  if (i < 0) list.push(item); else list[i] = item
}

/** Modo demonstração: tudo fica no localStorage deste navegador. */
export const localRepo: Repo = {
  async load() { return read() },
  async savePatient(p) { const d = read(); upsert(d.patients, p, (x) => x.id === p.id); write(d) },
  async deletePatient(id) { const d = read(); d.patients = d.patients.filter((x) => x.id !== id); write(d) },
  async saveSessions(ss) {
    const d = read()
    ss.forEach((s) => { const { virtual: _v, ...clean } = s; upsert(d.sessions, clean, (x) => x.id === s.id) })
    write(d)
  },
  async deleteSession(id) { const d = read(); d.sessions = d.sessions.filter((x) => x.id !== id); write(d) },
  async saveMonthPayment(mp) { const d = read(); upsert(d.monthPayments, mp, (x) => x.patientId === mp.patientId && x.month === mp.month); write(d) },
  async importAll(n) {
    const d = read()
    d.patients.push(...n.patients); d.sessions.push(...n.sessions); d.monthPayments.push(...n.monthPayments)
    write(d)
  },
}
