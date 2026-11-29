-- Explicit period per payment (dates it pays for) + partial remainder carried to the next unit.
alter table public.td_payments
  add column if not exists period_from date,
  add column if not exists period_to date,
  add column if not exists partial_amount numeric(14,2) not null default 0,
  add column if not exists credit_used numeric(14,2) not null default 0;
-- td_buyer_view also returns period_from, period_to, partial_amount, credit_used (and still hides income).
