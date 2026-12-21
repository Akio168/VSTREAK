-- Built-in exercise library. Ids are derived from the slug so they are identical in every environment.
-- Region weights: 1.0 for the main mover, 0.2 to 0.7 for helpers.

create temporary table seed_exercises (
  slug text not null,
  name text not null,
  equipment text not null,
  kind text not null,
  regions text not null
);

insert into seed_exercises (slug, name, equipment, kind, regions) values
  -- free weights
  ('back-squat', 'Back squat', 'free_weight', 'weighted', 'quads:1.0,glutes:0.6,hamstrings:0.3,lower_back:0.3'),
  ('front-squat', 'Front squat', 'free_weight', 'weighted', 'quads:1.0,glutes:0.4,abs:0.3,upper_back:0.2'),
  ('romanian-deadlift', 'Romanian deadlift', 'free_weight', 'weighted', 'hamstrings:1.0,glutes:0.6,lower_back:0.5'),
  ('deadlift', 'Deadlift', 'free_weight', 'weighted', 'hamstrings:1.0,glutes:0.7,lower_back:0.6,upper_back:0.4,forearms:0.3'),
  ('sumo-deadlift', 'Sumo deadlift', 'free_weight', 'weighted', 'glutes:1.0,quads:0.6,hamstrings:0.6,lower_back:0.4'),
  ('bench-press', 'Bench press', 'free_weight', 'weighted', 'chest:1.0,triceps:0.5,front_delts:0.4'),
  ('incline-bench-press', 'Incline bench press', 'free_weight', 'weighted', 'chest:1.0,front_delts:0.5,triceps:0.4'),
  ('decline-bench-press', 'Decline bench press', 'free_weight', 'weighted', 'chest:1.0,triceps:0.4,front_delts:0.2'),
  ('dumbbell-bench-press', 'Dumbbell bench press', 'free_weight', 'weighted', 'chest:1.0,triceps:0.4,front_delts:0.3'),
  ('incline-dumbbell-press', 'Incline dumbbell press', 'free_weight', 'weighted', 'chest:1.0,front_delts:0.5,triceps:0.3'),
  ('overhead-press', 'Overhead press', 'free_weight', 'weighted', 'front_delts:1.0,triceps:0.5,side_delts:0.4,upper_back:0.2'),
  ('dumbbell-shoulder-press', 'Dumbbell shoulder press', 'free_weight', 'weighted', 'front_delts:1.0,side_delts:0.5,triceps:0.4'),
  ('dumbbell-lateral-raise', 'Dumbbell lateral raise', 'free_weight', 'weighted', 'side_delts:1.0,rear_delts:0.2'),
  ('barbell-row', 'Barbell row', 'free_weight', 'weighted', 'upper_back:1.0,lats:0.6,rear_delts:0.4,biceps:0.4,lower_back:0.3'),
  ('dumbbell-row', 'Dumbbell row', 'free_weight', 'weighted', 'lats:1.0,upper_back:0.6,biceps:0.4,rear_delts:0.3'),
  ('t-bar-row', 'T-bar row', 'free_weight', 'weighted', 'upper_back:1.0,lats:0.6,biceps:0.4,rear_delts:0.3'),
  ('barbell-curl', 'Barbell curl', 'free_weight', 'weighted', 'biceps:1.0,forearms:0.3'),
  ('dumbbell-curl', 'Dumbbell curl', 'free_weight', 'weighted', 'biceps:1.0,forearms:0.3'),
  ('hammer-curl', 'Hammer curl', 'free_weight', 'weighted', 'biceps:1.0,forearms:0.6'),
  ('skull-crusher', 'Skull crusher', 'free_weight', 'weighted', 'triceps:1.0'),
  ('close-grip-bench-press', 'Close-grip bench press', 'free_weight', 'weighted', 'triceps:1.0,chest:0.6,front_delts:0.3'),
  ('walking-lunge', 'Walking lunge', 'free_weight', 'weighted', 'quads:1.0,glutes:0.6,hamstrings:0.3'),
  ('bulgarian-split-squat', 'Bulgarian split squat', 'free_weight', 'weighted', 'quads:1.0,glutes:0.7,hamstrings:0.2'),
  ('hip-thrust', 'Hip thrust', 'free_weight', 'weighted', 'glutes:1.0,hamstrings:0.3,quads:0.2'),
  ('good-morning', 'Good morning', 'free_weight', 'weighted', 'hamstrings:1.0,lower_back:0.7,glutes:0.5'),
  ('standing-calf-raise', 'Standing calf raise', 'free_weight', 'weighted', 'calves:1.0'),
  ('barbell-shrug', 'Barbell shrug', 'free_weight', 'weighted', 'upper_back:1.0,forearms:0.2'),
  -- machines
  ('leg-press', 'Leg press', 'machine', 'weighted', 'quads:1.0,glutes:0.5,hamstrings:0.3'),
  ('hack-squat', 'Hack squat', 'machine', 'weighted', 'quads:1.0,glutes:0.4'),
  ('leg-extension', 'Leg extension', 'machine', 'weighted', 'quads:1.0'),
  ('seated-leg-curl', 'Seated leg curl', 'machine', 'weighted', 'hamstrings:1.0'),
  ('lying-leg-curl', 'Lying leg curl', 'machine', 'weighted', 'hamstrings:1.0'),
  ('hip-abduction-machine', 'Hip abduction machine', 'machine', 'weighted', 'glutes:1.0'),
  ('seated-calf-raise', 'Seated calf raise', 'machine', 'weighted', 'calves:1.0'),
  ('chest-press-machine', 'Chest press machine', 'machine', 'weighted', 'chest:1.0,triceps:0.4,front_delts:0.3'),
  ('pec-deck', 'Pec deck', 'machine', 'weighted', 'chest:1.0,front_delts:0.2'),
  ('shoulder-press-machine', 'Shoulder press machine', 'machine', 'weighted', 'front_delts:1.0,side_delts:0.4,triceps:0.4'),
  ('lateral-raise-machine', 'Lateral raise machine', 'machine', 'weighted', 'side_delts:1.0'),
  ('lat-pulldown', 'Lat pulldown', 'machine', 'weighted', 'lats:1.0,biceps:0.4,upper_back:0.4,rear_delts:0.2'),
  ('seated-row-machine', 'Seated row machine', 'machine', 'weighted', 'upper_back:1.0,lats:0.5,biceps:0.3,rear_delts:0.3'),
  ('reverse-pec-deck', 'Reverse pec deck', 'machine', 'weighted', 'rear_delts:1.0,upper_back:0.4'),
  ('bicep-curl-machine', 'Bicep curl machine', 'machine', 'weighted', 'biceps:1.0'),
  ('tricep-extension-machine', 'Tricep extension machine', 'machine', 'weighted', 'triceps:1.0'),
  ('ab-crunch-machine', 'Ab crunch machine', 'machine', 'weighted', 'abs:1.0'),
  ('back-extension-machine', 'Back extension machine', 'machine', 'weighted', 'lower_back:1.0,glutes:0.4,hamstrings:0.3'),
  ('smith-machine-squat', 'Smith machine squat', 'machine', 'weighted', 'quads:1.0,glutes:0.5,hamstrings:0.2'),
  ('smith-machine-bench-press', 'Smith machine bench press', 'machine', 'weighted', 'chest:1.0,triceps:0.4,front_delts:0.3'),
  -- cables
  ('cable-row', 'Cable row', 'cable', 'weighted', 'upper_back:1.0,lats:0.5,biceps:0.3,rear_delts:0.3'),
  ('cable-fly', 'Cable fly', 'cable', 'weighted', 'chest:1.0,front_delts:0.2'),
  ('tricep-pushdown', 'Tricep pushdown', 'cable', 'weighted', 'triceps:1.0'),
  ('cable-curl', 'Cable curl', 'cable', 'weighted', 'biceps:1.0,forearms:0.2'),
  ('face-pull', 'Face pull', 'cable', 'weighted', 'rear_delts:1.0,upper_back:0.5,side_delts:0.2'),
  ('cable-lateral-raise', 'Cable lateral raise', 'cable', 'weighted', 'side_delts:1.0'),
  ('cable-crunch', 'Cable crunch', 'cable', 'weighted', 'abs:1.0,obliques:0.2'),
  ('straight-arm-pulldown', 'Straight-arm pulldown', 'cable', 'weighted', 'lats:1.0,triceps:0.2'),
  ('cable-woodchop', 'Cable woodchop', 'cable', 'weighted', 'obliques:1.0,abs:0.4'),
  -- bodyweight
  ('pull-up', 'Pull-up', 'bodyweight', 'bodyweight', 'lats:1.0,biceps:0.5,upper_back:0.4,forearms:0.3'),
  ('chin-up', 'Chin-up', 'bodyweight', 'bodyweight', 'lats:1.0,biceps:0.7,upper_back:0.3'),
  ('push-up', 'Push-up', 'bodyweight', 'bodyweight', 'chest:1.0,triceps:0.5,front_delts:0.4,abs:0.2'),
  ('dip', 'Dip', 'bodyweight', 'bodyweight', 'triceps:1.0,chest:0.6,front_delts:0.3'),
  ('bodyweight-squat', 'Bodyweight squat', 'bodyweight', 'bodyweight', 'quads:1.0,glutes:0.5'),
  ('hanging-leg-raise', 'Hanging leg raise', 'bodyweight', 'bodyweight', 'abs:1.0,obliques:0.3,forearms:0.2'),
  ('crunch', 'Crunch', 'bodyweight', 'bodyweight', 'abs:1.0,obliques:0.2'),
  ('back-extension', 'Back extension', 'bodyweight', 'bodyweight', 'lower_back:1.0,glutes:0.4,hamstrings:0.3'),
  ('inverted-row', 'Inverted row', 'bodyweight', 'bodyweight', 'upper_back:1.0,lats:0.5,biceps:0.4,rear_delts:0.3'),
  ('glute-bridge', 'Glute bridge', 'bodyweight', 'bodyweight', 'glutes:1.0,hamstrings:0.3');

insert into public.exercises (id, user_id, slug, name, equipment, kind)
select md5('vstreak:exercise:' || slug)::uuid, null, slug, name, equipment, kind
from seed_exercises
on conflict (id) do nothing;

insert into public.exercise_regions (exercise_id, region, weight)
select
  md5('vstreak:exercise:' || s.slug)::uuid,
  split_part(r, ':', 1),
  split_part(r, ':', 2)::numeric
from seed_exercises s, unnest(string_to_array(s.regions, ',')) as r
on conflict (exercise_id, region) do nothing;

drop table seed_exercises;
