-- Free Rose | Luxury Screen Print Apparel
-- Payment Integration Schema for Stripe & Safaricom Daraja (M-Pesa)

begin;

-- 1. Extend public.orders with payment tracking fields & pending_payment status
alter table public.orders
  add column if not exists payment_provider text,
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists payment_reference text,
  add column if not exists payment_currency text not null default 'USD',
  add column if not exists payment_amount numeric(10, 2),
  add column if not exists paid_at timestamptz;

do $$
declare
  v_constraint record;
begin
  -- Replace existing status check constraint so 'pending_payment' is permitted
  for v_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.orders'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%status%'
      and pg_get_constraintdef(oid) like '%pending_confirmation%'
  loop
    execute format('alter table public.orders drop constraint %I', v_constraint.conname);
  end loop;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'orders_status_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_status_check
      check (
        status in (
          'pending_payment',
          'pending_confirmation',
          'confirmed',
          'in_production',
          'shipped',
          'delivered',
          'cancelled'
        )
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'orders_payment_provider_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_payment_provider_check
      check (payment_provider is null or payment_provider in ('stripe', 'daraja'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'orders_payment_status_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_payment_status_check
      check (
        payment_status in (
          'unpaid',
          'pending',
          'paid',
          'failed',
          'expired',
          'refunded'
        )
      );
  end if;
end $$;

-- 2. Payment Transactions Audit Table (written strictly by server endpoints via service_role)
create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete restrict,
  provider text not null check (provider in ('stripe', 'daraja')),
  status text not null default 'pending' check (
    status in ('pending', 'paid', 'failed', 'expired', 'cancelled')
  ),
  currency text not null default 'USD',
  amount numeric(12, 2) not null check (amount > 0),
  usd_amount numeric(10, 2) not null check (usd_amount > 0),
  provider_reference text,
  provider_secondary_ref text,
  provider_receipt text,
  phone_number text,
  failure_reason text,
  raw_metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payment_transactions_order_id
  on public.payment_transactions (order_id, created_at desc);

create index if not exists idx_payment_transactions_user_id
  on public.payment_transactions (user_id, created_at desc);

create unique index if not exists idx_payment_transactions_provider_ref
  on public.payment_transactions (provider, provider_reference)
  where provider_reference is not null;

alter table public.payment_transactions enable row level security;

drop policy if exists "Users can view their own payment transactions" on public.payment_transactions;
create policy "Users can view their own payment transactions"
  on public.payment_transactions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop trigger if exists set_payment_transactions_updated_at on public.payment_transactions;
create trigger set_payment_transactions_updated_at
  before update on public.payment_transactions
  for each row execute procedure public.set_updated_at();

commit;
