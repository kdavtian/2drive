import { useEffect, useMemo, useState } from 'react'
import { loadBuyerView, BuyerViewData } from '../supabase'
import { summarize, ledger, money } from '../calc'
import { useLang } from '../i18n'
import { LangSwitch } from '../App'
import { StatusBadge, Progress, fmtDate } from '../components/ui'
import { OwedCard, periodText } from './DealPage'
import { ScheduleView } from '../components/Schedule'

export default function BuyerView({ token }: { token: string }) {
  const [t, lang] = useLang()
  const [v, setV] = useState<BuyerViewData | null | undefined>(undefined)
  const [err, setErr] = useState('')

  useEffect(() => { loadBuyerView(token).then(setV).catch(e => setErr(e.message)) }, [token])

  const s = useMemo(() => (v ? summarize(v.deal, v.payments, v.penalties) : null), [v])
  const led = useMemo(() => (v ? ledger(v.deal, v.payments) : null), [v])

  const bar = (
    <header className="bar">
      <h1><span className="logo">2<b>drive</b></span></h1>
      <LangSwitch />
    </header>
  )
  if (err) return <>{bar}<main className="page"><div className="errbox">{t.error}</div></main></>
  if (v === undefined) return <>{bar}<main className="page mute">{t.loading}</main></>
  if (v === null || !s) return <>{bar}<main className="page"><div className="card">{t.linkNotFound}</div></main></>

  const d = v.deal, cur = d.currency
  const kindLabel = (k: string) => (t as any)['k_' + k] as string

  return (
    <>
      {bar}
      <main className="page stack">
        <div>
          <h2 style={{ fontSize: 22 }}>{t.hello(v.buyer.name)}</h2>
          <div className="mute">{t.yourCar}: <b style={{ color: 'var(--ink)' }}>{v.car.model}{v.car.year ? ` ${v.car.year}` : ''}</b>{v.car.plate ? ` · ${v.car.plate}` : ''}</div>
        </div>

        <section className="hero">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
            <div className="lbl">{t.buyoutToday}</div>
            <StatusBadge s={s} />
          </div>
          <div className="big num">{money(s.buyoutToday, cur)}</div>
          <Progress v={s.progress} />
          <div className="lbl" style={{ marginTop: 6 }}>{t.paidOf(money(s.principalPaid, cur), money(d.buyout_price, cur))}</div>
          <div className="meta">
            <div><span className="lbl">{t.paidUntil}</span><b>{fmtDate(s.paidUntil, lang)}</b></div>
            <div><span className="lbl">{t.totalPaid}</span><b className="num">{money(s.totalPaid, cur)}</b></div>
          </div>
        </section>

        <OwedCard d={d} s={s} />

        <section className="card">
          <h3 style={{ fontSize: 16, marginBottom: 8 }}>{t.yourPlan}</h3>
          {([
            [t.monthPrice, d.month_price], [t.weekPrice, d.week_price], [t.dayPrice, d.day_price],
          ] as [string, number | null][]).filter(([, x]) => x).map(([k, x]) => (
            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
              <span className="mute">{k}</span><b className="num">{money(x!, cur)}</b>
            </div>
          ))}
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '6px 0' }}>
            <span className="mute">{t.contract}</span><span className="num">{fmtDate(d.start_date, lang)} – {fmtDate(d.end_date, lang)}</span>
          </div>
        </section>

        {led && <ScheduleView l={led} cur={cur} />}

        <h3 style={{ fontSize: 16 }}>{t.history}</h3>
        <div className="list">
          {v.payments.length === 0 && <div className="li mute">{t.noPayments}</div>}
          {[...v.payments].reverse().map((p, i) => (
            <div className="li" key={i}>
              <div className="m"><b>{kindLabel(p.kind)}{p.periods > 1 && ['day', 'week', 'month'].includes(p.kind) ? ` ×${p.periods}` : ''}</b><div className="s">{fmtDate(p.paid_on, lang)}</div>{p.period_from && <div className="s">{periodText(p, cur, lang, t)}</div>}</div>
              <div className="a"><b className="num">{money(p.amount, p.currency)}</b>{p.days_covered ? <div className="s">{t.daysN(p.days_covered)}</div> : null}</div>
            </div>
          ))}
        </div>
        {v.penalties.length > 0 && <>
          <h3 style={{ fontSize: 16 }}>{t.penalties}</h3>
          <div className="list">
            {v.penalties.map((p, i) => (
              <div className="li" key={i}><div className="m">{p.reason || t.k_penalty}<div className="s">{fmtDate(p.imposed_on, lang)}</div></div><b className="num">{money(p.amount, cur)}</b></div>
            ))}
          </div>
        </>}
        <button className="btn btn-g noprint" onClick={() => window.print()}>{t.savePdf}</button>
      </main>
    </>
  )
}
