import { muscleTags, toRegionMap, withRegions } from '@/modules/gym/regionMap';

const map = toRegionMap([
  { exercise_id: 'bench', region: 'triceps', weight: '0.50' },
  { exercise_id: 'bench', region: 'chest', weight: '1.00' },
  { exercise_id: 'curl', region: 'biceps', weight: 1 },
]);

test('groups rows by exercise, converts numeric strings and puts the main muscle first', () => {
  expect(map).toEqual({
    bench: [{ region: 'chest', weight: 1 }, { region: 'triceps', weight: 0.5 }],
    curl: [{ region: 'biceps', weight: 1 }],
  });
});

test('withRegions replaces one exercise and leaves the original alone', () => {
  const next = withRegions(map, 'curl', [{ region: 'forearms', weight: 0.3 }, { region: 'biceps', weight: 1 }]);
  expect(next.curl.map((r) => r.region)).toEqual(['biceps', 'forearms']);
  expect(map.curl).toHaveLength(1);
});

test('muscleTags are readable and empty while loading or unknown', () => {
  expect(muscleTags(toRegionMap([{ exercise_id: 'a', region: 'lower_back', weight: 1 }]), 'a')).toEqual(['Lower back']);
  expect(muscleTags(map, 'nope')).toEqual([]);
  expect(muscleTags(undefined, 'bench')).toEqual([]);
});
