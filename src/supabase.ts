import { createClient } from '@supabase/supabase-js'
import type { DealTerms, PaymentRow, PenaltyRow, Currency, PayKind, ExpenseRow } from './calc'

// Public (publishable) key: safe in the browser. Data is protected by row-level security.
const URL = import.meta.env.VITE_SUPABASE_URL || 'https://htpmnhqaoinoqazvnipy.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_X297ntCJ7VJOVMZA6V9diw_BwUV0CJ2'

export const sb = createClient(URL, KEY, { auth: { persistSession: true, storageKey: 'td_auth' } })

export interface Car {
  id: string; model: string; year: number | null; plate: string | null; vin: string | null; color: string | null
  purchase_price: number | null; purchase_currency: Currency; purchase_date: string | null
  seller_name: string | null; seller_phone: string | null; notes: string | null; status: string
  expenses?: Expense[]
}
export interface Expense extends ExpenseRow { id: string; car_id: string; deal_id: string | null; note: string | null; settled_on: string | null; created_at: string }
export interface Buyer { id: string; name: string; phone: string | null; phone2: string | null; notes: string | null }
export interface Payment extends PaymentRow { id: string; deal_id: string; fx_rate: number | null; note: string | null; created_at: string; kind: PayKind }
export interface Penalty extends PenaltyRow { id: string; deal_id: string; waived_on: string | null; created_at: string }
export interface Deal extends DealTerms {
  id: string; car_id: string; buyer_id: string; maintenance_pct: number; share_token: string
  status: 'active' | 'completed' | 'cancelled'; notes: string | null; created_at: string
  car: Car; buyer: Buyer; payments: Payment[]; penalties: Penalty[]
}

const FULL = '*, car:td_cars(*, expenses:td_expenses(*)), buyer:td_buyers(*), payments:td_payments(*), penalties:td_penalties(*)'

const sortKids = (d: Deal) => {
  d.payments.sort((a, b) => (a.paid_on + a.created_at).localeCompare(b.paid_on + b.created_at))
  d.penalties.sort((a, b) => a.imposed_on.localeCompare(b.imposed_on))
  d.car.expenses = (d.car.expenses ?? []).sort((a, b) => (b.spent_on + b.created_at).localeCompare(a.spent_on + a.created_at))
  return d
}

export async function loadDeals(): Promise<Deal[]> {
  const { data, error } = await sb.from('td_deals').select(FULL).order('created_at', { ascending: false })
  if (error) throw error
  return (data as Deal[]).map(sortKids)
}

export async function loadDeal(id: string): Promise<Deal> {
  const { data, error } = await sb.from('td_deals').select(FULL).eq('id', id).single()
  if (error) throw error
  return sortKids(data as Deal)
}

export async function isAdmin(): Promise<boolean> {
  const { data, error } = await sb.rpc('td_is_admin')
  if (error) return false
  return !!data
}

export interface BuyerViewData {
  deal: DealTerms & { maintenance_pct: number }
  car: { model: string; year: number | null; plate: string | null; color: string | null }
  buyer: { name: string }
  payments: PaymentRow[]
  penalties: PenaltyRow[]
}

export async function loadBuyerView(token: string): Promise<BuyerViewData | null> {
  const { data, error } = await sb.rpc('td_buyer_view', { p_token: token })
  if (error) throw error
  return (data as BuyerViewData) ?? null
}

export const newToken = () => (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, '')
