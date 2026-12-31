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
  if (Number(Utilities.formatDate(new Date(),REMINDER_TIMEZONE,'HH')) >= 7) deliverMathNotices();
}

// Both existing triggers use the same booking-specific claim.
function deliverMathNotices() {
  if (PropertiesService.getScriptProperties().getProperty('BOOKING_REMINDERS_ENABLED') !== 'true') return;
  assertReminderSender();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(500)) return;
  try {
    const until = Date.now() + 45000;
    const limit = Math.min(40,MailApp.getRemainingDailyQuota());
    for (let i=0; i<limit && Date.now()<until; i++) {
      const row = bookingReminderRpc('claim_math_zoom') || bookingReminderRpc('claim_math_notice');
      if (!row) break;
      const params = {p_id:row.notice_id,p_sent:false};
      try {
        MailApp.sendEmail(row.kind.startsWith('zoom:') ? zoomMessage(row) : mathNoticeMessage(row));
      } catch (error) {
        bookingReminderRpc('finish_math_notice',params);
        throw error;
      }
      // Never release a claim after Gmail accepted the message.
      params.p_sent=true;
      bookingReminderRpc('finish_math_notice',params);
    }
  } finally { lock.releaseLock(); }
}

function mathNoticeMessage(row) {
  const fmt = (v,pattern)=>Utilities.formatDate(new Date(v),REMINDER_TIMEZONE,pattern);
  const opening = row.kind==='opening';
  const auto = row.kind==='auto';
  const online = row.attendance_mode==='online';
  const units = row.units || [];
  const pending = units.filter(u=>!u.done);
  const heading = opening ? 'เปิดทำข้อสอบก่อนเรียนแล้ว' : auto ? 'ยืนยันการจองสำเร็จ' : 'วันนี้น้องมีนัดเรียน Checkpoint';
  const lines = [row.lesson_title,fmt(row.starts_at,'dd/MM/yyyy HH:mm')+'–'+fmt(row.ends_at,'HH:mm')+' น. (เวลาไทย)',
    online?'Online':'Onsite'+(row.onsite_location?' · '+row.onsite_location:'')];
  const base = REMINDER_LINK.split('#')[0];
  const slot = encodeURIComponent(row.slot_id);
  const exam = base+'?exam='+slot+'#appointments';
  const response = action=>base+'?slot='+slot+'&response='+action+'#appointments';
  const actions=[];
  if (units.length) {
    const status = u=>u.done?'ส่งแล้ว':u.started?'เริ่มแล้ว ยังไม่ส่ง':'ยังไม่ได้เริ่ม';
    if (opening) {
      const timed = u=>Number.isInteger(u.duration_minutes) && u.duration_minutes>0;
      lines.push('', 'ข้อสอบทั้งหมด '+units.length+' ชุด');
      units.forEach(u=>{
        const title = String(u.title||'').trim().replace(/^Checkpoint(?: Math)?(?:\s+\d+)?\s*[:·]\s*/i,'');
        const duration = timed(u)?u.duration_minutes+' นาที':'ยังไม่กำหนดเวลา';
        lines.push('ชุดที่ '+u.num+(title?' '+title:'')+' — '+duration+' · '+status(u));
      });
      lines.push(units.every(timed)
        ? 'รวมเวลาทำข้อสอบ '+units.reduce((sum,u)=>sum+u.duration_minutes,0)+' นาที'
        : 'ยังระบุเวลารวมไม่ได้ เนื่องจากกำหนดเวลาไม่ครบทุกชุด');
    } else {
      lines.push('', 'สถานะข้อสอบ ณ เวลาส่งอีเมล');
      units.forEach(u=>lines.push('ชุดที่ '+u.num+' · '+status(u)));
    }
    if (pending.length) {
      lines.push('', '⚠️ กรุณาส่งข้อสอบ'+(units.length===1?' 1 ชุด':'ให้ครบทั้ง '+units.length+' ชุด')+' ก่อน 16:00 น. ของวันเรียน',
        'หากส่งข้อสอบไม่ครบภายในเวลาที่กำหนด จะไม่สามารถเข้าติว Checkpoint ได้');
      actions.push([units.some(u=>u.started||u.done)?'ทำข้อสอบต่อ':'เริ่มทำข้อสอบ',exam,'#ffca36','#241e20']);
    } else {
      lines.push('ส่งข้อสอบครบแล้ว');
      actions.push(['ดูรายละเอียดการเข้าเรียน',exam,'#ffca36','#241e20']);
    }
  } else lines.push('รอบนี้ยังไม่ได้กำหนดชุดข้อสอบ กรุณาตรวจสอบในเว็บไซต์');
  if (!opening) {
    if (!auto && !row.confirmed_at) actions.push(['ยืนยันนัดวันนี้',response('confirm'),'#17633f','#fff']);
    actions.push(['ยกเลิกนัด',response('cancel'),'#801927','#fff']);
  }
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  return {to:row.email,name:'SAT Checkpoint',
    subject:heading+(auto&&pending.length?' · กรุณาทำข้อสอบก่อนเรียน':'')+' · '+row.lesson_title,
    body:[heading,...lines,'',...actions.map(a=>a[0]+' '+a[1])].join('\n'),
    htmlBody:'<div style="font:16px/1.6 sans-serif"><h2>'+heading+'</h2><p>'+lines.map(esc).join('<br>')+'</p>'+
      actions.map(a=>'<a style="display:inline-block;margin:4px;padding:12px 16px;border-radius:8px;background:'+a[2]+';color:'+a[3]+'" href="'+esc(a[1])+'">'+a[0]+'</a>').join('')+'</div>'};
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

function zoomMessage(row) {
  const esc = s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const time = Utilities.formatDate(new Date(row.starts_at),REMINDER_TIMEZONE,'dd/MM/yyyy HH:mm')+'–'+
    Utilities.formatDate(new Date(row.ends_at),REMINDER_TIMEZONE,'HH:mm')+' น. (เวลาไทย)';
  const docs = new Map();
  for (const item of row.handouts || [{url:row.handout_url}]) {
    if (/^https?:\/\/\S+$/i.test(item.url||'')) docs.set(item.url,'เอกสารประกอบการสอน'+(item.title?' · '+item.title:''));
  }
  const note = 'หากน้องยังไม่ได้ Download เอกสารประกอบการสอน สามารถโหลดได้ที่นี่';
  const join = 'เข้าห้องเรียน Online';
  const button=(url,label)=>'<a style="display:inline-block;padding:12px 18px;border-radius:8px;background:#ffca36;color:#241e20;text-decoration:none" href="'+esc(url)+'">'+label+'</a>';
  return {to:row.email,name:'SAT Checkpoint',subject:'ส่ง Link นัดหมาย Checkpoint SAT Math',
    body:row.lesson_title+'\n'+time+'\n'+join+' '+row.online_url+(docs.size?'\n\n'+note+'\n'+Array.from(docs,([url,label])=>label+' '+url).join('\n'):''),
    htmlBody:'<div style="font:16px/1.6 sans-serif"><h2>Checkpoint SAT Math</h2><p>'+esc(row.lesson_title)+'<br>'+time+'</p>'+
      button(row.online_url,join)+(docs.size?'<p>'+note+'</p>'+Array.from(docs,([url,label])=>button(url,esc(label))).join('<br>'):'')+'</div>'};
}
