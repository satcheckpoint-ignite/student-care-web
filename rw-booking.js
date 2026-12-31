import { stickers } from './math-stickers.js?v=1';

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

const checkIcon = '<svg class="a2-tick" aria-hidden="true" viewBox="0 0 21 19"><path d="M2 10 C4 11 5 14 7 16 Q12 8 19 2" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/></svg>';
const todayCircle = '<span class="pen-run"><svg class="a2-today" aria-hidden="true" viewBox="0 0 38 32" preserveAspectRatio="none"><path d="M27.7 3.8 C17.3 -.6 2 7.4 2.5 17.7 S17.6 31 27 27.1 C38.8 22.2 37.8 8.3 28.5 5.2 C23.7 3.8 18.8 4.5 15.5 6.3" pathLength="1" stroke="#c73a4d" stroke-linecap="round" stroke-width="2.35" fill="none"/></svg></span>';
const clockIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const arrowIcon = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>';

export function createRWBookings(db, updateBanner) {
  const root = document.getElementById('rw-booking');
  let version = 0, artId = 0;
  let slots = [];
  let timer;
  let dialog;
  let unavailable = false;

  function details(slot) {
    if (root.hidden || root.getAttribute('aria-busy') === 'true' || !slots.includes(slot)) return;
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

  function session(cell, slot, saved) {
    const title = slot.lesson_title.trim();
    const booked = slot.state === 'booked';
    const open = slot.state === 'open';
    const onlineOnly = open && slot.remaining === 0;
    const action = booked ? text('ดูนัดหมาย','View booking') : onlineOnly ? text('จอง Online','Book online')
      : open ? text('จองรอบนี้','Book class') : slot.state === 'full' ? text('เต็มแล้ว','Full') : text('จองไม่ได้','Unavailable');
    const box = button(cell, '', () => details(slot), 'rw-session');
    box.disabled = !booked && !open;
    box.dataset.state = slot.state;
    if (saved && booked) box.classList.add('note-saved');
    const date = format(slot.starts_at,{day:'numeric',month:'long'});
    const weekday = format(slot.starts_at,{weekday:'long'});
    if (!/^(checkpoint\s+)?(grammar|vocab(ulary)?|reading( club)?)$/i.test(title)) {
      add(box, 'strong', title, 'rw-title');
    }
    const start = add(box,'time');
    start.dateTime = slot.starts_at;
    const number = add(start,'span',format(slot.starts_at,{day:'numeric'}),'rw-number');
    if (bangkokDate.format(new Date(slot.starts_at)) === bangkokDate.format(Date.now())) {
      number.setAttribute('aria-current','date');
      number.insertAdjacentHTML('afterbegin', todayCircle);
    }
    start.append(' ' + format(slot.starts_at,{month:'long'}) + ' ');
    add(start,'span',weekday, 'rw-weekday');
    const hour = add(box,'span',times(slot) + text(' น.',''),'rw-time');
    hour.insertAdjacentHTML('afterbegin', clockIcon);
    const seats = add(box,'span','','rw-seats');
    if (booked) {
      seats.insertAdjacentHTML('afterbegin', checkIcon);
      seats.append(text('จองแล้ว','Booked') + (slot.my_mode === 'online' ? ' · Online' : ' · Onsite'));
    } else if (onlineOnly) {
      add(seats,'span',text('Onsite เต็ม','Onsite full'),'rw-stamp');
      add(seats,'span',text('Online ไม่จำกัด','Unlimited online'));
    } else if (open) {
      const remaining = text('Onsite เหลือ ' + slot.remaining + ' ที่นั่ง',
        'Onsite: ' + slot.remaining + (slot.remaining === 1 ? ' seat left' : ' seats left'));
      add(seats, 'span', remaining);
      add(seats, 'span', text('Online ไม่จำกัด','Unlimited online'));
    } else {
      seats.textContent = slot.state === 'already' ? text('มีนัดวันนี้แล้ว','Already booked this day') : text('ที่นั่งเต็มแล้ว','Fully booked');
    }
    const cta = add(box,'span',action,'rw-link');
    if (!box.disabled) cta.insertAdjacentHTML('beforeend', arrowIcon);
    box.setAttribute('aria-label', [action, title, date, weekday, times(slot),
      ...Array.from(seats.childNodes, child => child.textContent).filter(Boolean)].join(' · '));
    return box;
  }

  function topicTab(parent, index, name) {
    const tab = add(parent, 'div', '', 'rw-topic');
    tab.dataset.topic = index;
    const label = add(tab,'span');
    if (index === 0 || index === 1) add(label, 'small', 'Checkpoint ');
    add(label, 'strong', name.replace(/^Checkpoint /, ''));
    const art = add(tab, 'span', '', 'rw-pet');
    const pet = index < 0 ? 4 : index;
    // The Math calendar can remain mounted, and each month has its own tabs on mobile.
    const prefix = 'rw-' + (++artId) + '-';
    art.innerHTML = stickers[pet].replaceAll('fur' + pet, prefix + 'fur');
    art.setAttribute('aria-hidden','true');
    tab.append(art.querySelector('.tape'));
    tab.onpointerdown = () => {
      tab.classList.remove('rw-wave');
      void tab.offsetWidth;
      tab.classList.add('rw-wave');
    };
    tab.onanimationend = () => tab.classList.remove('rw-wave');
  }

  function schedule(savedId, targetId) {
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
    let target;
    for (const [year, months] of years) {
      const columns = topics.map((name,index) => [index,name]);
      if ([...months.values()].some(groups => groups.has(-1))) {
        columns.push([-1,text('คลาสอื่น ๆ','Other classes')]);
      }
      const table = add(root,'table','','rw-schedule');
      if (columns.length > 3) table.classList.add('rw-wide');
      add(table,'caption',year);
      const header = add(add(table,'thead'),'tr');
      add(header,'th',text('เดือน','Month')).scope = 'col';
      for (const [index,name] of columns) {
        const th = add(header,'th');
        th.scope = 'col';
        topicTab(th,index,name);
      }
      const body = add(table,'tbody');
      for (const groups of months.values()) {
        const row = add(body,'tr');
        const first = groups.values().next().value[0];
        const month = add(row,'th');
        month.scope = 'row';
        add(month,'span',format(first.starts_at,{month:'long'}));
        for (const [index,name] of columns) {
          const sessions = groups.get(index);
          const cell = add(row,'td',sessions ? '' : '—',sessions ? '' : 'rw-empty');
          if (!sessions) continue;
          topicTab(cell,index,name);
          for (const slot of sessions) {
            const note = session(cell,slot,slot.id === savedId);
            if (slot.id === targetId) target = note;
          }
        }
      }
    }
    return target;
  }

  function render(message = '', busy = false, targetId, saved = false) {
    if (unavailable) message = text('ระบบจองติว R&W ยังไม่พร้อมใช้งาน กรุณากดอัปเดตรอบเพื่อลองอีกครั้ง', 'R&W booking is unavailable. Select Refresh to try again.');
    root.replaceChildren();
    artId = 0;
    root.setAttribute('aria-busy', String(busy));
    const top = add(root,'div','','topline');
    add(top,'h2',text('จองคลาส Checkpoint กับ P’ Kao','Book a Checkpoint Class by P’ Kao')).id = 'rw-heading';
    button(top,text('อัปเดตรอบ','Refresh'),() => request(),'secondary').disabled = busy;
    const status = add(root,'div',message);
    status.setAttribute('role','status');
    if (!message && !slots.length) {
      topicTab(status, -1, text('ยังไม่มีรอบเปิดจอง','No classes available yet.'));
    }
    const target = schedule(saved ? targetId : null, targetId);
    if (target && !target.disabled) {
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'nearest'});
    }
    // rw_booking returns ongoing and upcoming sessions in start-time order.
    const next = slots.find(slot => slot.state === 'booked');
    updateBanner(next, next ? () => details(next) : null);
  }

  async function request(action = 'list', id = null, mode = null) {
    const ticket = ++version;
    clearTimeout(timer);
    dialog?.close();
    unavailable = false;
    const loading = text('กำลังอัปเดต…', 'Updating…');
    if (slots.length) {
      // Keep the page height stable while booking a class further down the list.
      root.setAttribute('aria-busy', 'true');
      root.querySelector('[role=status]').textContent = loading;
      root.querySelector('.topline button').disabled = true;
    } else render(loading, true);
    let result;
    try {
      result = await db.rpc('rw_booking',{ p_action:action, p_slot:id, p_mode:mode });
    } catch { /* Allow checking the current reservation before retrying. */ }
    if (ticket !== version) return;
    slots = [];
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
    render(messages[result.data.status], false, id, result.data.status === 'booked');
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
      else updateBanner(null, null);
    },
    localize() { if (!root.hidden) render('', root.getAttribute('aria-busy') === 'true'); }
  };
}
