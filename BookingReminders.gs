const REMINDER_SENDER = 'satmathcheckpoint@gmail.com';
const REMINDER_TIMEZONE = 'Asia/Bangkok';
const REMINDER_LINK = 'https://satcheckpoint-ignite.github.io/student-care-web/#appointments';

function assertReminderSender() {
  if (Session.getEffectiveUser().getEmail().toLowerCase() !== REMINDER_SENDER) {
    throw new Error('Run this function as ' + REMINDER_SENDER);
  }
}

function bookingReminderMessage(booking, test) {
  const start = new Date(booking.starts_at);
  const end = new Date(booking.ends_at);
  const day = Utilities.formatDate(start, REMINDER_TIMEZONE, 'dd/MM/yyyy');
  const startTime = Utilities.formatDate(start, REMINDER_TIMEZONE, 'HH:mm');
  const endTime = Utilities.formatDate(end, REMINDER_TIMEZONE, 'HH:mm');
  const mode = { onsite: 'Onsite (เรียนที่ศูนย์)', online: 'Online (เรียนออนไลน์)' }[booking.attendance_mode]
    || 'ดูรายละเอียดใน Check Point';
  const link = action => test ? REMINDER_LINK : REMINDER_LINK.replace('#appointments',
    '?slot=' + encodeURIComponent(booking.slot_id) + '&response=' + action + '#appointments');
  const confirmUrl = link('confirm');
  const cancelUrl = link('cancel');
  const details = 'รอบเรียน ' + booking.lesson_title + '\nวันที่ ' + day + ' เวลา ' +
    startTime + '–' + endTime + ' น. (เวลาไทย)\nรูปแบบ ' + mode;
  const intro = test ? 'อีเมลทดสอบ ข้อมูลนัดด้านล่างเป็นตัวอย่าง' : 'วันนี้คุณมีนัดเรียน Check Point';
  const instruction = 'กรุณาเลือกหนึ่งรายการ แล้วกดตอบในเว็บด้วยบัญชีที่จองก่อนเริ่มเรียน';
  const escape = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const resources = [];
  const addLink = (label, url) => {
    if (url && /^https?:\/\/[^\s"<>]+$/i.test(url)) {
      resources.push({ text: label + ' ' + url, html: '<a href="' + escape(url) + '">' + label + '</a>' });
    }
  };
  if (booking.attendance_mode === 'online') {
    addLink('เข้าห้องเรียน Online', booking.online_url);
  } else if (booking.attendance_mode === 'onsite' && booking.onsite_location) {
    const venue = 'สถานที่เรียน Onsite · ' + booking.onsite_location;
    resources.push({ text: venue, html: escape(venue) });
  }
  addLink('เปิดเอกสารแจก', booking.handout_url);
  const button = (url, label, color) => '<a href="' + escape(url) + '" style="display:inline-block;margin:4px 8px 4px 0;padding:12px 18px;border-radius:8px;background:' +
    color + ';color:white;text-decoration:none;font-weight:bold">' + label + '</a>';
  return {
    to: booking.email,
    name: 'SAT Checkpoint',
    subject: (test ? '[ทดสอบ] ' : '') + 'เตือนนัด Check Point วันนี้ · ' + booking.lesson_title,
    body: intro + '\n\n' + details + resources.map(item => '\n' + item.text).join('') + '\n\n' + instruction +
      '\nยืนยันนัดวันนี้ ' + confirmUrl + '\nยกเลิกนัดวันนี้ ' + cancelUrl,
    htmlBody: '<div style="font:16px/1.6 sans-serif"><h2>' + intro + '</h2><p>' +
      escape(details).replace(/\n/g, '<br>') + resources.map(item => '<br>' + item.html).join('') + '</p><p>' + instruction + '</p>' +
      button(confirmUrl, 'ยืนยันนัดวันนี้', '#23603e') + button(cancelUrl, 'ยกเลิกนัดวันนี้', '#78191c') + '</div>',
  };
}

function sendTestBookingReminder() {
  assertReminderSender();
  const recipient = PropertiesService.getScriptProperties().getProperty('BOOKING_REMINDER_TEST_RECIPIENT');
  if (!recipient) throw new Error('Set BOOKING_REMINDER_TEST_RECIPIENT in Script Properties.');
  const day = Utilities.formatDate(new Date(), REMINDER_TIMEZONE, 'yyyy-MM-dd');
  MailApp.sendEmail(bookingReminderMessage({
    email: recipient, lesson_title: 'Geometry · รอบตัวอย่าง', starts_at: day + 'T16:30:00+07:00',
    ends_at: day + 'T18:30:00+07:00', attendance_mode: 'online',
  }, true));
}

function bookingReminderRpc(name, parameters) {
  const key = PropertiesService.getScriptProperties().getProperty('SUPABASE_BACKEND_KEY');
  if (!key) throw new Error('Set SUPABASE_BACKEND_KEY in Script Properties.');
  const headers = { apikey: key };
  if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key;
  const response = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/rpc/' + name, {
    method: 'post', headers, contentType: 'application/json',
    payload: JSON.stringify(parameters || {}), muteHttpExceptions: true,
  });
  if (response.getResponseCode() >= 300) throw new Error(name + ': HTTP ' + response.getResponseCode());
  const result = response.getContentText();
  return result ? JSON.parse(result) : null;
}

function sendBookingReminders() {
  assertReminderSender();
  if (PropertiesService.getScriptProperties().getProperty('BOOKING_REMINDERS_ENABLED') !== 'true') return;
  const noon = () => Utilities.formatDate(new Date(), REMINDER_TIMEZONE, 'HH') === '12';
  if (!noon()) return;
  const queue = bookingReminderRpc('booking_reminder_queue');
  const remaining = MailApp.getRemainingDailyQuota();
  for (const entry of queue.slice(0, remaining)) {
    if (!noon()) break;
    const params = { p_student: entry.student_id, p_day: entry.booking_day };
    const booking = bookingReminderRpc('claim_booking_reminder', params);
    if (!booking || !noon() || new Date(booking.starts_at) <= new Date()) continue;
    MailApp.sendEmail(bookingReminderMessage(booking, false));
    bookingReminderRpc('confirm_booking_reminder', params);
  }
  if (queue.length > remaining) throw new Error('Gmail quota was too low to remind everyone.');
}

function installBookingReminderTrigger() {
  assertReminderSender();
  if (PropertiesService.getScriptProperties().getProperty('BOOKING_REMINDERS_ENABLED') !== 'true') {
    throw new Error('The production switch is off.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const old = ScriptApp.getProjectTriggers().filter(trigger => trigger.getHandlerFunction() === 'sendBookingReminders');
    ScriptApp.newTrigger('sendBookingReminders').timeBased().atHour(12).nearMinute(15)
      .everyDays(1).inTimezone(REMINDER_TIMEZONE).create();
    old.forEach(trigger => ScriptApp.deleteTrigger(trigger));
  } finally {
    lock.releaseLock();
  }
}
