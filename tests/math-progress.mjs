import assert from 'node:assert/strict';
import { mathProgress, finishMathTimer } from '../math-progress.js';

// Several edits can arrive while the first save is still in flight.
let unblock;
const gate = new Promise(resolve => { unblock = resolve; });
let choice = 0;
const calls = [], notifications = [];
const db = {
  async rpc(name, params) {
    assert.equal(name, 'checkpoint_math_progress');
    assert.equal(params.p_slot_id, 'unit2');
    calls.push(params);
    if (calls.length === 1) await gate;
    if (params.p_snapshot === null) return { data: { status: 'submitted' } };
    return { data: { status: 'saved', revision: params.p_revision + 1 } };
  },
};
const progress = mathProgress(db,'unit2',0,() => ({answers:[choice,null]}),state => notifications.push(state));
const first = progress.save();
choice = 1;
await progress.save();
choice = 3;
await progress.save();
unblock();
await first;
assert.deepEqual(calls.map(c => c.p_revision),[0,1]);
assert.deepEqual(calls.map(c => c.p_snapshot.answers),[[0,null],[3,null]]);
assert.equal(progress.revision,2);
assert.equal(await finishMathTimer(db,'unit2'),'submitted');
assert.equal(calls.at(-1).p_snapshot,null);
db.rpc = async () => { throw new Error('Offline'); };
await progress.save();
assert.equal(progress.revision,2);
db.rpc = async () => ({data:{status:'saved',revision:3}});
await progress.save();
db.rpc = async () => ({data:{status:'stale'}});
await progress.save();
await progress.save();
assert.deepEqual(notifications,['offline','saved','stale']);
assert.equal(progress.revision,3);

// If the server has paused this set, discard queued edits. Reopening the
// extended attempt must use its own revision and the frozen answers.
let release;
const paused = new Promise(resolve => { release = resolve; });
let edits = 0;
db.rpc = async (_,params) => {
  if (params.p_snapshot == null) return {data:{status:'extended'}};
  edits++;
  await paused;
  return {data:{status:'decision'}};
};
const frozen = mathProgress(db,'unit2',3,() => ({answers:[2,null]}),state => notifications.push(state));
const pending = frozen.save();
await frozen.save();
release();
await pending;
await frozen.save();
assert.equal(edits,1);
assert.equal(notifications.at(-1),'decision');
assert.equal(await finishMathTimer(db,'unit2'),'extended');
console.log('Math draft and automatic submission tests passed');
