-- Counts model calls per user, feature and UTC day. Only the server reads or writes it.
create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  feature text not null,
  day date not null,
  used integer not null,
  primary key (user_id, feature, day)
);

-- No policies: signed-in users have no access at all.
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;
grant select, insert, update on public.ai_usage to service_role;

-- Counts one use in a single statement, so parallel requests cannot pass the limit together.
-- Returns the uses left today, or null when the limit is reached.
create function public.reserve_ai_use(p_user_id uuid, p_feature text, p_limit integer)
returns integer
language sql
set search_path = ''
as $$
  insert into public.ai_usage as u (user_id, feature, day, used)
  select p_user_id, p_feature, (now() at time zone 'utc')::date, 1
  where p_limit > 0
  on conflict (user_id, feature, day) do update set used = u.used + 1 where u.used < p_limit
  returning p_limit - used;
$$;

revoke execute on function public.reserve_ai_use(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.reserve_ai_use(uuid, text, integer) to service_role;
