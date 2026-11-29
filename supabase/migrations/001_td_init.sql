-- 2drive: car installments app. Lives in the shared MidasWay Supabase project.
-- Every object is prefixed td_ so it never collides with MidasWay tables.

create table if not exists public.td_admins (
  email text primary key
);
alter table public.td_admins enable row level security;
insert into public.td_admins(email) values ('kdavtyanvp@gmail.com') on conflict do nothing;

create or replace function public.td_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.td_admins where email = lower(coalesce(auth.jwt()->>'email','')));
$$;
revoke all on function public.td_is_admin() from public, anon;
grant execute on function public.td_is_admin() to authenticated;

create table public.td_cars (
  id uuid primary key default gen_random_uuid(),
  model text not null,
  year int,
  plate text,
  vin text,
  color text,
  purchase_price numeric(14,2),
  purchase_currency text not null default 'AMD' check (purchase_currency in ('AMD','USD')),
  purchase_date date,
  seller_name text,
  seller_phone text,
  notes text,
  status text not null default 'in_deal' check (status in ('stock','in_deal','sold')),
  created_at timestamptz not null default now()
);

create table public.td_buyers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  phone2 text,
  notes text,
  created_at timestamptz not null default now()
);

create table public.td_deals (
  id uuid primary key default gen_random_uuid(),
  car_id uuid not null references public.td_cars(id) on delete cascade,
  buyer_id uuid not null references public.td_buyers(id) on delete restrict,
  currency text not null default 'AMD' check (currency in ('AMD','USD')),
  start_date date not null,
  end_date date not null,
  day_price numeric(14,2),
  week_price numeric(14,2),
  month_price numeric(14,2),
  month_principal numeric(14,2) not null,
  buyout_price numeric(14,2) not null,
  down_payment numeric(14,2) not null default 0,
  maintenance_pct numeric(5,2) not null default 0,
  share_token text not null unique default replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''),
  status text not null default 'active' check (status in ('active','completed','cancelled')),
  notes text,
  created_at timestamptz not null default now()
);
create index on public.td_deals(car_id);
create index on public.td_deals(buyer_id);

create table public.td_payments (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.td_deals(id) on delete cascade,
  paid_on date not null default current_date,
  kind text not null check (kind in ('down','day','week','month','buyout','penalty','other')),
  periods int not null default 1 check (periods >= 0),
  amount numeric(14,2) not null check (amount >= 0),
  currency text not null default 'AMD' check (currency in ('AMD','USD')),
  fx_rate numeric(12,4),             -- AMD per 1 USD, used when payment currency differs from deal currency
  amount_deal numeric(14,2) not null, -- amount converted to the deal currency
  principal numeric(14,2) not null default 0,
  income numeric(14,2) not null default 0,
  days_covered int not null default 0,
  note text,
  created_at timestamptz not null default now()
);
create index on public.td_payments(deal_id, paid_on);

create table public.td_penalties (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.td_deals(id) on delete cascade,
  imposed_on date not null default current_date,
  amount numeric(14,2) not null check (amount > 0),
  reason text,
  waived boolean not null default false,
  waived_on date,
  created_at timestamptz not null default now()
);
create index on public.td_penalties(deal_id);

-- Step 2 tables (created now so the structure is stable)
create table public.td_expenses (
  id uuid primary key default gen_random_uuid(),
  car_id uuid not null references public.td_cars(id) on delete cascade,
  deal_id uuid references public.td_deals(id) on delete set null,
  spent_on date not null default current_date,
  kind text not null check (kind in ('purchase_extra','repair','registration','insurance','guyqahark','kasko','maintenance','fine','other')),
  amount numeric(14,2) not null check (amount >= 0),
  currency text not null default 'AMD' check (currency in ('AMD','USD')),
  fx_rate numeric(12,4),
  paid_by text not null default 'me' check (paid_by in ('me','buyer')),
  my_pct numeric(5,2) not null default 100,
  charge_to_buyer boolean not null default false,
  valid_until date,
  note text,
  created_at timestamptz not null default now()
);
create index on public.td_expenses(car_id);

create table public.td_fx_rates (
  rate_date date primary key,
  usd_buy numeric(12,4),
  usd_sell numeric(12,4),
  source text not null default 'IDBank'
);

-- Row level security: only emails in td_admins can touch anything.
do $$
declare t text;
begin
  foreach t in array array['td_cars','td_buyers','td_deals','td_payments','td_penalties','td_expenses','td_fx_rates'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.td_is_admin()) with check (public.td_is_admin())', t||'_admin', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Buyer link: returns only what the buyer may see for one deal (no cost, seller, notes or profit).
create or replace function public.td_buyer_view(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when d.id is null then null else jsonb_build_object(
    'deal', jsonb_build_object(
      'currency', d.currency, 'start_date', d.start_date, 'end_date', d.end_date,
      'day_price', d.day_price, 'week_price', d.week_price, 'month_price', d.month_price,
      'month_principal', d.month_principal, 'buyout_price', d.buyout_price,
      'down_payment', d.down_payment, 'maintenance_pct', d.maintenance_pct, 'status', d.status),
    'car', jsonb_build_object('model', c.model, 'year', c.year, 'plate', c.plate, 'color', c.color),
    'buyer', jsonb_build_object('name', b.name),
    'payments', coalesce((select jsonb_agg(jsonb_build_object(
        'paid_on', p.paid_on, 'kind', p.kind, 'periods', p.periods, 'amount', p.amount,
        'currency', p.currency, 'amount_deal', p.amount_deal, 'principal', p.principal,
        'income', p.income, 'days_covered', p.days_covered) order by p.paid_on, p.created_at)
      from td_payments p where p.deal_id = d.id), '[]'::jsonb),
    'penalties', coalesce((select jsonb_agg(jsonb_build_object(
        'imposed_on', x.imposed_on, 'amount', x.amount, 'reason', x.reason, 'waived', x.waived) order by x.imposed_on)
      from td_penalties x where x.deal_id = d.id and not x.waived), '[]'::jsonb)
  ) end
  from (select 1) one
  left join td_deals d on d.share_token = p_token and length(p_token) >= 32 and d.status <> 'cancelled'
  left join td_cars c on c.id = d.car_id
  left join td_buyers b on b.id = d.buyer_id;
$$;
revoke all on function public.td_buyer_view(text) from public;
grant execute on function public.td_buyer_view(text) to anon, authenticated;
