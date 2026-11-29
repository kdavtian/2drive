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
