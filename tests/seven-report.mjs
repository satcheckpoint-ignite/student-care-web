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
  const panels = [...view.innerHTML.matchAll(/<section class="module-box">([\s\S]*?)<\/section>/g)].map(m => m[1])
  assert.equal(panels.length, 4)
  const ticks = panel => [...panel.matchAll(/<text [^>]*y="16" font-size="10.5">([^<]+)</g)].map(m => m[1])
  assert.equal(ticks(panels[0]).length, 5)
  for (const panel of panels) assert.deepEqual(ticks(panel), ticks(panels[0]))
  for (const panel of panels.slice(0, 2)) {
    assert.equal((panel.match(/class="time-bar"/g) || []).length, 22)
    assert.match(panel, />Mean<\/text>/)
  }
  assert.equal((view.innerHTML.match(/class="mean-mark"/g) || []).length, items.filter(q => q.timing).length)
}
