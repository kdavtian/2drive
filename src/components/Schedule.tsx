import { Fragment, useState } from 'react'
import type { Ledger, Currency } from '../calc'
import { money, shortMoney, todayISO } from '../calc'
import { useLang } from '../i18n'
import { fmtShort } from './ui'

const sign = (n: number, cur: Currency) => (n > 0 ? '+' : '') + money(n, cur)
const tone = (n: number) => (n < -0.5 ? 'neg' : n > 0.5 ? 'pos' : '')

/** Plan vs actual: totals to date, month rows with ±, and a day grid per month. */
export function ScheduleView({ l, cur }: { l: Ledger; cur: Currency }) {
  const [t] = useLang()
  const today = todayISO()
  const curIdx = Math.max(0, l.months.findIndex(m => m.from <= today && today <= m.to))
  const firstOpen = l.months.findIndex(m => m.state !== 'paid')
  const [open, setOpen] = useState<number | null>(l.months.length ? (today >= (l.months[0]?.from ?? '') ? curIdx : 0) : null)
  const rate = l.months[0]?.days[0]?.plan ?? 0

  return (
    <div className="stack">
      <section className="card ledger-top">
        <div className="lt-row"><span>{t.planToDate}</span><b className="num">{money(l.planToDate, cur)}</b></div>
        <div className="lt-row"><span>{t.collected}</span><b className="num">{money(l.paidToDate, cur)}</b></div>
        <div className={'lt-row lt-diff ' + tone(l.diffToDate)}><span>{t.difference}</span><b className="num">{sign(l.diffToDate, cur)}</b></div>
        <div className="small mute" style={{ marginTop: 6 }}>{t.daysPaidLeft(l.daysPaid, l.daysLeft)} · {t.perDay(money(rate, cur))}</div>
      </section>

      <div className="small mute">{t.tapMonth}</div>
      <div className="list" style={{ overflow: 'hidden' }}>
        <table className="sch ledger">
          <colgroup><col className="l1" /><col className="l2" /><col className="l3" /><col className="l4" /><col className="l5" /></colgroup>
          <thead><tr><th>#</th><th>{t.date}</th><th className="n">{t.planCol}</th><th className="n">{t.paidCol}</th><th className="n">±</th></tr></thead>
          <tbody>
            {l.downPlan > 0 && (
              <tr className="down">
                <td>0</td><td>{t.k_down}</td>
                <td className="n num">{shortMoney(l.downPlan).replace('+', '')}</td>
                <td className="n num">{shortMoney(l.downPaid).replace('+', '')}</td>
                <td className={'n num ' + tone(l.downPaid - l.downPlan)}>{l.downPaid - l.downPlan === 0 ? '✓' : shortMoney(l.downPaid - l.downPlan)}</td>
              </tr>
            )}
            {l.months.map((m, i) => (
              <Fragment key={m.n}>
                <tr className={'mrow s-' + m.state + (i === firstOpen ? ' cur' : '') + (open === i ? ' open' : '')}
                  onClick={() => setOpen(open === i ? null : i)} tabIndex={0}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(open === i ? null : i) } }}
                  aria-expanded={open === i}>
                  <td className="num"><span className="chev">{open === i ? '▾' : '▸'}</span>{m.n}</td>
                  <td className="num">{fmtShort(m.from)}</td>
                  <td className="n num">{shortMoney(m.plan).replace('+', '')}</td>
                  <td className="n num">{m.paid ? shortMoney(m.paid).replace('+', '') : '—'}</td>
                  <td className={'n num ' + tone(m.diff)}>{m.state === 'future' && !m.paid ? '' : m.diff === 0 && m.paid ? '✓' : shortMoney(m.diff)}</td>
                </tr>
                {open === i && (
                  <tr className="days-row"><td colSpan={5}>
                    <div className="daygrid">
                      {m.days.map(dc => (
                        <div key={dc.i} className={'dc d-' + dc.state}>
                          <span className="dd">{fmtShort(dc.date).slice(0, 5)}</span>
                          <span className="dv num">{dc.state === 'future' ? '' : dc.state === 'part' ? shortMoney(dc.paid).replace('+', '') : dc.state === 'paid' && Math.abs(dc.diff) < 1 ? '✓' : shortMoney(dc.diff)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="legend small">
                      <span><i className="d-paid" />{t.d_paid}</span><span><i className="d-part" />{t.d_part}</span><span><i className="d-late" />{t.d_late}</span>
                      <span><i className="d-today" />{t.d_today}</span><span><i className="d-future" />{t.d_future}</span>
                    </div>
                    <div className="small mute" style={{ marginTop: 4 }}>{t.leftAfter}: <b className="num">{money(m.principalAfter, cur)}</b></div>
                  </td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
