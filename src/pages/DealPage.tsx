import { useCallback, useEffect, useMemo, useState } from 'react'
import { sb, loadDeal, Deal, newToken } from '../supabase'
import { summarize, schedule, splitPayment, suggestedAmount, toDealCurrency, money, todayISO, PayKind, Currency, Summary, cheapestCatchUp } from '../calc'
import { useLang } from '../i18n'
import { TopBar, StatusBadge, Progress, Sheet, DeleteBtn, fmtDate, fmtShort, telHref, waHref } from '../components/ui'
import { go } from '../App'

type Tab = 'pay' | 'pen' | 'sch' | 'info'

export const buyerUrl = (token: string) => `${location.origin}${location.pathname}#/d/${token}`

export default function DealPage({ id }: { id: string }) {
  const [t, lang] = useLang()
  const [d, setD] = useState<Deal | null>(null)
  const [err, setErr] = useState('')
  const [tab, setTab] = useState<Tab>('pay')
  const [sheet, setSheet] = useState<'' | 'pay' | 'pen' | 'share'>('')

  const reload = useCallback(() => loadDeal(id).then(setD).catch(e => setErr(e.message)), [id])
  useEffect(() => { reload() }, [reload])

  const s = useMemo(() => (d ? summarize(d, d.payments, d.penalties) : null), [d])
  const sch = useMemo(() => (d && s ? schedule(d, s.daysCovered) : []), [d, s])

  if (err) return <><TopBar back="" /><main className="page"><div className="errbox">{err}</div></main></>
  if (!d || !s) return <><TopBar back="" /><main className="page mute">{t.loading}</main></>

  const cur = d.currency
  const close = () => setSheet('')
  const kindLabel = (k: string) => (t as any)['k_' + k] as string

  async function run(p: PromiseLike<{ error: any }>) {
    const { error } = await p
    if (error) setErr(error.message)
    else reload()
  }

  return (
    <>
      <TopBar title={`${d.car.model}${d.car.plate ? ' · ' + d.car.plate : ''}`} back="" right={<a className="btn" href={`#/deal/${id}/edit`}>{t.edit}</a>} />
      <main className="page stack">
        <section className="hero">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
            <div className="lbl">{t.remaining}</div>
            <StatusBadge s={s} />
          </div>
          <div className="big num">{money(s.remaining, cur)}</div>
          <Progress v={s.progress} />
          <div className="lbl" style={{ marginTop: 6 }}>{t.paidOf(money(s.principalPaid, cur), money(d.buyout_price, cur))}</div>
          <div className="meta">
            <div><span className="lbl">{t.paidUntil}</span><b>{fmtDate(s.paidUntil, lang)}</b></div>
            <div><span className="lbl">{t.totalPaid}</span><b className="num">{money(s.totalPaid, cur)}</b></div>
            <div><span className="lbl">{t.income}</span><b className="num">{money(s.income, cur)}</b></div>
            <div><span className="lbl">{t.penaltiesDue}</span><b className="num">{money(s.penaltiesDue, cur)}</b></div>
          </div>
        </section>

        <OwedCard d={d} s={s} />

        <div className="btnrow">
          <button className="btn btn-p" onClick={() => setSheet('pay')}>＋ {t.addPayment}</button>
          <button className="btn btn-g" onClick={() => setSheet('pen')}>＋ {t.addPenalty}</button>
          <button className="btn btn-b" onClick={() => setSheet('share')}>↗ {t.share}</button>
        </div>

        <section className="card" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: 1 }}>
            <div className="small mute">{t.buyer}</div>
            <b>{d.buyer.name}</b>
            {d.buyer.phone && <div className="small num">{d.buyer.phone}{d.buyer.phone2 ? ' · ' + d.buyer.phone2 : ''}</div>}
          </div>
          {d.buyer.phone && <a className="btn btn-g" href={telHref(d.buyer.phone)}>☎</a>}
          {d.buyer.phone && <a className="btn btn-g" href={waHref(d.buyer.phone)} target="_blank" rel="noreferrer">WhatsApp</a>}
        </section>

        <div className="tabs" role="tablist">
          {([['pay', t.payments], ['pen', t.penalties], ['sch', t.scheduleTab], ['info', t.info]] as [Tab, string][]).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>

        {tab === 'pay' && (
          <div className="list">
            {d.payments.length === 0 && <div className="li mute">{t.noPayments}</div>}
            {[...d.payments].reverse().map(p => (
              <div className="li" key={p.id}>
                <div className="m">
                  <b>{kindLabel(p.kind)}{p.periods > 1 && ['day', 'week', 'month'].includes(p.kind) ? ` ×${p.periods}` : ''}</b>
                  <div className="s">{fmtDate(p.paid_on, lang)}{p.note ? ' · ' + p.note : ''}</div>
                </div>
                <div className="a">
                  <b className="num">{money(p.amount, p.currency)}</b>
                  <div className="s num">{t.principal} {money(p.principal, cur)}{p.days_covered ? ' · ' + t.daysN(p.days_covered) : ''}</div>
                </div>
                <DeleteBtn onConfirm={() => run(sb.from('td_payments').delete().eq('id', p.id))} />
              </div>
            ))}
          </div>
        )}

        {tab === 'pen' && (
          <div className="list">
            {d.penalties.length === 0 && <div className="li mute">{t.noPenalties}</div>}
            {d.penalties.map(p => (
              <div className="li" key={p.id} style={p.waived ? { opacity: .55 } : undefined}>
                <div className="m">
                  <b className="num" style={p.waived ? { textDecoration: 'line-through' } : undefined}>{money(p.amount, cur)}</b>
                  <div className="s">{fmtDate(p.imposed_on, lang)}{p.reason ? ' · ' + p.reason : ''}{p.waived ? ' · ' + t.waived : ''}</div>
                </div>
                <button className="btn btn-g" style={{ minHeight: 38, padding: '6px 10px' }}
                  onClick={() => run(sb.from('td_penalties').update({ waived: !p.waived, waived_on: p.waived ? null : todayISO() }).eq('id', p.id))}>
                  {p.waived ? t.unwaive : t.waive}
                </button>
                <DeleteBtn onConfirm={() => run(sb.from('td_penalties').delete().eq('id', p.id))} />
              </div>
            ))}
          </div>
        )}

        {tab === 'sch' && <ScheduleTable rows={sch} cur={cur} />}

        {tab === 'info' && (
          <section className="card stack">
            <Info d={d} s={s} />
            <div className="small mute">{t.dealStatus}</div>
            <div className="btnrow">
              {d.status !== 'completed' && <button className="btn btn-g" onClick={() => run(sb.from('td_deals').update({ status: 'completed' }).eq('id', id))}>{t.markCompleted}</button>}
              {d.status !== 'active' && <button className="btn btn-g" onClick={() => run(sb.from('td_deals').update({ status: 'active' }).eq('id', id))}>{t.markActive}</button>}
              {d.status !== 'cancelled' && <button className="btn btn-g" onClick={() => run(sb.from('td_deals').update({ status: 'cancelled' }).eq('id', id))}>{t.markCancelled}</button>}
            </div>
            <div style={{ textAlign: 'right' }}>
              <DeleteBtn label={t.delete} onConfirm={async () => {
                const r = await sb.from('td_cars').delete().eq('id', d.car_id)
                if (r.error) setErr(r.error.message); else go('')
              }} />
            </div>
          </section>
        )}
      </main>

      {sheet === 'pay' && <PaymentSheet d={d} s={s} onClose={close} onSaved={() => { close(); reload() }} />}
      {sheet === 'pen' && <PenaltySheet d={d} onClose={close} onSaved={() => { close(); reload() }} />}
      {sheet === 'share' && <ShareSheet d={d} onClose={close} onChanged={reload} />}
    </>
  )
}

export function OwedCard({ d, s }: { d: Pick<Deal, 'currency' | 'day_price' | 'week_price' | 'month_price'>; s: Summary }) {
  const [t] = useLang()
  if (s.status !== 'late' && s.status !== 'due' && s.penaltiesDue <= 0) return null
  const cur = d.currency
  const opts: string[] = []
  if (s.owedDays > 0) {
    if (d.day_price) opts.push(`${t.orDays(s.owedDays)} = ${money(s.catchUp.day, cur)}`)
    if (d.week_price) opts.push(`${t.orWeeks(Math.ceil(s.owedDays / 7))} = ${money(s.catchUp.week, cur)}`)
    if (d.month_price) opts.push(`${t.orMonths(Math.ceil(s.owedDays / 30))} = ${money(s.catchUp.month, cur)}`)
  }
  return (
    <section className={'card owed' + (s.status === 'due' ? ' due' : '')}>
      {s.owedDays > 0 && <>
        <div className="small mute">{t.owedNow}</div>
        <div style={{ fontSize: 24, fontWeight: 800 }} className="num">{money(cheapestCatchUp(s), cur)}</div>
        {opts.length > 0 && <div className="small mute">{t.catchUpBy} {opts.join(' · ')}</div>}
      </>}
      {s.penaltiesDue > 0 && <div style={{ marginTop: 6 }}>{t.penaltiesDue}: <b className="num">{money(s.penaltiesDue, cur)}</b></div>}
    </section>
  )
}

export function ScheduleTable({ rows, cur }: { rows: ReturnType<typeof schedule>; cur: Currency }) {
  const [t] = useLang()
  const color: Record<string, string> = { paid: 'var(--ok)', partial: 'var(--warn)', due: 'var(--warn)', late: 'var(--bad)', future: 'var(--line)' }
  const firstOpen = rows.findIndex(r => r.state !== 'paid')
  return (
    <div className="list" style={{ overflowX: 'auto' }}>
      <table className="sch">
        <colgroup><col className="c1" /><col className="c2" /><col className="c3" /><col className="c4" /></colgroup>
        <thead><tr><th>{t.month}</th><th>{t.period}</th><th className="n">{t.leftAfter}</th><th></th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.n} className={i === firstOpen ? 'cur' : ''}>
              <td className="num">{r.n}</td>
              <td className="num">{fmtShort(r.from)}</td>
              <td className="n num">{money(r.principalAfter, cur)}</td>
              <td><span className="dot" style={{ background: color[r.state] }} />{(t as any)['st_' + r.state]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Info({ d, s }: { d: Deal; s: Summary }) {
  const [t, lang] = useLang()
  const rows: [string, string][] = [
    [t.startDate, fmtDate(d.start_date, lang)],
    [t.endDate, fmtDate(d.end_date, lang)],
    [t.buyoutPrice, money(d.buyout_price, d.currency)],
    [t.downPayment, money(d.down_payment, d.currency)],
    [t.monthPrice, d.month_price ? money(d.month_price, d.currency) : '—'],
    [t.monthPrincipal, money(d.month_principal, d.currency)],
    [t.weekPrice, d.week_price ? money(d.week_price, d.currency) : '—'],
    [t.dayPrice, d.day_price ? money(d.day_price, d.currency) : '—'],
    [t.maintenancePct, `${Number(d.maintenance_pct)}%`],
    [t.purchasePrice, d.car.purchase_price ? money(d.car.purchase_price, d.car.purchase_currency) : '—'],
    [t.purchaseDate, fmtDate(d.car.purchase_date, lang)],
    [t.seller, [d.car.seller_name, d.car.seller_phone].filter(Boolean).join(' · ') || '—'],
    [t.vin, d.car.vin || '—'],
    [t.color, d.car.color || '—'],
    [t.months, String(s.totalMonths)],
  ]
  return (
    <div>
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
          <span className="mute">{k}</span><span className="num" style={{ textAlign: 'right' }}>{v}</span>
        </div>
      ))}
      {d.notes && <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{d.notes}</p>}
    </div>
  )
}

function PaymentSheet({ d, s, onClose, onSaved }: { d: Deal; s: Summary; onClose: () => void; onSaved: () => void }) {
  const [t] = useLang()
  const firstKind: PayKind = d.payments.length === 0 && Number(d.down_payment) > 0 ? 'down' : d.month_price ? 'month' : d.week_price ? 'week' : 'day'
  const [kind, setKind] = useState<PayKind>(firstKind)
  const [periods, setPeriods] = useState(1)
  const [payCur, setPayCur] = useState<Currency>(d.currency)
  const [fx, setFx] = useState('')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [amount, setAmount] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const fxN = Number(fx.replace(',', '.')) || null
  const sugDeal = suggestedAmount(d, kind, periods, s.remaining, s.penaltiesDue)
  // show suggestion in the payment currency
  const sug = payCur === d.currency ? sugDeal : fxN ? (payCur === 'USD' ? sugDeal / fxN : sugDeal * fxN) : 0
  useEffect(() => { if (!touched) setAmount(sug ? String(Math.round(sug * 100) / 100) : '') }, [sug, touched])

  const amt = Number(amount.replace(/[\s,]/g, '')) || 0
  let preview: ReturnType<typeof splitPayment> | null = null
  let amtDeal = 0
  try {
    amtDeal = toDealCurrency(amt, payCur, d.currency, fxN)
    preview = splitPayment(d, kind, periods, amtDeal, s.remaining)
  } catch { preview = null }

  async function save() {
    if (!amt) return
    if (payCur !== d.currency && !fxN) { setErr(t.fxNeeded); return }
    setBusy(true); setErr('')
    const sp = splitPayment(d, kind, periods, amtDeal, s.remaining)
    const { error } = await sb.from('td_payments').insert({
      deal_id: d.id, paid_on: date, kind, periods: ['day', 'week', 'month'].includes(kind) ? periods : 1,
      amount: amt, currency: payCur, fx_rate: payCur !== d.currency ? fxN : null, amount_deal: amtDeal,
      principal: sp.principal, income: sp.income, days_covered: sp.days, note: note.trim() || null,
    })
    setBusy(false)
    if (error) setErr(error.message); else onSaved()
  }

  const kinds: PayKind[] = ['month', 'week', 'day', 'down', 'buyout', 'penalty', 'other']
  return (
    <Sheet title={t.addPayment} onClose={onClose}>
      <div className="stack">
        <div className="seg">
          {kinds.map(k => <button key={k} className={kind === k ? 'on' : ''} onClick={() => { setKind(k); setPeriods(1); setTouched(false) }}>{(t as any)['k_' + k]}</button>)}
        </div>
        {['day', 'week', 'month'].includes(kind) && (
          <div className="seg" aria-label={t.count}>
            {(kind === 'day' ? [1, 2, 3, 5, 7] : kind === 'week' ? [1, 2, 3, 4] : [1, 2, 3, 6]).map(n => (
              <button key={n} className={periods === n ? 'on' : ''} onClick={() => { setPeriods(n); setTouched(false) }}>×{n}</button>
            ))}
          </div>
        )}
        <div className="grid">
          <label className="f full"><span>{t.amount}</span>
            <input className="in num" inputMode="decimal" style={{ fontSize: 22, fontWeight: 800 }} value={amount} onChange={e => { setAmount(e.target.value); setTouched(true) }} />
          </label>
          <div className="full seg">{(['AMD', 'USD'] as const).map(c => <button key={c} className={payCur === c ? 'on' : ''} onClick={() => { setPayCur(c); setTouched(false) }}>{c === 'AMD' ? '֏ AMD' : '$ USD'}</button>)}</div>
          {payCur !== d.currency && (
            <label className="f full"><span>{t.fxRate}</span><input className="in" inputMode="decimal" value={fx} onChange={e => setFx(e.target.value)} placeholder="386.50" /></label>
          )}
          <label className="f"><span>{t.date}</span><input className="in" type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
          <label className="f"><span>{t.note}</span><input className="in" value={note} onChange={e => setNote(e.target.value)} /></label>
        </div>
        {preview && amt > 0 && (
          <div className="hint">
            {t.principal}: <b>{money(preview.principal, d.currency)}</b> · {t.income_word}: <b>{money(preview.income, d.currency)}</b>
            {preview.days ? <> · {t.covers}: <b>{t.daysN(preview.days)}</b></> : null}
            {payCur !== d.currency && <> · = {money(amtDeal, d.currency)}</>}
          </div>
        )}
        {err && <div className="errbox">{err}</div>}
        <button className="btn btn-p" style={{ width: '100%' }} disabled={busy || !amt} onClick={save}>{busy ? t.saving : t.save}</button>
      </div>
    </Sheet>
  )
}

function PenaltySheet({ d, onClose, onSaved }: { d: Deal; onClose: () => void; onSaved: () => void }) {
  const [t] = useLang()
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const amt = Number(amount.replace(/[\s,]/g, '')) || 0
  async function save() {
    setBusy(true)
    const { error } = await sb.from('td_penalties').insert({ deal_id: d.id, amount: amt, imposed_on: date, reason: reason.trim() || null })
    setBusy(false)
    if (error) setErr(error.message); else onSaved()
  }
  return (
    <Sheet title={t.addPenalty} onClose={onClose}>
      <div className="stack">
        <label className="f"><span>{t.amount} ({d.currency})</span><input className="in num" inputMode="decimal" style={{ fontSize: 22, fontWeight: 800 }} value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <div className="grid">
          <label className="f"><span>{t.date}</span><input className="in" type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
          <label className="f"><span>{t.reason}</span><input className="in" value={reason} onChange={e => setReason(e.target.value)} /></label>
        </div>
        {err && <div className="errbox">{err}</div>}
        <button className="btn btn-p" style={{ width: '100%' }} disabled={busy || !amt} onClick={save}>{busy ? t.saving : t.save}</button>
      </div>
    </Sheet>
  )
}

function ShareSheet({ d, onClose, onChanged }: { d: Deal; onClose: () => void; onChanged: () => void }) {
  const [t] = useLang()
  const [copied, setCopied] = useState(false)
  const [token, setToken] = useState(d.share_token)
  const [ask, setAsk] = useState(false)
  const url = buyerUrl(token)
  const msg = `${d.buyer.name}, ${d.car.model} ${d.car.plate ?? ''} — ${url}`
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { /* ignore */ }
  }
  async function rotate() {
    const nt = newToken()
    const { error } = await sb.from('td_deals').update({ share_token: nt }).eq('id', d.id)
    if (!error) { setToken(nt); onChanged() }
  }
  return (
    <Sheet title={t.share} onClose={onClose}>
      <div className="stack">
        <input className="in small" readOnly value={url} onFocus={e => e.currentTarget.select()} />
        <div className="btnrow">
          <button className="btn btn-b" onClick={copy}>{copied ? t.copied : t.copy}</button>
          {d.buyer.phone && <a className="btn btn-p" href={waHref(d.buyer.phone, msg)} target="_blank" rel="noreferrer">{t.sendWhatsApp}</a>}
          <a className="btn btn-g" href={url} target="_blank" rel="noreferrer">↗</a>
        </div>
        {!ask
          ? <button className="btn btn-g" onClick={() => setAsk(true)}>↻ {t.newLink}</button>
          : <div className="btnrow"><button className="btn btn-x" onClick={() => { setAsk(false); rotate() }}>↻ {t.yes}</button><button className="btn btn-g" onClick={() => setAsk(false)}>{t.no}</button></div>}
      </div>
    </Sheet>
  )
}
