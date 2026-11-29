import { useState } from 'react'
import { sb } from '../supabase'
import { useLang } from '../i18n'
import { LangSwitch } from '../App'

export default function Login() {
  const [t] = useLang()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setErr(''); setInfo('')
    const em = email.trim().toLowerCase()
    const res = mode === 'in'
      ? await sb.auth.signInWithPassword({ email: em, password: pw })
      : await sb.auth.signUp({ email: em, password: pw, options: { emailRedirectTo: location.origin + location.pathname } })
    setBusy(false)
    if (res.error) setErr(res.error.message)
    else if (mode === 'up' && !res.data.session) setInfo(t.checkEmail)
  }

  return (
    <div className="center">
      <form className="loginbox stack" onSubmit={submit}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="brand">2<b>drive</b></div>
          <span style={{ background: 'var(--blue)', borderRadius: 12, padding: 2 }}><LangSwitch /></span>
        </div>
        <label className="f"><span>{t.email}</span>
          <input className="in" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <label className="f"><span>{t.password}</span>
          <input className="in" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} required minLength={6} value={pw} onChange={e => setPw(e.target.value)} />
        </label>
        {err && <div className="errbox">{err}</div>}
        {info && <div className="hint">{info}</div>}
        <button className="btn btn-p" style={{ width: '100%' }} disabled={busy}>{mode === 'in' ? t.login : t.createAccount}</button>
        <button type="button" className="btn btn-g" style={{ width: '100%' }} onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setErr(''); setInfo('') }}>
          {mode === 'in' ? t.noAccount : t.haveAccount}
        </button>
      </form>
    </div>
  )
}
