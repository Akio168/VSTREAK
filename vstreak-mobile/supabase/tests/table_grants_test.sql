begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

select ok(
  has_table_privilege('authenticated', 'public.' || t, 'select')
    and has_table_privilege('authenticated', 'public.' || t, 'insert')
    and has_table_privilege('authenticated', 'public.' || t, 'update'),
  'authenticated can read and write ' || t
)
from unnest(array['profiles','exercises','exercise_regions','workout_sessions','gym_sets','body_measurements','food_meals','food_items','food_photos','food_settings','money_entries','money_budgets','tasks','task_days']) as t;

select ok(not has_table_privilege('anon', 'public.' || t, 'select'), 'anon cannot read ' || t)
from unnest(array['profiles','exercises','exercise_regions','workout_sessions','gym_sets','body_measurements','food_meals','food_items','food_photos','food_settings','money_entries','money_budgets','tasks','task_days','xp_events']) as t;

select ok(not has_table_privilege('authenticated', 'public.' || t, 'delete'), 'authenticated cannot delete from ' || t)
from unnest(array['profiles','exercises','exercise_regions','workout_sessions','gym_sets','body_measurements','food_meals','food_items','food_photos','food_settings','money_entries','money_budgets','tasks','task_days','xp_events']) as t;

-- the XP ledger is only added to
select ok(has_table_privilege('authenticated', 'public.xp_events', 'select'), 'authenticated can read xp_events');
select ok(has_table_privilege('authenticated', 'public.xp_events', 'insert'), 'authenticated can add to xp_events');
select ok(not has_table_privilege('authenticated', 'public.xp_events', 'update'), 'authenticated cannot update xp_events');

-- Raises an error if any check failed, so that a failure cannot be overlooked.
select * from finish(true);
rollback;
