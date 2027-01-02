import assert from 'node:assert/strict';
import { roundTests, sevenMonth, adjacentMonth, monthBounds, reportUntil } from '../seven-round.js';

assert.equal(sevenMonth('2027-01-31T16:59:59Z'),'2027-01');
assert.equal(sevenMonth('2027-01-31T17:00:00Z'),'2027-02');
assert.equal(adjacentMonth('2026-12',1),'2027-01');
assert.equal(adjacentMonth('2027-01',-1),'2026-12');
assert.deepEqual(monthBounds([], '2027-01-25','2027-03-25'),['2027-01','2027-03']);
const closed=Date.parse('2027-02-15T20:00:00+07:00');
assert.equal(reportUntil(closed,'2027-03-25'),Date.parse('2027-03-17T20:00:00+07:00'));
assert.equal(reportUntil(closed,'2027-02-17'),Date.parse('2027-02-17T23:59:59.999+07:00'));
const rows = Array.from({length:10},(_,i)=>({
  id:String(i), opens:new Date(Date.UTC(2026,11,30+i,17)).toISOString()
})).reverse();
assert.deepEqual(roundTests(rows,'2027-01').map(r=>r.id),['1','2','3','4','5','6','7']);
assert.deepEqual(roundTests(rows,'2026-12').map(r=>r.id),['0']);
assert.deepEqual(roundTests(rows,''),[]);
assert.deepEqual(roundTests(rows,'2027-02'),[]);
assert.deepEqual(monthBounds(rows,'2027-01-05','2027-03-01'),['2026-12','2027-03']);
