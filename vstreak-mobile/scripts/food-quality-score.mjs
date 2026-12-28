// The limits of the food estimates spec, section 10. They are fixed before the first run.
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const errorOf = (got, truth) => Math.abs(got - truth) / truth;

/** `results`: { truth: { kcal, protein? }, got: { kcal, protein } | null }. A null `got` is an invalid answer. */
export function score(results) {
  const valid = results.filter((r) => r.got);
  const kcal = valid.map((r) => errorOf(r.got.kcal, r.truth.kcal));
  const protein = valid.filter((r) => r.truth.protein > 0).map((r) => errorOf(r.got.protein, r.truth.protein));
  // An invalid answer counts as far off, so it cannot improve the result.
  const farOff = results.length - kcal.filter((e) => e <= 0.5).length;
  const checks = {
    enoughMeals: results.length >= 10,
    validAnswers: results.length - valid.length <= 1,
    kcalMedian: kcal.length > 0 && median(kcal) <= 0.3,
    kcalFarOff: farOff <= results.length * 0.2,
    proteinMedian: protein.length > 0 && median(protein) <= 0.35,
  };
  return {
    kcalMedian: kcal.length ? median(kcal) : null,
    proteinMedian: protein.length ? median(protein) : null,
    checks,
    pass: Object.values(checks).every(Boolean),
  };
}
