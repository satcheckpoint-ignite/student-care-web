import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { mathDeadline, needsMathNotice } from '../math-deadline.js'
const ctx={Utilities:{formatDate:()=> '12:00'}}
for(const f of ['BookingReminders.gs','ExamOpeningMail.gs'])vm.runInNewContext(fs.readFileSync(f,'utf8'),ctx)
for(const kind of ['opening','auto','confirm']){
 for(const attendance_mode of ['online','onsite']){
 for(let n=0;n<=2;n++){
 const row={kind,attendance_mode,lesson_title:'<Test>',slot_id:'example',units:[1,2].map(num=>({num,done:num<=n}))}
 const m=ctx.mathNoticeMessage(row)
 assert.equal(m.body.includes('ยืนยันนัดวันนี้'),kind==='confirm')
 assert.equal(m.body.includes('ยกเลิกนัด'),kind!=='opening')
 const {task,due,consequence}=mathDeadline(2,false)
 for (const body of [m.body,m.htmlBody]) {
   assert.equal(body.includes('⚠️ '+task+' '+due),n<2)
   assert.equal(body.includes(consequence),n<2)
   assert.doesNotMatch(body,/เข้าเรียน Online|ปลดล็อก|ทั้งแบบ Onsite และ Online/)
 }
 assert(m.body.includes(['เริ่มทำข้อสอบ','ทำข้อสอบต่อ','ดูรายละเอียดการเข้าเรียน'][n]))
 assert(!m.htmlBody.includes('<Test>'))
 assert(!m.body.includes('สละสิทธิ์'))
 }
 }
}
console.log('18 mail cases passed')
const opening=(units,kind='opening')=>ctx.mathNoticeMessage({kind,attendance_mode:'onsite',lesson_title:'Math',slot_id:'example',units})
const sets=[{num:1,title:'Checkpoint · Algebra',duration_minutes:20},{num:2,title:'Geometry',duration_minutes:15}]
const notice=opening(sets)
for(const body of [notice.body,notice.htmlBody]){
 assert.match(body,/ข้อสอบทั้งหมด 2 ชุด/)
 assert.match(body,/ชุดที่ 1 Algebra — 20 นาที/)
 assert.match(body,/ชุดที่ 2 Geometry — 15 นาที/)
 assert.match(body,/รวมเวลาทำข้อสอบ 35 นาที/)
 assert.doesNotMatch(body,/ขอเวลาเพิ่ม|50%/)
}
assert.match(opening([sets[0]]).body,/ข้อสอบทั้งหมด 1 ชุด[\s\S]*รวมเวลาทำข้อสอบ 20 นาที/)
assert(opening([sets[0]]).body.includes(mathDeadline(1,false).text))
assert.match(opening([sets[0],{...sets[1],duration_minutes:20}]).body,/รวมเวลาทำข้อสอบ 40 นาที/)
const untimed=opening([sets[0],{num:2,title:'<Untimed>',duration_minutes:null}])
assert.match(untimed.htmlBody,/&lt;Untimed&gt; — ยังไม่กำหนดเวลา/)
assert.doesNotMatch(untimed.body,/รวมเวลาทำข้อสอบ \d+ นาที/)
assert.doesNotMatch(opening(sets,'confirm').body,/รวมเวลาทำข้อสอบ/)
assert.match(mathDeadline(2,true).text,/Submit both sets before 4:00 PM/)
const appointment={slot_id:'slot',required:2,submitted:1}
assert(needsMathNotice(appointment))
for(const change of [{submitted:2},{cancelled:true},{required:0},{slot_id:null}]) assert(!needsMathNotice({...appointment,...change}))
console.log('Opening duration, untimed sets, HTML escaping and shared deadlines passed')
const classroom='https://satcheckpoint-ignite.github.io/student-care-web/?classroom=11111111-1111-1111-1111-111111111111#appointments'
const zoom=ctx.zoomMessage({lesson_title:'Class',online_url:classroom,handout_url:'https://example.org/doc'})
assert.equal(zoom.subject,'ส่ง Link นัดหมาย Checkpoint SAT Math')
for(const body of [zoom.body,zoom.htmlBody]) {
 assert(body.includes(classroom) && body.includes('https://example.org/doc'))
 assert(!/zoom\.us|meet\.google\.com/.test(body))
}
assert(!zoom.body.includes('ยืนยันนัดวันนี้'))
const docs=ctx.zoomMessage({lesson_title:'Class',online_url:'https://zoom.us/j/123',handouts:[
 {title:'A&B',url:'https://example.org/a'}, {title:'B',url:'https://example.org/b'}, {title:'B',url:'https://example.org/b'}]})
assert(docs.htmlBody.includes('A&amp;B'))
for(const body of [docs.body,docs.htmlBody]) assert.equal(body.match(/example.org/g).length,2)
