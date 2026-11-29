import { describe, it, expect } from 'vitest'
import { splitPayment, summarize, schedule, toDealCurrency, addMonths, PaymentRow, DealTerms, PayKind } from './calc'

// The owner's real example: Toyota Corolla
const corolla: DealTerms = {
  currency: 'AMD', start_date: '2026-01-01', end_date: '2028-07-01',
  day_price: 10000, week_price: 67000, month_price: 270000,
  month_principal: 130000, buyout_price: 4100000, down_payment: 200000,
}

function pay(list: PaymentRow[], kind: PayKind, amount: number, periods = 1, paid_on = '2026-01-01') {
  const s = summarize(corolla, list, [], paid_on)
  const sp = splitPayment(corolla, kind, periods, amount, s.remaining)
  list.push({ paid_on, kind, periods, amount, currency: 'AMD', amount_deal: amount, principal: sp.principal, income: sp.income, days_covered: sp.days })
  return sp
}

describe('Corolla deal', () => {
  it('down payment is all principal', () => {
    const l: PaymentRow[] = []
    expect(pay(l, 'down', 200000)).toEqual({ principal: 200000, income: 0, days: 0 })
    expect(summarize(corolla, l, [], '2026-01-01').remaining).toBe(3900000)
  })
  it('monthly 270,000 = 130,000 principal + 140,000 income', () => {
    expect(splitPayment(corolla, 'month', 1, 270000, 3900000)).toEqual({ principal: 130000, income: 140000, days: 30 })
  })
  it('weekly 67,000 = 30,333.33 principal', () => {
    expect(splitPayment(corolla, 'week', 1, 67000, 3900000)).toEqual({ principal: 30333.33, income: 36666.67, days: 7 })
  })
  it('daily 10,000 = 4,333.33 principal', () => {
    expect(splitPayment(corolla, 'day', 1, 10000, 3900000)).toEqual({ principal: 4333.33, income: 5666.67, days: 1 })
  })
  it('down + 4 months -> remaining 3,380,000, paid 1,280,000', () => {
    const l: PaymentRow[] = []
    pay(l, 'down', 200000)
    for (let i = 0; i < 4; i++) pay(l, 'month', 270000)
    const s = summarize(corolla, l, [], '2026-04-15')
    expect(s.remaining).toBe(3380000)
    expect(s.totalPaid).toBe(1280000)
    expect(s.principalPaid).toBe(720000)
    expect(s.paidUntil).toBe('2026-05-01')
    expect(s.status).toBe('ahead')
  })
  it('12 months -> remaining 2,340,000; 30 months -> 0 and done', () => {
    const l: PaymentRow[] = []
    pay(l, 'down', 200000)
    for (let i = 0; i < 12; i++) pay(l, 'month', 270000)
    expect(summarize(corolla, l, []).remaining).toBe(2340000)
    for (let i = 0; i < 18; i++) pay(l, 'month', 270000)
    const s = summarize(corolla, l, [])
    expect(s.remaining).toBe(0)
    expect(s.totalPaid).toBe(8300000)
    expect(s.status).toBe('done')
  })
  it('a 31st month cannot over-pay principal: all goes to income', () => {
    expect(splitPayment(corolla, 'month', 1, 270000, 0)).toEqual({ principal: 0, income: 270000, days: 30 })
  })
  it('mixed: 1 month + 2 weeks + 3 days covers 47 days', () => {
    const l: PaymentRow[] = []
    pay(l, 'month', 270000)
    pay(l, 'week', 134000, 2)
    pay(l, 'day', 30000, 3)
    const s = summarize(corolla, l, [], '2026-02-10')
    expect(s.daysCovered).toBe(47)
    expect(s.paidUntil).toBe('2026-02-17')
    expect(s.principalPaid).toBe(r(130000 + 60666.67 + 13000))
  })
  it('late status and catch-up amounts', () => {
    const l: PaymentRow[] = []
    pay(l, 'month', 270000) // covers Jan 1..Jan 30
    const s = summarize(corolla, l, [], '2026-02-02') // Jan 31, Feb 1, Feb 2 unpaid
    expect(s.status).toBe('late')
    expect(s.daysLate).toBe(2)
    expect(s.owedDays).toBe(3)
    expect(s.catchUp).toEqual({ day: 30000, week: 67000, month: 270000 })
  })
  it('due today when paid exactly up to yesterday', () => {
    const l: PaymentRow[] = []
    pay(l, 'week', 67000)
    expect(summarize(corolla, l, [], '2026-01-08').status).toBe('due')
  })
  it('penalties: waived ones do not count, paid ones are income', () => {
    const l: PaymentRow[] = []
    const pens = [
      { imposed_on: '2026-02-01', amount: 20000, reason: 'late', waived: false },
      { imposed_on: '2026-02-05', amount: 50000, reason: 'late', waived: true },
    ]
    expect(summarize(corolla, l, pens).penaltiesDue).toBe(20000)
    const sp = pay(l, 'penalty', 20000)
    expect(sp).toEqual({ principal: 0, income: 20000, days: 0 })
    expect(summarize(corolla, l, pens).penaltiesDue).toBe(0)
  })
  it('early buyout pays exactly the remaining amount', () => {
    const l: PaymentRow[] = []
    pay(l, 'down', 200000)
    for (let i = 0; i < 4; i++) pay(l, 'month', 270000)
    pay(l, 'buyout', 3380000)
    expect(summarize(corolla, l, []).status).toBe('done')
  })
  it('schedule has 30 months, month 4 leaves 3,380,000', () => {
    const rows = schedule(corolla, 125, '2026-05-10')
    expect(rows.length).toBe(30)
    expect(rows[3].principalAfter).toBe(3380000)
    expect(rows[3].state).toBe('paid')
    expect(rows[4].state).toBe('partial')
    expect(rows[29].principalAfter).toBe(0)
  })
})

describe('currency + dates', () => {
  it('USD payment into AMD deal at IDBank rate', () => {
    expect(toDealCurrency(500, 'USD', 'AMD', 386.5)).toBe(193250)
    expect(toDealCurrency(193250, 'AMD', 'USD', 386.5)).toBe(500)
  })
  it('30 months after 1 Jan 2026 is 1 Jul 2028; month end clamps', () => {
    expect(addMonths('2026-01-01', 30)).toBe('2028-07-01')
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
  })
})

const r = (n: number) => Math.round(n * 100) / 100

import { ledger, shortMoney } from './calc'
describe('plan vs actual ledger', () => {
  const pays = (list: [PayKind, number, number][]) => list.map(([kind, amount, days]) => ({
    paid_on: '2026-01-01', kind, periods: 1, amount, currency: 'AMD' as const, amount_deal: amount, principal: 0, income: 0, days_covered: days,
  }))
  it('on day 40 with down + 1 month paid: plan 560,000, paid 470,000, behind 90,000', () => {
    const l = ledger(corolla, pays([['down', 200000, 0], ['month', 270000, 30]]), '2026-02-09') // day 40
    expect(l.planToDate).toBe(560000) // 200,000 + 40 x 9,000
    expect(l.paidToDate).toBe(470000)
    expect(l.diffToDate).toBe(-90000)
    expect(l.months[0].paid).toBe(270000)
    expect(l.months[0].diff).toBe(0)
    expect(l.months[1].diff).toBe(-90000) // 10 unpaid days x 9,000 (incl. today)
    expect(l.months[1].days[0].state).toBe('late')
    expect(l.months[1].days[9].state).toBe('today')
    expect(l.daysPaid).toBe(30)
  })
  it('weekly payment shows + per day versus the monthly plan', () => {
    const l = ledger(corolla, pays([['week', 67000, 7]]), '2026-01-03')
    expect(l.months[0].days[0].diff).toBe(571.43) // 67,000/7 - 9,000
    expect(l.months[0].days[7].state).toBe('future')
  })
  it('short money', () => {
    expect(shortMoney(-9000)).toBe('−9k')
    expect(shortMoney(571.43)).toBe('+571')
    expect(shortMoney(270000)).toBe('+270k')
  })
})

import { planPeriod, dayMap } from './calc'
describe('payment periods + partial remainder', () => {
  const deal = { ...corolla, start_date: '2026-02-01', day_price: 11000 }
  const rec = (list: PaymentRow[], kind: PayKind, amount: number, paid_on: string, override?: { from?: string; days?: number }) => {
    const s = summarize(deal, list, [], paid_on)
    const pl = planPeriod(deal, list, kind, amount, s.remaining, override)!
    list.push({ paid_on, kind, periods: 1, amount, currency: 'AMD', amount_deal: amount, principal: pl.principal, income: pl.income,
      days_covered: pl.days, period_from: pl.from, period_to: pl.to, partial_amount: pl.partial, credit_used: pl.credit })
    return pl
  }
  it('120,000 at 11,000/day on 1 Feb -> 1..10 Feb paid, 10,000 sits on 11 Feb', () => {
    const l: PaymentRow[] = []
    const pl = rec(l, 'day', 120000, '2026-02-01')
    expect([pl.from, pl.to, pl.days, pl.partial, pl.partialFrom]).toEqual(['2026-02-01', '2026-02-10', 10, 10000, '2026-02-11'])
    const m = dayMap(deal, l)
    expect(m.firstGap).toBe(10)
    expect(Math.round(m.money[10])).toBe(10000)
    expect(summarize(deal, l, [], '2026-02-05').paidUntil).toBe('2026-02-11')
  })
  it('next 11,000 completes 11 Feb using the 10,000 credit and leaves 10,000 on 12 Feb', () => {
    const l: PaymentRow[] = []
    rec(l, 'day', 120000, '2026-02-01')
    const pl = rec(l, 'day', 11000, '2026-02-11')
    expect([pl.from, pl.to, pl.credit, pl.partial, pl.partialFrom]).toEqual(['2026-02-11', '2026-02-11', 10000, 10000, '2026-02-12'])
    // principal over both payments = 11 full days x 4,333.33 + partial share; never double counted
    const totalPrin = l.reduce((a, p) => a + p.principal, 0)
    expect(Math.round(totalPrin)).toBe(Math.round(130000 / 30 * 11 + 10000 * (130000 / 30) / 11000))
  })
  it('120,000 at 10,000/day -> 12 full days, no partial', () => {
    const l: PaymentRow[] = []
    const d10 = { ...deal, day_price: 10000 }
    const p2 = planPeriod(d10, l, 'day', 120000, 3900000)!
    expect([p2.days, p2.to, p2.partial, p2.principal]).toEqual([12, '2026-02-12', 0, 52000])
  })
  it('late buyer: period starts at first unpaid day, not payment date', () => {
    const l: PaymentRow[] = []
    rec(l, 'month', 270000, '2026-02-01') // 1 Feb .. 2 Mar
    const pl = rec(l, 'month', 270000, '2026-03-20')
    expect([pl.from, pl.to]).toEqual(['2026-03-03', '2026-04-01'])
  })
  it('dates changed by hand are kept', () => {
    const l: PaymentRow[] = []
    const pl = rec(l, 'week', 67000, '2026-02-01', { from: '2026-02-05', days: 7 })
    expect([pl.from, pl.to, pl.partial]).toEqual(['2026-02-05', '2026-02-11', 0])
    expect(dayMap(deal, l).firstGap).toBe(0) // 1-4 Feb still unpaid
  })
})

import { expenseSplit, profit, ExpenseRow } from './calc'
describe('expenses', () => {
  const e = (x: Partial<ExpenseRow>): ExpenseRow => ({ spent_on: '2026-03-01', kind: 'maintenance', amount: 100000, currency: 'AMD', fx_rate: null, paid_by: 'me', my_pct: 30, charge_to_buyer: false, settled: false, ...x })
  it('maintenance 100,000, I cover 30% and paid the workshop -> buyer owes me 70,000', () => {
    expect(expenseSplit(e({}), 'AMD')).toEqual({ amount: 100000, mine: 30000, buyers: 70000, buyerOwes: 70000, iOwe: 0 })
  })
  it('buyer paid the workshop -> I owe him my 30%', () => {
    expect(expenseSplit(e({ paid_by: 'buyer' }), 'AMD')).toMatchObject({ mine: 30000, iOwe: 30000, buyerOwes: 0 })
  })
  it('insurance charged to buyer -> my cost 0, buyer owes all; settled clears it', () => {
    expect(expenseSplit(e({ kind: 'insurance', my_pct: 100, charge_to_buyer: true }), 'AMD')).toMatchObject({ mine: 0, buyerOwes: 100000 })
    expect(expenseSplit(e({ kind: 'insurance', my_pct: 100, charge_to_buyer: true, settled: true }), 'AMD')).toMatchObject({ buyerOwes: 0 })
  })
  it('USD expense converted to AMD deal', () => {
    expect(expenseSplit(e({ amount: 200, currency: 'USD', fx_rate: 390, my_pct: 100 }), 'AMD').mine).toBe(78000)
  })
  it('profit: received - car cost - my expenses; expected uses the rest of the plan', () => {
    const pays: PaymentRow[] = [
      { paid_on: '2026-01-01', kind: 'down', periods: 1, amount: 200000, currency: 'AMD', amount_deal: 200000, principal: 200000, income: 0, days_covered: 0 },
      { paid_on: '2026-01-01', kind: 'month', periods: 1, amount: 270000, currency: 'AMD', amount_deal: 270000, principal: 130000, income: 140000, days_covered: 30 },
    ]
    const p = profit(corolla, pays, [e({ kind: 'insurance', amount: 150000, my_pct: 100 })], { price: 3400000, currency: 'AMD' })
    expect(p.netSoFar).toBe(470000 - 3400000 - 150000)
    expect(p.expectedAtEnd).toBe(8300000 - 3400000 - 150000) // down + 30 x 270,000
  })
})
