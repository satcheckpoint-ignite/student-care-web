// Use unrounded solving milliseconds. Review time and class size do not affect this flag.
export const GUESS_LIMIT_MS = 3000

export function summarizePace(items) {
  const pace = {
    fastCorrect: 0, slowCorrect: 0, fastWrong: 0, slowWrong: 0,
    blank: 0, insufficient: 0, guesses: []
  }
  items.forEach(({blank, ms, ok, timing}, index) => {
    if (blank) pace.blank++
    else if (!Number.isFinite(ms) || ms < 0) pace.insufficient++
    else if (ms <= GUESS_LIMIT_MS) pace.guesses.push(index)
    else if (!Number.isFinite(timing?.mean)) pace.insufficient++
    else if (ms / 1000 <= timing.mean) ok ? pace.fastCorrect++ : pace.fastWrong++
    else ok ? pace.slowCorrect++ : pace.slowWrong++
  })
  return pace
}
