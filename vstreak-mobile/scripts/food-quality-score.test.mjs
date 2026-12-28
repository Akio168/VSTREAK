// Run with: node --test scripts/food-quality-score.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { score } from './food-quality-score.mjs';

const meal = (factor) => ({
  truth: { kcal: 500, protein: 30 },
  got: factor === null ? null : { kcal: 500 * factor, protein: 30 * factor },
});
const meals = (count, factor) => Array.from({ length: count }, () => meal(factor));

test('ten meals 20% off pass', () => {
  const result = score(meals(10, 1.2));
  assert.equal(result.pass, true);
  assert.ok(Math.abs(result.kcalMedian - 0.2) < 1e-9);
  assert.ok(Math.abs(result.proteinMedian - 0.2) < 1e-9);
});

test('nine meals are too few', () => {
  const result = score(meals(9, 1.2));
  assert.equal(result.checks.enoughMeals, false);
  assert.equal(result.pass, false);
});

test('two invalid answers fail', () => {
  const result = score([...meals(8, 1.2), ...meals(2, null)]);
  assert.equal(result.checks.validAnswers, false);
  assert.equal(result.pass, false);
});

test('three of ten meals 100% off fail', () => {
  const result = score([...meals(7, 1.2), ...meals(3, 2)]);
  assert.equal(result.checks.kcalFarOff, false);
  assert.equal(result.pass, false);
});

test('an invalid answer counts as far off, so it cannot improve the result', () => {
  const result = score([...meals(7, 1.2), ...meals(2, 2), meal(null)]);
  assert.equal(result.checks.validAnswers, true);
  assert.equal(result.checks.kcalFarOff, false);
});

test('no meals fail without an exception', () => {
  const result = score([]);
  assert.equal(result.pass, false);
  assert.equal(result.kcalMedian, null);
  assert.equal(result.proteinMedian, null);
});
