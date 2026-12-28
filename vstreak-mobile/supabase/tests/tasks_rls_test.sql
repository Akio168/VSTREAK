begin;
create extension if not exists pgtap with schema extensions;
select plan(89);

insert into auth.users (id, email) values
  ('61111111-1111-1111-1111-111111111111', 't1@test.com'),
  ('62222222-2222-2222-2222-222222222222', 't2@test.com');

-- user 2's rows, created as the superuser
insert into public.tasks (id, user_id, title, category, local_date, source) values
  ('a2000000-0000-0000-0000-000000000001', '62222222-2222-2222-2222-222222222222', 'Theirs', 'general', '2026-12-28', 'manual');
insert into public.task_days (task_id, local_date, user_id, status, done_at) values
  ('a2000000-0000-0000-0000-000000000001', '2026-12-28', '62222222-2222-2222-2222-222222222222', 'done', now());
insert into public.xp_events (id, user_id, source, ref_id, points, local_date) values
  ('b2000000-0000-0000-0000-000000000001', '62222222-2222-2222-2222-222222222222', 'task', 'a2000000-0000-0000-0000-000000000001:2026-12-28', 10, '2026-12-28');

-- act as user 1
set local role authenticated;
set local request.jwt.claim.sub = '61111111-1111-1111-1111-111111111111';

select is_empty('select 1 from public.tasks', 'user 1 cannot see user 2 tasks');
select is_empty('select 1 from public.task_days', 'user 1 cannot see user 2 task days');
select is_empty('select 1 from public.xp_events', 'user 1 cannot see user 2 XP events');
select is_empty('select 1 from public.xp_totals', 'user 1 cannot see user 2 total');

-- tasks
select lives_ok($$insert into public.tasks (id, user_id, title, category, local_date, source) values ('a1000000-0000-0000-0000-000000000001', '61111111-1111-1111-1111-111111111111', 'x', 'general', '2026-12-28', 'manual')$$, 'user 1 can add a task');
select lives_ok($$insert into public.tasks (id, user_id, title, category, local_date, time_minutes, repeat_days, repeat_until, remind_before, source) values ('a1000000-0000-0000-0000-000000000002', '61111111-1111-1111-1111-111111111111', repeat('x', 120), 'study', '2026-12-28', 1439, 127, '2026-12-27', 1440, 'assistant')$$, 'user 1 can add a series at the limits');
select lives_ok($$update public.tasks set time_minutes = 0, repeat_days = 1, remind_before = 0 where id = 'a1000000-0000-0000-0000-000000000002'$$, 'the lower limits are accepted');
select results_eq($$update public.tasks set title = 'Read' where id = 'a1000000-0000-0000-0000-000000000001' returning title$$, array['Read'], 'user 1 can change their task');
select results_eq($$update public.tasks set deleted_at = now() where id = 'a1000000-0000-0000-0000-000000000002' returning 1$$, array[1], 'user 1 can soft-delete their task');

select throws_ok($$insert into public.tasks (id, user_id, title, category, local_date, source) values ('a1000000-0000-0000-0000-000000000003', '62222222-2222-2222-2222-222222222222', 'x', 'general', '2026-12-28', 'manual')$$, '42501', null, 'user 1 cannot add a task for user 2');
select throws_ok($$insert into public.tasks (id, user_id, title, category, local_date, source) values ('a2000000-0000-0000-0000-000000000001', '61111111-1111-1111-1111-111111111111', 'x', 'general', '2026-12-28', 'manual') on conflict (id) do update set user_id = excluded.user_id$$, '42501', null, 'user 1 cannot take over user 2''s task with an upsert');
select is_empty($$update public.tasks set title = 'Mine' where id = 'a2000000-0000-0000-0000-000000000001' returning 1$$, 'user 1 cannot change user 2''s task');
select throws_ok($$update public.tasks set user_id = '62222222-2222-2222-2222-222222222222' where id = 'a1000000-0000-0000-0000-000000000001'$$, '42501', null, 'user 1 cannot give their task to user 2');

select throws_ok($$update public.tasks set title = '' where id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'an empty title is rejected');
select throws_ok($$update public.tasks set title = repeat('x', 121) where id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'a title over 120 characters is rejected');
select throws_ok($$update public.tasks set category = 'Study' where id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'a wrong category id is rejected');
select throws_ok($$update public.tasks set time_minutes = -1 where id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'a negative time is rejected');
select throws_ok($$update public.tasks set time_minutes = 1440 where id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'a time after the day is rejected');
select throws_ok($$update public.tasks set repeat_days = 0 where id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'a repeat on no weekday is rejected');
select throws_ok($$update public.tasks set repeat_days = 128 where id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'a repeat over seven weekdays is rejected');
select throws_ok($$update public.tasks set repeat_until = '2026-12-31' where id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'an end date on a single task is rejected');
select throws_ok($$update public.tasks set repeat_until = '2026-12-26' where id = 'a1000000-0000-0000-0000-000000000002'$$, '23514', null, 'an end two days before the start is rejected');
select throws_ok($$update public.tasks set remind_before = 0 where id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'a reminder without a time is rejected');
select throws_ok($$update public.tasks set remind_before = -1 where id = 'a1000000-0000-0000-0000-000000000002'$$, '23514', null, 'a negative reminder is rejected');
select throws_ok($$update public.tasks set remind_before = 1441 where id = 'a1000000-0000-0000-0000-000000000002'$$, '23514', null, 'a reminder over one day is rejected');
select throws_ok($$update public.tasks set source = 'import' where id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'an unknown source is rejected');

-- task days
select lives_ok($$insert into public.task_days (task_id, local_date, user_id, status, done_at) values ('a1000000-0000-0000-0000-000000000001', '2026-12-28', '61111111-1111-1111-1111-111111111111', 'done', now())$$, 'user 1 can tick their task');
select lives_ok($$insert into public.task_days (task_id, local_date, user_id, status, done_at) values ('a1000000-0000-0000-0000-000000000001', '2026-12-28', '61111111-1111-1111-1111-111111111111', 'open', null) on conflict (task_id, local_date) do update set status = excluded.status, done_at = excluded.done_at$$, 'user 1 can untick it with an upsert');

select throws_ok($$insert into public.task_days (task_id, local_date, user_id, status) values ('a2000000-0000-0000-0000-000000000001', '2026-12-29', '61111111-1111-1111-1111-111111111111', 'open')$$, '23503', null, 'a row cannot point at user 2''s task');
select throws_ok($$insert into public.task_days (task_id, local_date, user_id, status) values ('a2000000-0000-0000-0000-000000000001', '2026-12-29', '62222222-2222-2222-2222-222222222222', 'open')$$, '42501', null, 'user 1 cannot add a task day for user 2');
select throws_ok($$insert into public.task_days (task_id, local_date, user_id, status) values ('a2000000-0000-0000-0000-000000000001', '2026-12-28', '61111111-1111-1111-1111-111111111111', 'open') on conflict (task_id, local_date) do update set user_id = excluded.user_id, status = excluded.status$$, '42501', null, 'user 1 cannot take over user 2''s task day with an upsert');
select is_empty($$update public.task_days set status = 'open', done_at = null where task_id = 'a2000000-0000-0000-0000-000000000001' returning 1$$, 'user 1 cannot change user 2''s task day');
select throws_ok($$update public.task_days set user_id = '62222222-2222-2222-2222-222222222222' where task_id = 'a1000000-0000-0000-0000-000000000001'$$, '42501', null, 'user 1 cannot give their task day to user 2');

select throws_ok($$update public.task_days set status = 'late' where task_id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'an unknown status is rejected');
select throws_ok($$update public.task_days set status = 'done' where task_id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'done without a time is rejected');
select throws_ok($$update public.task_days set done_at = now() where task_id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'a done time on another status is rejected');

-- XP events: limits, tested with inserts because there is no update grant
select throws_ok($$insert into public.xp_events (id, user_id, source, ref_id, points, local_date) values ('b1000000-0000-0000-0000-000000000009', '61111111-1111-1111-1111-111111111111', 'task', 'a1000000-0000-0000-0000-000000000001:2026-12-28', 50, '2026-12-28')$$, '23514', null, 'a task event of 50 is rejected');
select throws_ok($$insert into public.xp_events (id, user_id, source, ref_id, points, local_date) values ('b1000000-0000-0000-0000-000000000009', '61111111-1111-1111-1111-111111111111', 'day', '2026-12-28', 10, '2026-12-28')$$, '23514', null, 'a day event of 10 is rejected');
select throws_ok($$insert into public.xp_events (id, user_id, source, ref_id, points, local_date) values ('b1000000-0000-0000-0000-000000000009', '61111111-1111-1111-1111-111111111111', 'gym', '2026-12-28', 10, '2026-12-28')$$, '23514', null, 'an unknown event source is rejected');
select throws_ok($$insert into public.xp_events (id, user_id, source, ref_id, points, local_date) values ('b1000000-0000-0000-0000-000000000009', '61111111-1111-1111-1111-111111111111', 'day', '2026-12-27', 50, '2026-12-28')$$, '23514', null, 'a day event naming another day is rejected');
select throws_ok($$insert into public.xp_events (id, user_id, source, ref_id, points, local_date) values ('b1000000-0000-0000-0000-000000000009', '61111111-1111-1111-1111-111111111111', 'task', 'a1000000-0000-0000-0000-000000000001', 10, '2026-12-28')$$, '23514', null, 'a task event without a day is rejected');
select throws_ok($$insert into public.xp_events (id, user_id, source, ref_id, points, local_date) values ('b1000000-0000-0000-0000-000000000009', '61111111-1111-1111-1111-111111111111', 'task', 'A1000000-0000-0000-0000-000000000001:2026-12-28', 10, '2026-12-28')$$, '23514', null, 'a second spelling of a task id is rejected');
select throws_ok($$insert into public.xp_events (id, user_id, source, ref_id, points, local_date) values ('b1000000-0000-0000-0000-000000000009', '62222222-2222-2222-2222-222222222222', 'day', '2026-12-28', 50, '2026-12-28')$$, '42501', null, 'user 1 cannot add XP for user 2');

-- totals; the only task day of user 1 on 28 December is now open
select lives_ok($$insert into public.xp_events (id, user_id, source, ref_id, points, local_date) values ('b1000000-0000-0000-0000-000000000001', '61111111-1111-1111-1111-111111111111', 'task', 'a1000000-0000-0000-0000-000000000001:2026-12-28', 10, '2026-12-28'), ('b1000000-0000-0000-0000-000000000002', '61111111-1111-1111-1111-111111111111', 'day', '2026-12-28', 50, '2026-12-28')$$, 'user 1 can add XP');
select results_eq('select total from public.xp_totals', array[0::bigint], 'the total is 0 while the task is unticked');
select lives_ok($$update public.task_days set status = 'done', done_at = now() where task_id = 'a1000000-0000-0000-0000-000000000001'$$, 'ticking');
select results_eq('select total from public.xp_totals', array[60::bigint], 'both events count after ticking');
select lives_ok($$update public.task_days set status = 'open', done_at = null where task_id = 'a1000000-0000-0000-0000-000000000001'$$, 'unticking');
select results_eq('select total from public.xp_totals', array[0::bigint], 'neither event counts after unticking');
select lives_ok($$update public.task_days set status = 'done', done_at = now() where task_id = 'a1000000-0000-0000-0000-000000000001'$$, 'ticking again');
select results_eq('select total from public.xp_totals', array[60::bigint], 'both events count again');

-- a cleared day that was not dropped leaves the day event; only done counts a task event
select lives_ok($$update public.task_days set status = 'none', done_at = null where task_id = 'a1000000-0000-0000-0000-000000000001'$$, 'clearing');
select results_eq('select total from public.xp_totals', array[50::bigint], 'none leaves the day event counting');
select throws_ok($$update public.task_days set status = 'moved' where task_id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'moved without dropped is rejected');
select throws_ok($$update public.task_days set status = 'skipped' where task_id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'skipped without dropped is rejected');
select throws_ok($$update public.task_days set missed = true where task_id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'missed without dropped is rejected');

-- dropped stops the day event whatever the status, also after a tick or a delete, until it is taken back
select lives_ok($$update public.task_days set status = 'moved', dropped = true, missed = true where task_id = 'a1000000-0000-0000-0000-000000000001'$$, 'moving a missed task');
select results_eq('select total from public.xp_totals', array[0::bigint], 'moved stops the day event');
select lives_ok($$update public.task_days set status = 'skipped' where task_id = 'a1000000-0000-0000-0000-000000000001'$$, 'skipping');
select results_eq('select total from public.xp_totals', array[0::bigint], 'skipped stops the day event');
select lives_ok($$update public.task_days set status = 'none' where task_id = 'a1000000-0000-0000-0000-000000000001'$$, 'clearing a dropped day');
select results_eq('select total from public.xp_totals', array[0::bigint], 'dropped alone stops the day event');
select lives_ok($$update public.task_days set status = 'done', done_at = now() where task_id = 'a1000000-0000-0000-0000-000000000001'$$, 'ticking a dropped task');
select results_eq('select total from public.xp_totals', array[10::bigint], 'a later tick earns the task event only');
select lives_ok($$update public.tasks set deleted_at = now() where id = 'a1000000-0000-0000-0000-000000000001'$$, 'deleting the dropped task');
select results_eq('select total from public.xp_totals', array[10::bigint], 'dropped counts after the task is deleted');
select throws_ok($$update public.task_days set dropped = false where task_id = 'a1000000-0000-0000-0000-000000000001'$$, '23514', null, 'a missed day cannot lose only its dropped mark');
select lives_ok($$update public.tasks set deleted_at = null where id = 'a1000000-0000-0000-0000-000000000001'$$, 'undoing the delete');
select lives_ok($$update public.task_days set status = 'none', done_at = null, dropped = false, missed = false where task_id = 'a1000000-0000-0000-0000-000000000001'$$, 'undoing the drop');
select results_eq('select total from public.xp_totals', array[50::bigint], 'the day event counts again');

-- a second, unticked task on the same day, then delete it
select lives_ok($$insert into public.task_days (task_id, local_date, user_id, status) values ('a1000000-0000-0000-0000-000000000002', '2026-12-28', '61111111-1111-1111-1111-111111111111', 'open')$$, 'an open row of another task');
select results_eq('select total from public.xp_totals', array[50::bigint], 'an open row of a deleted task does not stop the day event');
select lives_ok($$update public.tasks set deleted_at = null where id = 'a1000000-0000-0000-0000-000000000002'$$, 'restoring the task');
select results_eq('select total from public.xp_totals', array[0::bigint], 'an open row of a live task stops the day event');
select lives_ok($$update public.task_days set status = 'done', done_at = now() where local_date = '2026-12-28'$$, 'ticking both');
select lives_ok($$update public.tasks set deleted_at = now() where id = 'a1000000-0000-0000-0000-000000000001'$$, 'deleting a done task');
select results_eq('select total from public.xp_totals', array[60::bigint], 'a done task keeps its XP after it is deleted');

-- the ledger is append-only
select lives_ok($$insert into public.xp_events (id, user_id, source, ref_id, points, local_date) values ('b1000000-0000-0000-0000-000000000003', '61111111-1111-1111-1111-111111111111', 'day', '2026-12-28', 50, '2026-12-28') on conflict (user_id, source, ref_id) do nothing$$, 'a repeated event is ignored');
select results_eq($$select count(*) from public.xp_events where source = 'day'$$, array[1::bigint], 'the day still has one event');
select throws_ok($$insert into public.xp_events (id, user_id, source, ref_id, points, local_date) values ('b1000000-0000-0000-0000-000000000003', '61111111-1111-1111-1111-111111111111', 'day', '2026-12-28', 50, '2026-12-28')$$, '23505', null, 'a repeated event conflicts');
select throws_ok($$insert into public.xp_events (id, user_id, source, ref_id, points, local_date) values ('b1000000-0000-0000-0000-000000000003', '61111111-1111-1111-1111-111111111111', 'day', '2026-12-28', 50, '2026-12-28') on conflict (user_id, source, ref_id) do update set points = excluded.points$$, '42501', null, 'the ledger cannot be upserted');
select throws_ok($$update public.xp_events set local_date = local_date$$, '42501', null, 'the ledger cannot be updated');
select throws_ok($$delete from public.xp_events$$, '42501', null, 'the ledger cannot be deleted from');
select throws_ok($$delete from public.tasks$$, '42501', null, 'tasks cannot be deleted');
select throws_ok($$delete from public.task_days$$, '42501', null, 'task days cannot be deleted');

reset role;
set local role anon;
select throws_ok('select 1 from public.xp_totals', '42501', null, 'anon cannot read totals');
reset role;

delete from auth.users where id = '62222222-2222-2222-2222-222222222222';
select is_empty($$select 1 from public.tasks where user_id = '62222222-2222-2222-2222-222222222222'$$, 'deleting a user removes their tasks');
select is_empty($$select 1 from public.task_days where user_id = '62222222-2222-2222-2222-222222222222'$$, 'deleting a user removes their task days');
select is_empty($$select 1 from public.xp_events where user_id = '62222222-2222-2222-2222-222222222222'$$, 'deleting a user removes their XP events');

-- Raises an error if any check failed, so that a failure cannot be overlooked.
select * from finish(true);
rollback;
