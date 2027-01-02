import assert from 'node:assert/strict';
import { roundTests, sevenMonth, adjacentMonth, monthBounds, monthCards, openingPage, reportUntil } from '../seven-round.js';

assert.equal(sevenMonth('2027-01-31T16:59:59Z'),'2027-01');
assert.equal(sevenMonth('2027-01-31T17:00:00Z'),'2027-02');
assert.equal(adjacentMonth('2026-12',1),'2027-01');
assert.equal(adjacentMonth('2027-01',-1),'2026-12');
assert.deepEqual(monthBounds([], '2027-01-25','2027-03-25'),['2027-01','2027-03']);
assert.deepEqual(monthCards([], '2027-01','2027-03-25').months,['2027-01','2027-02','2027-03']);
assert.deepEqual(monthCards([], '2027-01','2027-01-29').months,['2026-12','2027-01']);
assert.deepEqual(monthCards([], '2027-12',null).months,['2027-12','2028-01']);
assert.deepEqual(monthCards([], '2028-02','2028-02-29').months,['2028-01','2028-02']);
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
const timeline=[...rows,{id:'later',opens:'2027-04-03T17:00:00+07:00'}];
const initial=monthCards(timeline,'2027-01','2027-03-01');
assert.deepEqual(initial,{months:['2027-01','2027-02','2027-03'],previous:'2026-12',next:'2027-02'});
assert.deepEqual(monthCards(timeline,'2027-01','2027-03-01',initial.previous).months,['2026-12','2027-01','2027-02']);
assert.deepEqual(monthCards(timeline,'2027-01','2027-03-01',initial.next).months,['2027-02','2027-03','2027-04']);
assert.deepEqual(monthCards([{...rows.at(-1),status:'done'}],'2027-01','2027-02-28').months,['2026-12','2027-01','2027-02']);
const pages=['closed','done','done','open','next','resume','locked'].map((status,i)=>({status,id:'test'+i}));
assert.equal(openingPage(pages),5);
assert.equal(openingPage(pages,'test2'),2);
assert.equal(openingPage(pages.slice(0,5)),4);
assert.equal(openingPage(pages.slice(0,4)),3);
assert.equal(openingPage(pages.slice(0,3)),2);
assert.equal(openingPage([pages[0],pages[6]]),1);
assert.equal(openingPage([]),0);
