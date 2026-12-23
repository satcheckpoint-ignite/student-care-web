import assert from 'node:assert/strict';
import { rwGroups, rwCounts, slotState, dailySeats } from '../admin-ui.js';

const slot = { is_open:true, starts_at:'2099-01-01T10:00Z', ends_at:'2099-01-01T12:00Z', day_count:110 };
const onsite = Array(30).fill({mode:'onsite'});
const online = Array(80).fill({mode:'online'});
assert.deepEqual(rwCounts(online), { onsite:0, online:80, remaining:30 });
assert.equal(rwCounts([...onsite.slice(1), ...online]).remaining, 1);
const counts = rwCounts([...onsite, ...online]);
assert.deepEqual(counts, { onsite:30, online:80, remaining:0 });
assert.equal(slotState({...slot, rwCounts:counts}, false), 'available');
assert.equal(slotState({...slot, rwCounts:counts, is_open:false}, false), 'closed');
assert.equal(dailySeats(), 10);
assert.equal(slotState({...slot, day_count:10}, false), 'full');

const a = {mode:'onsite',name:'Sam'};
const b = {mode:'online',name:'Sam'};
const c = {mode:'online',name:'Alex'};
const missing = {mode:null,name:'Taylor'};
assert.deepEqual(rwGroups([b,a,c,missing]), {onsite:[a],online:[b,c],unknown:[missing]});
assert.deepEqual(rwGroups([]), {onsite:[],online:[],unknown:[]});
