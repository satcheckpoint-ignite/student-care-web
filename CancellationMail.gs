function deliverCancellationMail(ticket) {
  assertReminderSender();
  const quota = MailApp.getRemainingDailyQuota();
  if (quota < 1) return;
  const rows = bookingReminderRpc('claim_class_cancellation_mail', {p_ticket: ticket, p_limit: Math.min(20, quota)});
  for (const row of rows) {
    const date = Utilities.formatDate(new Date(row.starts_at), REMINDER_TIMEZONE, 'dd/MM/yyyy HH:mm');
    const end = Utilities.formatDate(new Date(row.ends_at), REMINDER_TIMEZONE, 'HH:mm');
    MailApp.sendEmail({
      to: row.email, name: 'SAT Checkpoint',
      subject: 'ยกเลิกนัดเรียน · ' + row.lesson_title,
      body: 'สวัสดีครับ\n\nทีม SAT Checkpoint ขอยกเลิกรอบ ' + row.lesson_title +
        '\nวันที่ ' + date + '–' + end + ' น. (เวลาไทย)\nเหตุผล: ' + row.reason +
        '\n\nน้องสามารถเลือกจองรอบใหม่ได้ที่\n' + REMINDER_LINK
    });
    bookingReminderRpc('confirm_class_cancellation_mail', {p_notice: row.notice_id, p_attempt: row.attempt});
  }
}

function doPost(e) {
  const ticket = JSON.parse(e.postData.contents).ticket;
  if (typeof ticket === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(ticket)) {
    deliverCancellationMail(ticket);
  }
  return ContentService.createTextOutput('OK');
}

function retryCancellationMail() {
  deliverCancellationMail(null);
}

function installCancellationMail() {
  assertReminderSender();
  const url = 'https://script.google.com/macros/s/AKfycbzXzK6kUh2P_IVqX4HVjtZEkioD7s6jSOH2ep3PzMaDH9mWPly-XQj4_yb1IXgBR349jA/exec';
  if (!url || !url.endsWith('/exec')) throw new Error('Deploy the web app before installing delivery.');
  bookingReminderRpc('configure_cancellation_delivery', {p_url: url});
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'retryCancellationMail')) {
    ScriptApp.newTrigger('retryCancellationMail').timeBased().everyMinutes(5).create();
  }
}
