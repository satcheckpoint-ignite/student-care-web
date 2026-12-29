import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const ctx={Utilities:{formatDate:()=> '12:00'}}
for(const f of ['BookingReminders.gs','ExamOpeningMail.gs'])vm.runInNewContext(fs.readFileSync(f,'utf8'),ctx)
for(const kind of ['opening','auto','confirm']){
 for(const attendance_mode of ['online','onsite']){
 for(let n=0;n<=2;n++){
 const row={kind,attendance_mode,lesson_title:'<Test>',slot_id:'example',units:[1,2].map(num=>({num,done:num<=n}))}
 const m=ctx.mathNoticeMessage(row)
 assert.equal(m.body.includes('ยืนยันนัดวันนี้'),kind==='confirm')
 assert.equal(m.body.includes('ยกเลิกนัด'),kind!=='opening')
 assert.equal(m.body.includes('ปลดล็อก'),attendance_mode==='online'&&n<2)
 assert(m.body.includes(['เริ่มทำข้อสอบ','ทำข้อสอบต่อ','ดูรายละเอียดการเข้าเรียน'][n]))
 assert(!m.htmlBody.includes('<Test>'))
 assert(!m.body.includes('สละสิทธิ์'))
 }
 }
}
console.log('18 mail cases passed')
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
