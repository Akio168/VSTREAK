// Copies exercise demo stills into the git-ignored assets/exercise-demos/ and writes the index Metro bundles.
// Usage: node scripts/import-exercise-demos.mjs [source folder, default .media/stills]
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(process.argv[2] ?? join(root, '.media/stills'));
const target = join(root, 'assets/exercise-demos');
const seed = readFileSync(join(root, 'supabase/migrations/20261222000100_gym_seed.sql'), 'utf8');
const seeded = [...seed.matchAll(/^ {2}\('([a-z0-9-]+)', '/gm)].map((m) => m[1]);

if (!existsSync(source)) {
  console.error(`No demo images found at ${source}. The app still builds; exercises show "No demo yet".`);
  process.exit(1);
}
const files = new Set(readdirSync(source));
const slugs = seeded.filter((s) => files.has(`${s}-start.webp`) && files.has(`${s}-peak.webp`)).sort();
const known = new Set(slugs.flatMap((s) => [`${s}-start.webp`, `${s}-peak.webp`]));
const unknown = [...files].filter((f) => f.endsWith('.webp') && !known.has(f));

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
for (const file of known) copyFileSync(join(source, file), join(target, file));
const lines = slugs.map((s) => `  '${s}': { start: require('./${s}-start.webp'), peak: require('./${s}-peak.webp') },`);
writeFileSync(join(target, 'index.js'), `module.exports.demoAssets = {\n${lines.join('\n')}\n};\n`);

console.log(`${slugs.length} of ${seeded.length} exercises have a demo.`);
console.log(`Without a demo: ${seeded.filter((s) => !slugs.includes(s)).join(', ') || 'none'}`);
if (unknown.length > 0) console.warn(`Ignored (no matching exercise or half a pair): ${unknown.join(', ')}`);
