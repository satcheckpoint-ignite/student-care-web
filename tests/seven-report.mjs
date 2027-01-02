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
  if (mode === 'mixed') {
    items[0].ms = 299000
    items[1].ms = 300000
    items[2].ms = 301000
    items[22].ms = 600000
    items[22].timing = {mean:360,box:[120,240,360,480,600]}
  }
  receive({ origin:location.origin, source:parent, data:{
    name:'Sample Student', title:'Full Test', scores:[0,5,10,22,30,40,44], items, moduleMs:[1710000,2100000]
  } })
  assert.equal(document.documentElement.lang, 'en')
  assert.doesNotMatch(view.innerHTML, /[\u0e00-\u0e7f]/)
  const banners = [...view.innerHTML.matchAll(/<div class="banner-face"><h1>([^<]+)<\/h1><p>([^<]+)<\/p><\/div>/g)]
  assert.deepEqual(banners.map(b => b[1]), ['Full-test score report', 'Class performance report', 'Time Management Report'])
  for (const banner of banners) assert.match(banner[2], /Sample Student.*Full Test/)
  assert.match(view.innerHTML, /Time Management Report/)
  assert.match(view.innerHTML, /03 \/ 03/)
  const panels = [...view.innerHTML.matchAll(/<section class="module-box">([\s\S]*?)<\/section>/g)].map(m => m[1])
  assert.equal(panels.length, 2)
  assert.ok(panels[0].includes('Time Used: 28:30 / 35:00'))
  assert.ok(panels[1].includes('Time Used: 35:00 / 35:00'))
  assert.doesNotMatch(view.innerHTML, /Bar Chart|mean-mark|01:35 time budget|NaN/)
  for (const panel of panels) {
    assert.equal(panel.match(/class="scaleValue"/g).length, 22)
    assert.equal(panel.match(/M33 -4v8 M234 -4v8/g).length, 22)
    assert.doesNotMatch(panel, /stroke-dasharray|>Mean</)
    assert.match(panel, />Median<\/text>/)
  }
  assert.equal((view.innerHTML.match(/class="endtime"/g) || []).length, 2 * items.filter(q => q.timing).length)
  if (mode === 'mixed') {
    const scales = panels.map(panel => [...panel.matchAll(/class="scaleValue"[^>]*>([^<]+)/g)].map(m => m[1]))
    assert.deepEqual(scales[0].slice(0,4), ['05:00','05:00','08:00','01:00'])
    assert.equal(scales[1][0], '12:00')
    assert.match(panels[1], /Min 02:00 \u00b7 Median 06:00 \u00b7 Max 10:00/)
  }
}
