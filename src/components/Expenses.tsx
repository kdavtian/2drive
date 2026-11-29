import { useState } from 'react'
import { sb, Deal } from '../supabase'
import { expenseSplit, profit, money, todayISO, daysBetween, ExpenseKind, Currency } from '../calc'
import { useLang } from '../i18n'
import { Sheet, DeleteBtn, fmtDate } from './ui'

const KINDS: ExpenseKind[] = ['maintenance', 'insurance', 'kasko', 'guyqahark', 'repair', 'registration', 'purchase_extra', 'fine', 'other']
const HAS_VALIDITY: ExpenseKind[] = ['insurance', 'kasko', 'guyqahark']

export function ExpensesTab({ d, onChanged, onError }: { d: Deal; onChanged: () => void; onError: (m: string) => void }) {
  const [t, lang] = useLang()
  const [open, setOpen] = useState(false)
  const exps = d.car.expenses ?? []
  const cur = d.currency
  const pr = profit(d, d.payments, exps, { price: d.car.purchase_price, currency: d.car.purchase_currency })
  const today = todayISO()

  async function run(p: PromiseLike<{ error: any }>) {
    const { error } = await p
    if (error) onError(error.message); else onChanged()
  }

  const row = (label: string, v: string, cls = '') => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
      <span className="mute" style={{ flex: 1 }}>{label}</span><b className={'num ' + cls} style={{ flex: 'none', textAlign: 'right' }}>{v}</b>
    </div>
  )

  return (
    <div className="stack">
      <section className="card">
        <h3 style={{ fontSize: 16, marginBottom: 6 }}>{t.profitTitle}</h3>
        {row(t.received, money(pr.received, cur))}
        {row(t.carCost, pr.carCost == null ? '—' : '−' + money(pr.carCost, cur))}
        {row(t.myExpenses, '−' + money(pr.myExpenses, cur))}
        {pr.netSoFar != null ? <>
          {row(t.netSoFar, (pr.netSoFar > 0 ? '+' : '') + money(pr.netSoFar, cur), pr.netSoFar < 0 ? 'neg' : 'pos')}
          {row(t.expectedEnd, (pr.expectedAtEnd! > 0 ? '+' : '') + money(pr.expectedAtEnd!, cur), pr.expectedAtEnd! < 0 ? 'neg' : 'pos')}
          {pr.roiSoFar != null && row(t.roi, `${pr.roiSoFar > 0 ? '+' : ''}${pr.roiSoFar.toFixed(1)}%`, pr.roiSoFar < 0 ? 'neg' : 'pos')}
        </> : <div className="small mute" style={{ marginTop: 6 }}>{t.needPurchase}</div>}
      </section>

      {(pr.buyerOwes > 0 || pr.iOwe > 0) && (
        <section className="card owed due">
          {pr.buyerOwes > 0 && <div>{t.buyerOwesMe}: <b className="num">{money(pr.buyerOwes, cur)}</b></div>}
          {pr.iOwe > 0 && <div>{t.iOweBuyer}: <b className="num">{money(pr.iOwe, cur)}</b></div>}
        </section>
      )}

      <button className="btn btn-p" onClick={() => setOpen(true)}>＋ {t.addExpense}</button>

      <div className="list">
        {exps.length === 0 && <div className="li mute">{t.noExpenses}</div>}
        {exps.map(e => {
          const sp = expenseSplit(e, cur)
          const pending = sp.buyerOwes > 0 || sp.iOwe > 0
          const hasShare = e.paid_by === 'me' ? sp.buyers > 0 : sp.mine > 0
          const left = e.valid_until ? daysBetween(today, e.valid_until) : null
          return (
            <div className="li" key={e.id} style={{ alignItems: 'flex-start' }}>
              <div className="m">
                <b>{(t as any)['e_' + e.kind]}</b>
                <div className="s">{fmtDate(e.spent_on, lang)} · {e.paid_by === 'me' ? t.paidMe : t.paidBuyer}{e.note ? ' · ' + e.note : ''}</div>
                <div className="s">
                  {t.myPart} {money(sp.mine, cur)} · {t.buyerPart} {money(sp.buyers, cur)}
                </div>
                {e.valid_until && (
                  <div className="s" style={{ color: left != null && left < 0 ? 'var(--bad)' : left != null && left <= 30 ? 'var(--warn)' : undefined }}>
                    {left != null && left < 0 ? t.expired + ' · ' : ''}{t.validUntil} {fmtDate(e.valid_until, lang)}
                  </div>
                )}
                {pending && <div className="s" style={{ color: 'var(--warn)', fontWeight: 700 }}>{sp.buyerOwes > 0 ? `${t.buyerOwesMe} ${money(sp.buyerOwes, cur)}` : `${t.iOweBuyer} ${money(sp.iOwe, cur)}`}</div>}
                {hasShare && (
                  <button className={'chip' + (e.settled ? ' on' : '')} style={{ marginTop: 6, minHeight: 34, padding: '4px 12px' }}
                    onClick={() => run(sb.from('td_expenses').update({ settled: !e.settled, settled_on: e.settled ? null : todayISO() }).eq('id', e.id))}>
                    {e.settled ? '✓ ' + t.settledLbl : t.markSettled}
                  </button>
                )}
              </div>
              <div className="a"><b className="num">{money(e.amount, e.currency)}</b></div>
              <DeleteBtn onConfirm={() => run(sb.from('td_expenses').delete().eq('id', e.id))} />
            </div>
          )
        })}
      </div>

      {open && <ExpenseSheet d={d} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); onChanged() }} />}
    </div>
  )
}

function ExpenseSheet({ d, onClose, onSaved }: { d: Deal; onClose: () => void; onSaved: () => void }) {
  const [t] = useLang()
  const [kind, setKind] = useState<ExpenseKind>('maintenance')
  const [amount, setAmount] = useState('')
  const [cur, setCur] = useState<Currency>(d.currency)
  const [fx, setFx] = useState('')
  const [date, setDate] = useState(todayISO())
  const [paidBy, setPaidBy] = useState<'me' | 'buyer'>('me')
  const [pct, setPct] = useState(String(Number(d.maintenance_pct) || 0))
  const [charge, setCharge] = useState(false)
  const [valid, setValid] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const pickKind = (k: ExpenseKind) => {
    setKind(k)
    setPct(k === 'maintenance' ? String(Number(d.maintenance_pct) || 0) : '100')
    setCharge(false)
  }
  const amt = Number(amount.replace(/[\s,]/g, '')) || 0
  const fxN = Number(fx.replace(',', '.')) || null
  const pctN = Math.max(0, Math.min(100, Number(pct) || 0))
  const preview = amt > 0 ? expenseSplit({ spent_on: date, kind, amount: amt, currency: cur, fx_rate: fxN, paid_by: paidBy, my_pct: pctN, charge_to_buyer: charge, settled: false }, d.currency) : null

  async function save() {
    if (!amt) return
    if (cur !== d.currency && !fxN) { setErr(t.fxNeeded); return }
    setBusy(true); setErr('')
    const { error } = await sb.from('td_expenses').insert({
      car_id: d.car_id, deal_id: d.id, spent_on: date, kind, amount: amt, currency: cur, fx_rate: cur !== d.currency ? fxN : null,
      paid_by: paidBy, my_pct: charge ? 0 : pctN, charge_to_buyer: charge, valid_until: valid || null, note: note.trim() || null,
    })
    setBusy(false)
    if (error) setErr(error.message); else onSaved()
  }

  return (
    <Sheet title={t.addExpense} onClose={onClose}>
      <div className="stack">
        <div className="seg">{KINDS.map(k => <button key={k} className={kind === k ? 'on' : ''} onClick={() => pickKind(k)}>{(t as any)['e_' + k]}</button>)}</div>
        <label className="f"><span>{t.amount}</span>
          <input className="in num" inputMode="decimal" style={{ fontSize: 22, fontWeight: 800 }} value={amount} onChange={e => setAmount(e.target.value)} />
        </label>
        <div className="seg">{(['AMD', 'USD'] as const).map(c => <button key={c} className={cur === c ? 'on' : ''} onClick={() => setCur(c)}>{c === 'AMD' ? '֏ AMD' : '$ USD'}</button>)}</div>
        {cur !== d.currency && <label className="f"><span>{t.fxRate}</span><input className="in" inputMode="decimal" value={fx} onChange={e => setFx(e.target.value)} placeholder="386.50" /></label>}
        <div>
          <div className="small mute" style={{ marginBottom: 4 }}>{t.paidBy}</div>
          <div className="seg">
            <button className={paidBy === 'me' ? 'on' : ''} onClick={() => setPaidBy('me')}>{t.paidMe}</button>
            <button className={paidBy === 'buyer' ? 'on' : ''} onClick={() => setPaidBy('buyer')}>{t.paidBuyer}</button>
          </div>
        </div>
        <label className="f" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <input type="checkbox" checked={charge} onChange={e => setCharge(e.target.checked)} style={{ width: 22, height: 22 }} />
          <span style={{ margin: 0, fontSize: 15, color: 'var(--ink)' }}>{t.chargeBuyer}</span>
        </label>
        <div className="grid">
          {!charge && <label className="f"><span>{t.myPct}</span><input className="in" inputMode="decimal" value={pct} onChange={e => setPct(e.target.value)} /></label>}
          <label className="f"><span>{t.date}</span><input className="in" type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
          {HAS_VALIDITY.includes(kind) && <label className="f"><span>{t.validUntil}</span><input className="in" type="date" value={valid} onChange={e => setValid(e.target.value)} /></label>}
          <label className="f full"><span>{t.note}</span><input className="in" value={note} onChange={e => setNote(e.target.value)} /></label>
        </div>
        {preview && (
          <div className="hint">
            {t.myPart}: <b>{money(preview.mine, d.currency)}</b> · {t.buyerPart}: <b>{money(preview.buyers, d.currency)}</b>
            {preview.buyerOwes > 0 && <><br />→ {t.buyerOwesMe}: <b>{money(preview.buyerOwes, d.currency)}</b></>}
            {preview.iOwe > 0 && <><br />→ {t.iOweBuyer}: <b>{money(preview.iOwe, d.currency)}</b></>}
          </div>
        )}
        {err && <div className="errbox">{err}</div>}
        <button className="btn btn-p" style={{ width: '100%' }} disabled={busy || !amt} onClick={save}>{busy ? t.saving : t.save}</button>
      </div>
    </Sheet>
  )
}
