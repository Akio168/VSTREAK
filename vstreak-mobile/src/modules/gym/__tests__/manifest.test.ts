import { createRegistry } from '@/core/modules/registry';
import { gymManifest } from '@/modules/gym/manifest';
import { registry } from '@/modules';

test('the gym manifest is valid and has the expected identity', () => {
  expect(gymManifest).toMatchObject({ id: 'gym', title: 'Gym', route: 'gym', icon: 'barbell-outline' });
  expect(() => createRegistry([gymManifest])).not.toThrow();
});

test('the app registry includes the gym tab', () => {
  expect(registry.tabs().map((m) => m.id)).toContain('gym');
});
