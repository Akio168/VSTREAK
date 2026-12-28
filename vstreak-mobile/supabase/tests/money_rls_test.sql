begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

insert into auth.users (id, email) values
  ('51111111-1111-1111-1111-111111111111', 'm1@test.com'),
  ('52222222-2222-2222-2222-222222222222', 'm2@test.com');

-- user 2's rows, created as the superuser
insert into public.money_entries (id, user_id, kind, amount_minor, currency, category, local_date, logged_at, source) values
  ('e2000000-0000-0000-0000-000000000001', '52222222-2222-2222-2222-222222222222', 'expense', 500, 'SGD', 'food', '2026-12-28', '2026-12-28T12:00:00Z', 'manual');
insert into public.money_budgets (user_id, currency, monthly_minor) values
  ('52222222-2222-2222-2222-222222222222', 'SGD', 90000);

-- act as user 1
set local role authenticated;
set local request.jwt.claim.sub = '51111111-1111-1111-1111-111111111111';

select is_empty('select 1 from public.money_entries', 'user 1 cannot see user 2 entries');
select is_empty('select 1 from public.money_budgets', 'user 1 cannot see user 2 budgets');

select lives_ok($$insert into public.money_entries (id, user_id, kind, amount_minor, currency, category, local_date, logged_at, source) values ('e1000000-0000-0000-0000-000000000001', '51111111-1111-1111-1111-111111111111', 'expense', 1, 'SGD', 'food', '2026-12-28', now(), 'manual')$$, 'user 1 can add an entry of 1');
select lives_ok($$insert into public.money_entries (id, user_id, kind, amount_minor, currency, category, local_date, logged_at, source) values ('e1000000-0000-0000-0000-000000000002', '51111111-1111-1111-1111-111111111111', 'income', 999999999999, 'SGD', 'salary', '2026-12-28', now(), 'manual')$$, 'user 1 can add an entry at the limit');
select results_eq($$update public.money_entries set amount_minor = 950 where id = 'e1000000-0000-0000-0000-000000000001' returning amount_minor$$, array[950::bigint], 'user 1 can change their entry');
select results_eq($$update public.money_entries set deleted_at = now() where id = 'e1000000-0000-0000-0000-000000000001' returning 1$$, array[1], 'user 1 can soft-delete their entry');
select lives_ok($$insert into public.money_budgets (user_id, currency, monthly_minor) values ('51111111-1111-1111-1111-111111111111', 'SGD', 90000)$$, 'user 1 can set a budget');
select lives_ok($$insert into public.money_budgets (user_id, currency, monthly_minor) values ('51111111-1111-1111-1111-111111111111', 'SGD', null) on conflict (user_id, currency) do update set monthly_minor = excluded.monthly_minor$$, 'user 1 can remove a budget with an upsert');
select lives_ok($$insert into public.money_budgets (user_id, currency, monthly_minor) values ('51111111-1111-1111-1111-111111111111', 'MYR', 999999999999)$$, 'user 1 can have a budget in another currency');

select throws_ok($$insert into public.money_entries (id, user_id, kind, amount_minor, currency, category, local_date, logged_at, source) values ('e1000000-0000-0000-0000-000000000003', '52222222-2222-2222-2222-222222222222', 'expense', 1, 'SGD', 'food', '2026-12-28', now(), 'manual')$$, '42501', null, 'user 1 cannot add an entry for user 2');
select throws_ok($$insert into public.money_budgets (user_id, currency, monthly_minor) values ('52222222-2222-2222-2222-222222222222', 'MYR', 1)$$, '42501', null, 'user 1 cannot add a budget for user 2');
select throws_ok($$insert into public.money_entries (id, user_id, kind, amount_minor, currency, category, local_date, logged_at, source) values ('e2000000-0000-0000-0000-000000000001', '51111111-1111-1111-1111-111111111111', 'expense', 1, 'SGD', 'food', '2026-12-28', now(), 'manual') on conflict (id) do update set user_id = excluded.user_id$$, '42501', null, 'user 1 cannot take over user 2''s entry with an upsert');
select is_empty($$update public.money_entries set amount_minor = 1 where id = 'e2000000-0000-0000-0000-000000000001' returning 1$$, 'user 1 cannot change user 2''s entry');
select is_empty($$update public.money_budgets set monthly_minor = 1 where user_id = '52222222-2222-2222-2222-222222222222' returning 1$$, 'user 1 cannot change user 2''s budget');
select throws_ok($$update public.money_entries set user_id = '52222222-2222-2222-2222-222222222222' where id = 'e1000000-0000-0000-0000-000000000001'$$, '42501', null, 'user 1 cannot give their entry to user 2');
select throws_ok($$update public.money_budgets set user_id = '52222222-2222-2222-2222-222222222222' where currency = 'MYR'$$, '42501', null, 'user 1 cannot give their budget to user 2');

select throws_ok($$update public.money_entries set amount_minor = 0 where id = 'e1000000-0000-0000-0000-000000000001'$$, '23514', null, 'an amount of 0 is rejected');
select throws_ok($$update public.money_entries set amount_minor = -1 where id = 'e1000000-0000-0000-0000-000000000001'$$, '23514', null, 'a negative amount is rejected');
select throws_ok($$update public.money_entries set amount_minor = 1000000000000 where id = 'e1000000-0000-0000-0000-000000000001'$$, '23514', null, 'an amount over the limit is rejected');
select throws_ok($$update public.money_entries set kind = 'transfer' where id = 'e1000000-0000-0000-0000-000000000001'$$, '23514', null, 'an unknown kind is rejected');
select throws_ok($$update public.money_entries set source = 'bank' where id = 'e1000000-0000-0000-0000-000000000001'$$, '23514', null, 'an unknown source is rejected');
select throws_ok($$update public.money_entries set currency = 'sgd' where id = 'e1000000-0000-0000-0000-000000000001'$$, '23514', null, 'a wrong currency code is rejected');
select throws_ok($$update public.money_entries set category = 'Food' where id = 'e1000000-0000-0000-0000-000000000001'$$, '23514', null, 'a wrong category id is rejected');
select throws_ok($$update public.money_entries set title = repeat('x', 81) where id = 'e1000000-0000-0000-0000-000000000001'$$, '23514', null, 'a title over 80 characters is rejected');
select throws_ok($$update public.money_budgets set monthly_minor = 0 where currency = 'MYR'$$, '23514', null, 'a budget of 0 is rejected');
select throws_ok($$update public.money_budgets set monthly_minor = -1 where currency = 'MYR'$$, '23514', null, 'a negative budget is rejected');
select throws_ok($$update public.money_budgets set monthly_minor = 1000000000000 where currency = 'MYR'$$, '23514', null, 'a budget over the limit is rejected');
select throws_ok($$insert into public.money_budgets (user_id, currency, monthly_minor) values ('51111111-1111-1111-1111-111111111111', 'US', 1)$$, '23514', null, 'a budget with a wrong currency code is rejected');
select throws_ok($$insert into public.money_budgets (user_id, currency, monthly_minor) values ('51111111-1111-1111-1111-111111111111', 'SGD', 1)$$, '23505', null, 'a second budget for the same currency conflicts');

-- the profile row was created by the sign-up trigger
select is((select currency from public.profiles where id = '51111111-1111-1111-1111-111111111111'), 'SGD', 'the profile currency defaults to SGD');
select results_eq($$update public.profiles set currency = 'JPY' where id = '51111111-1111-1111-1111-111111111111' returning currency$$, array['JPY'], 'user 1 can change their currency');
select throws_ok($$update public.profiles set currency = 'yen' where id = '51111111-1111-1111-1111-111111111111'$$, '23514', null, 'a wrong profile currency is rejected');

reset role;
delete from auth.users where id = '52222222-2222-2222-2222-222222222222';
select is_empty($$select 1 from public.money_entries where user_id = '52222222-2222-2222-2222-222222222222'$$, 'deleting a user removes their entries');
select is_empty($$select 1 from public.money_budgets where user_id = '52222222-2222-2222-2222-222222222222'$$, 'deleting a user removes their budgets');

-- Raises an error if any check failed, so that a failure cannot be overlooked.
select * from finish(true);
rollback;
