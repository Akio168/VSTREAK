begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email)
values
  ('123e4567-e89b-12d3-a456-426614174000', 'user1@test.com'),
  ('987fcdeb-51a2-43d7-9012-345678901234', 'user2@test.com');

-- the signup trigger created a profile for each user
select is(
  (select count(*) from public.profiles)::int,
  2,
  'signup creates a profile row per user'
);

select is(
  (select timezone from public.profiles where id = '123e4567-e89b-12d3-a456-426614174000'),
  'UTC',
  'new profiles default to UTC'
);

-- as user 1
set local role authenticated;
set local request.jwt.claim.sub = '123e4567-e89b-12d3-a456-426614174000';

select results_eq(
  'select count(*) from public.profiles',
  array[1::bigint],
  'user 1 sees only their own profile'
);

select results_eq(
  $$update public.profiles set display_name = 'One' where id = '123e4567-e89b-12d3-a456-426614174000'::uuid returning display_name$$,
  array['One'],
  'user 1 can update their own profile'
);

select is_empty(
  $$update public.profiles set display_name = 'Hacked' where id = '987fcdeb-51a2-43d7-9012-345678901234'::uuid returning 1$$,
  'user 1 cannot update user 2'
);

select throws_ok(
  $$update public.profiles set weight_unit = 'stone' where id = '123e4567-e89b-12d3-a456-426614174000'::uuid$$,
  '23514',
  null,
  'weight_unit only accepts kg or lb'
);

-- deleting the auth user removes the profile (account deletion cascades)
reset role;
delete from auth.users where id = '987fcdeb-51a2-43d7-9012-345678901234';
select is(
  (select count(*) from public.profiles where id = '987fcdeb-51a2-43d7-9012-345678901234')::int,
  0,
  'deleting a user cascades to the profile'
);

select * from finish();
rollback;
