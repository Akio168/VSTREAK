begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select cmp_ok(
  (select count(*) from public.exercises where user_id is null)::int,
  '>=', 60,
  'at least 60 built-in exercises are seeded'
);

select is(
  (select count(*) from public.exercises e
    where e.user_id is null
      and not exists (select 1 from public.exercise_regions r where r.exercise_id = e.id))::int,
  0,
  'every built-in exercise has at least one region'
);

select is(
  (select count(*) from public.exercises e
    where e.user_id is null
      and (select count(*) from public.exercise_regions r
            where r.exercise_id = e.id and r.weight = 1.00) <> 1)::int,
  0,
  'every built-in exercise has exactly one primary region with weight 1.00'
);

select is(
  (select id from public.exercises where slug = 'back-squat'),
  md5('vstreak:exercise:back-squat')::uuid,
  'built-in ids are derived from their slug'
);

select is(
  (select count(*) from public.exercises where user_id is null and equipment = 'bodyweight' and kind <> 'bodyweight')::int,
  0,
  'bodyweight equipment always has the bodyweight kind'
);

select is(
  (select count(*) from public.exercises where user_id is null and equipment <> 'bodyweight' and kind <> 'weighted')::int,
  0,
  'all other built-ins are weighted'
);

select * from finish();
rollback;
