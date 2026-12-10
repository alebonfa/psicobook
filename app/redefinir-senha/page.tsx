'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (pw.length < 10) return setErr('Use pelo menos 10 caracteres.')
    if (pw !== pw2) return setErr('As senhas não conferem.')
    setBusy(true)
    const { error } = await createClient().auth.updateUser({ password: pw })
    setBusy(false)
    if (error) return setErr('Não foi possível trocar a senha. Peça um novo link.')
    router.replace('/agenda')
  }

  return (
    <div className="auth">
      <form className="card form" onSubmit={submit}>
        <div className="logo">Psico<b>Book</b></div>
        <p className="muted sm" style={{ textAlign: 'center', marginTop: 0, marginBottom: 20 }}>Crie uma nova senha</p>
        <label><span className="l">Nova senha</span><input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <label><span className="l">Repita a senha</span><input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
        <div className="err">{err}</div>
        <button className="btn pri full" disabled={busy}>Salvar senha</button>
      </form>
    </div>
  )
}
