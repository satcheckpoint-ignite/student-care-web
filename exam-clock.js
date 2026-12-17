// Durations are milliseconds. A visit ends when leaving a question or opening navigation.
export function createExamClock(solve, review, answers, limit, previousOther = 0) {
  let other = previousOther;
  let remaining = Math.max(0, limit - other - [...solve, ...review].reduce((a,b)=>a+b,0));
  let reversible = 0;
  let position = null;
  function visit(index) {
    position = index;
    reversible = 0;
  }
  function tick(ms) {
    const delta = Math.min(remaining, Math.max(0, ms));
    remaining -= delta;
    if (position === null) other += delta;
    else if (answers[position] == null) solve[position] += delta;
    else {
      review[position] += delta;
      reversible += delta;
    }
  }
  function change(value) {
    if (position === null || value === answers[position]) return;
    // During Grid-in typing, all gaps up to the last edit belong to solving.
    review[position] -= reversible;
    solve[position] += reversible;
    reversible = 0;
    answers[position] = value;
  }
  return {visit, tick, change, get other(){return other;}};
}
