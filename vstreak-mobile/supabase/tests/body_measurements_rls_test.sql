begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('31111111-1111-1111-1111-111111111111', 'b1@test.com'),
  ('32222222-2222-2222-2222-222222222222', 'b2@test.com');

-- user 2's measurement, created as the superuser
insert into public.body_measurements (id, user_id, measured_at, local_date, weight_kg) values
  ('b1000000-0000-0000-0000-000000000002', '32222222-2222-2222-2222-222222222222', '2026-12-20T08:00:00Z', '2026-12-20', 80);

-- act as user 1
set local role authenticated;
set local request.jwt.claim.sub = '31111111-1111-1111-1111-111111111111';

select is_empty(
  $$select 1 from public.body_measurements where user_id = '32222222-2222-2222-2222-222222222222'$$,
  'user 1 cannot see user 2 measurements'
);

select lives_ok(
  $$insert into public.body_measurements (id, user_id, measured_at, local_date, weight_kg) values ('b1000000-0000-0000-0000-000000000001', '31111111-1111-1111-1111-111111111111', '2026-12-21T08:00:00Z', '2026-12-21', 79.5)$$,
  'user 1 can add their own measurement'
);

select results_eq(
  $$select count(*)::int from public.body_measurements$$,
  array[1],
  'user 1 sees exactly their own measurement'
);

select lives_ok(
  $$update public.body_measurements set deleted_at = now() where id = 'b1000000-0000-0000-0000-000000000001'$$,
  'user 1 can soft-delete their own measurement'
);

select throws_ok(
  $$insert into public.body_measurements (id, user_id, measured_at, local_date, weight_kg) values ('b1000000-0000-0000-0000-000000000003', '32222222-2222-2222-2222-222222222222', '2026-12-21T09:00:00Z', '2026-12-21', 70)$$,
  '42501', null, 'user 1 cannot add a measurement for user 2'
);

select is_empty(
  $$update public.body_measurements set weight_kg = 99 where id = 'b1000000-0000-0000-0000-000000000002' returning 1$$,
  'user 1 cannot update user 2''s measurement'
);

select throws_ok(
  $$insert into public.body_measurements (id, user_id, measured_at, local_date, weight_kg) values ('b1000000-0000-0000-0000-000000000002', '31111111-1111-1111-1111-111111111111', '2026-12-21T10:00:00Z', '2026-12-21', 75) on conflict (id) do update set weight_kg = excluded.weight_kg$$,
  '42501', null, 'user 1 cannot take over user 2''s measurement with an upsert'
);

select throws_ok(
  $$insert into public.body_measurements (id, user_id, measured_at, local_date, weight_kg) values ('b1000000-0000-0000-0000-000000000004', '31111111-1111-1111-1111-111111111111', '2026-12-21T11:00:00Z', '2026-12-21', 19.99)$$,
  '23514', null, 'bodyweight below 20 kg is rejected'
);

select throws_ok(
  $$insert into public.body_measurements (id, user_id, measured_at, local_date, weight_kg) values ('b1000000-0000-0000-0000-000000000005', '31111111-1111-1111-1111-111111111111', '2026-12-21T12:00:00Z', '2026-12-21', 500.01)$$,
  '23514', null, 'bodyweight above 500 kg is rejected'
);

-- deleting user 1 removes their measurements
reset role;
delete from auth.users where id = '31111111-1111-1111-1111-111111111111';
select results_eq(
  $$select count(*)::int from public.body_measurements where user_id = '31111111-1111-1111-1111-111111111111'$$,
  array[0],
  'deleting a user removes their measurements'
);

select * from finish();
rollback;
