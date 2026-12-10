'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { isDemo } from '@/lib/data/repo'
import { plural, todayISO } from '@/lib/domain/dates'
import { importPrototype } from '@/lib/domain/importPrototype'
import { useStore } from '@/lib/store'
import { createClient } from '@/lib/supabase/client'

export default function DataView() {
  const router = useRouter()
  const { data, importData, toast } = useStore()
  const [raw, setRaw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), ...data }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `psicobook-${todayISO()}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const doImport = async () => {
    setErr('')
    let parsed
    try { parsed = importPrototype(JSON.parse(raw)) } catch { return setErr('Texto inválido. Cole o backup completo copiado do protótipo.') }
    if (!parsed.patients.length) return setErr('Nenhum paciente encontrado nesse backup.')
    setBusy(true)
    try {
      await importData(parsed)
      setRaw('')
      toast(`${plural(parsed.patients.length, 'paciente importado', 'pacientes importados')}, ${plural(parsed.sessions.length, 'sessão', 'sessões')}`)
    } catch (e) {
      console.error(e)
      setErr('A importação falhou. Confira a lista de pacientes antes de tentar de novo, para não duplicar nada.')
    } finally {
      setBusy(false)
    }
  }

  const logout = async () => {
    await createClient().auth.signOut()
    router.replace('/login')
    router.refresh()
  }

  return (
    <div className="page">
      <div className="bar"><h2>Conta e dados</h2></div>
      <div className="panel">
        <h3>Seus dados</h3>
        <p className="muted sm">{plural(data.patients.length, 'paciente', 'pacientes')} e {plural(data.sessions.length, 'sessão registrada', 'sessões registradas')}.</p>
        <button className="btn" onClick={exportJson}>Baixar cópia (JSON)</button>
      </div>
      <div className="panel">
        <h3>Importar do protótipo</h3>
        <p className="muted sm">No protótipo antigo, toque em “Backup” → “Copiar backup” e cole aqui. Os pacientes e sessões são acrescentados aos que já existem.</p>
        <textarea rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder='[{"kind":"patient", ...}]' />
        <div className="err">{err}</div>
        <button className="btn pri" disabled={!raw.trim() || busy} onClick={doImport}>{busy ? 'Importando…' : 'Importar'}</button>
      </div>
      {!isDemo() && (
        <div className="panel">
          <h3>Sessão</h3>
          <button className="btn" onClick={logout}>Sair</button>
        </div>
      )}
    </div>
  )
}
