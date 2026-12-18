import assert from 'node:assert/strict'
import { summarizePace } from '../seven-pace.js'

const regular = { blank: false, ok: true, timing: { mean: 5 }, ms: 5000 }
const pace = summarizePace([
  { ...regular, ms: 3000, reviewMs: 55000 },
  { ...regular, ms: 2999, ok: false, timing: null },
  { ...regular, ms: 0 },
  { ...regular, ms: 3001 },
  { ...regular, ms: 1000, blank: true, ok: false },
  { ...regular, ms: 5001 },
  { ...regular, ok: false },
  { ...regular, ms: 5001, ok: false },
  { ...regular, timing: null },
  { ...regular, ms: null },
  { ...regular, ms: -1 }
])
assert.deepEqual(pace, {
  fastCorrect: 1, slowCorrect: 1, fastWrong: 1, slowWrong: 1,
  blank: 1, insufficient: 3, guesses: [0, 1, 2]
})
assert.deepEqual(summarizePace(Array(44).fill(regular)).guesses, [])
assert.equal(summarizePace(Array(44).fill({ ...regular, ms: 3000 })).guesses.length, 44)
