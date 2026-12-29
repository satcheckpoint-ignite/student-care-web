import assert from 'node:assert/strict'
import { classroomLink, meetingProvider, watchRoom } from '../live-classroom.js'
const slot='11111111-1111-1111-1111-111111111111'
const base='https://satcheckpoint-ignite.github.io/student-care-web/'
globalThis.location=new URL(base+'index.html?other=abc#results')
assert.equal(classroomLink(slot),base+'?classroom='+slot+'#appointments')
assert.equal(classroomLink(slot+'&other=x'),'')
assert.equal(meetingProvider('https://us02web.zoom.us/j/12345678901?pwd=abc'),'zoom')
assert.equal(meetingProvider('https://zoom.us/my/class'),'zoom')
assert.equal(meetingProvider('https://meet.google.com/abc-defg-hij?authuser=0'),'meet')
for(const bad of ['https://zoom.us.example.com/j/123456789','http://zoom.us/j/123456789',
  'https://meet.google.com@other.com/abc-defg-hij','javascript:alert(1)',null,'']) {
  assert.equal(meetingProvider(bad),'')
}
let removed=false
const channel={
  on(event,opts,callback){
    assert.equal(event,'postgres_changes')
    assert.equal(opts.filter,'slot_id=eq.'+slot)
    assert.equal(opts.table,'math_live_updates')
    assert.equal(opts.event,'INSERT')
    assert.equal(typeof callback,'function')
    return this
  }, subscribe(){}
}
const stop=watchRoom({channel:()=>channel,removeChannel:c=>{removed=c===channel}},slot,()=>{})
stop()
assert(removed)
console.log('Live Classroom routing, providers and subscription passed')
