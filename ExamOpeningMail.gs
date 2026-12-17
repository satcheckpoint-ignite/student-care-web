// Uses BookingReminders.gs and its existing sender and project properties.
function installExamOpeningMail() {
  assertReminderSender();
  if (PropertiesService.getScriptProperties().getProperty('BOOKING_REMINDERS_ENABLED') !== 'true')
    throw new Error('Booking reminders are disabled.');
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'sendExamOpeningMail'))
    ScriptApp.newTrigger('sendExamOpeningMail').timeBased().everyMinutes(1).create();
  const handlers = ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction());
  console.log('Opening triggers: ' + handlers.filter(h => h === 'sendExamOpeningMail').length +
    ', noon triggers: ' + handlers.filter(h => h === 'sendBookingReminders').length);
}

function sendExamOpeningMail() {
  const hour = () => Number(Utilities.formatDate(new Date(), REMINDER_TIMEZONE, 'HH'));
  if (hour() !== 7 || PropertiesService.getScriptProperties().getProperty('BOOKING_REMINDERS_ENABLED') !== 'true') return;
  assertReminderSender();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const end = Date.now() + 90000;
    const available = Math.min(20, MailApp.getRemainingDailyQuota());
    for (let i = 0; i < available && Date.now() < end && hour() === 7; i++) {
      const row = bookingReminderRpc('claim_open_exam_mail');
      if (!row) break;
      MailApp.sendEmail(examOpeningMessage(row));
      const params = {p_student:row.student_id, p_slot:row.slot_id, p_day:row.booking_day};
      let saved = false;
      for (let n = 0; n < 3 && !saved; n++) {
        try { saved = bookingReminderRpc('confirm_open_exam_mail', params) === true; }
        catch (err) { if (n === 2) throw err; }
      }
      if (!saved) throw new Error('Cannot record exam notification.');
    }
  } finally { lock.releaseLock(); }
}

function examOpeningMessage(row) {
  const fmt = (v, pattern) => Utilities.formatDate(new Date(v), REMINDER_TIMEZONE, pattern);
  const day = fmt(row.starts_at,'dd/MM/yyyy');
  const mode = {online:'Online', onsite:'Onsite'}[row.attendance_mode] || '';
  const url = REMINDER_LINK.split('#')[0] + '?exam=' + encodeURIComponent(row.slot_id) + '#appointments';
  const details = row.lesson_title + ' · ' + mode + '\nวันที่ ' + day + ' เวลา ' +
    fmt(row.starts_at,'HH:mm') + '–' + fmt(row.ends_at,'HH:mm') + ' น. (เวลาไทย)';
  const info = 'ข้อสอบเปิดแล้วตั้งแต่ 07:00 น. กรุณาส่งก่อน 16:00 น. วันที่ ' + day +
    ' (เวลาไทย)\nเข้าสู่ระบบด้วยบัญชีที่จองไว้ หากข้อสอบมีเวลาจำกัด ระบบจะเริ่มจับเวลาเมื่อกด “เริ่มทำข้อสอบ”';
  const escape = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>');
  return {
    to: row.email, name:'SAT Checkpoint',
    subject:'เปิดทำข้อสอบก่อนเรียนแล้ว · ' + row.lesson_title + ' · ' + day,
    body:details + '\n\n' + info + '\n\nเปิดหน้าข้อสอบ ' + url,
    htmlBody:'<div style="font:16px/1.7 sans-serif"><h2>ข้อสอบก่อนเรียนเปิดแล้ว</h2><p>' +
      escape(details) + '</p><p>' + escape(info) + '</p><a style="display:inline-block;padding:12px 20px;background:#78191c;color:white;border-radius:8px;text-decoration:none" href="' +
      url + '">เปิดหน้าข้อสอบ</a></div>'
  };
}
