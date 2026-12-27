begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id, email) values
  ('41111111-1111-1111-1111-111111111111', 'f1@test.com'),
  ('42222222-2222-2222-2222-222222222222', 'f2@test.com');

-- user 2's rows and photo, created as the superuser
insert into public.food_meals (id, user_id, eaten_at, local_date) values
  ('f2000000-0000-0000-0000-000000000001', '42222222-2222-2222-2222-222222222222', '2026-12-28T12:00:00Z', '2026-12-28');
insert into public.food_items (id, user_id, meal_id, position, name, kcal) values
  ('f2000000-0000-0000-0000-000000000002', '42222222-2222-2222-2222-222222222222', 'f2000000-0000-0000-0000-000000000001', 0, 'Soup', 100);
insert into public.food_photos (id, user_id, meal_id, position) values
  ('f2000000-0000-0000-0000-000000000003', '42222222-2222-2222-2222-222222222222', 'f2000000-0000-0000-0000-000000000001', 0);
insert into public.food_settings (user_id, kcal_target) values ('42222222-2222-2222-2222-222222222222', 2000);
insert into storage.objects (bucket_id, name) values ('food-photos', '42222222-2222-2222-2222-222222222222/a.jpg');

-- act as user 1
set local role authenticated;
set local request.jwt.claim.sub = '41111111-1111-1111-1111-111111111111';

select is_empty('select 1 from public.food_meals', 'user 1 cannot see user 2 meals');
select is_empty('select 1 from public.food_items', 'user 1 cannot see user 2 foods');
select is_empty('select 1 from public.food_photos', 'user 1 cannot see user 2 photos');
select is_empty('select 1 from public.food_settings', 'user 1 cannot see user 2 settings');
select is_empty($$select 1 from storage.objects where bucket_id = 'food-photos'$$, 'user 1 cannot see user 2 files');

select lives_ok($$insert into public.food_meals (id, user_id, eaten_at, local_date) values ('f1000000-0000-0000-0000-000000000001', '41111111-1111-1111-1111-111111111111', now(), '2026-12-28')$$, 'user 1 can add a meal');
select lives_ok($$insert into public.food_items (id, user_id, meal_id, position, name, kcal) values ('f1000000-0000-0000-0000-000000000002', '41111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001', 0, 'Rice', 200)$$, 'user 1 can add a food without protein, carbs and fat');
select lives_ok($$insert into public.food_photos (id, user_id, meal_id, position) values ('f1000000-0000-0000-0000-000000000003', '41111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001', 0)$$, 'user 1 can add a photo row');
select lives_ok($$insert into public.food_settings (user_id, photo_consent_at) values ('41111111-1111-1111-1111-111111111111', now()) on conflict (user_id) do update set photo_consent_at = excluded.photo_consent_at$$, 'user 1 can upsert settings');
select lives_ok($$update public.food_meals set deleted_at = now() where id = 'f1000000-0000-0000-0000-000000000001'$$, 'user 1 can soft-delete a meal');
select lives_ok($$insert into storage.objects (bucket_id, name) values ('food-photos', '41111111-1111-1111-1111-111111111111/a.jpg')$$, 'user 1 can add a file to their folder');

select throws_ok($$insert into public.food_meals (id, user_id, eaten_at, local_date) values ('f1000000-0000-0000-0000-000000000004', '42222222-2222-2222-2222-222222222222', now(), '2026-12-28')$$, '42501', null, 'user 1 cannot add a meal for user 2');
select throws_ok($$insert into public.food_items (id, user_id, meal_id, position, name, kcal) values ('f1000000-0000-0000-0000-000000000005', '41111111-1111-1111-1111-111111111111', 'f2000000-0000-0000-0000-000000000001', 1, 'X', 1)$$, '23503', null, 'user 1 cannot add a food to user 2''s meal');
select throws_ok($$insert into public.food_photos (id, user_id, meal_id, position) values ('f1000000-0000-0000-0000-000000000006', '41111111-1111-1111-1111-111111111111', 'f2000000-0000-0000-0000-000000000001', 1)$$, '23503', null, 'user 1 cannot add a photo to user 2''s meal');
select throws_ok($$insert into public.food_meals (id, user_id, eaten_at, local_date) values ('f2000000-0000-0000-0000-000000000001', '41111111-1111-1111-1111-111111111111', now(), '2026-12-28') on conflict (id) do update set note = 'mine'$$, '42501', null, 'user 1 cannot take over user 2''s meal with an upsert');
select is_empty($$update public.food_items set kcal = 1 where id = 'f2000000-0000-0000-0000-000000000002' returning 1$$, 'user 1 cannot change user 2''s food');
select throws_ok($$update public.food_meals set user_id = '42222222-2222-2222-2222-222222222222' where id = 'f1000000-0000-0000-0000-000000000001'$$, '42501', null, 'user 1 cannot give their meal to user 2');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('food-photos', '42222222-2222-2222-2222-222222222222/b.jpg')$$, '42501', null, 'user 1 cannot add a file to user 2''s folder');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('food-photos', 'loose.jpg')$$, '42501', null, 'user 1 cannot add a file outside a user folder');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('food-photos', '41111111-1111-1111-1111-111111111111/sub/c.jpg')$$, '42501', null, 'user 1 cannot add a file in a subfolder');

select throws_ok($$insert into public.food_items (id, user_id, meal_id, position, name, kcal) values ('f1000000-0000-0000-0000-000000000007', '41111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001', 1, 'X', 10001)$$, '23514', null, 'more than 10000 kcal is rejected');
select throws_ok($$insert into public.food_items (id, user_id, meal_id, position, name, kcal) values ('f1000000-0000-0000-0000-000000000008', '41111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001', 1, '', 1)$$, '23514', null, 'an empty name is rejected');
select throws_ok($$update public.food_settings set kcal_target = 799 where user_id = '41111111-1111-1111-1111-111111111111'$$, '23514', null, 'a target below 800 kcal is rejected');

reset role;
select is((select public from storage.buckets where id = 'food-photos'), false, 'the bucket is private');
select is((select allowed_mime_types from storage.buckets where id = 'food-photos'), array['image/jpeg'], 'the bucket takes JPEG only');
-- Direct SQL deletes may be blocked by storage itself, so the policies are read instead.
select results_eq(
  $$select cmd from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'food photos %' order by cmd$$,
  array['DELETE', 'INSERT', 'SELECT'],
  'users can read, add and delete their files, and not overwrite them'
);
select ok(
  (select qual from pg_policies where schemaname = 'storage' and policyname = 'food photos delete own') like '%auth.uid()%',
  'deleting files is limited to the user''s folder'
);

delete from auth.users where id = '42222222-2222-2222-2222-222222222222';
select is_empty($$select 1 from public.food_meals where user_id = '42222222-2222-2222-2222-222222222222'$$, 'deleting a user removes their meals');

-- user 2's token is still valid after the account is gone
set local role authenticated;
set local request.jwt.claim.sub = '42222222-2222-2222-2222-222222222222';
select throws_ok($$insert into storage.objects (bucket_id, name) values ('food-photos', '42222222-2222-2222-2222-222222222222/late.jpg')$$, '42501', null, 'a deleted user cannot add a file');
reset role;

-- Raises an error if any check failed, so that a failure cannot be overlooked.
select * from finish(true);
rollback;
