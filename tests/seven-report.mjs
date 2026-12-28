import assert from 'node:assert/strict'
import { skills } from '../seven-skills.js'

// Render the same three sheets sent to the printer, including hidden tooltips.
const view = {}
let receive
globalThis.document = { documentElement: {}, getElementById: () => view }
globalThis.window = { addEventListener: (type, handler) => { if (type === 'message') receive = handler } }
globalThis.location = { origin: 'https://example.test' }
globalThis.parent = { postMessage() {} }
globalThis.scrollTo = () => {}

for (const mode of ['mixed', 'perfect', 'blank', 'guess', 'limited']) {
  await import('../seven-report.js?case=' + mode)
  const items = Array.from({length:44}, (_,i) => ({
    skill: skills[i % skills.length], ok: mode === 'perfect' || (mode === 'mixed' && i % 2 === 0),
    blank: mode === 'blank', ms: mode === 'guess' ? 1500 : 40000, reviewMs: 0,
    timing: mode === 'limited' || i === 0 ? null : { mean: 30, box:[10,20,30,40,50] },
    miss: i === 0 ? 6 : 1
  }))
  receive({ origin:location.origin, source:parent, data:{
    name:'Sample Student', title:'Full Test', scores:[0,5,10,22,30,40,44], items, moduleMs:[2100000,2100000]
  } })
  assert.equal(document.documentElement.lang, 'en')
  assert.doesNotMatch(view.innerHTML, /[\u0e00-\u0e7f]/)
  assert.match(view.innerHTML, /Time Management Report/)
  assert.match(view.innerHTML, /03 \/ 03/)
}
