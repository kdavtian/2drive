import { useEffect, useMemo, useState } from 'react'
import { loadDeals, Deal, sb } from '../supabase'
import { summarize, money, todayISO, Summary, cheapestCatchUp } from '../calc'
import { useLang } from '../i18n'
import { TopBar, StatusBadge, Progress, fmtDate } from '../components/ui'

type F = 'active' | 'late' | 'all' | 'done'
const rank: Record<string, number> = { late: 0, due: 1, ok: 2, ahead: 3, done: 4, cancelled: 5 }

export default function Home() {
  const [t, lang] = useLang()
  const [deals, setDeals] = useState<Deal[] | null>(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [f, setF] = useState<F>('active')

  useEffect(() => { loadDeals().then(setDeals).catch(e => setErr(e.message)) }, [])

  const rows = useMemo(() => (deals ?? []).map(d => ({ d, s: summarize(d, d.payments, d.penalties) })), [deals])

  const kpi = useMemo(() => {
    const month = todayISO().slice(0, 7)
    const act = rows.filter(r => r.d.status === 'active')
    const sum = (cur: string, fn: (r: { d: Deal; s: Summary }) => number, list = rows) =>
      list.filter(r => r.d.currency === cur).reduce((a, r) => a + fn(r), 0)
    const mAmd = rows.reduce((a, r) => a + r.d.payments.filter(p => p.paid_on.startsWith(month) && p.currency === 'AMD').reduce((x, p) => x + Number(p.amount), 0), 0)
    const mUsd = rows.reduce((a, r) => a + r.d.payments.filter(p => p.paid_on.startsWith(month) && p.currency === 'USD').reduce((x, p) => x + Number(p.amount), 0), 0)
    return {
      active: act.length,
      late: act.filter(r => r.s.status === 'late' || r.s.status === 'due').length,
      outAmd: sum('AMD', r => r.s.remaining, act), outUsd: sum('USD', r => r.s.remaining, act),
      mAmd, mUsd,
    }
  }, [rows])

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return rows
      .filter(({ d, s }) => {
        if (f === 'active' && d.status !== 'active') return false
        if (f === 'late' && !(d.status === 'active' && (s.status === 'late' || s.status === 'due'))) return false
        if (f === 'done' && d.status === 'active') return false
        if (!needle) return true
        return [d.car.model, d.car.plate, d.buyer.name, d.buyer.phone].some(v => (v ?? '').toLowerCase().includes(needle))
      })
      .sort((a, b) => rank[a.s.status] - rank[b.s.status] || b.s.daysLate - a.s.daysLate)
  }, [rows, q, f])

  const two = (amd: number, usd: number) => <>{money(amd)}{usd ? <span className="small mute"> + {money(usd, 'USD')}</span> : null}</>

  return (
    <>
      <TopBar right={<button onClick={() => sb.auth.signOut()}>{t.logout}</button>} />
      <main className="page stack">
        {err && <div className="errbox">{err}</div>}
        <div className="kpis">
          <div className="kpi"><div className="v num">{kpi.active}</div><div className="l">{t.activeDeals}</div></div>
          <div className={'kpi' + (kpi.late ? ' hot' : '')}><div className="v num">{kpi.late}</div><div className="l">{t.lateCount}</div></div>
          <div className="kpi"><div className="v num">{two(kpi.outAmd, kpi.outUsd)}</div><div className="l">{t.outstanding}</div></div>
          <div className="kpi"><div className="v num">{two(kpi.mAmd, kpi.mUsd)}</div><div className="l">{t.thisMonth}</div></div>
        </div>
        <input className="search" type="search" placeholder={t.search} value={q} onChange={e => setQ(e.target.value)} />
        <div className="chips">
          {(['active', 'late', 'all', 'done'] as F[]).map(k => (
            <button key={k} className={'chip' + (f === k ? ' on' : '')} onClick={() => setF(k)}>
              {k === 'active' ? t.active : k === 'late' ? t.lateCount : k === 'all' ? t.all : t.completed}
            </button>
          ))}
        </div>
        {deals === null && !err && <div className="mute">{t.loading}</div>}
        {deals && list.length === 0 && <div className="card mute">{t.noDeals}</div>}
        <div>
          {list.map(({ d, s }) => (
            <a key={d.id} className="deal" href={'#/deal/' + d.id}>
              <div className="top">
                <div>
                  <div className="t">{d.car.model}{d.car.year ? ` ${d.car.year}` : ''}</div>
                  <div className="s">{[d.car.plate, d.buyer.name].filter(Boolean).join(' · ')}</div>
                </div>
                <StatusBadge s={s} />
              </div>
              <Progress v={s.progress} />
              <div className="row">
                <span className="mute">{t.remaining}</span>
                <b className="num">{money(s.remaining, d.currency)}</b>
              </div>
              {(s.status === 'late' || s.status === 'due') && (
                <div className="row"><span className="mute">{t.owedNow}</span><b className="num" style={{ color: 'var(--bad)' }}>{money(cheapestCatchUp(s), d.currency)}</b></div>
              )}
              {(s.status === 'ok' || s.status === 'ahead') && (
                <div className="row"><span className="mute">{t.nextDue}</span><span>{fmtDate(s.paidUntil, lang)}</span></div>
              )}
            </a>
          ))}
        </div>
      </main>
      <a className="btn btn-p fab" href="#/new">＋ {t.newDeal}</a>
    </>
  )
}
