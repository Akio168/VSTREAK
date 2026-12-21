/// <reference types="node" />
import fs from 'fs';
import path from 'path';
import { REGIONS } from '@/modules/gym/regions';

test('there are 16 unique regions', () => {
  expect(REGIONS).toHaveLength(16);
  expect(new Set(REGIONS).size).toBe(16);
});

test('the list matches the check constraint in the schema migration', () => {
  const sql = fs.readFileSync(
    path.resolve(__dirname, '../../../../supabase/migrations/20261222000000_gym_schema.sql'),
    'utf8',
  );
  const block = sql.match(/region text not null check \(region in \(([\s\S]*?)\)\)/);
  expect(block).not.toBeNull();
  const inSql = [...block![1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  expect([...inSql].sort()).toEqual([...REGIONS].sort());
});
