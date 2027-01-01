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

const widget = (id: string, order: number) => ({ id, order, title: id, Component: Widget });

test('widgets of all modules are mixed by order, then id', () => {
  const r = createRegistry([
    base({ id: 'a', route: 'a', widgets: [widget('a-late', 30), widget('a-first', 10)] }),
    base({ id: 'b', route: 'b' }),
    base({ id: 'c', route: 'c', widgets: [widget('c-middle', 20), widget('b-tie', 30)] }),
  ]);
  expect(r.widgets().map((w) => w.id)).toEqual(['a-first', 'c-middle', 'a-late', 'b-tie']);
});

test('rejects duplicate widget ids, also across modules', () => {
  expect(() =>
    createRegistry([
      base({ id: 'a', route: 'a', widgets: [widget('x', 1)] }),
      base({ id: 'b', route: 'b', widgets: [widget('x', 2)] }),
    ]),
  ).toThrow('Duplicate widget id: x');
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

test('hands out the module that supplies today\'s burned calories', () => {
  const BurnedToday = () => null;
  expect(createRegistry([base({ id: 'a', route: 'a' }), base({ id: 'b', route: 'b', BurnedToday })]).burnedToday()).toBe(BurnedToday);
  expect(createRegistry([base({})]).burnedToday()).toBeUndefined();
});

test('rejects a second supplier of burned calories', () => {
  const BurnedToday = () => null;
  expect(() => createRegistry([base({ id: 'a', route: 'a', BurnedToday }), base({ id: 'b', route: 'b', BurnedToday })])).toThrow(
    'Two modules supply BurnedToday',
  );
});

test('hands out the module that keeps the price of meals, and refuses a second', () => {
  const MealExpense = () => null;
  expect(createRegistry([base({ id: 'a', route: 'a' }), base({ id: 'b', route: 'b', MealExpense })]).mealExpense()).toBe(MealExpense);
  expect(createRegistry([base({})]).mealExpense()).toBeUndefined();
  expect(() => createRegistry([base({ id: 'a', route: 'a', MealExpense }), base({ id: 'b', route: 'b', MealExpense })])).toThrow(
    'Two modules supply MealExpense',
  );
});

test('hands out the module that says whether a workout was finished, and refuses a second', () => {
  const WorkoutToday = () => null;
  expect(createRegistry([base({ id: 'a', route: 'a' }), base({ id: 'b', route: 'b', WorkoutToday })]).workoutToday()).toBe(WorkoutToday);
  expect(createRegistry([base({})]).workoutToday()).toBeUndefined();
  expect(() => createRegistry([base({ id: 'a', route: 'a', WorkoutToday }), base({ id: 'b', route: 'b', WorkoutToday })])).toThrow(
    'Two modules supply WorkoutToday',
  );
});

test('lists the parts that run in the background, by module', () => {
  const Background = () => null;
  expect(createRegistry([base({ id: 'a', route: 'a' }), base({ id: 'b', route: 'b', Background })]).backgrounds()).toEqual([
    { id: 'b', Component: Background },
  ]);
});

test('lists the modules the assistant can use, in tab order', () => {
  const assistant = { suggestions: [], start: { label: 'Go', icon: { ion: 'add' }, route: '/x' }, Tools: () => null };
  const r = createRegistry([
    base({ id: 'c', route: 'c', tabOrder: 3, assistant }),
    base({ id: 'b', route: 'b', tabOrder: 2 }),
    base({ id: 'a', route: 'a', tabOrder: 1, assistant }),
  ]);
  expect(r.assistants()).toEqual([
    { id: 'a', assistant },
    { id: 'c', assistant },
  ]);
});
