// Datas sempre em horário local e no formato ISO curto (AAAA-MM-DD).

export const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parseISO = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (d: Date, n: number) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}
/** Segunda-feira da semana da data. */
export const startOfWeek = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  return addDays(x, -((x.getDay() + 6) % 7))
}
/** Diferença em semanas inteiras entre as segundas-feiras de duas datas. */
export const weeksBetween = (a: string, b: string) =>
  Math.round((startOfWeek(parseISO(b)).getTime() - startOfWeek(parseISO(a)).getTime()) / 6048e5)

export const toMin = (t: string) => {
  const [h, m] = (t || '0:0').split(':').map(Number)
  return h * 60 + (m || 0)
}
export const ym = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
export const todayISO = () => iso(new Date())
export const currentYM = () => ym(new Date())

export function monthsBetween(a: string, b: string) {
  const out: string[] = []
  let [y, m] = a.split('-').map(Number)
  const [by, bm] = b.split('-').map(Number)
  while (y < by || (y === by && m <= bm)) {
    out.push(`${y}-${pad(m)}`)
    m++
    if (m > 12) { m = 1; y++ }
  }
  return out
}

export const WD = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
export const WDL = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** dd/mm */
export const fmtD = (s: string) => {
  const d = parseISO(s)
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
}
export const ymLabel = (v: string) => {
  const [y, m] = v.split('-').map(Number)
  return `${cap(MONTHS[m - 1])}/${y}`
}
export function weekLabel(a: Date, b: Date) {
  const ma = MONTHS[a.getMonth()].slice(0, 3)
  const mb = MONTHS[b.getMonth()].slice(0, 3)
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} ${mb} ${b.getFullYear()}`
    : `${a.getDate()} ${ma} – ${b.getDate()} ${mb} ${b.getFullYear()}`
}

export const brl = (v: number | null | undefined) =>
  (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`
export const sum = <T,>(arr: T[], f: (x: T) => number) => arr.reduce((a, x) => a + f(x), 0)
