-- Expenses, income and the monthly budget, and the currency new amounts are entered in.
-- Amounts are whole minor units, at most what JavaScript holds exactly. Entries are soft-deleted
-- because the client write queue only upserts.

alter table public.profiles
  add column currency text not null default 'SGD' check (currency ~ '^[A-Z]{3}$');

create table public.money_entries (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('expense', 'income')),
  amount_minor bigint not null check (amount_minor between 1 and 999999999999),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  -- The list lives in the app.
  category text not null check (category ~ '^[a-z_]{1,30}$'),
  title text not null default '' check (char_length(title) <= 80),
  local_date date not null,
  logged_at timestamptz not null,
  source text not null check (source in ('manual', 'meal', 'assistant', 'import')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index money_entries_user_date_idx on public.money_entries (user_id, local_date);

-- One budget per currency. Null means no budget.
create table public.money_budgets (
  user_id uuid not null references auth.users (id) on delete cascade,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  monthly_minor bigint check (monthly_minor between 1 and 999999999999),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, currency)
);

do $$
declare
  t text;
begin
  foreach t in array array['money_entries', 'money_budgets'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_set_updated_at', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || ' select own', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || ' insert own', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || ' update own', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end;
$$;
