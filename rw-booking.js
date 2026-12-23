const art=['<rect x="9" y="14" width="49" height="54" rx="7" fill="white"/><path d="M20 26h25M20 36h20M20 46h8M20 56h5"/><path fill="#ffc349" d="M34 52L60 17Q64 12 69 16T71 24L45 59L31 63Z"/><path d="M34 52l11 7M56 22l11 8"/>',
 '<g transform="rotate(-23 38 42)"><rect x="10" y="12" width="47" height="52" rx="7" fill="#9ccebe"/></g><rect x="20" y="16" width="46" height="53" rx="7" fill="white"/><path d="M27 53h31"/><text x="43" y="45" text-anchor="middle" font-size="22" font-weight="800" fill="currentColor" stroke="none">Aa</text>',
 '<path fill="#c9909b" d="M4 25L40 32L76 25V61L40 69L4 61Z"/><path fill="white" d="M7 18Q23 15 40 26Q57 15 73 18V55Q55 54 40 64Q25 54 7 55Z"/><path d="M40 26V64M15 30l16 4M15 39l12 3M47 42l18 -5M47 50l18 -5"/><path fill="#ffc63f" d="M52 19L52 34L58 29L63 32V18Z"/>'];


const text = (th, en) => document.documentElement.lang === 'en' ? en : th;
const format = (date, options) => new Intl.DateTimeFormat(text('th-TH-u-ca-gregory','en-GB'),
  { timeZone:'Asia/Bangkok', ...options }).format(new Date(date));
const clock = date => format(date, { hour:'2-digit', minute:'2-digit', hourCycle:'h23' });
const day = date => format(date, { day:'numeric', month:'long', weekday:'long' });
const month = date => format(date, { month:'long', year:'numeric' });
const times = slot => clock(slot.starts_at) + '–' +
  (day(slot.starts_at) === day(slot.ends_at) ? '' : day(slot.ends_at) + ' ') + clock(slot.ends_at);
const themes = [['#fff0cf','#844612'],['#e3f4ec','#245e52'],['#f8e5e6','#842f49']];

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
      mode.add(new Option(text('เลือกรูปแบบ','Choose a mode'),''));
      mode.add(new Option('Online','online'));
      mode.add(new Option('Onsite','onsite'));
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

  function card(grid, slot) {
    const title = slot.lesson_title.replace(/^checkpoint\s+/i,'');
    const theme = /vocab/i.test(title) ? 1 : /reading/i.test(title) ? 2 : 0;
    const box = add(grid,'article','','session');
    box.style.setProperty('--bg',themes[theme][0]);
    box.style.setProperty('--color',themes[theme][1]);
    const head = add(box,'div','','head');
    head.innerHTML = '<small>CHECKPOINT</small><svg aria-hidden="true" viewBox="0 0 80 80" fill="none">' + art[theme] + '</svg>';
    add(head,'h3',title);
    const lower = add(box,'div','','lower');
    const info = add(lower,'div','','timeBox');
    const badge = add(info,'div','','day');
    add(badge,'b',format(slot.starts_at,{day:'numeric'}));
    badge.append(format(slot.starts_at,{month:'short'}));
    add(add(info,'div',day(slot.starts_at)),'small',times(slot) + text(' น.',''));
    const booked = slot.state === 'booked';
    const open = slot.state === 'open';
    const cta = add(lower,'div','',booked ? 'cta check' : 'cta');
    const status = {
      open: text('เหลือ ' + slot.remaining + ' ที่นั่ง',slot.remaining + ' seats left'),
      booked: text('จองแล้ว','Booked'), full:text('ที่นั่งเต็มแล้ว','Fully booked'),
      already:text('มีนัดวันนี้แล้ว','Already booked this day')
    };
    const label = add(cta,'span',status[slot.state]);
    label.style.color = booked ? '#157355' : open ? '#9d5501' : '#ab3348';
    const action = booked ? text('ดูนัดหมาย','View booking') : open ? text('จองรอบนี้','Book class')
      : slot.state === 'full' ? text('เต็มแล้ว','Full') : text('จองไม่ได้','Unavailable');
    button(cta,action,() => details(slot)).disabled = !booked && !open;
  }

  function render(message = '', busy = false) {
    if (unavailable) message = text('ระบบจองติว R&W ยังไม่พร้อมใช้งาน กรุณากดอัปเดตรอบเพื่อลองอีกครั้ง', 'R&W booking is unavailable. Select Refresh to try again.');
    root.replaceChildren();
    const top = add(root,'div','','topline');
    add(top,'h2',text('จองรอบติว R&W','Book an R&W class')).id = 'rw-heading';
    button(top,text('อัปเดตรอบ','Refresh'),() => request(),'secondary').disabled = busy;
    add(root,'div',message || (slots.length ? '' : text('ยังไม่มีรอบเปิดจอง','No classes available yet.')))
      .setAttribute('role','status');
    let group, grid;
    for (const slot of slots) {
      const key = month(slot.starts_at);
      if (key !== group) {
        group = key;
        add(root,'h3',key,'mo');
        grid = add(root,'div','','choices');
      }
      card(grid,slot);
    }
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
