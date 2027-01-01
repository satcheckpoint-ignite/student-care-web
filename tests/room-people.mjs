import { strict as assert } from 'node:assert';
import { setTimeout as wait } from 'node:timers/promises';
import { watchPeople } from '../room-people.js';

globalThis.window = new EventTarget();
globalThis.document = new EventTarget();
const calls=[], channels=new Set(), values=[];
let next = { data:[{name:'A'}] };
const db = {
  channel() {
    const ch = {
      on(event, opts, signal) {
        assert.equal(event,'postgres_changes');
        assert.equal(opts.table,'math_room_signals');
        assert.equal(opts.filter,'slot_id=eq.room1');
        ch.signal=signal;
        return ch;
      },
      subscribe() { channels.add(ch); return ch; },
    };
    return ch;
  },
  removeChannel(ch) { channels.delete(ch); },
  rpc(fn,args) {
    assert.equal(fn,'live_math_people');
    assert.equal(args.p_slot,'room1');
    calls.push(args);
    return args.p_leave ? {data:null} : next;
  },
};
const start = staff => watchPeople(db,'room1',staff,rows=>values.push(rows));
const stop=start(false);
await wait(0);
const tab=calls[0].p_tab;
assert.ok(tab);
assert.deepEqual(values,[next.data]);
const [first]=channels;
next={data:[{name:'A'},{name:'B'}]};
first.signal();
first.signal();
await wait(210);
assert.equal(calls.length,2);
assert.equal(calls[1].p_tab,tab);
assert.equal(values.at(-1).length,2);
window.dispatchEvent(new Event('pagehide'));
assert.deepEqual(calls.at(-1),{p_slot:'room1',p_tab:tab,p_leave:true});
assert.equal(channels.size,0);
assert.equal(values.at(-1),null);
next={data:null};
window.dispatchEvent(new Event('pageshow'));
await wait(0);
assert.notEqual(calls.at(-1).p_tab,tab);
assert.equal(values.at(-1),null);
stop();
const count=calls.length;
first.signal();
window.dispatchEvent(new Event('online'));
await wait(210);
assert.equal(calls.length,count);

// Staff never send a student lease, including during navigation.
next={data:[]};
const done=start(true);
await wait(0);
assert.equal(calls.at(-1).p_tab,null);
done();
assert.equal(calls.length,count+1);
assert.equal(channels.size,0);

// A join resolving after the dialog closes must not restore any names.
let finish;
next=new Promise(resolve=>{finish=resolve});
const close=start(false);
const pending=calls.at(-1).p_tab;
close();
finish({data:[{name:'Late'}]});
await wait(0);
assert.equal(values.at(-1),null);
assert.deepEqual(calls.at(-1),{p_slot:'room1',p_tab:pending,p_leave:true});
assert.equal(channels.size,0);
