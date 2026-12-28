// Presentation shared by the live admin panels. No data fetching or permission rules.
const byId = id => document.getElementById(id);
const paths = {
  "eye": "M2 12Q12 -4 22 12Q12 28 2 12ZM15.5 12a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0",
  "refresh": "M3 11a9 9 0 0 1 16-5l2 3M21 3v6h-6M21 13a9 9 0 0 1-16 5l-2-3M3 21v-6h6",
  "plus": "M12 5v14M5 12h14",
  "time": "M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M12 6v6l4 2",
  "prev": "M15 5l-7 7 7 7",
  "next": "M9 5l7 7-7 7",
  "out": "M6 18 18 6M7 6h11v11",
  "book": "M3 20V5q4-2 9 1q5-3 9-1v15q-4-2-9 1-5-3-9-1ZM12 6v15",
  "calendar": "M7 2v5M17 2v5M3 10h18M5 4h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM7 14h1M12 14h1M7 17.5h1",
  "paper": "M5 3q0-1 1-1h8l5 5v14q0 1-1 1H6q-1 0-1-1ZM14 2v6h5M9 12h6M9 16h4",
  "clip": "M8 5H6q-2 0-2 2v13q0 2 2 2h12q2 0 2-2V7q0-2-2-2h-2M8 3h8v4H8zM8 14l2.5 2.5L16 11",
  "chart": "M4 3v17h17M9 15V9M14 15V4M19 15v-3",
  "pulse": "M1 12h5l3.5-9 5 18 3-9H23",
  "layers": "M12 3 2 8l10 5 10-5ZM2 12l10 5 10-5M2 16l10 5 10-5",
  "pen": "M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1ZM15 5l4 4",
  "person": "M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0M4 21v-2q0-5 8-5t8 5v2",
  "pin": "M20 10q0 5-8 12-8-7-8-12a8 8 0 0 1 16 0ZM15 10a3 3 0 1 1-6 0a3 3 0 1 1 6 0",
  "video": "M4 5h10q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM16 10l6-3v10l-6-3",
  "more": "M5 12h.01M12 12h.01M19 12h.01",
  "link": "M14 9a5 5 0 0 0-6 1l-4 4a5 5 0 0 0 7 7l2-2M10 15a5 5 0 0 0 6-1l4-4a5 5 0 0 0-7-7l-2 2M8 16l8-8"
};

export function adminIcon(key) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('admin-icon');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', paths[key]);
  if (key === 'more') path.setAttribute('stroke-width', '3.6');
  svg.append(path);
  return svg;
}

function el(tag, cls, text = '') {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
}

function action(text, onClick, key, cls = 'admin-link') {
  const button = el('button', cls, text);
  button.type = 'button';
  if (key) button.prepend(adminIcon(key));
  button.onclick = onClick;
  return button;
}

// Reuse controls and restore their original DOM positions on sign-out or account switch.
const restore = [];
export function mountAdmin(name) {
  document.body.classList.add('admin-view');
  byId('admin-name').textContent = name;
  byId('admin-name').hidden = false;
  const nav = document.querySelector('.checkpoint-tabs');
  const heading = document.querySelector('.calendar-heading');
  nav.setAttribute('aria-label', 'เมนูผู้ดูแล');
  nav.querySelector('.tab-group').setAttribute('role', 'group');
  nav.querySelector('.tab-group').setAttribute('aria-label', 'Checkpoint');
  const month = byId('calendar-month');
  const mark = document.createComment('calendar-month');
  month.before(mark);
  heading.prepend(month);
  restore.push(() => {
    mark.replaceWith(month);
    nav.setAttribute('aria-label', 'เมนูการเรียน');
    nav.querySelector('.tab-group').removeAttribute('role');
    nav.querySelector('.tab-group').removeAttribute('aria-label');
  });
  for (const node of document.querySelectorAll('#calendar .admin-heading, .admin-legend')) {
    node.hidden = false;
    restore.push(() => node.hidden = true);
  }
  const buttons = {
    'show-papers': 'book', 'show-bookings': 'calendar', 'show-exams': 'paper',
    'show-operations': 'clip', 'show-reports': 'chart', 'show-seven': 'layers', 'show-monitor': 'pulse',
    'admin-new-set': 'plus', 'watch-reload': 'refresh', 'report-refresh': 'refresh'
  };
  for (const [id, key] of Object.entries(buttons)) {
    const icon = adminIcon(key);
    byId(id).prepend(icon);
    restore.push(() => icon.remove());
  }
  if (document.body.dataset.adminSubject === 'verbal') {
    const headers = document.querySelector('.calendar-weekdays');
    const weekend = [el('span',''),el('span','')];
    headers.append(...weekend);
    Array.from(headers.children).forEach((day,i) => {
      day.dataset.short = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'][i];
      restore.push(() => delete day.dataset.short);
    });
    restore.push(() => weekend.forEach(day => day.remove()));
  }
  for (const [node, replacement] of [
    [byId('calendar-prev'), adminIcon('prev')], [byId('calendar-next'), adminIcon('next')],
    [byId('calendar-today'), 'วันนี้'],
    ...Array.from(document.querySelectorAll('.calendar-weekdays span'), (day,i) =>
      [day, ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสฯ', 'ศุกร์', 'เสาร์', 'อาทิตย์'][i]])
  ]) {
    const old = Array.from(node.childNodes);
    node.replaceChildren(replacement);
    restore.push(() => node.replaceChildren(...old));
  }
}

export function resetAdmin() {
  closeAdminPopup();
  while (restore.length) restore.pop()();
  document.body.classList.remove('admin-view');
  byId('admin-name').hidden = true;
  byId('admin-name').textContent = '';
  byId('exam-search').value = '';
  byId('exam-matches').textContent = '';
}

let release;
export function closeAdminPopup() {
  if (!release) return;
  const popup = byId('admin-popup');
  popup.close();
  release();
  release = null;
  popup.querySelector('.admin-popup-body').replaceChildren();
}

export function adminPopup(title, nodes, onClose = () => {}) {
  closeAdminPopup();
  const popup = byId('admin-popup');
  const markers = [];
  for (const node of nodes) {
    if (!node.isConnected) continue;
    const marker = document.createComment('admin-control');
    node.before(marker);
    markers.push([node, marker]);
  }
  release = () => {
    for (const [node, marker] of markers) marker.replaceWith(node);
    onClose();
  };
  byId('admin-popup-title').textContent = title;
  popup.querySelector('.admin-popup-body').replaceChildren(...nodes);
  popup.querySelector('button').onclick = closeAdminPopup;
  popup.oncancel = e => { e.preventDefault(); closeAdminPopup(); };
  popup.showModal();
  popup.scrollTop = 0;
}

// Math counts all bookings. R&W only caps onsite seats per Bangkok date.
export const rwOnsiteLimit = 30;
export function rwGroups(bookings) {
  const groups = { onsite: [], online: [], unknown: [] };
  for (const booking of bookings) {
    const mode = booking.mode === 'onsite' || booking.mode === 'online' ? booking.mode : 'unknown';
    groups[mode].push(booking);
  }
  return groups;
}
export function rwCounts(bookings) {
  const groups = rwGroups(bookings);
  const onsite = groups.onsite.length;
  return { onsite, online: groups.online.length, remaining: Math.max(0, rwOnsiteLimit - onsite) };
}

function rwRoster(bookings) {
  const roster = el('div', 'calendar-roster rw-roster');
  const labels = { onsite: 'Onsite', online: 'Online', unknown: 'ยังไม่ระบุรูปแบบ' };
  for (const [mode, members] of Object.entries(rwGroups(bookings))) {
    if (mode === 'unknown' && !members.length) continue;
    const group = el('section', 'rw-roster-group');
    const heading = el('h3', '', labels[mode]);
    heading.append(el('span', '', members.length + ' คน'));
    group.append(heading);
    if (members.length) {
      const list = el('ol', '');
      for (const member of members) list.append(el('li', '', member.name || 'ไม่ระบุชื่อ'));
      group.append(list);
    } else {
      group.append(el('p', 'muted', 'ยังไม่มีผู้จอง'));
    }
    roster.append(group);
  }
  return roster;
}
export const dailySeats = () => 10;

export function slotState(slot, cutoff, now = Date.now()) {
  if (slot.cancelled) return 'cancelled';
  if (Date.parse(slot.ends_at) <= now) return 'past';
  if (!slot.is_open || cutoff || Date.parse(slot.starts_at) <= now) return 'closed';
  return !slot.rwCounts && slot.day_count >= dailySeats() ? 'full' : 'available';
}
export const stateText = {
  cancelled: 'ยกเลิกแล้ว', past: 'ผ่านแล้ว', closed: 'ปิดจอง', full: 'เต็ม', available: 'เปิดจอง'
};

function resourceLine(symbol, title, value, label) {
  const row = el('div', 'admin-info');
  row.append(adminIcon(symbol), el('span', '', title));
  const target = el('b', '', value || 'ยังไม่ได้ระบุ');
  if (label && value && /^https?:\/\//i.test(value)) {
    const link = el('a', '', label);
    link.href = value;
    link.rel = 'noopener noreferrer';
    link.target = '_blank';
    link.append(adminIcon('out'));
    link.setAttribute('aria-label', label + ' ' + title + ' (หน้าต่างใหม่)');
    target.replaceChildren(link);
  } else if (label && value) target.textContent = 'กรุณาตรวจสอบลิงก์';
  row.append(target);
  return row;
}

export function adminSession(item, slot, date, summary, multiple, roster, openSettings) {
  const lesson = item.querySelector('.calendar-lesson');
  const heading = el('div', 'admin-when', date);
  heading.prepend(adminIcon('calendar'));
  lesson.prepend(heading);
  const time = lesson.querySelector('.calendar-time');
  time.prepend(adminIcon('time'));
  const edit = lesson.querySelector('.calendar-edit');
  if (edit) edit.prepend(adminIcon('pen'));
  const meter = el('div', 'admin-capacity');
  const count = Number(summary.day_count);
  const top = el('div', 'admin-line');
  const number = el('span', '', multiple ? 'จองทั้งวัน ' : 'จองแล้ว ');
  const rw = summary.rwCounts;
  if (rw) {
    number.append(el('strong', '', count + ' คน'));
    meter.append(el('div', '', 'Onsite ' + rw.onsite + '/' + rwOnsiteLimit + ' คน · Online ' + rw.online + ' คน (ไม่จำกัด)'));
  } else number.append(el('strong', '', count + '/' + dailySeats()), ' คน');
  const show = action(multiple ? 'รายชื่อทั้งวัน' : 'รายชื่อผู้จอง', () => {
    adminPopup('รายชื่อผู้จอง · ' + count + ' คน', [el('p', '', date), rw ? rwRoster(summary.day_bookings) : roster]);
  });
  show.append(adminIcon('next'));
  top.append(number, show);
  const progress = el('progress', '');
  progress.max = rw ? rwOnsiteLimit : dailySeats();
  progress.value = rw ? rw.onsite : count;
  progress.setAttribute('aria-label', rw ? 'จำนวนผู้จอง Onsite ทั้งวัน' : 'จำนวนผู้จองรวมทั้งวัน');
  const bottom = el('div', 'admin-line');
  bottom.append(el('span', 'admin-chip'), el('small', ''));
  meter.append(top, progress, bottom);
  lesson.after(meter);
  if (slot.cancelled) return;

  const info = el('div', 'admin-resources');
  function update() {
    const line = el('div', 'admin-line');
    line.append(el('h3', '', 'ข้อมูลรอบเรียน'));
    info.replaceChildren(line);
    if (!slot.ownersLoaded) {
      info.append(el('p', 'muted', 'โหลดข้อมูลรอบเรียนไม่สำเร็จ'));
      return;
    }
    line.append(action('แก้ไขข้อมูล', () => openSettings(update), 'pen'));
    info.append(resourceLine('person', 'ผู้รับผิดชอบ', slot.owners.join(', ')),
      ...(slot.math ? [] : [resourceLine('video', 'นัดหมาย Online', slot.online_url, 'เปิดลิงก์')]),
      resourceLine('pin', 'สถานที่ Onsite', slot.onsite_location),
      resourceLine('paper', 'เอกสารแจก', slot.handout_url, 'ดูเอกสาร'));
    if (slot.math && !slot.handout_url) info.append(el('strong','math-missing','ยังไม่มีเอกสารประกอบการสอน · กรุณาแก้ไขข้อมูล'));
  }
  update();
  const actions = el('div', 'admin-round-actions');
  const exam = item.querySelector('.calendar-exam');
  if (exam) {
    exam.prepend(adminIcon('clip'));
    actions.append(exam);
  }
  const options = Array.from(item.querySelectorAll(':scope > details, :scope > button'));
  actions.append(...options);
  item.append(info, actions);
}

export function updateSessionState(item, slot, cutoff, now) {
  const state = slotState(slot, cutoff, now);
  const chip = item.querySelector('.admin-chip');
  chip.dataset.state = state;
  chip.textContent = stateText[state];
  if (slot.rwCounts && state === 'available') {
    const { remaining } = slot.rwCounts;
    chip.nextElementSibling.textContent = remaining ? 'Onsite เหลือ ' + remaining + ' ที่นั่ง' : 'Onsite เต็ม · รับเฉพาะ Online';
    return;
  }
  chip.nextElementSibling.textContent = state === 'available' || state === 'full'
    ? 'เหลือ ' + Math.max(0, dailySeats() - slot.day_count) + ' ที่นั่ง' : 'ปิดรับจอง';
}
