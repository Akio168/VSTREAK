-- Bodyweight history, shared by every module (calories, the muscle map, the assistant).
-- Rows are soft-deleted (deleted_at) because the client write queue only upserts.

create table public.body_measurements (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  measured_at timestamptz not null,
  local_date date not null,
  weight_kg numeric(5, 2) not null check (weight_kg >= 20 and weight_kg <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index body_measurements_user_date_idx on public.body_measurements (user_id, local_date desc);

create trigger body_measurements_set_updated_at
  before update on public.body_measurements
  for each row execute function public.set_updated_at();

alter table public.body_measurements enable row level security;

create policy "body_measurements select own" on public.body_measurements
  for select to authenticated using (user_id = (select auth.uid()));

create policy "body_measurements insert own" on public.body_measurements
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "body_measurements update own" on public.body_measurements
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
