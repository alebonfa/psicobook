'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { useStore } from '@/lib/store'
import { addDays, iso, MONTHS, pad, parseISO, plural, startOfWeek, toMin, WD, WDL, weekLabel } from '@/lib/domain/dates'
import { byDate, isExtra, layoutLanes, virtualSessions } from '@/lib/domain/schedule'
import { ABS_LABEL, MODE_LABEL, type Session } from '@/lib/domain/types'
import { useIsMobile } from './ui'

function tagOf(s: Session) {
  if (s.status === 'falta') return `Falta ${s.absence ? ABS_LABEL[s.absence] : '— decidir'}`
  if (s.status === 'cancelada') return 'Cancelada'
  if (s.replacesId) return 'Reposição'
  return isExtra(s) ? 'Extra' : ''
}

function StatusBadges({ s }: { s: Session }) {
  let main
  if (s.status === 'realizada') main = <span className="badge ok">Realizada</span>
  else if (s.status === 'falta') main = <span className="badge warn">Falta {s.absence ? ABS_LABEL[s.absence] : ''}</span>
  else if (s.status === 'cancelada') main = <span className="badge">Cancelada</span>
  else if (s.replacesId) main = <span className="badge pri">Reposição</span>
  else if (isExtra(s)) main = <span className="badge amber">Extra</span>
  else main = <span className="badge">Agendada</span>
  return (
    <>
      {main}
      {isExtra(s) && (s.status === 'realizada' || s.status === 'falta') && <span className="badge amber">Extra</span>}
    </>
  )
}

export default function AgendaView() {
  const { data, patients, getP, openModal } = useStore()
  const mobile = useIsMobile()
  const [week, setWeek] = useState(() => startOfWeek(new Date()))
  const [day, setDay] = useState(() => iso(new Date()))
  const today = iso(new Date())

  const days = useMemo(() => [...Array(7)].map((_, i) => addDays(week, i)), [week])
  const dIso = days.map(iso)
  const ss = useMemo(
    () => data.sessions.filter((s) => s.date >= dIso[0] && s.date <= dIso[6]).concat(virtualSessions(data.patients, data.sessions, dIso[0], dIso[6])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, dIso[0]],
  )
  const act = ss.filter((s) => s.status !== 'cancelada')
  const pres = act.filter((s) => s.mode !== 'online').length
  const done = ss.filter((s) => s.status === 'realizada').length
  const falt = ss.filter((s) => s.status === 'falta').length
  const pend = data.sessions.filter((s) => s.status === 'falta' && s.absence === 'repor')
  const curDay = dIso.includes(day) ? day : dIso.includes(today) ? today : dIso[0]

  const go = (n: number) => {
    if (n === 0) { setWeek(startOfWeek(new Date())); setDay(today) }
    else { const w = addDays(week, 7 * n); setWeek(w); setDay(iso(w)) }
  }
  const openSession = (s: Session) => openModal(s.virtual ? { kind: 'session', id: null, preset: s } : { kind: 'session', id: s.id })

  return (
    <>
      <div className="bar">
        <div className="weeknav">
          <button className="btn icon" onClick={() => go(-1)} aria-label="Semana anterior">‹</button>
          <button className="btn sm" onClick={() => go(0)}>Hoje</button>
          <button className="btn icon" onClick={() => go(1)} aria-label="Próxima semana">›</button>
        </div>
        <h2 className="wl">{weekLabel(days[0], days[6])}</h2>
        <div className="grow" />
        <button className="btn pri" onClick={() => openModal({ kind: 'session', id: null, preset: { date: mobile ? curDay : today } })}>+ Sessão</button>
      </div>
      <div className="chips">
        <span className="chip"><b>{act.length}</b> {act.length === 1 ? 'sessão' : 'sessões'}</span>
        <span className="chip pres">● {pres} consultório</span>
        <span className="chip onl">● {act.length - pres} online</span>
        {done > 0 && <span className="chip ok">✓ {done} {done === 1 ? 'realizada' : 'realizadas'}</span>}
        {falt > 0 && <span className="chip warn">{plural(falt, 'falta', 'faltas')}</span>}
      </div>
      {pend.length > 0 && (
        <button className="alert" onClick={() => openModal({ kind: 'pending' })}>
          {pend.length === 1 ? '1 reposição pendente' : `${pend.length} reposições pendentes`} — toque para agendar
        </button>
      )}
      {!patients.length && (
        <div className="empty" style={{ marginBottom: 12 }}>
          <h3>Bem-vinda ao PsicoBook</h3>
          Comece cadastrando os pacientes com valor, forma de pagamento e horários fixos.<br /><br />
          <button className="btn pri" onClick={() => openModal({ kind: 'patient', id: null })}>Cadastrar primeiro paciente</button>
        </div>
      )}
      {mobile ? (
        <>
          <div className="days">
            {days.map((d, i) => {
              const c = ss.filter((s) => s.date === dIso[i] && s.status !== 'cancelada').length
              return (
                <button key={i} className={`${dIso[i] === curDay ? 'on' : ''} ${dIso[i] === today ? 'today' : ''}`} onClick={() => setDay(dIso[i])}>
                  <span className="wd">{WD[i]}</span><span className="dn">{d.getDate()}</span><span className="cnt">{c || ''}</span>
                </button>
              )
            })}
          </div>
          <DayList date={curDay} list={ss.filter((s) => s.date === curDay).sort(byDate)} onOpen={openSession} getName={(id) => getP(id)?.name} />
          <button className="btn full" onClick={() => openModal({ kind: 'session', id: null, preset: { date: curDay } })}>+ Sessão neste dia</button>
        </>
      ) : (
        <WeekGrid days={days} dIso={dIso} ss={ss} today={today} onOpen={openSession} getName={(id) => getP(id)?.name}
          onSlot={(date, time) => openModal({ kind: 'session', id: null, preset: { date, time } })} />
      )}
    </>
  )
}

function DayList({ date, list, onOpen, getName }: { date: string; list: Session[]; onOpen: (s: Session) => void; getName: (id: string) => string | undefined }) {
  const d = parseISO(date)
  return (
    <>
      <div className="dayhead">
        <b>{WDL[(d.getDay() + 6) % 7]}, {d.getDate()} de {MONTHS[d.getMonth()]}</b>{' '}
        <span className="muted sm">· {plural(list.filter((s) => s.status !== 'cancelada').length, 'sessão', 'sessões')}</span>
      </div>
      {list.length ? list.map((s) => (
        <button key={s.id} className={`sitem ${s.mode} st-${s.status} ${s.virtual ? 'virt' : ''}`} onClick={() => onOpen(s)}>
          <div className="stime">{s.time}<small>{s.dur} min</small></div>
          <div className="sinfo">
            <div className="nm">{getName(s.patientId) ?? '(paciente removido)'}</div>
            <div className="meta"><span className={`badge ${s.mode === 'online' ? 'onl' : 'pres'}`}>{MODE_LABEL[s.mode]}</span><StatusBadges s={s} /></div>
          </div>
        </button>
      )) : <div className="empty sm">Nenhuma sessão neste dia.</div>}
    </>
  )
}

function WeekGrid({ days, dIso, ss, today, onOpen, onSlot, getName }: {
  days: Date[]; dIso: string[]; ss: Session[]; today: string
  onOpen: (s: Session) => void; onSlot: (date: string, time: string) => void; getName: (id: string) => string | undefined
}) {
  const body = useRef<HTMLDivElement>(null)
  const [nowMin, setNowMin] = useState<number | null>(null)
  useEffect(() => {
    const t = () => { const d = new Date(); setNowMin(d.getHours() * 60 + d.getMinutes()) }
    t()
    const h = setInterval(t, 60_000)
    return () => clearInterval(h)
  }, [])

  const n = ss.some((s) => s.date === dIso[6]) ? 7 : 6
  let sH = 7, eH = 21
  ss.forEach((s) => { const a = toMin(s.time); sH = Math.min(sH, Math.floor(a / 60)); eH = Math.max(eH, Math.ceil((a + s.dur) / 60)) })
  const H = 56
  const first = ss.length ? Math.min(...ss.map((x) => toMin(x.time))) : 8 * 60

  // ao trocar de semana, rola até o primeiro horário ocupado
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = Math.max(0, ((first - 30 - sH * 60) / 60) * H)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dIso[0]])

  const clickSlot = (e: MouseEvent<HTMLDivElement>, date: string) => {
    if (e.target !== e.currentTarget) return
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top
    const mins = sH * 60 + Math.floor((y / H) * 2) * 30
    onSlot(date, `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`)
  }

  return (
    <>
      <div className="wk" style={{ ['--cols' as string]: n, ['--H' as string]: `${H}px` }}>
        <div className="wk-head">
          <div />
          {days.slice(0, n).map((d, i) => (
            <div key={i} className={dIso[i] === today ? 'today' : ''}>{WD[i]}<span className="dnum">{d.getDate()}</span></div>
          ))}
        </div>
        <div className="wk-body" ref={body}>
          <div className="tcol">
            {Array.from({ length: eH - sH }, (_, k) => <span key={k} style={{ top: k * H }}>{pad(sH + k)}:00</span>)}
          </div>
          {dIso.slice(0, n).map((date) => {
            const list = ss.filter((s) => s.date === date)
            const lay = layoutLanes(list)
            return (
              <div key={date} className={`dcol ${date === today ? 'today' : ''}`} style={{ height: (eH - sH) * H }} onClick={(e) => clickSlot(e, date)}>
                {list.map((s) => {
                  const L = lay.get(s.id) || { i: 0, n: 1 }
                  const tg = tagOf(s)
                  const name = getName(s.patientId) ?? '(paciente removido)'
                  const extra = isExtra(s) && s.status !== 'falta' && s.status !== 'cancelada'
                  return (
                    <div key={s.id} role="button" tabIndex={0}
                      className={`ev ${s.mode} st-${s.status} ${s.replacesId ? 'repl' : ''} ${extra ? 'extra' : ''} ${s.virtual ? 'virt' : ''}`}
                      style={{ top: ((toMin(s.time) - sH * 60) / 60) * H, height: Math.max(24, (s.dur / 60) * H - 2), left: `calc(${(L.i / L.n) * 100}% + 3px)`, width: `calc(${100 / L.n}% - 6px)` }}
                      title={`${name} · ${s.time}`} onClick={() => onOpen(s)} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(s) }}>
                      <div className="tm">{s.time} · {tg ? <span className="tg">{tg}</span> : MODE_LABEL[s.mode]}</div>
                      <div className="nm">{name}</div>
                    </div>
                  )
                })}
                {date === today && nowMin !== null && nowMin >= sH * 60 && nowMin <= eH * 60 && (
                  <div className="now" style={{ top: ((nowMin - sH * 60) / 60) * H }} />
                )}
              </div>
            )
          })}
        </div>
      </div>
      <div className="legend">
        <span><i style={{ background: 'var(--pres)' }} />Consultório</span>
        <span><i style={{ background: 'var(--onl)' }} />Online</span>
        <span>✓ Realizada</span>
        <span><i style={{ background: 'repeating-linear-gradient(135deg,#fff 0 3px,var(--warn) 3px 5px)' }} />Falta</span>
        <span>Horários fixos aparecem sozinhos; abra a sessão para marcar como realizada ou falta</span>
      </div>
    </>
  )
}
