// The decision pauses working time. The server sets the new deadline only
// when it accepts an extension. Full tests and legacy attempts count down.
export function examWindow(data, full) {
  const end = Date.parse(data.closes_at);
  const closes = Math.min(Date.parse(data.deadline || data.closes_at), end);
  const start = Date.parse(data.math_timer?.started_at);
  const target = Date.parse(data.math_timer?.recommended_until);
  if (!full && start < target && start < closes) {
    const extendedAt = Date.parse(data.math_timer.extended_at);
    const extended = extendedAt >= target;
    const decisionAt = !extended && target < closes ? target : null;
    const pause = extended ? extendedAt - target : 0;
    return { closes, start, target, decisionAt, extended, pause,
      limit: (decisionAt ?? closes) - start - pause };
  }
  return { closes, limit: full ? 2100000 : 86400000 };
}

export function timerReading(now, { start, decisionAt, extended, pause, closes }) {
  const forward = start != null;
  const seconds = Math.max(0, forward
    ? Math.floor((Math.min(now, decisionAt ?? closes) - start - pause) / 1000)
    : Math.ceil((closes - now) / 1000));
  const text = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' +
    String(seconds % 60).padStart(2, '0');
  return { text, urgent: forward ? extended : seconds < 60 };
}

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
