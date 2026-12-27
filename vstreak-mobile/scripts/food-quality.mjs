// Compares live estimates with known values. Usage: npm run food-quality, or for some files: npm run food-quality -- 1.jpg
// Reads .media/meals/meals.json: [{ "file": "1.jpg", "food": "Fried rice", "kcal": 520, "protein": 13, "note": "" }]
// An entry without "kcal" is estimated and shown, but not scored.
// Every run sends the listed photos to the model provider and counts against the daily limit.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { Writable } from 'node:stream';
import { createClient } from '@supabase/supabase-js';
import { score } from './food-quality-score.mjs';

const folder = '.media/meals';

async function ask(question, hidden = false) {
  // readline redraws its line, which would erase a question written before it. A hidden one has no visible readline.
  if (hidden) process.stdout.write(question);
  const output = new Writable({ write: (chunk, _encoding, done) => (hidden ? done() : process.stdout.write(chunk, () => done())) });
  const rl = readline.createInterface({ input: process.stdin, output, terminal: true });
  const answer = await rl.question(hidden ? '' : question);
  rl.close();
  if (hidden) process.stdout.write('\n');
  return answer.trim();
}

/** Like the app: long edge at most 1280 px, no metadata. ffmpeg turns the picture upright by itself. */
function prepare(file) {
  const scale = "scale='if(gte(iw,ih),min(1280,iw),-2)':'if(gte(iw,ih),-2,min(1280,ih))'";
  const args = ['-v', 'error', '-i', path.join(folder, file), '-vf', scale, '-map_metadata', '-1', '-frames:v', '1', '-q:v', '5', '-f', 'mjpeg', '-'];
  const { status, stdout, stderr, error } = spawnSync('ffmpeg', args, { maxBuffer: 20_000_000 });
  if (status !== 0) throw new Error(`${file}: ${error?.message ?? stderr}`);
  return stdout.toString('base64');
}

const only = process.argv.slice(2);
// Some Windows editors put a byte order mark in front, which JSON.parse refuses.
const listed = JSON.parse(readFileSync(path.join(folder, 'meals.json'), 'utf8').replace(/^\uFEFF/, ''));
const meals = only.length > 0 ? listed.filter((meal) => only.includes(meal.file)) : listed;
if (meals.length === 0) throw new Error(`No meals to estimate. Check the file names in ${folder}/meals.json.`);
// All photos first, so a missing or broken one stops the run before any estimate is used up.
const photos = meals.map((meal) => prepare(meal.file));

const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { error: signInError } = await supabase.auth.signInWithPassword({
  email: await ask('App email: '),
  password: await ask('App password (not shown): ', true),
});
if (signInError) throw signInError;

const results = [];
for (const [index, meal] of meals.entries()) {
  const started = Date.now();
  const body = { photos: [photos[index]], note: meal.note ?? '' };
  const { data, error } = await supabase.functions.invoke('estimate-food', { body, timeout: 75_000 });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  // The function answers { error }. The gateway in front of it does not, so then the status is shown.
  const failure = error ? await error.context?.json?.().catch(() => null) : null;
  const reason = error ? (failure?.error ?? (error.context?.status ? `HTTP ${error.context.status}` : 'no answer')) : null;
  // Not the model's fault, so it is not scored. What was done so far still is.
  if (reason === 'limit_reached') {
    console.log("\nToday's limit is reached. Raise FOOD_DAILY_LIMIT for the test, or go on tomorrow.");
    break;
  }
  const sum = (key) => data.items.reduce((total, item) => total + item[key], 0);
  const got = error ? null : { kcal: sum('kcal'), protein: sum('proteinG') };
  if (meal.kcal > 0) results.push({ truth: meal, got });
  console.log(`\n${meal.file}  ${meal.food}  (${seconds} s)`);
  console.log(got ? `  kcal ${got.kcal} / ${meal.kcal ?? '?'}   protein ${got.protein} / ${meal.protein ?? '?'} g` : `  no estimate: ${reason}`);
  for (const item of data?.items ?? []) console.log(`  - ${item.name}, ${item.portion}: ${item.kcal} kcal`);
}
console.log('\n', score(results));
console.log('"pass" covers the numbers only. Whether the main food is named correctly (at least 80%) is for you to judge.');
