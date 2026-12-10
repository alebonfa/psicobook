'use client'

import { useEffect, useState, type ReactNode } from 'react'

export function useIsMobile() {
  const [m, setM] = useState(false)
  useEffect(() => {
    const q = matchMedia('(max-width:760px)')
    const on = () => setM(q.matches)
    on()
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])
  return m
}

export function Seg<T extends string>({ name, value, options, onChange, label, className = '' }: {
  name: string
  value: T | null
  options: [T, string][]
  onChange: (v: T) => void
  label?: string
  className?: string
}) {
  const seg = (
    <div className={`seg ${className}`} role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <label key={v}>
          <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
          <span>{l}</span>
        </label>
      ))}
    </div>
  )
  if (!label) return seg
  return (
    <div className="field">
      <span className="lbl">{label}</span>
      {seg}
    </div>
  )
}

export function Modal({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', k)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', k); document.body.style.overflow = prev }
  }, [onClose])
  return (
    <div className="modal" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label}>{children}</div>
    </div>
  )
}

/** Botão que pede um segundo toque para confirmar. */
export function ConfirmButton({ children, confirmText, onConfirm, className = '' }: {
  children: ReactNode; confirmText: string; onConfirm: () => void; className?: string
}) {
  const [armed, setArmed] = useState(false)
  return (
    <button type="button" className={`btn danger ${armed ? 'armed' : ''} ${className}`} onClick={() => (armed ? onConfirm() : setArmed(true))}>
      {armed ? confirmText : children}
    </button>
  )
}

export const DURATIONS = [30, 40, 45, 50, 60, 90]
export const durationOptions = (cur: number) => [...new Set([...DURATIONS, cur])].sort((a, b) => a - b)
