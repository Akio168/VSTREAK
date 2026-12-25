-- Table privileges for signed-in users. Row-level security decides which rows they can touch;
-- without these grants every request is refused before a policy is consulted.
-- No delete: rows are soft-deleted, and removing an account cascades from auth.users.
-- Nothing is granted to anon.
grant select, insert, update on
  public.profiles,
  public.exercises,
  public.exercise_regions,
  public.workout_sessions,
  public.gym_sets,
  public.body_measurements
to authenticated;
