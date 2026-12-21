-- Gym module: exercises, muscle regions, sessions and sets.
-- Rows are soft-deleted (deleted_at) because the client write queue only upserts.

create table public.exercises (
  id uuid primary key,
  user_id uuid references auth.users (id) on delete cascade,
  slug text,
  name text not null check (char_length(name) between 1 and 80),
  equipment text not null check (equipment in ('free_weight', 'machine', 'cable', 'bodyweight', 'other')),
  kind text not null check (kind in ('weighted', 'bodyweight')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- built-in exercises have a slug and no owner; custom exercises have an owner and no slug
  check ((user_id is null) = (slug is not null))
);

create unique index exercises_slug_key on public.exercises (slug) where slug is not null;
create index exercises_user_idx on public.exercises (user_id);

create trigger exercises_set_updated_at
  before update on public.exercises
  for each row execute function public.set_updated_at();

alter table public.exercises enable row level security;

create policy "exercises select visible" on public.exercises
  for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));

create policy "exercises insert own" on public.exercises
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "exercises update own" on public.exercises
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table public.exercise_regions (
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  region text not null check (region in (
    'chest', 'front_delts', 'side_delts', 'rear_delts', 'biceps', 'triceps', 'forearms',
    'upper_back', 'lats', 'lower_back', 'abs', 'obliques', 'glutes', 'quads', 'hamstrings', 'calves'
  )),
  weight numeric(3, 2) not null check (weight > 0 and weight <= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (exercise_id, region)
);

create trigger exercise_regions_set_updated_at
  before update on public.exercise_regions
  for each row execute function public.set_updated_at();

alter table public.exercise_regions enable row level security;

create policy "exercise_regions select visible" on public.exercise_regions
  for select to authenticated
  using (exists (
    select 1 from public.exercises e
    where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))
  ));

create policy "exercise_regions insert own" on public.exercise_regions
  for insert to authenticated
  with check (exists (
    select 1 from public.exercises e
    where e.id = exercise_id and e.user_id = (select auth.uid())
  ));

create policy "exercise_regions update own" on public.exercise_regions
  for update to authenticated
  using (exists (
    select 1 from public.exercises e
    where e.id = exercise_id and e.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.exercises e
    where e.id = exercise_id and e.user_id = (select auth.uid())
  ));

create table public.workout_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  mode text not null check (mode in ('auto', 'manual')),
  calories_kcal numeric check (calories_kcal >= 0),
  calories_source text check (calories_source in ('estimate', 'manual', 'health')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check ((calories_kcal is null) = (calories_source is null)),
  check (ended_at is null or ended_at >= started_at)
);

create index workout_sessions_user_date_idx on public.workout_sessions (user_id, local_date);

create trigger workout_sessions_set_updated_at
  before update on public.workout_sessions
  for each row execute function public.set_updated_at();

alter table public.workout_sessions enable row level security;

create policy "workout_sessions select own" on public.workout_sessions
  for select to authenticated using (user_id = (select auth.uid()));

create policy "workout_sessions insert own" on public.workout_sessions
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "workout_sessions update own" on public.workout_sessions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table public.gym_sets (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  -- Built-in exercises are soft-deleted only, never hard-deleted: this cascade would remove every user's sets on them.
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  weight_kg numeric(7, 3) check (weight_kg >= 0 and weight_kg <= 1000),
  reps integer not null check (reps between 1 and 100),
  is_warmup boolean not null default false,
  performed_at timestamptz not null,
  local_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index gym_sets_user_exercise_idx on public.gym_sets (user_id, exercise_id, performed_at);
create index gym_sets_user_date_idx on public.gym_sets (user_id, local_date);
create index gym_sets_session_idx on public.gym_sets (session_id);
create index gym_sets_exercise_idx on public.gym_sets (exercise_id);

create trigger gym_sets_set_updated_at
  before update on public.gym_sets
  for each row execute function public.set_updated_at();

alter table public.gym_sets enable row level security;

create policy "gym_sets select own" on public.gym_sets
  for select to authenticated using (user_id = (select auth.uid()));

-- A set may only point at the caller's own session and at an exercise the caller can see.
create policy "gym_sets insert own" on public.gym_sets
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.workout_sessions s
      where s.id = session_id and s.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))
    )
  );

create policy "gym_sets update own" on public.gym_sets
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.workout_sessions s
      where s.id = session_id and s.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))
    )
  );
