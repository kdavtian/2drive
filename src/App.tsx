import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { sb, isAdmin } from './supabase'
import { useLang, setLang } from './i18n'
import Login from './pages/Login'
import Home from './pages/Home'
import DealForm from './pages/DealForm'
import DealPage from './pages/DealPage'
import BuyerView from './pages/BuyerView'

export function useRoute() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const f = () => { setHash(location.hash); window.scrollTo(0, 0) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return hash.replace(/^#\/?/, '').split('/').filter(Boolean)
}

export const go = (path: string) => { location.hash = '#/' + path.replace(/^\//, '') }

export function LangSwitch() {
  const [, lang] = useLang()
  return (
    <span className="langsw" role="group" aria-label="Language">
      <button className={lang === 'hy' ? 'on' : ''} onClick={() => setLang('hy')}>ՀՅ</button>
      <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
    </span>
  )
}

export default function App() {
  const route = useRoute()
  // Buyer link needs no login
  if (route[0] === 'd' && route[1]) return <BuyerView token={route[1]} />
  return <AdminApp route={route} />
}

function AdminApp({ route }: { route: string[] }) {
  const [t] = useLang()
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [admin, setAdmin] = useState<boolean | undefined>(undefined)

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (session) isAdmin().then(setAdmin)
    else setAdmin(undefined)
  }, [session?.user?.id])

  if (session === undefined) return <div className="center mute">{t.loading}</div>
  if (!session) return <Login />
  if (admin === undefined) return <div className="center mute">{t.loading}</div>
  if (!admin) return (
    <div className="center"><div className="loginbox stack">
      <div className="brand">2<b>drive</b></div>
      <div className="errbox">{t.notAdmin}</div>
      <button className="btn btn-g" onClick={() => sb.auth.signOut()}>{t.logout}</button>
    </div></div>
  )

  if (route[0] === 'new') return <DealForm />
  if (route[0] === 'deal' && route[1] && route[2] === 'edit') return <DealForm id={route[1]} />
  if (route[0] === 'deal' && route[1]) return <DealPage id={route[1]} />
  return <Home />
}
