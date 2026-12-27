begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values
  ('51111111-1111-1111-1111-111111111111', 'u1@test.com'),
  ('52222222-2222-2222-2222-222222222222', 'u2@test.com');

set local role service_role;
select is(public.reserve_ai_use('51111111-1111-1111-1111-111111111111', 'food', 2), 1, 'the first use leaves one');
select is(public.reserve_ai_use('51111111-1111-1111-1111-111111111111', 'food', 2), 0, 'the second use leaves none');
select is(public.reserve_ai_use('51111111-1111-1111-1111-111111111111', 'food', 2), null, 'the third use is refused');
select is((select used from public.ai_usage where user_id = '51111111-1111-1111-1111-111111111111' and feature = 'food'), 2, 'a refused use is not counted');
select is(public.reserve_ai_use('52222222-2222-2222-2222-222222222222', 'food', 2), 1, 'another user has their own count');
select is(public.reserve_ai_use('51111111-1111-1111-1111-111111111111', 'chat', 2), 1, 'another feature has its own count');
select is(public.reserve_ai_use('52222222-2222-2222-2222-222222222222', 'none', 0), null, 'a limit of 0 refuses the first use');

reset role;
update public.ai_usage set day = day - 1 where user_id in ('51111111-1111-1111-1111-111111111111', '52222222-2222-2222-2222-222222222222');
set local role service_role;
select is(public.reserve_ai_use('51111111-1111-1111-1111-111111111111', 'food', 2), 1, 'a new day starts again');

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '51111111-1111-1111-1111-111111111111';
select throws_ok('select * from public.ai_usage', '42501', null, 'a user cannot read the counter');
select throws_ok($$delete from public.ai_usage$$, '42501', null, 'a user cannot reset the counter');
select throws_ok($$select public.reserve_ai_use('52222222-2222-2222-2222-222222222222', 'food', 100)$$, '42501', null, 'a user cannot use up another user''s estimates');

reset role;
-- Raises an error if any check failed, so that a failure cannot be overlooked.
select * from finish(true);
rollback;
