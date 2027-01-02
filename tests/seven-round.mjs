import assert from 'node:assert/strict';
import { roundTests, sevenMonth } from '../seven-round.js';

const items = [{seven_month:'2027-01'}, {}, {seven_month:'2026-12'}, {seven_month:'2027-13'}];
const profile = {seven_days:true, course_items:items, today:'2027-02-01'};
assert.equal(sevenMonth(profile), '2027-01');
assert.equal(sevenMonth({...profile,seven_days:false}), '');
assert.equal(sevenMonth({seven_days:true}), '');
const rows = Array.from({length:10},(_,i)=>({
  id:String(i), opens:new Date(Date.UTC(2026,11,30+i,17)).toISOString()
})).reverse();
assert.deepEqual(roundTests(rows,'2027-01').map(r=>r.id),['1','2','3','4','5','6','7']);
assert.deepEqual(roundTests(rows,'2026-12').map(r=>r.id),['0']);
assert.deepEqual(roundTests(rows,''),[]);
assert.deepEqual(roundTests(rows,'2027-02'),[]);
