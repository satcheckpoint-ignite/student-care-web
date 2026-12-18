import assert from 'node:assert/strict';
import { rankCompleted } from '../seven-monitor.js';

const finished = (name,score,minute) => ({
  name,score,first:'17:30',submitted:'18:'+minute,student:name,
});
const students = [
  { name:'Waiting', first:'17:30', score:22 },
  finished('C',38,10), finished('A',43,21), finished('E',35,30),
  { name:'In progress', second:'18:00', submitted:null, score:22 },
  finished('B',41,32), finished('D',38,11),
];
const original = structuredClone(students);
const ranked = rankCompleted(students);
assert.deepEqual(ranked.map(s=>s.rank),[1,2,3,3,5]);
assert.deepEqual(ranked.map(s=>s.score),[43,41,38,38,35]);
assert.deepEqual(students,original);
assert.deepEqual(rankCompleted([]),[]);
assert.deepEqual(rankCompleted([finished('B',0,55),finished('A',0,59)]).map(s=>s.rank),[1,1]);
assert.deepEqual(rankCompleted([{first:'21:58',score:21,closed:true}]),[]);
