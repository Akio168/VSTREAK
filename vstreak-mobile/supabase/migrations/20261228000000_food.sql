-- Meals with estimated or typed calories, the user's daily targets, and the private bucket for meal photos.
-- Whole kilocalories and whole grams. Rows are soft-deleted because the client write queue only upserts.

create table public.food_meals (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  eaten_at timestamptz not null,
  local_date date not null,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- Target of the foreign keys below, which keep foods and photos with the owner of their meal.
  unique (id, user_id)
);

create index food_meals_user_date_idx on public.food_meals (user_id, local_date);

create table public.food_items (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  meal_id uuid not null,
  position smallint not null check (position between 0 and 99),
  name text not null check (char_length(name) between 1 and 80),
  portion text not null default '' check (char_length(portion) <= 80),
  kcal integer not null check (kcal between 0 and 10000),
  -- Null means not known.
  protein_g integer check (protein_g between 0 and 1000),
  carbs_g integer check (carbs_g between 0 and 1000),
  fat_g integer check (fat_g between 0 and 1000),
  is_estimate boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (meal_id, user_id) references public.food_meals (id, user_id) on delete cascade
);

create index food_items_meal_idx on public.food_items (meal_id, user_id);
create index food_items_user_idx on public.food_items (user_id);

-- The file is <user_id>/<id>.jpg in the bucket food-photos.
create table public.food_photos (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  meal_id uuid not null,
  position smallint not null check (position between 0 and 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (meal_id, user_id) references public.food_meals (id, user_id) on delete cascade
);

create index food_photos_meal_idx on public.food_photos (meal_id, user_id);
create index food_photos_user_idx on public.food_photos (user_id);

create table public.food_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  kcal_target integer check (kcal_target between 800 and 10000),
  protein_target_g integer check (protein_target_g between 10 and 500),
  -- When the user agreed that meal photos are sent to the model provider.
  photo_consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
declare
  t text;
begin
  foreach t in array array['food_meals', 'food_items', 'food_photos', 'food_settings'] loop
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

-- Photos. No update policy: a photo is never overwritten.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('food-photos', 'food-photos', false, 2097152, array['image/jpeg']);

create policy "food photos select own" on storage.objects
  for select to authenticated
  using (bucket_id = 'food-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- One folder level only: account deletion lists a user's folder without going into subfolders.
-- The profile is deleted with its account, so a token that outlives the account cannot leave a file behind.
create policy "food photos insert own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'food-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and array_length(storage.foldername(name), 1) = 1
    and exists (select 1 from public.profiles where id = (select auth.uid()))
  );

create policy "food photos delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'food-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
