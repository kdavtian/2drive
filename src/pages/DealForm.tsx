import { useEffect, useState } from 'react'
import { sb, loadDeal, newToken } from '../supabase'
import { addMonths, todayISO, money, r2, Currency } from '../calc'
import { useLang } from '../i18n'
import { TopBar, fmtDate } from '../components/ui'
import { go } from '../App'

type V = Record<string, string>

const empty: V = {
  model: '', year: '', plate: '', vin: '', color: '', purchase_price: '', purchase_currency: 'AMD', purchase_date: todayISO(),
  seller_name: '', seller_phone: '', car_notes: '',
  buyer_name: '', buyer_phone: '', buyer_phone2: '',
  currency: 'AMD', start_date: todayISO(), months: '30', end_date: addMonths(todayISO(), 30),
  day_price: '', week_price: '', month_price: '', month_principal: '', buyout_price: '', down_payment: '0',
  maintenance_pct: '0', notes: '',
}

const n = (s: string) => (s.trim() === '' ? null : Number(s.replace(/[\s,]/g, '')))

export default function DealForm({ id }: { id?: string }) {
  const [t, lang] = useLang()
  const [v, setV] = useState<V>(empty)
  const [ids, setIds] = useState<{ car: string; buyer: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [tried, setTried] = useState(false)

  useEffect(() => {
    if (!id) return
    loadDeal(id).then(d => {
      const s = (x: unknown) => (x == null ? '' : String(x))
      const months = Math.max(1, Math.round((new Date(d.end_date).getTime() - new Date(d.start_date).getTime()) / (30.44 * 864e5)))
      setIds({ car: d.car_id, buyer: d.buyer_id })
      setV({
        model: d.car.model, year: s(d.car.year), plate: s(d.car.plate), vin: s(d.car.vin), color: s(d.car.color),
        purchase_price: s(d.car.purchase_price), purchase_currency: d.car.purchase_currency, purchase_date: s(d.car.purchase_date),
        seller_name: s(d.car.seller_name), seller_phone: s(d.car.seller_phone), car_notes: s(d.car.notes),
        buyer_name: d.buyer.name, buyer_phone: s(d.buyer.phone), buyer_phone2: s(d.buyer.phone2),
        currency: d.currency, start_date: d.start_date, months: String(months), end_date: d.end_date,
        day_price: s(d.day_price), week_price: s(d.week_price), month_price: s(d.month_price),
        month_principal: s(d.month_principal), buyout_price: s(d.buyout_price), down_payment: s(d.down_payment),
        maintenance_pct: s(d.maintenance_pct), notes: s(d.notes),
      })
    }).catch(e => setErr(e.message))
  }, [id])

  const set = (k: string, val: string) => setV(o => {
    const nv = { ...o, [k]: val }
    if ((k === 'start_date' || k === 'months') && nv.start_date && Number(nv.months) > 0) nv.end_date = addMonths(nv.start_date, Number(nv.months))
    return nv
  })

  const required = ['model', 'buyer_name', 'start_date', 'end_date', 'month_principal', 'buyout_price']
  const missing = (k: string) => tried && required.includes(k) && !v[k].trim()

  const buyout = n(v.buyout_price) ?? 0, down = n(v.down_payment) ?? 0, mp = n(v.month_principal) ?? 0
  const monthsToPay = mp > 0 ? Math.ceil(r2((buyout - down) / mp)) : 0
  const suggestMp = Number(v.months) > 0 && buyout > 0 ? Math.round((buyout - down) / Number(v.months)) : 0

  async function save() {
    setTried(true)
    if (required.some(k => !v[k].trim())) return
    setBusy(true); setErr('')
    try {
      const car = {
        model: v.model.trim(), year: n(v.year), plate: v.plate.trim().toUpperCase() || null, vin: v.vin.trim() || null, color: v.color.trim() || null,
        purchase_price: n(v.purchase_price), purchase_currency: v.purchase_currency as Currency, purchase_date: v.purchase_date || null,
        seller_name: v.seller_name.trim() || null, seller_phone: v.seller_phone.trim() || null, notes: v.car_notes.trim() || null,
      }
      const buyer = { name: v.buyer_name.trim(), phone: v.buyer_phone.trim() || null, phone2: v.buyer_phone2.trim() || null }
      const deal = {
        currency: v.currency, start_date: v.start_date, end_date: v.end_date,
        day_price: n(v.day_price), week_price: n(v.week_price), month_price: n(v.month_price),
        month_principal: n(v.month_principal), buyout_price: n(v.buyout_price), down_payment: n(v.down_payment) ?? 0,
        maintenance_pct: n(v.maintenance_pct) ?? 0, notes: v.notes.trim() || null,
      }
      if (id && ids) {
        const r1 = await sb.from('td_cars').update(car).eq('id', ids.car); if (r1.error) throw r1.error
        const r2_ = await sb.from('td_buyers').update(buyer).eq('id', ids.buyer); if (r2_.error) throw r2_.error
        const r3 = await sb.from('td_deals').update(deal).eq('id', id); if (r3.error) throw r3.error
        go('deal/' + id)
      } else {
        const c = await sb.from('td_cars').insert({ ...car, status: 'in_deal' }).select('id').single(); if (c.error) throw c.error
        const b = await sb.from('td_buyers').insert(buyer).select('id').single(); if (b.error) throw b.error
        const d = await sb.from('td_deals').insert({ ...deal, car_id: c.data.id, buyer_id: b.data.id, share_token: newToken() }).select('id').single(); if (d.error) throw d.error
        go('deal/' + d.data.id)
      }
    } catch (e: any) {
      setErr(e.message || t.error)
    } finally {
      setBusy(false)
    }
  }

  const F = ({ k, label, type = 'text', full, inputMode }: { k: string; label: string; type?: string; full?: boolean; inputMode?: 'numeric' | 'decimal' | 'tel' }) => (
    <label className={'f' + (full ? ' full' : '')}>
      <span>{label}{required.includes(k) ? ' *' : ''}</span>
      <input className={'in' + (missing(k) ? ' err' : '')} type={type} inputMode={inputMode} value={v[k]} onChange={e => set(k, e.target.value)} />
    </label>
  )
  const Cur = ({ k }: { k: string }) => (
    <div className="seg">{(['AMD', 'USD'] as const).map(c => <button key={c} type="button" className={v[k] === c ? 'on' : ''} onClick={() => set(k, c)}>{c === 'AMD' ? '֏ AMD' : '$ USD'}</button>)}</div>
  )

  return (
    <>
      <TopBar title={id ? t.edit : t.newDeal} back={id ? 'deal/' + id : ''} />
      <main className="page">
        <form className="form stack" onSubmit={e => { e.preventDefault(); save() }}>
          <section className="card stack">
            <h2>{t.car}</h2>
            <div className="grid">
              {F({ k: 'model', label: t.model, full: true })}
              {F({ k: 'year', label: t.year, inputMode: 'numeric' })}
              {F({ k: 'plate', label: t.plate })}
              {F({ k: 'color', label: t.color })}
              {F({ k: 'vin', label: t.vin })}
              {F({ k: 'purchase_price', label: t.purchasePrice, inputMode: 'decimal' })}
              {F({ k: 'purchase_date', label: t.purchaseDate, type: 'date' })}
              <div className="full">{Cur({ k: 'purchase_currency' })}</div>
              {F({ k: 'seller_name', label: t.sellerName })}
              {F({ k: 'seller_phone', label: t.sellerPhone, type: 'tel', inputMode: 'tel' })}
            </div>
          </section>

          <section className="card stack">
            <h2>{t.buyer}</h2>
            <div className="grid">
              {F({ k: 'buyer_name', label: t.buyerName, full: true })}
              {F({ k: 'buyer_phone', label: t.phone, type: 'tel', inputMode: 'tel' })}
              {F({ k: 'buyer_phone2', label: t.phone2, type: 'tel', inputMode: 'tel' })}
            </div>
          </section>

          <section className="card stack">
            <h2>{t.deal}</h2>
            <div>{Cur({ k: 'currency' })}</div>
            <div className="grid">
              {F({ k: 'start_date', label: t.startDate, type: 'date' })}
              {F({ k: 'months', label: t.months, inputMode: 'numeric' })}
              {F({ k: 'end_date', label: t.endDate, type: 'date', full: true })}
              {F({ k: 'buyout_price', label: t.buyoutPrice, inputMode: 'decimal' })}
              {F({ k: 'down_payment', label: t.downPayment, inputMode: 'decimal' })}
              {F({ k: 'month_price', label: t.monthPrice, inputMode: 'decimal' })}
              {F({ k: 'month_principal', label: t.monthPrincipal, inputMode: 'decimal' })}
              {F({ k: 'week_price', label: t.weekPrice, inputMode: 'decimal' })}
              {F({ k: 'day_price', label: t.dayPrice, inputMode: 'decimal' })}
              {F({ k: 'maintenance_pct', label: t.maintenancePct, inputMode: 'decimal', full: true })}
            </div>
            {!v.month_principal && suggestMp > 0 && (
              <button type="button" className="btn btn-g" onClick={() => set('month_principal', String(suggestMp))}>
                {t.monthPrincipal}: {money(suggestMp, v.currency)} ?
              </button>
            )}
            {monthsToPay > 0 && <div className="hint">{t.checkMath(monthsToPay, fmtDate(v.end_date, lang))}</div>}
            <label className="f"><span>{t.notes}</span><textarea className="in" value={v.notes} onChange={e => set('notes', e.target.value)} /></label>
          </section>

          {err && <div className="errbox">{err}</div>}
          {tried && required.some(k => !v[k].trim()) && <div className="errbox">{t.required}: * </div>}
          <button className="btn btn-p" style={{ width: '100%' }} disabled={busy}>{busy ? t.saving : t.save}</button>
        </form>
      </main>
    </>
  )
}
