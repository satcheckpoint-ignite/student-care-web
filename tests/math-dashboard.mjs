import assert from 'node:assert/strict';
import { readMathDashboard, examStage } from '../math-dashboard.js';

const opens = '2027-01-11T07:00:00+07:00';
const closes = '2027-01-12T16:00:00+07:00';
const at = Date.parse(opens);
const due = Date.parse(closes);
const ready = { status: 'ready', duration_minutes: 20, math_timer: {} };
const work = { status: 'open', duration_minutes: 15, deadline: closes,
  math_timer: { started_at: opens, draft: { answers: [0, null, '0', ''] } },
  questions: [1, 2, 3, 4] };
const done = { status:'submitted' };
const locked = { status:'locked', duration_minutes: 15 };
async function load(first, second, required = second ? 2 : 1) {
  const db = { async rpc(name, { p_slot_id }) {
    assert.equal(name, 'slot_exam', 'opening the dashboard must not start an exam');
    if (p_slot_id === 'first') return { data: { ...first, opens_at:opens, closes_at:closes,
      server_now: opens, second_slot_id: second ? 'second' : null } };
    assert.equal(p_slot_id, 'second');
    return { data: second };
  }};
  return readMathDashboard(db, { slot_id:'first', required });
}
const pair = await load(ready, locked);
assert.deepEqual(pair.sets.map(unit => unit.minutes), [20,15]);
assert.equal(examStage(pair,at-1),'early');
assert.equal(examStage(pair,at),'ready');
assert.equal(examStage(pair,due),'expired');
const active = await load(work,locked);
assert.equal(examStage(active,at),'work');
assert.equal(active.sets[0].answered,2);
assert(!JSON.stringify(active).match(/draft|questions|answers/));
assert.equal(examStage(await load(done,ready),due-1),'second');
assert.equal(examStage(await load(done,work),due-1),'work');
assert.equal(examStage(await load(done,ready),due),'expired');
assert.equal(examStage(await load(done,done),due+1),'done');
assert.equal(examStage(await load(done,locked),at),null);
assert.equal(examStage(await load({ status:'open' }),at),'ready');
assert.equal(examStage(await load(done),at),'done');
assert.equal(await load(done,null,2),null);
assert.equal(await load(done,{ status:'denied' }),null);
assert.equal((await load({ ...ready, resources:{mode:'onsite',unlocked:false} })).onsite,null);
console.log('Dashboard status, deadlines, set order, untimed and missing sets passed');
