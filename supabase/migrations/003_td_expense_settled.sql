-- Expense shares between owner and buyer can be marked as settled.
alter table public.td_expenses
  add column if not exists settled boolean not null default false,
  add column if not exists settled_on date;
