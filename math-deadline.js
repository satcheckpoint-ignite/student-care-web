// The booking calendar may not know the assigned set count yet.
export function mathDeadline(count, en = document.documentElement.lang === 'en') {
  const task = en
    ? (count === 1 ? 'Submit your exam' : count === 2 ? 'Submit both sets' : 'Submit all exam sets')
    : (count === 1 ? 'กรุณาส่งข้อสอบ 1 ชุด' : count === 2 ? 'กรุณาส่งข้อสอบให้ครบทั้ง 2 ชุด' : 'กรุณาส่งข้อสอบให้ครบทุกชุด');
  const due = en ? 'before 4:00 PM (Thailand time) on the day of class' : 'ก่อน 16:00 น. ของวันเรียน';
  const consequence = en
    ? 'If you miss the submission deadline, you will not be able to attend Checkpoint.'
    : 'หากส่งข้อสอบไม่ครบภายในเวลาที่กำหนด จะไม่สามารถเข้าติว Checkpoint ได้';
  return { task, due, consequence, text: '⚠️ ' + task + ' ' + due + '\n' + consequence };
}

export function addMathDeadline(parent, count) {
  const { task, due, consequence } = mathDeadline(count);
  const message = document.createElement('p');
  const time = document.createElement('strong');
  time.textContent = due;
  message.append('⚠️ ' + task + ' ', time, document.createElement('br'), consequence);
  parent.append(message);
}

export function needsMathNotice(row) {
  return !!row.slot_id && !row.cancelled && row.required > 0 && row.submitted < row.required;
}
