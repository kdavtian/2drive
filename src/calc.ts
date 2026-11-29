// All money rules for 2drive live here, so the admin app, the buyer link and the tests agree.
//
// Rules (locked with the owner, 29 Nov 2026):
// - Principal is fixed per period, based on the deal's monthly principal (e.g. 130,000 AMD).
//   A month covers 30 days, a week 7, a day 1. Principal per day = monthly principal / 30.
// - Whatever a payment brings above its principal is the owner's income
//   (so weekly / daily payments earn more for the owner and monthly is cheapest for the buyer).
// - Down payment and buyout payments are 100% principal.
// - Remaining buyout = buyout price - all principal paid (down payment included).
// - Penalties are added by hand, can be waived, and are 100% income when paid.
// - "Paid up to" = start date + all days covered by day / week / month payments.

export type Currency = 'AMD' | 'USD'
export type PayKind = 'down' | 'day' | 'week' | 'month' | 'buyout' | 'penalty' | 'other'

export interface DealTerms {
  currency: Currency
  start_date: string
  end_date: string
  day_price: number | null
  week_price: number | null
  month_price: number | null
  month_principal: number
  buyout_price: number
  down_payment: number
  status?: string
}

export interface PaymentRow {
  paid_on: string
  kind: PayKind
  periods: number
  amount: number
  currency: Currency
  amount_deal: number
  principal: number
  income: number
  days_covered: number
}

export interface PenaltyRow {
  imposed_on: string
  amount: number
  reason: string | null
  waived: boolean
}

export const DAYS: Record<string, number> = { day: 1, week: 7, month: 30 }

export const r2 = (n: number) => Math.round(n * 100) / 100
const num = (v: unknown) => (v == null || v === '' ? 0 : Number(v))

/** Price the app suggests for a payment of this kind. */
export function suggestedAmount(d: DealTerms, kind: PayKind, periods: number, remaining: number, penaltiesDue: number): number {
  if (kind === 'day') return num(d.day_price) * periods
  if (kind === 'week') return num(d.week_price) * periods
  if (kind === 'month') return num(d.month_price) * periods
  if (kind === 'down') return num(d.down_payment)
  if (kind === 'buyout') return remaining
  if (kind === 'penalty') return penaltiesDue
  return 0
}

/** Convert a payment to the deal currency. fx = AMD for 1 USD. */
export function toDealCurrency(amount: number, payCur: Currency, dealCur: Currency, fx: number | null): number {
  if (payCur === dealCur) return r2(amount)
  if (!fx || fx <= 0) throw new Error('fx')
  return payCur === 'USD' ? r2(amount * fx) : r2(amount / fx)
}

/** Split one payment into principal / income / days covered. */
export function splitPayment(d: DealTerms, kind: PayKind, periods: number, amountDeal: number, remainingBefore: number) {
  let principal = 0
  let days = 0
  if (kind === 'day' || kind === 'week' || kind === 'month') {
    days = DAYS[kind] * periods
    principal = kind === 'month' ? num(d.month_principal) * periods : r2((num(d.month_principal) * days) / 30)
  } else if (kind === 'down' || kind === 'buyout') {
    principal = amountDeal
  }
  // never pay more principal than the payment itself, or than what is left on the car
  principal = r2(Math.max(0, Math.min(principal, amountDeal, Math.max(0, remainingBefore))))
  return { principal, income: r2(amountDeal - principal), days }
}

// ---- dates (pure ISO yyyy-mm-dd, timezone safe) ----
export const parseD = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
export const fmtISO = (t: number) => new Date(t).toISOString().slice(0, 10)
export const addDays = (s: string, n: number) => fmtISO(parseD(s) + n * 86400000)
export const daysBetween = (a: string, b: string) => Math.round((parseD(b) - parseD(a)) / 86400000)
export const addMonths = (s: string, n: number) => {
  const t = new Date(parseD(s))
  const day = t.getUTCDate()
  t.setUTCDate(1)
  t.setUTCMonth(t.getUTCMonth() + n)
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()
  t.setUTCDate(Math.min(day, last))
  return fmtISO(t.getTime())
}
export const todayISO = () => {
  const n = new Date()
  return fmtISO(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()))
}

export type Status = 'done' | 'cancelled' | 'ahead' | 'ok' | 'due' | 'late'

export interface Summary {
  totalPaid: number
  principalPaid: number
  income: number
  remaining: number
  progress: number
  daysCovered: number
  paidUntil: string // first day NOT yet covered (next due date)
  status: Status
  daysLate: number // >0 when late (days including today not paid)
  daysAhead: number
  owedDays: number // days to pay to be on track today (including today)
  catchUp: { day: number; week: number; month: number } // cheapest amounts to be paid up to today
  penaltiesTotal: number
  penaltiesPaid: number
  penaltiesDue: number
  buyoutToday: number // remaining + unpaid penalties
  totalMonths: number
  plannedEnd: string
}

export function summarize(d: DealTerms, pays: PaymentRow[], pens: PenaltyRow[], today = todayISO()): Summary {
  const totalPaid = r2(pays.reduce((s, p) => s + num(p.amount_deal), 0))
  const principalPaid = r2(pays.reduce((s, p) => s + num(p.principal), 0))
  const income = r2(pays.reduce((s, p) => s + num(p.income), 0))
  const daysCovered = pays.reduce((s, p) => s + num(p.days_covered), 0)
  const remaining = r2(Math.max(0, num(d.buyout_price) - principalPaid))
  const progress = num(d.buyout_price) > 0 ? Math.min(1, principalPaid / num(d.buyout_price)) : 0
  const paidUntil = addDays(d.start_date, daysCovered)
  const penaltiesTotal = r2(pens.filter(p => !p.waived).reduce((s, p) => s + num(p.amount), 0))
  const penaltiesPaid = r2(pays.filter(p => p.kind === 'penalty').reduce((s, p) => s + num(p.amount_deal), 0))
  const penaltiesDue = r2(Math.max(0, penaltiesTotal - penaltiesPaid))
  const gap = daysBetween(paidUntil, today) // >0: days not covered before today
  const owedDays = Math.max(0, gap + 1) // today must be covered too
  const daysLate = Math.max(0, gap)
  const daysAhead = Math.max(0, -gap)
  let status: Status
  if (d.status === 'cancelled') status = 'cancelled'
  else if (remaining <= 0 || d.status === 'completed') status = 'done'
  else if (today < d.start_date) status = 'ahead'
  else if (gap > 0) status = 'late'
  else if (gap === 0) status = 'due'
  else if (daysAhead >= 7) status = 'ahead'
  else status = 'ok'
  const catchUp = {
    day: owedDays * num(d.day_price),
    week: Math.ceil(owedDays / 7) * num(d.week_price),
    month: Math.ceil(owedDays / 30) * num(d.month_price),
  }
  const afterDown = num(d.buyout_price) - num(d.down_payment)
  const totalMonths = num(d.month_principal) > 0 ? Math.ceil(r2(afterDown / num(d.month_principal))) : 0
  return {
    totalPaid, principalPaid, income, remaining, progress, daysCovered, paidUntil, status,
    daysLate, daysAhead, owedDays: status === 'done' || status === 'cancelled' ? 0 : owedDays, catchUp,
    penaltiesTotal, penaltiesPaid, penaltiesDue, buyoutToday: r2(remaining + penaltiesDue),
    totalMonths, plannedEnd: d.end_date,
  }
}

export interface PeriodRow {
  n: number
  from: string
  to: string // inclusive
  principalAfter: number // planned remaining buyout after this month is paid
  state: 'paid' | 'partial' | 'due' | 'late' | 'future'
  coveredDays: number
}

/** Month-by-month plan (30-day periods from the start date). */
export function schedule(d: DealTerms, daysCovered: number, today = todayISO()): PeriodRow[] {
  const s = summarize(d, [], [], today)
  const rows: PeriodRow[] = []
  for (let n = 1; n <= s.totalMonths; n++) {
    const from = addDays(d.start_date, 30 * (n - 1))
    const to = addDays(d.start_date, 30 * n - 1)
    const covered = Math.max(0, Math.min(30, daysCovered - 30 * (n - 1)))
    let state: PeriodRow['state']
    if (covered >= 30) state = 'paid'
    else if (covered > 0) state = today > to ? 'late' : 'partial'
    else if (today > from) state = 'late'
    else if (today === from) state = 'due'
    else state = 'future'
    const principalAfter = r2(Math.max(0, num(d.buyout_price) - num(d.down_payment) - num(d.month_principal) * n))
    rows.push({ n, from, to, principalAfter, state, coveredDays: covered })
  }
  return rows
}

export const money = (n: number, cur: Currency | string = 'AMD') => {
  const v = Math.round(Number(n) || 0)
  const s = Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return cur === 'USD' ? `${v < 0 ? '−' : ''}$${s}` : `${v < 0 ? '−' : ''}${s} ֏`
}

/** Cheapest way to get back on track today (0 if nothing owed). */
export function cheapestCatchUp(s: Summary): number {
  const opts = [s.catchUp.day, s.catchUp.week, s.catchUp.month].filter(v => v > 0)
  return opts.length ? Math.min(...opts) : 0
}
