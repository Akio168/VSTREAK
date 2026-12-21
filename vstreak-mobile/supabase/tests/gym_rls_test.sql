begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- two users
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'u1@test.com'),
  ('22222222-2222-2222-2222-222222222222', 'u2@test.com');

-- fixtures created as the superuser (bypasses RLS)
insert into public.exercises (id, user_id, slug, name, equipment, kind) values
  ('aaaaaaaa-0000-0000-0000-000000000001', null, 'test-builtin', 'Test builtin', 'machine', 'weighted');
insert into public.exercises (id, user_id, slug, name, equipment, kind) values
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', null, 'U1 custom', 'free_weight', 'weighted'),
  ('aaaaaaaa-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', null, 'U2 custom', 'free_weight', 'weighted');
insert into public.exercise_regions (exercise_id, region, weight) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'chest', 1.0);
insert into public.workout_sessions (id, user_id, local_date, started_at, mode) values
  ('bbbbbbbb-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '2026-12-22', '2026-12-22T10:00:00Z', 'auto'),
  ('bbbbbbbb-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', '2026-12-22', '2026-12-22T10:00:00Z', 'auto');
insert into public.gym_sets (id, user_id, session_id, exercise_id, weight_kg, reps, performed_at, local_date) values
  ('cccccccc-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'bbbbbbbb-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 50, 5, '2026-12-22T10:05:00Z', '2026-12-22');
insert into public.gym_sets (id, user_id, session_id, exercise_id, weight_kg, reps, performed_at, local_date) values
  ('cccccccc-0000-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002', 40, 8, '2026-12-22T09:50:00Z', '2026-12-22');

-- act as user 1
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select results_eq(
  $$select id::text from public.exercises where id in ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000002','aaaaaaaa-0000-0000-0000-000000000003') order by id$$,
  array['aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000002'],
  'user 1 sees built-ins and their own custom exercise, not another user''s'
);

select throws_ok(
  $$insert into public.exercises (id, user_id, slug, name, equipment, kind) values ('aaaaaaaa-0000-0000-0000-000000000009', '22222222-2222-2222-2222-222222222222', null, 'Sneaky', 'machine', 'weighted')$$,
  '42501', null, 'user 1 cannot create an exercise owned by someone else'
);

select throws_ok(
  $$insert into public.exercises (id, user_id, slug, name, equipment, kind) values ('aaaaaaaa-0000-0000-0000-000000000008', null, 'fake-builtin', 'Fake builtin', 'machine', 'weighted')$$,
  '42501', null, 'user 1 cannot create a built-in exercise'
);

select is_empty(
  $$update public.exercises set name = 'Hacked' where id = 'aaaaaaaa-0000-0000-0000-000000000001' returning 1$$,
  'user 1 cannot edit a built-in exercise'
);

select results_eq(
  $$select region from public.exercise_regions where exercise_id = 'aaaaaaaa-0000-0000-0000-000000000001'$$,
  array['chest'],
  'user 1 can read the regions of a built-in exercise'
);

select throws_ok(
  $$insert into public.exercise_regions (exercise_id, region, weight) values ('aaaaaaaa-0000-0000-0000-000000000001', 'triceps', 0.5)$$,
  '42501', null, 'user 1 cannot add regions to a built-in exercise'
);

select lives_ok(
  $$insert into public.workout_sessions (id, user_id, local_date, started_at, mode) values ('bbbbbbbb-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', '2026-12-22', '2026-12-22T12:00:00Z', 'auto')$$,
  'user 1 can create their own session'
);

select lives_ok(
  $$insert into public.gym_sets (id, user_id, session_id, exercise_id, weight_kg, reps, performed_at, local_date) values ('cccccccc-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 100, 5, '2026-12-22T10:01:00Z', '2026-12-22')$$,
  'user 1 can log a set in their own session on a built-in exercise'
);

select throws_ok(
  $$insert into public.gym_sets (id, user_id, session_id, exercise_id, weight_kg, reps, performed_at, local_date) values ('cccccccc-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 100, 5, '2026-12-22T10:02:00Z', '2026-12-22')$$,
  '42501', null, 'user 1 cannot log a set into another user''s session'
);

select throws_ok(
  $$insert into public.gym_sets (id, user_id, session_id, exercise_id, weight_kg, reps, performed_at, local_date) values ('cccccccc-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000003', 100, 5, '2026-12-22T10:03:00Z', '2026-12-22')$$,
  '42501', null, 'user 1 cannot log a set on another user''s custom exercise'
);

select throws_ok(
  $$insert into public.gym_sets (id, user_id, session_id, exercise_id, weight_kg, reps, performed_at, local_date) values ('cccccccc-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 100, 0, '2026-12-22T10:04:00Z', '2026-12-22')$$,
  '23514', null, 'reps must be at least 1'
);

select results_eq(
  $$select count(*)::int from public.gym_sets$$,
  array[2],
  'user 1 sees only their own sets'
);

select results_eq(
  $$select count(*)::int from public.workout_sessions where id in ('bbbbbbbb-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002','bbbbbbbb-0000-0000-0000-000000000009')$$,
  array[2],
  'user 1 sees only their own sessions'
);

select is_empty(
  $$update public.gym_sets set reps = 99 where id = 'cccccccc-0000-0000-0000-000000000002' returning 1$$,
  'user 1 cannot edit another user''s set'
);

select is_empty(
  $$update public.workout_sessions set mode = 'manual' where id = 'bbbbbbbb-0000-0000-0000-000000000002' returning 1$$,
  'user 1 cannot edit another user''s session'
);

select throws_ok(
  $$update public.gym_sets set session_id = 'bbbbbbbb-0000-0000-0000-000000000002' where id = 'cccccccc-0000-0000-0000-000000000006'$$,
  '42501', null, 'user 1 cannot re-point their own set into another user''s session'
);

select throws_ok(
  $$insert into public.gym_sets (id, user_id, session_id, exercise_id, weight_kg, reps, performed_at, local_date) values ('cccccccc-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 100, 5, '2026-12-22T10:06:00Z', '2026-12-22') on conflict (id) do update set reps = excluded.reps$$,
  '42501', null, 'user 1 cannot take over another user''s set with an upsert'
);

select throws_ok(
  $$insert into public.workout_sessions (id, user_id, local_date, started_at, mode) values ('bbbbbbbb-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', '2026-12-22', '2026-12-22T12:00:00Z', 'auto') on conflict (id) do update set mode = excluded.mode$$,
  '42501', null, 'user 1 cannot take over another user''s session with an upsert'
);

select is_empty(
  $$update public.exercise_regions set weight = 0.5 where exercise_id = 'aaaaaaaa-0000-0000-0000-000000000001' returning 1$$,
  'user 1 cannot edit the regions of a built-in exercise'
);

-- user 1 is deleted: their rows go, built-ins stay
reset role;
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select results_eq(
  $$select (select count(*) from public.gym_sets where user_id = '11111111-1111-1111-1111-111111111111')::int
         + (select count(*) from public.workout_sessions where user_id = '11111111-1111-1111-1111-111111111111')::int
         + (select count(*) from public.exercises where user_id = '11111111-1111-1111-1111-111111111111')::int$$,
  array[0],
  'deleting a user removes their sessions, sets and custom exercises'
);

select * from finish();
rollback;
