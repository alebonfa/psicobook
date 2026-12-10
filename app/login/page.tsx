'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const login = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const { error } = await createClient().auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) return setMsg({ ok: false, text: 'E-mail ou senha incorretos.' })
    router.replace('/agenda')
    router.refresh()
  }

  const forgot = async () => {
    if (!email.trim()) return setMsg({ ok: false, text: 'Digite seu e-mail acima e toque de novo em “Esqueci a senha”.' })
    setBusy(true)
    await createClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${location.origin}/auth/callback?next=/redefinir-senha`,
    })
    setBusy(false)
    setMsg({ ok: true, text: 'Se o e-mail estiver cadastrado, você vai receber um link para criar uma nova senha.' })
  }

  return (
    <div className="auth">
      <form className="card form" onSubmit={login}>
        <div className="logo">Psico<b>Book</b></div>
        <p className="muted sm" style={{ textAlign: 'center', marginTop: 0, marginBottom: 20 }}>Agenda e financeiro do consultório</p>
        <label><span className="l">E-mail</span><input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label><span className="l">Senha</span><input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {msg && <p className={msg.ok ? 'note' : 'err'}>{msg.text}</p>}
        <button className="btn pri full" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
        <button type="button" className="btn ghost full" style={{ border: 0 }} onClick={forgot} disabled={busy}>Esqueci a senha</button>
      </form>
    </div>
  )
}
