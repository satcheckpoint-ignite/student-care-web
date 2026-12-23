const text = (th, en) => document.documentElement.lang === 'en' ? en : th;
const format = (date, options) => new Intl.DateTimeFormat(text('th-TH-u-ca-gregory','en-GB'),
  { timeZone:'Asia/Bangkok', ...options }).format(new Date(date));
const clock = date => format(date, { hour:'2-digit', minute:'2-digit', hourCycle:'h23' });
const day = date => format(date, { day:'numeric', month:'long', weekday:'long' });
const times = slot => clock(slot.starts_at) + '–' +
  (day(slot.starts_at) === day(slot.ends_at) ? '' : day(slot.ends_at) + ' ') + clock(slot.ends_at);
const topics = ['Checkpoint Grammar', 'Checkpoint Vocab', 'Reading Club'];
const topicPatterns = [/grammar|ไวยากรณ์|แกรมมาร์/i, /vocab|ศัพท์/i, /reading|การอ่าน/i];
const bangkokDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone:'Asia/Bangkok', year:'numeric', month:'2-digit', day:'2-digit'
});

function add(root, tag, value = '', css = '') {
  const el = document.createElement(tag);
  el.textContent = value;
  el.className = css;
  root.append(el);
  return el;
}
function button(parent, label, click, css) {
  const el = add(parent,'button',label,css);
  el.type = 'button';
  el.onclick = click;
  return el;
}
function resource(parent, label, url) {
  if (!/^https:\/\//i.test(url)) return;
  const link = add(add(parent,'p'),'a',label);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
}

export function createRWBookings(db) {
  const root = document.getElementById('rw-booking');
  let version = 0;
  let slots = [];
  let timer;
  let dialog;
  let unavailable = false;

  function details(slot) {
    const onlineOnly = slot.remaining === 0;
    const booked = slot.state === 'booked';
    dialog = add(root,'dialog');
    dialog.setAttribute('aria-labelledby','rw-title');
    dialog.onclose = event => event.target.remove();
    add(dialog,'h3',slot.lesson_title).id = 'rw-title';
    add(dialog,'p',day(slot.starts_at) + ' · ' + times(slot) + text(' น. (เวลาไทย)',' (Bangkok)'));
    if (slot.lesson_details) add(dialog,'p',slot.lesson_details);
    let mode;
    if (booked) {
      add(dialog,'p',text('จองแล้ว · ','Booked · ') + (slot.my_mode === 'online' ? 'Online' : 'Onsite'));
      resource(dialog,text('เข้าห้องเรียน','Join class'),slot.online_url);
      if (slot.onsite_location) add(dialog,'p',slot.onsite_location);
      resource(dialog,text('เอกสารเรียน','Class materials'),slot.handout_url);
    } else {
      mode = add(add(dialog,'label',text('รูปแบบเข้าเรียน','Attendance mode')),'select');
      if (onlineOnly) add(dialog,'p',text('Onsite เต็มแล้ว จองได้เฉพาะ Online','Onsite is full. Only online booking is available.'));
      else mode.add(new Option(text('เลือกรูปแบบ','Choose a mode'),''));
      mode.add(new Option('Online','online'));
      if (!onlineOnly) mode.add(new Option('Onsite','onsite'));
      mode.required = true;
    }
    const footer = add(dialog,'footer');
    button(footer,text('ปิด','Close'),() => dialog.close(),'secondary');
    if (!booked) {
      button(footer,text('ยืนยันการจอง','Confirm booking'),() => {
        if (mode.reportValidity()) request('book',slot.id,mode.value);
      });
    } else if (slot.can_cancel) {
      button(footer,text('ยกเลิกการจอง','Cancel booking'),event => {
        event.currentTarget.remove();
        add(dialog,'p',text('ยืนยันการคืนที่นั่งรอบนี้ใช่ไหม','Release your seat for this class?'));
        dialog.append(footer);
        button(footer,text('ยืนยันยกเลิก','Confirm cancellation'),() => request('cancel',slot.id));
      });
    }
    dialog.showModal();
  }

  function session(cell, slot) {
    const box = add(cell, 'div', '', 'rw-session');
    const title = slot.lesson_title.trim();
    if (!/^(checkpoint\s+)?(grammar|vocab(ulary)?|reading( club)?)$/i.test(title)) {
      add(box, 'strong', title);
    }
    const date = format(slot.starts_at,{day:'numeric',month:'long'});
    const weekday = format(slot.starts_at,{weekday:'long'});
    const start = add(box,'time',date + ' (' + weekday + ')');
    start.dateTime = slot.starts_at;
    add(box,'div',times(slot) + text(' น.',''),'rw-time');
    const booked = slot.state === 'booked';
    const open = slot.state === 'open';
    const cta = add(box,'div','',booked ? 'cta check' : 'cta');
    const status = {
      open: slot.remaining === 0
        ? text('Onsite เต็ม · จองได้เฉพาะ Online','Onsite full · Online only')
        : text('Onsite เหลือ ' + slot.remaining + ' ที่นั่ง · Online ไม่จำกัด',
          'Onsite: ' + slot.remaining + (slot.remaining === 1 ? ' seat left' : ' seats left') + ' · Unlimited online'),
      booked: text('จองแล้ว','Booked'), full:text('ที่นั่งเต็มแล้ว','Fully booked'),
      already:text('มีนัดวันนี้แล้ว','Already booked this day')
    };
    const label = add(cta,'span',status[slot.state]);
    label.style.color = booked ? '#157355' : open ? '#9d5501' : '#ab3348';
    const action = booked ? text('ดูนัดหมาย','View booking') : open ? text('จองรอบนี้','Book class')
      : slot.state === 'full' ? text('เต็มแล้ว','Full') : text('จองไม่ได้','Unavailable');
    const control = button(cta,action,() => details(slot));
    control.disabled = !booked && !open;
    control.setAttribute('aria-label', [action, title, date, times(slot)].join(' · '));
  }

  function schedule() {
    const years = new Map();
    for (const slot of slots) {
      const [year, month] = bangkokDate.format(new Date(slot.starts_at)).split('-');
      if (!years.has(year)) years.set(year, new Map());
      const months = years.get(year);
      if (!months.has(month)) months.set(month, new Map());
      const groups = months.get(month);
      const index = topicPatterns.findIndex(pattern => pattern.test(slot.lesson_title));
      if (!groups.has(index)) groups.set(index, []);
      groups.get(index).push(slot);
    }
    for (const [year, months] of years) {
      const columns = topics.map((name,index) => [index,name]);
      if ([...months.values()].some(groups => groups.has(-1))) {
        columns.push([-1,text('คลาสอื่น ๆ','Other classes')]);
      }
      const table = add(root,'table','','rw-schedule');
      add(table,'caption',year);
      const header = add(add(table,'thead'),'tr');
      for (const name of [text('เดือน','Month'), ...columns.map(([,name]) => name)]) {
        add(header,'th',name).scope = 'col';
      }
      const body = add(table,'tbody');
      for (const groups of months.values()) {
        const row = add(body,'tr');
        const first = groups.values().next().value[0];
        add(row,'th',format(first.starts_at,{month:'long'})).scope = 'row';
        for (const [index,name] of columns) {
          const sessions = groups.get(index);
          const cell = add(row,'td',sessions ? '' : '—',sessions ? '' : 'rw-empty');
          if (!sessions) continue;
          add(cell,'div',name,'rw-topic');
          for (const slot of sessions) session(cell,slot);
        }
      }
    }
  }

  function render(message = '', busy = false) {
    if (unavailable) message = text('ระบบจองติว R&W ยังไม่พร้อมใช้งาน กรุณากดอัปเดตรอบเพื่อลองอีกครั้ง', 'R&W booking is unavailable. Select Refresh to try again.');
    root.replaceChildren();
    const top = add(root,'div','','topline');
    add(top,'h2',text('จองคลาส Checkpoint กับ P’ Kao','Book a Checkpoint Class by P’ Kao')).id = 'rw-heading';
    button(top,text('อัปเดตรอบ','Refresh'),() => request(),'secondary').disabled = busy;
    add(root,'div',message || (slots.length ? '' : text('ยังไม่มีรอบเปิดจอง','No classes available yet.')))
      .setAttribute('role','status');
    schedule();
  }

  async function request(action = 'list', id = null, mode = null) {
    const ticket = ++version;
    clearTimeout(timer);
    dialog?.close();
    slots = [];
    unavailable = false;
    render(text('กำลังอัปเดต…','Updating…'),true);
    let result;
    try {
      result = await db.rpc('rw_booking',{ p_action:action, p_slot:id, p_mode:mode });
    } catch { /* Allow checking the current reservation before retrying. */ }
    if (ticket !== version) return;
    if (result?.error?.code === 'PGRST202') {
      unavailable = true;
      render();
      return;
    }
    if (result?.error || !Array.isArray(result?.data?.slots)) {
      render(result?.error?.code === '42501' ? text('กรุณาตรวจสอบสิทธิ์ Checkpoint R&W','Check your Checkpoint R&W access.')
        : text('ตรวจสอบการจองไม่สำเร็จ กรุณากดอัปเดตรอบ','Could not check reservations. Please refresh.'));
      return;
    }
    slots = result.data.slots;
    const messages = {
      booked:text('จองรอบเรียนแล้ว','Booking confirmed.'),
      cancelled:text('ยกเลิกการจองแล้ว','Booking cancelled.'),
      already:text('คุณจอง R&W ในวันนี้แล้ว','You already have an R&W booking on this date.'),
      onsite_full:text('Onsite เพิ่งเต็ม กรุณาเลือกจอง Online','Onsite just filled up. Please book online instead.'),
      full:text('ที่นั่งเต็มแล้ว กรุณาเลือกวันอื่น','All seats are taken. Choose another day.'),
      closed:text('รอบนี้ปิดรับจองแล้ว','This class is closed.'),
      unchanged:text('ไม่พบการจองที่ยกเลิกได้','No cancellable booking found.'),
      invalid_mode:text('กรุณาเลือกรูปแบบเข้าเรียน','Please choose an attendance mode.')
    };
    render(messages[result.data.status]);
    const next = Math.min(...slots.flatMap(s => [Date.parse(s.starts_at),Date.parse(s.ends_at)]).filter(t => t > Date.now()));
    if (Number.isFinite(next)) timer = setTimeout(() => {
      if (!dialog?.open) request();
    },Math.min(2147483647,next-Date.now()+500));
  }

  return {
    show(visible) {
      ++version;
      clearTimeout(timer);
      dialog?.close();
      root.hidden = !visible;
      root.replaceChildren();
      slots = [];
      if (visible) request();
    },
    localize() { if (!root.hidden) render(); }
  };
}
