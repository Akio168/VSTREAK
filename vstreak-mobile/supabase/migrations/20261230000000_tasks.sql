-- Tasks, what happened to them on each day, and the append-only XP ledger.
-- Tasks are soft-deleted and a day is cleared with the status 'none', because the client write
-- queue only upserts. The ledger is only ever added to.

create table public.tasks (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  -- The list lives in the app.
  category text not null check (category ~ '^[a-z_]{1,30}$'),
  -- The day, or the first day of a series.
  local_date date not null,
  time_minutes int check (time_minutes between 0 and 1439),
  -- One bit per weekday, Monday is 1. Null for a single task.
  repeat_days int check (repeat_days between 1 and 127),
  repeat_until date,
  remind_before int,
  tick_on_workout boolean not null default false,
  source text not null check (source in ('manual', 'assistant')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  -- A series may end the day before it starts.
  check (repeat_until is null or (repeat_days is not null and repeat_until >= local_date - 1)),
  check (remind_before is null or (time_minutes is not null and remind_before between 0 and 1440))
);

create index tasks_user_date_idx on public.tasks (user_id, local_date);

create table public.task_days (
  task_id uuid not null,
  local_date date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null check (status in ('done', 'open', 'moved', 'skipped', 'none')),
  done_at timestamptz,
  -- The task was moved away, skipped or deleted while it was unfinished. It outlives a later tick,
  -- so it is not a status.
  dropped boolean not null default false,
  -- It was dropped too late: the day had already ended the streak, and still does.
  missed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (task_id, local_date),
  -- With the user id, so that a row cannot point at another user's task.
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade,
  check ((status = 'done') = (done_at is not null)),
  check (dropped or status not in ('moved', 'skipped')),
  check (dropped or not missed)
);

create index task_days_user_date_idx on public.task_days (user_id, local_date);

create table public.xp_events (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null check (source in ('task', 'day')),
  -- '<task id>:<date>' or the date, so that each is counted once.
  ref_id text not null,
  points int not null,
  local_date date not null,
  created_at timestamptz not null default now(),
  unique (user_id, source, ref_id),
  check ((source = 'task' and points = 10) or (source = 'day' and points = 50)),
  check (case source
    when 'day' then ref_id = to_char(local_date, 'YYYY-MM-DD')
    else ref_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  end)
);

do $$
declare
  t text;
begin
  foreach t in array array['tasks', 'task_days'] loop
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

alter table public.xp_events enable row level security;
create policy "xp_events select own" on public.xp_events
  for select to authenticated using (user_id = (select auth.uid()));
create policy "xp_events insert own" on public.xp_events
  for insert to authenticated with check (user_id = (select auth.uid()));
revoke all on public.xp_events from anon, authenticated;
grant select, insert on public.xp_events to authenticated;

-- The XP that counts now: a task's while that day of it is done, a day's while nothing on it is
-- unticked and nothing was dropped from it, not even by deleting it.
-- Unticking therefore changes the total without touching the ledger.
create view public.xp_totals with (security_invoker = true) as
select
  e.user_id,
  coalesce(sum(e.points) filter (where
    case e.source
      when 'task' then exists (
        select 1 from public.task_days d
        where d.user_id = e.user_id
          and d.status = 'done'
          and e.ref_id = d.task_id::text || ':' || to_char(d.local_date, 'YYYY-MM-DD')
      )
      else not exists (
        select 1 from public.task_days d
        join public.tasks t on t.id = d.task_id
        where d.user_id = e.user_id
          and d.local_date = e.local_date
          and (d.dropped or (d.status = 'open' and t.deleted_at is null))
      )
    end
  ), 0) as total
from public.xp_events e
group by e.user_id;

revoke all on public.xp_totals from anon, authenticated;
grant select on public.xp_totals to authenticated;
