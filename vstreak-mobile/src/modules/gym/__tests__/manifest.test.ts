import { createRegistry } from '@/core/modules/registry';
import { REPDB_CREDIT } from '@/modules/gym/credits';
import { gymManifest } from '@/modules/gym/manifest';
import { registry } from '@/modules';

test('the gym manifest is valid and has the expected identity', () => {
  expect(gymManifest).toMatchObject({ id: 'gym', title: 'Gym', route: 'gym', icon: 'barbell-outline' });
  expect(() => createRegistry([gymManifest])).not.toThrow();
});

test('the app registry includes the gym tab', () => {
  expect(registry.tabs().map((m) => m.id)).toContain('gym');
});

// Listed with or without bundled images, so a build that has them can never miss the credit.
test('the gym manifest credits the exercise data', () => {
  expect(gymManifest.credits).toContainEqual(REPDB_CREDIT);
});
