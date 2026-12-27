import { createRegistry, type ModuleManifest } from '@/core/modules/registry';

const Widget = () => null;

const base = (over: Partial<ModuleManifest>): ModuleManifest => ({
  id: 'a',
  title: 'A',
  icon: 'barbell-outline',
  route: 'a',
  tabOrder: 0,
  ...over,
});

test('tabs are sorted by tabOrder', () => {
  const r = createRegistry([base({ id: 'b', route: 'b', tabOrder: 2 }), base({ id: 'a', route: 'a', tabOrder: 1 })]);
  expect(r.tabs().map((m) => m.id)).toEqual(['a', 'b']);
});

test('widgets include only modules with a widget, sorted by widgetOrder', () => {
  const r = createRegistry([
    base({ id: 'a', route: 'a', DashboardWidget: Widget, widgetOrder: 2 }),
    base({ id: 'b', route: 'b' }),
    base({ id: 'c', route: 'c', DashboardWidget: Widget, widgetOrder: 1 }),
  ]);
  expect(r.widgets().map((m) => m.id)).toEqual(['c', 'a']);
});

test('credits joins the entries of all modules in tab order', () => {
  const first = { text: 'First', url: 'https://first.example' };
  const second = { text: 'Second', url: 'https://second.example' };
  const third = { text: 'Third', url: 'https://third.example' };
  const r = createRegistry([
    base({ id: 'b', route: 'b', tabOrder: 2, credits: [third] }),
    base({ id: 'c', route: 'c', tabOrder: 3 }),
    base({ id: 'a', route: 'a', tabOrder: 1, credits: [first, second] }),
  ]);
  expect(r.credits()).toEqual([first, second, third]);
});

test('rejects duplicate ids', () => {
  expect(() => createRegistry([base({ id: 'a', route: 'a' }), base({ id: 'a', route: 'b' })])).toThrow(
    'Duplicate module id: a',
  );
});

test('rejects duplicate routes', () => {
  expect(() => createRegistry([base({ id: 'a', route: 'x' }), base({ id: 'b', route: 'x' })])).toThrow(
    'Duplicate module route: x',
  );
});

test('an empty registry is valid', () => {
  const r = createRegistry([]);
  expect(r.tabs()).toEqual([]);
  expect(r.widgets()).toEqual([]);
  expect(r.credits()).toEqual([]);
});
