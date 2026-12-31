import { mathRoom } from './math-room.js?v=5';
import { openClassroom, closeClassroom } from './live-classroom.js?v=1';
import { displayTitle } from './seven-name.js?v=1';
import { createRWBookings } from './rw-booking.js?v=5';
import { createPracticeBank } from './verbal-practice.js?v=11';
import { mountStaff, resetStaff } from './staff.js?v=4';
import { mountAdmin, resetAdmin } from './admin-ui.js?v=9';
import { createStudentHome } from './student-home.js?v=34';
import { privacy } from './privacy.js?v=4';
import { createAvatarPicker } from './profile-avatar.js?v=6';
import { t, dateFormatter, setLanguage } from './student-language.js?v=11';
import { projectUrl, publishableKey } from './config.js';
import { readMathDashboard, setExamAction, describeMathExam } from './math-dashboard.js?v=1';
import { createCalendar, showDeadline, examDeadline } from './calendar.js?v=64';
import { createOperations } from './operations.js?v=15';
import { createExams } from './exams.js?v=120';

const byId = (id) => document.getElementById(id);
const lineTools = byId('admin-line-tools');
const lineOptions = byId('admin-line-options');

function setupLineChat() {
  // iPadOS can request the desktop site and identify itself as a Mac.
  if (/Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return;

  const chat = byId('admin-line-chat');
  const tab = byId('admin-line-tab');
  chat.title = 'แชต SAT Math Check Point (เปิดหน้าต่างลอย)';
  chat.setAttribute('aria-label', 'LINE Official ' + chat.title);
  lineOptions.hidden = false;
  tab.href = chat.href;
  tab.onclick = () => { lineOptions.open = false; };
  byId('admin-line-popup').onclick = () => chat.click();
  chat.onclick = event => {
    lineOptions.open = false;
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const sw = screen.availWidth, sh = screen.availHeight;
    const width = Math.min(sw, Math.max(560, Math.round(sw * .45)));
    const height = Math.min(sh, Math.max(480, Math.round(sh * .78)));
    const left = (screen.availLeft || 0) + Math.max(0, sw - width - 16);
    const top = (screen.availTop || 0) + Math.max(0, sh - height - 16);
    const popup = window.open('', '_blank', `popup,width=${width},height=${height},left=${left},top=${top}`);
    if (!popup) return; // Keep the original new-tab link when popups are blocked.
    event.preventDefault();
    popup.opener = null;
    const link = popup.document.createElement('a');
    link.href = chat.href;
    link.rel = 'noreferrer';
    link.click();
  };
  document.addEventListener('click', event => {
    if (lineOptions.open && !lineTools.contains(event.target)) lineOptions.open = false;
  });
  lineOptions.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      lineOptions.open = false;
      lineOptions.querySelector('summary').focus();
    }
  });
}
setupLineChat();

const loginForm = byId('login-form');
const registerForm = byId('register-form');
const codeInput = byId('signup-code');
const checkCourses = byId('check-courses');
const preview = byId('course-preview');
let previewRequest = 0;
function clearPreview() {
  previewRequest++;
  preview.replaceChildren();
  checkCourses.disabled = !codeInput.value.trim();
}
codeInput.addEventListener('input', clearPreview);
registerForm.addEventListener('reset', () => {
  clearPreview();
  checkCourses.disabled = true;
});
checkCourses.onclick = async () => {
  const code = codeInput.value.trim();
  if (!code) return;
  const request = ++previewRequest;
  checkCourses.disabled = true;
  preview.textContent = 'กำลังตรวจสอบสิทธิ์…';
  try {
    const {data, error} = await db.rpc('signup_course_preview', {p_code: code});
    if (request !== previewRequest) return;
    if (error || !Array.isArray(data)) throw new Error();
    preview.replaceChildren();
    if (!data.length) {
      preview.textContent = 'ไม่พบสิทธิ์สำหรับรหัสนี้ กรุณาตรวจสอบรหัสนักเรียนหรือติดต่อผู้ดูแล';
      return;
    }
    renderFlags(preview, data);
  } catch {
    if (request === previewRequest) preview.textContent = 'ตรวจสอบสิทธิ์ไม่ได้ในขณะนี้ ลองอีกครั้งภายหลังหรือสมัครบัญชีต่อได้';
  } finally {
    if (request === previewRequest) checkCourses.disabled = false;
  }
};
const upcoming = byId('upcoming-appointments');
const history = byId('appointment-history');
const dateFormat = dateFormatter({
  timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23',
});
let db;
let avatar;
let calendar;
let operations;
let exams;
let home;
let currentUser = null;
let signedInUser = null;
let activeSection = 'booking';

function notify(message) {
  byId('notice').textContent = message;
}

function addText(parent, tag, value) {
  const element = document.createElement(tag);
  element.textContent = value;
  parent.append(element);
  return element;
}

let stopCancellationNotices = () => {};
function watchCancellationNotices(user) {
  const area = byId('class-cancellations');
  let version = 0;
  async function refresh() {
    const serial = ++version;
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const {data,error} = await db.from('class_cancellation_notices')
      .select('lesson_title,starts_at,ends_at,reason').eq('student_id',user.id)
      .or('ends_at.gte.' + new Date().toISOString() + ',created_at.gte.' + since).order('starts_at');
    if (error || currentUser !== user || serial !== version) return;
    area.replaceChildren();
    area.hidden = !data.length;
    for (const row of data) {
      const box = addText(area,'article','');
      addText(box,'strong',(document.documentElement.lang === 'en' ? 'Class cancelled · ' : 'ประกาศยกเลิกนัด · ') + row.lesson_title);
      addText(box,'p',dateFormat().formatRange(new Date(row.starts_at),new Date(row.ends_at)) + ' · ' + row.reason);
    }
  }
  const channel = db.channel('class-cancellations-' + user.id)
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'class_cancellation_notices',filter:'student_id=eq.' + user.id},() => {
      refresh();
      if (activeSection === 'appointments') loadAppointments();
      else home.refresh();
      if (activeSection === 'booking') calendar.refresh();
    }).subscribe(state => { if (state === 'SUBSCRIBED') refresh(); });
  refresh();
  window.addEventListener('focus',refresh);
  stopCancellationNotices = () => {
    db.removeChannel(channel);
    window.removeEventListener('focus',refresh);
    area.replaceChildren();
    area.hidden = true;
  };
}

let appointmentLoad = 0;

// A list refresh always yields fresh row objects. Share only reads of the
// same row between the banner and its appointment card during that refresh.
const bookingDetails = new WeakMap();
function dashboardInfo(row) {
  if (!bookingDetails.has(row)) bookingDetails.set(row, readMathDashboard(db, row).catch(() => null));
  return bookingDetails.get(row);
}

function showMathRule() {
  const rule = byId('math-appointment-rule');
  rule.hidden = false;
  const en = document.documentElement.lang === 'en';
  rule.innerHTML = '<svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  const copy = addText(rule, 'span', en ? 'Submit all exam sets ' : 'ต้องส่งข้อสอบให้ครบทุกชุด ');
  addText(copy, 'strong', en ? 'before 16:00 on the day of class (Thailand time)' : 'ก่อน 16:00 น. ของวันเรียน');
  copy.append(en ? ' to attend Checkpoint.' : ' จึงจะมีสิทธิ์เข้าติว Checkpoint');
}

function addAppointmentResponse(item, row) {
  const query = new URLSearchParams(location.search);
  const selected = query.get('slot') === row.slot_id ? query.get('response') : null;
  const confirmed = !!row.confirmed_at;
  const message = addText(item, 'p', t(confirmed ? 'ยืนยันนัดแล้ว' : 'กรุณาตอบรับนัดวันนี้ก่อนเริ่มเรียน'));
  message.setAttribute('role', 'status');
  if (confirmed) message.className = 'attendance-confirmed';
  const actions = addText(item, 'div', '');
  actions.className = 'actions appointment-actions';
  const yes = addText(actions, 'button', t('ยืนยันนัดวันนี้'));
  const no = addText(actions, 'button', t('ยกเลิกนัดวันนี้'));
  yes.type = no.type = 'button';
  yes.hidden = confirmed;
  no.className = 'secondary';
  if (selected === 'cancel' || (selected === 'confirm' && !confirmed)) {
    const choice = selected === 'cancel' ? no : yes;
    choice.classList.add('response-selected');
    item.scrollIntoView({ block: 'nearest' });
  }
  async function respond(accept) {
    if (yes.disabled || no.disabled) return;
    if (!accept && !window.confirm(t('ยกเลิกนัดวันนี้และคืนที่นั่งใช่ไหม') + ' · ' + row.title)) return;
    const owner = currentUser;
    yes.disabled = no.disabled = true;
    const { data, error } = await db.rpc('respond_today', {
      p_slot: row.slot_id, p_booked_at: row.booked_at, p_confirm: accept,
    });
    if (owner !== currentUser) return;
    if (error) {
      message.textContent = t('บันทึกไม่สำเร็จ กรุณาลองใหม่');
      yes.disabled = no.disabled = false;
      return;
    }
    if (data === 'cancelled') calendar.refresh();
    if (activeSection !== 'appointments') return home.refresh();
    await loadAppointments();
    if (owner !== currentUser || activeSection !== 'appointments') return;
    if (!byId('appointment-status').textContent) {
      byId('appointment-status').textContent = t(data === 'confirmed' ? 'ยืนยันนัดแล้ว'
        : data === 'cancelled' ? 'ยกเลิกนัดและคืนที่นั่งแล้ว' : 'สถานะนัดเปลี่ยนไปหรือเลยเวลาแล้ว กรุณาตรวจสอบอีกครั้ง');
    }
  }
  yes.addEventListener('click', () => respond(true));
  no.addEventListener('click', () => respond(false));
}

async function fetchAppointments() {
  const listing = await db.rpc('my_math_appointments');
  if (listing.error?.code !== 'PGRST202') return listing;
  const result = await db.rpc('my_appointments_with_response');
  return result.error?.code === 'PGRST202' ? db.rpc('my_appointments') : result;
}

async function loadAppointments() {
  const user = currentUser;
  const request = ++appointmentLoad;
  const state = byId('appointment-status');
  upcoming.replaceChildren();
  byId('math-appointment-rule').hidden = true;
  history.replaceChildren();
  state.textContent = t('กำลังโหลดนัดหมาย…');
  const pending = fetchAppointments();
  home.refresh(pending);
  const { data, error } = await pending;
  if (currentUser !== user || request !== appointmentLoad || activeSection !== 'appointments') return;
  state.textContent = error ? t('โหลดนัดหมายไม่สำเร็จ กรุณาเปิดแท็บนี้อีกครั้ง') : '';
  if (error) return;

  const examUrl = new URL(location.href);
  const linkedExam = examUrl.searchParams.get('exam');
  const now = Date.now();
  const isUpcoming = (row) => !row.cancelled && Date.parse(row.ends_at || row.starts_at) > now;
  if (linkedExam && !data.some(row => isUpcoming(row) && row.slot_id === linkedExam)) {
    state.textContent = document.documentElement.lang === 'en'
      ? 'No upcoming booking found for this exam. Check the account you used to book.'
      : 'ไม่พบนัดหมายที่กำลังจะมาถึงสำหรับข้อสอบนี้ กรุณาตรวจบัญชีที่ใช้จอง';
  }
  if (data.some(row => isUpcoming(row) && row.slot_id && row.required !== 0 && (row.submitted == null || row.submitted < row.required))) showMathRule();
  const sorted = [...data].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  for (const [target, rows, empty] of [
    [upcoming, sorted.filter(isUpcoming), t('ยังไม่มีนัดหมายที่กำลังจะมาถึง')],
    [history, sorted.filter((row) => !isUpcoming(row)).reverse(), t('ยังไม่มีประวัติการจองนัดหมาย')],
  ]) {
    if (!rows.length) addText(target, 'li', empty);
    for (const row of rows) {
      const item = addText(target, 'li', '');
      const card = target === upcoming && !!row.slot_id;
      const header = card ? addText(item, 'div', '') : item;
      const title = addText(header, 'strong', row.title);
      const start = new Date(row.starts_at);
      const date = row.ends_at
        ? dateFormat().formatRange(start, new Date(row.ends_at))
        : dateFormat().format(start);
      const mode = { onsite: 'Onsite', online: 'Online' }[row.attendance_mode];
      if (card) {
        item.className = 'app-item';
        header.className = 'app-head';
        title.className = 'app-lesson';
        if (mode) addText(header, 'span', mode).className = 'app-mode ' + row.attendance_mode;
        const when = addText(item, 'div', '');
        when.className = 'app-when';
        const format = opts => new Intl.DateTimeFormat(document.documentElement.lang === 'en' ? 'en-GB' : 'th-TH',
          { timeZone: 'Asia/Bangkok', calendar: 'gregory', ...opts });
        const hours = format({ hour: '2-digit', minute: '2-digit', hourCycle:'h23' });
        addText(when, 'span', format({ weekday: 'short', day: 'numeric', month: 'short', year:'numeric' }).format(start));
        addText(when, 'span', hours.format(start) + (row.ends_at ? '–' + hours.format(new Date(row.ends_at)) : ''));
        if (!mode && row.location) addText(when, 'span', row.location);
      } else {
        addText(item, 'p', date);
        if (mode || row.location) addText(item, 'p', mode || row.location);
      }
      if (card) {
        const panel = addText(item, 'div', '');
        panel.className = 'app-exam';
        panel.hidden = true;
        const open = addText(item, 'button', t('กำลังโหลด…'));
        open.type = 'button';
        open.disabled = true;
        const launch = (receipt = false) => exams.open({ ...row, id: row.slot_id, lesson_title: row.title, receipt });
        dashboardInfo(row).then(info => {
          if (!item.isConnected || request !== appointmentLoad || user !== currentUser) return;
          describeMathExam(panel, info);
          setExamAction(open, info, launch);
          if (open.dataset.stage === 'done') {
            const review = addText(header, 'button', document.documentElement.lang === 'en'
              ? 'Review and class details ›' : 'ดูเฉลยและข้อมูลเข้าเรียน ›');
            review.type = 'button';
            review.className = 'app-review';
            review.onclick = () => launch();
            if (info.onsite) mathRoom(db, addText(item, 'div', ''), row.slot_id, info.onsite);
          }
        });
        if (row.attendance_mode === 'online' && !row.cancelled) {
          const room = addText(item, 'div', '');
          room.className = 'actions appointment-actions';
          mathRoom(db, room, row.slot_id);
        }
        if (linkedExam === row.slot_id) {
          examUrl.searchParams.delete('exam');
          window.history.replaceState(window.history.state, '', examUrl);
          launch();
        }
      }
      if (!card && row.required == null && row.can_respond && showDeadline(row.starts_at, row.booked_at, now)) {
        addText(item, 'strong', examDeadline());
      }
      if (row.can_respond) addAppointmentResponse(item, row);
      if (row.cancelled) addText(item, 'p', t('ยกเลิกแล้ว'));
      else if (target === upcoming && start.getTime() <= now) addText(item, 'p', t('กำลังเรียน'));
    }
  }
}

let bank, practiceHistory, rwBookings;
document.addEventListener('student-subject', () => {
  rwBookings?.show(document.body.classList.contains('student-verbal'));
  if (currentUser?.role === 'student') bank?.show(document.body.classList.contains('student-verbal') && currentUser.course_flags?.includes('verbal_checkpoint'));
});
async function selectSection(section, practiceSlot) {
  const user = currentUser;
  if (!user?.[section]) return;
  const examSection = section === 'exams' || section === 'seven';
  if (examSection && !exams.selectCollection(section)) return;
  activeSection = section;
  if (user.role === 'admin') bank?.show(section === 'bank');

  byId('seven-monitor').hidden = section !== 'monitor';
  byId('show-monitor').setAttribute('aria-pressed', String(section === 'monitor'));
  exams.monitor(section === 'monitor');
  byId('student-seven').hidden = section !== 'studentSeven';
  byId('show-student-seven').setAttribute('aria-pressed', String(section === 'studentSeven'));
  byId('exam-practice').hidden = section !== 'practice';
  byId('show-practice').setAttribute('aria-pressed', String(section === 'practice'));
  byId('operations').hidden = section !== 'operations';
  byId('show-operations').setAttribute('aria-pressed', String(section === 'operations'));
  if (section !== 'operations') operations.clear();
  const booking = section === 'booking';
  const bookingGroup = booking || section === 'appointments' || section === 'practice';
  byId('booking-subnav').hidden = user.role !== 'student' || !bookingGroup;
  byId('show-calendar').setAttribute('aria-pressed', String(booking));
  const papers = section === 'papers';
  byId('calendar').hidden = !booking;
  byId('student-appointments').hidden = section !== 'appointments';
  byId('show-appointments').setAttribute('aria-pressed', String(section === 'appointments'));
  byId('past-papers').hidden = !papers;
  byId('exam-sets').hidden = !examSection;
  byId('exam-reports').hidden = section !== 'reports' || user.bank;
  practiceHistory?.show(section === 'reports');
  byId('show-bookings').setAttribute('aria-pressed', String(bookingGroup));
  byId('show-papers').setAttribute('aria-pressed', String(papers));
  byId('show-seven').setAttribute('aria-pressed', String(section === 'seven'));
  byId('show-exams').setAttribute('aria-pressed', String(section === 'exams' || section === 'bank'));
  byId('show-reports').setAttribute('aria-pressed', String(section === 'reports'));
  home.select(section);
  if (section === 'appointments') return loadAppointments();
  if (section === 'studentSeven') return exams.showSeven();
  if (section === 'practice') return practiceSlot ? exams.startPractice(practiceSlot) : exams.showPractice();
  if (section === 'operations') return operations.load();
  if (section === 'reports' && !user.bank) return exams.showReports();
  if (examSection) return exams.showSets();
  if (!papers) return;
  const target = byId('paper-links');
  const state = byId('paper-status');
  target.replaceChildren();
  state.textContent = t('กำลังโหลดข้อสอบเก่า…');
  const { data, error } = await db.rpc('checkpoint_past_papers');
  if (currentUser !== user || activeSection !== 'papers') return;
  state.textContent = error ? t('โหลดข้อสอบเก่าไม่สำเร็จ กรุณาลองใหม่') : data.length ? '' : t('ยังไม่มีข้อสอบเผยแพร่');
  if (error) return;
  return renderPaperPlan(target, data, user);
}

async function renderPaperPlan(target, data, user) {
  const student = user.role === 'student';
  const en = document.documentElement.lang === 'en';
  const text = (th, english) => en ? english : th;
  const valid = row => /^https?:\/\//i.test(row.url || '');
  const papers = data.filter(valid);
  const plan = student && papers.length > 0;
  const keys = new Map();
  if (plan && window.crypto?.subtle) {
    await Promise.all(papers.map(async row => {
      const bytes = new TextEncoder().encode(user.id + ':' + row.url);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      keys.set(row.url, 'checkpoint:paper:' + btoa(String.fromCharCode(...new Uint8Array(digest))));
    }));
    if (currentUser !== user || activeSection !== 'papers') return;
  }
  const entries = new Map();
  let hint;
  function link(parent, title) {
    const a = addText(parent, 'a', title);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  function storageWarning() {
    hint.textContent = text('เบราว์เซอร์บันทึกไม่ได้ สถานะจะหายเมื่อออกจากหน้านี้', 'Storage unavailable. Checks last only while this view is open.');
  }
  if (plan) {
    hint = addText(target, 'small', text('ติ๊กชุดที่ทำเสร็จแล้ว ระบบจะจำไว้ในเบราว์เซอร์นี้', 'Check off completed sets. Progress is saved in this browser.'));
  }
  const years = new Map();
  let sectionList = target;
  let guidance;
  let group = '';
  for (const row of data) {
    const heading = String(row.heading || '').trim();
    if (heading && heading !== group) {
      group = heading;
      if ((plan || !student) && /^\d{4}$/.test(group)) {
        if (!years.has(group)) {
          const year = addText(target, 'details', '');
          year.className = 'paper-year';
          addText(year, 'summary', group);
          years.set(group, year);
        }
        sectionList = years.get(group);
      } else {
        sectionList = addText(target, 'section', '');
        addText(sectionList, 'h3', group);
      }
    }
    if (valid(row)) {
      if (!plan) {
        link(sectionList, (row.title || row.heading || 'ข้อสอบ').replace(/^\s*▶\uFE0F?\s*/, '')).href = row.url;
      } else {
        const title = (row.title || row.heading || text('ข้อสอบ', 'Paper')).replace(/^\s*▶\uFE0F?\s*/, '');
        const line = addText(sectionList, 'div', '');
        line.className = 'paper-set';
        const label = addText(line, 'label', '');
        const check = addText(label, 'input', '');
        check.type = 'checkbox';
        check.setAttribute('aria-label', text('ทำแล้ว ', 'Completed ') + title);
        addText(label, 'span', title);
        const open = link(line, text('เปิด', 'Open'));
        open.href = row.url;
        open.setAttribute('aria-label', text('เปิด ', 'Open ') + title);
        const url = open.href;
        const key = keys.get(row.url);
        if (!entries.has(url)) {
          entries.set(url, { done: false, checks: [] });
          try {
            if (key) entries.get(url).done = localStorage.getItem(key) === '1';
            else storageWarning();
          }
          catch { storageWarning(); }
        }
        const entry = entries.get(url);
        entry.checks.push(check);
        check.checked = entry.done;
        check.addEventListener('change', () => {
          entry.done = check.checked;
          for (const box of entry.checks) box.checked = entry.done;
          try {
            if (!key) storageWarning();
            else if (entry.done) localStorage.setItem(key, '1');
            else localStorage.removeItem(key);
          } catch { storageWarning(); }
        });
      }
    }
    if (row.note) {
      const intro = (plan || !student) && !valid(row) && !entries.size && !years.size;
      if (intro && !guidance) {
        guidance = addText(target, 'details', '');
        addText(guidance, 'summary', text('แนะนำวิธีฝึกก่อนเริ่มทำ', 'Practice tips'));
      }
      addText(intro ? guidance : sectionList, 'p', row.note).className = 'paper-note';
    }
  }
  if (years.size) years.get([...years.keys()].sort().pop()).open = true;
}


function courseAccessHint(section) {
  const en = document.documentElement.lang === 'en';
  if (section === 'booking') {
    return en ? 'Requires active Math tutoring access.' : 'สำหรับผู้มีสิทธิ์จองติว Checkpoint Math ที่ยังไม่หมดอายุ';
  }
  return en ? 'Only for students who purchased SAT Math 7Days11Tests Pro Max.' : 'สำหรับนักเรียนที่ซื้อคอร์ส SAT Math 7Days11Tests Pro Max เท่านั้น';
}

function openCourseTab(section) {
  if (currentUser?.role !== 'student' || currentUser[section]) return selectSection(section);
}
byId('show-bookings').addEventListener('click', () => openCourseTab('booking'));
byId('show-courses').addEventListener('click', () => {
  if (currentUser?.role !== 'student') return;
  byId('home-account').open = false;
  byId('course-panel').showModal();
});
byId('show-calendar').addEventListener('click', () => selectSection('booking'));
byId('show-appointments').addEventListener('click', () => selectSection('appointments'));
byId('show-practice').addEventListener('click', () => selectSection('practice'));
byId('show-papers').addEventListener('click', () => selectSection('papers'));
byId('show-student-seven').addEventListener('click', () => openCourseTab('studentSeven'));
byId('show-monitor').addEventListener('click', () => selectSection('monitor'));
byId('show-seven').addEventListener('click', () => selectSection('seven'));
byId('show-exams').addEventListener('click', () => selectSection(currentUser?.bank ? 'bank' : 'exams'));
byId('show-operations').addEventListener('click', () => selectSection('operations'));
byId('show-reports').addEventListener('click', () => selectSection('reports'));

function updateSevenAccess(access) {
  const allowed = currentUser?.role === 'student' && access?.seven_days === true;
  const tab = byId('show-student-seven');
  tab.disabled = !allowed;
  tab.title = allowed ? '' : courseAccessHint('studentSeven');
  if (currentUser?.role === 'student') {
    if (currentUser.studentSeven && !allowed) exams.revokeSeven();
    currentUser.studentSeven = allowed;
    if (!allowed && activeSection === 'studentSeven' && !tab.hidden) {
      selectSection(currentUser.booking ? 'booking' : 'papers');
    }
  }
}

function renderFlags(preview, data, en = false) {
  const groups = [
    ['SAT Math', [['math_papers','Past Paper'], ['math_checkpoint',en ? 'Tutoring' : 'จองติว'], ['seven','7Days11Tests Pro Max']]],
    ['SAT R&W', [
      ['verbal_papers','Past Paper'], ['verbal_papers','Extra Materials'],
      ['verbal_checkpoint',en ? 'Topic practice' : 'ฝึกรายบท'],
      ['verbal_checkpoint',en ? 'Tutoring' : 'จองติว Checkpoint SAT R&W'],
      ['marathon','Marathon'],
    ]],
  ];
  for (const [subject, items] of groups) {
    const row = addText(preview, 'div', '');
    addText(row, 'strong', subject);
    for (const [key, label] of items) {
      const active = data.includes(key);
      const item = addText(row, 'span', (active ? '✓ ' : '– ') + label);
      item.classList.toggle('included', active);
      item.setAttribute('aria-label', label + (en ? (active ? ' included' : ' unavailable') : active ? ' มีสิทธิ์' : ' ไม่พบสิทธิ์'));
    }
  }
}

function showStudentAccess(access) {
  updateSevenAccess(access);
  const expiry = byId('access-expiry');
  const courses = byId('profile-courses');
  courses.replaceChildren();
  const flags = addText(courses,'div','');
  flags.className = 'course-flags';
  renderFlags(flags, access.course_flags || [], preference === 'en');
  const list = document.createElement('ul');
  for (const item of access.course_items || []) {
    const line = addText(list,'li',displayTitle(item.name));
    const active = item.end && item.end >= access.today;
    const date = item.end ? item.end.split('-').reverse().join('/') : '';
    const status = !date ? (preference === 'en' ? 'No end date' : 'ไม่พบวันหมดอายุ')
      : t(active ? 'ใช้ได้ถึง ' : 'หมดอายุแล้วเมื่อ ') + date;
    addText(line,'small',status).classList.toggle('expired',!active);
  }
  courses.append(list);
  expiry.replaceChildren();
  const permissions = [
    [t('จองนัดและแบบฝึกหัดเสริม'), access.booking, access.booking_end],
    [t('ข้อสอบเก่า'), access.papers, access.website_end],
  ];
  for (const [label, active, end] of permissions) {
    if (expiry.hasChildNodes()) expiry.append(document.createElement('br'));
    const status = end
      ? (active ? t('ใช้ได้ถึง ') : t('หมดอายุแล้วเมื่อ ')) + end.split('-').reverse().join('/')
      : t('ไม่มีสิทธิ์');
    addText(expiry, 'span', label + ' · ' + status);
  }
  expiry.hidden = false;
  exams.setPracticeCount(access.booking ? access.pending_practice : 0);
}

const languagePicker = byId('student-language');
let preference = 'th';
try { preference = localStorage.getItem('checkpoint-language') || 'th'; } catch {}
const labels = [...document.querySelectorAll('[data-student-label]')].map(element => {
  const node = element.firstChild;
  return { node, original: node.nodeValue };
});
const accessibleLabels = [...document.querySelectorAll('[data-en-label]')].map(element => ({
  element, original: element.getAttribute('aria-label'),
}));
function applyLanguage(student) {
  const lang = student && preference === 'en' ? 'en' : 'th';
  setLanguage(lang);
  privacy.language(student ? lang : preference);
  byId('privacy-profile').hidden = !student;
  languagePicker.parentElement.hidden = !student;
  languagePicker.value = lang;
  for (const { node, original } of labels) node.nodeValue = t(original.trim()) + (original.endsWith(' ') ? ' ' : '');
  for (const { element, original } of accessibleLabels)
    element.setAttribute('aria-label', lang === 'en' ? element.dataset.enLabel : original);
}
languagePicker.addEventListener('change', () => {
  if (currentUser?.role !== 'student') return;
  preference = languagePicker.value;
  try { localStorage.setItem('checkpoint-language', preference); } catch {}
  applyLanguage(true);
  home.localize();
  rwBookings?.localize();
  bank?.localize();
  avatar.refreshLanguage();
  byId('booking-label').textContent = t('นัดจอง');
  byId('show-bookings').title = currentUser.booking ? '' : courseAccessHint('booking');
  showStudentAccess(currentUser);
  if (currentUser.booking) calendar.refresh();
  selectSection(activeSection);
});

let viewVersion = 0;

let syncRetry;
async function showSession(authUser, retries = 6) {
  closeClassroom();
  clearTimeout(syncRetry);
  if (!byId('registered').hidden) showAccessMode(false);
  const version = ++viewVersion;
  rwBookings?.show(false);
  rwBookings = null;
  practiceHistory?.destroy();
  practiceHistory = null;
  bank?.destroy();
  bank = null;
  resetStaff();
  byId('admin-subjects').hidden = true;
  delete document.body.dataset.adminSubject;
  resetAdmin();
  lineOptions.open = false;
  lineTools.hidden = true;
  home.reset();
  privacy.reset();
  stopCancellationNotices();
  stopCancellationNotices = () => {};
  avatar.setUser(null);
  signedInUser = authUser || null;
  const userId = authUser?.id;
  applyLanguage(false);
  currentUser = null;
  calendar.showFor(null);
  exams.setUser(null);
  operations.clear();
  upcoming.replaceChildren();
  history.replaceChildren();
  byId('paper-links').replaceChildren();
  byId('student-appointments').hidden = true;
  byId('dashboard').hidden = true;
  byId('access-expiry').hidden = true;
  byId('profile-courses').replaceChildren();
  byId('course-panel').close();
  byId('show-courses').hidden = true;
  byId('show-student-seven').hidden = true;
  byId('show-student-seven').disabled = true;
  byId('student-seven').hidden = true;
  byId('claim').hidden = true;
  byId('login').hidden = Boolean(userId);
  if (userId && pendingConfirmation) showAccessMode(false);
  byId('logout').hidden = !userId;
  if (!userId) return;
  let { data, error } = await db.from('profiles')
    .select('id,display_name,role').eq('id', userId).maybeSingle();
  if (version !== viewVersion) return;
  if (error) {
    notify('ตรวจบัญชีไม่สำเร็จ กรุณาโหลดหน้าใหม่ / Unable to check account. Please reload.');
    return;
  }
  if (data?.role === 'suspended' || (!data && authUser.user_metadata?.staff_signup === true)) {
    notify(data ? 'บัญชีผู้ดูแลถูกระงับ กรุณาติดต่อ Super Admin' : 'ยืนยันอีเมลแล้ว กรุณาแจ้ง Super Admin เพิ่มสิทธิ์ จากนั้นเข้าสู่ระบบอีกครั้ง');
    return;
  }
  if (data?.role !== 'admin') {
    const ok = await privacy.require(db, userId);
    if (!ok || version !== viewVersion) return;
  }
  if (!error && !data && authUser.user_metadata?.student_code) {
    const claim = await db.rpc('claim_student_access', { p_student_code: authUser.user_metadata.student_code });
    if (claim.data === true) {
      ({ data, error } = await db.from('profiles')
        .select('id,display_name,role').eq('id', userId).maybeSingle());
    }
    if (version !== viewVersion) return;
  }
  let rights = { booking: true, papers: true };
  if (error || data?.role !== 'admin') {
    const access = await db.rpc('checkpoint_permissions');
    if (version !== viewVersion) return;
    if (error || access.error || !data || access.data?.site_access !== true) {
      if (!error && !access.error && authUser.user_metadata?.student_code) {
        if (!data && retries > 0) {
          notify('กำลังตรวจสอบสิทธิ์จากรหัสนักเรียนที่ลงทะเบียนไว้ ระบบจะตรวจซ้ำให้อัตโนมัติ');
          syncRetry = setTimeout(() => {
            if (version === viewVersion) void showSession(authUser, retries - 1);
          }, 10000);
        } else {
          notify('ยังไม่พบสิทธิ์ที่ใช้งานได้ กรุณาโหลดหน้าใหม่อีกครั้งหรือติดต่อผู้ดูแลเพื่อตรวจสอบสิทธิ์');
        }
        return;
      }
      byId('claim').hidden = Boolean(error || access.error || data?.role === 'admin');
      notify(error || access.error
        ? 'ตรวจสิทธิ์ไม่สำเร็จ กรุณาลองใหม่'
        : 'บัญชีนี้ยังไม่มีสิทธิ์ใช้งาน ตรวจรหัสนักเรียน อีเมล และวันหมดอายุ');
      return;
    }
    rights = access.data;
  }
  if (!data) {
    return;
  }
  const admin = data.role === 'admin';
  let scopes = null, subject = null;
  if (admin) {
    const result = await db.rpc('cp_my_subjects');
    if (version !== viewVersion) return;
    scopes = result.data;
    if (result.error || !(scopes?.math || scopes?.verbal)) {
      notify('ตรวจสอบสิทธิ์วิชาไม่สำเร็จ กรุณาโหลดใหม่หรือติดต่อ Super Admin');
      return;
    }
    const key = 'admin-subject-' + userId;
    subject = scopes.verbal && (!scopes.math || sessionStorage.getItem(key) === 'verbal') ? 'verbal' : 'math';
    document.body.dataset.adminSubject = subject;
    const switcher = byId('admin-subjects');
    switcher.hidden = false;
    for (const btn of switcher.querySelectorAll('button')) {
      const value = btn.dataset.course;
      btn.hidden = !scopes[value];
      btn.setAttribute('aria-pressed',String(subject === value));
      btn.onclick = () => {
        if (value === subject || !scopes[value]) return;
        sessionStorage.setItem(key,value);
        location.reload();
      };
    }
    const series = subject === 'verbal' ? 'Marathon' : '7Days11Tests Pro Max';
    byId('seven-tabs-title').textContent = series;
    for (const el of document.querySelectorAll('[data-series-close]')) {
      el.textContent = subject === 'verbal' ? '22:00' : '20:00';
    }
    for (const btn of [byId('show-seven'),byId('show-monitor')]) {
      btn.querySelector('.tab-brand').textContent = ' ' + series;
      btn.setAttribute('aria-label',btn.textContent.trim());
    }
    document.querySelector('#seven-monitor h2').textContent = 'ติดตามการสอบ ' + series;
    byId('seven-title-hint').textContent = 'ระบบจะเติม “' + series + ' · ” หน้าชื่อชุดให้อัตโนมัติ';
    document.querySelector('[name=lesson_title]').placeholder = subject === 'verbal' ? 'เช่น Reading หรือ Writing' : 'เช่น Algebra หรือ Problem Solving';
  }
  const nickname = authUser.user_metadata?.display_name;
  const displayName = !admin && typeof nickname === 'string' && nickname.trim()
    ? nickname.trim().slice(0, 100) : data.display_name;
  currentUser = { ...data, subject, scopes, display_name: displayName, ...rights, studentSeven: data.role === 'student' && rights.seven_days === true, exams: admin, seven: admin, monitor: admin, reports: admin, operations: admin && subject !== 'verbal', practice: data.role === 'student' && rights.booking, appointments: data.role === 'student' && rights.booking };
  currentUser.bank = admin && subject === 'verbal';
  byId('show-exams').setAttribute('aria-controls',currentUser.bank ? 'verbal-practice' : 'exam-sets');
  byId('show-reports').setAttribute('aria-controls',currentUser.bank ? 'verbal-history' : 'exam-reports');
  if (currentUser.bank) practiceHistory = createPracticeBank(db,admin,true);
  if (!admin || currentUser.bank) bank = createPracticeBank(db,admin);
  applyLanguage(!admin);
  if (!admin) watchCancellationNotices(currentUser);
  exams.setUser(currentUser);
  byId('title').textContent = 'Checkpoint';
  byId('identity').classList.toggle('student-name', !admin);
  byId('identity').textContent = admin && displayName === 'Check Point Admin' ? 'Checkpoint Admin' : displayName;
  if (!admin) avatar.setUser(currentUser, authUser.user_metadata?.checkpoint_avatar);
  byId('dashboard').hidden = false;
  const bookingTab = byId('show-bookings');
  byId('booking-label').textContent = admin ? t('จองนัด') : t('นัดจอง');
  bookingTab.disabled = !rights.booking;
  bookingTab.title = rights.booking ? '' : admin ? t('ไม่มีสิทธิ์') : courseAccessHint('booking');
  byId('show-calendar').disabled = !rights.booking;
  byId('show-courses').hidden = admin;
  byId('show-student-seven').hidden = data.role !== 'student';
  if (!admin) {
    if (currentUser.role === 'student' && currentUser.course_flags?.includes('verbal_checkpoint')) rwBookings = createRWBookings(db, home.rwBooking);
    home.mount(currentUser);
    showStudentAccess(rights);
  }
  byId('show-appointments').hidden = !currentUser.appointments;
  byId('show-exams').hidden = !admin;
  const papersTab = byId('show-papers');
  papersTab.disabled = !rights.papers;
  if (admin) {
    mountAdmin(byId('identity').textContent);
    lineTools.hidden = false;
    if (scopes.owner) mountStaff(db);
  }
  if (admin) bookingTab.closest('.checkpoint-tabs').prepend(papersTab);
  else bookingTab.after(papersTab);
  byId('show-seven').hidden = !admin;
  byId('show-monitor').hidden = !admin;
  byId('show-practice').hidden = !currentUser.practice;
  byId('show-operations').hidden = !currentUser.operations;
  byId('show-reports').hidden = !admin;
  notify('');
  const appointmentLink = location.hash === '#appointments' && currentUser.appointments;
  selectSection(appointmentLink ? 'appointments' : rights.booking ? 'booking' : rights.papers ? 'papers' : 'studentSeven');
  if (!admin) avatar.greet();
  if (rights.booking) calendar.showFor(currentUser);
  if (!admin && currentUser.appointments) openClassroom(db);
}

const passwordFields = document.querySelectorAll('#login .password-field');
for (const field of passwordFields) {
  const input = field.querySelector('input');
  let button = field.querySelector('button');
  if (!button) {
    button = byId('eye').cloneNode(true);
    button.removeAttribute('id');
    button.setAttribute('aria-controls', input.id);
    button.setAttribute('aria-label', input.name === 'confirm_password' ? 'แสดงรหัสผ่านที่กรอกยืนยัน' : 'แสดงรหัสผ่านใหม่');
    field.append(button);
  }
  input.addEventListener('input', () => {
    if (!input.value && input.type === 'text') setPasswordVisible(field, false);
  });
  button.addEventListener('click', () => setPasswordVisible(field, input.type === 'password'));
}
const remember = byId('remember');
remember.parentElement.hidden = !(window.PasswordCredential && navigator.credentials?.store);
function setPasswordVisible(field, show) {
  field.querySelector('input').type = show ? 'text' : 'password';
  field.querySelector('button').setAttribute('aria-pressed', String(show));
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const control = loginForm.querySelector('button[type=submit]');
  control.disabled = true;
  notify('');
  try {
    const { data, error } = await db.auth.signInWithPassword({
      email: loginForm.elements.email.value.trim(),
      password: loginForm.elements.password.value,
    });
    if (error) throw error;
    if (remember.checked) {
      try {
        const credential = new PasswordCredential({ id: loginForm.elements.email.value.trim(), password: loginForm.elements.password.value });
        navigator.credentials.store(credential).catch(() => {});
      } catch { /* Saving may be disabled by browser settings. */ }
    }
    passwordFields.forEach(field => setPasswordVisible(field, false));
    loginForm.reset();
    await showSession(data.user);
  } catch {
    notify('เข้าสู่ระบบไม่สำเร็จ ตรวจอีเมลและรหัสผ่านแล้วลองอีกครั้ง');
  } finally {
    control.disabled = false;
  }
});

const resendButton = byId('resend-email');
const resendStatus = byId('resend-status');
const emailRedirectTo = new URL('.', window.location.href).href;
let pendingConfirmation = null;
let cooldownTimer;

function startResendCooldown() {
  clearInterval(cooldownTimer);
  const until = Date.now() + 60000;
  function tick() {
    const seconds = Math.ceil((until - Date.now()) / 1000);
    resendButton.disabled = seconds > 0;
    resendButton.textContent = seconds > 0 ? `ส่งอีกครั้งได้ใน ${seconds} วินาที` : 'ส่งอีเมลยืนยันอีกครั้ง';
    if (seconds <= 0) clearInterval(cooldownTimer);
  }
  tick();
  cooldownTimer = setInterval(tick, 1000);
}

function showConfirmation(email) {
  pendingConfirmation = { email };
  notify('');
  byId('access-forms').hidden = true;
  byId('confirm-address').textContent = email;
  byId('confirm-email').hidden = false;
  resendStatus.textContent = '';
  startResendCooldown();
  byId('confirm-title').focus({preventScroll:true});
  window.scrollTo(0, 0);
}

resendButton.onclick = async () => {
  const request = pendingConfirmation;
  if (!request || resendButton.disabled) return;
  resendButton.disabled = true;
  resendButton.textContent = 'กำลังส่ง…';
  resendStatus.textContent = '';
  try {
    const { error } = await db.auth.resend({
      type: 'signup', email: request.email, options: { emailRedirectTo },
    });
    if (request !== pendingConfirmation) return;
    if (error) throw error;
    resendStatus.textContent = 'ส่งอีเมลยืนยันอีกครั้งแล้ว กรุณาตรวจสอบอีเมลฉบับล่าสุด';
    startResendCooldown();
  } catch (error) {
    if (request !== pendingConfirmation) return;
    if (error?.status === 429 || error?.code === 'over_email_send_rate_limit') {
      resendStatus.textContent = 'ส่งอีเมลถึงขีดจำกัดแล้ว กรุณารอสักพักแล้วลองใหม่';
      startResendCooldown();
    } else {
      resendStatus.textContent = 'ส่งอีเมลไม่สำเร็จ กรุณาลองอีกครั้ง';
      resendButton.disabled = false;
      resendButton.textContent = 'ส่งอีเมลยืนยันอีกครั้ง';
    }
  }
};
byId('enter-site').onclick = async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const { data, error } = await db.auth.getSession();
    if (error || !data.session) {
      showAccessMode(false);
      loginForm.elements.email.focus();
      return;
    }
    await showSession(data.session.user);
  } catch {
    notify('เข้าสู่ระบบไม่สำเร็จ กรุณาโหลดหน้าใหม่');
  } finally {
    button.disabled = false;
  }
};

byId('confirm-login').onclick = () => {
  loginForm.elements.email.value = pendingConfirmation.email;
  loginForm.elements.password.value = '';
  showAccessMode(false);
  byId('login-password').focus();
};

function showAccessMode(register) {
  byId('registered').hidden = true;
  clearInterval(cooldownTimer);
  pendingConfirmation = null;
  byId('confirm-email').hidden = true;
  byId('confirm-address').textContent = '';
  byId('access-forms').hidden = false;
  passwordFields.forEach(field => setPasswordVisible(field, false));
  loginForm.hidden = register;
  registerForm.hidden = !register;
  byId('show-login').setAttribute('aria-pressed', String(!register));
  byId('show-register').setAttribute('aria-pressed', String(register));
  byId('access-title').textContent = register ? 'สมัครบัญชีนักเรียน' : 'เข้าสู่ระบบ';
  byId('access-help').textContent = register
    ? 'ใช้รหัสนักเรียนและอีเมลที่ลงทะเบียนเรียน'
    : 'ใช้อีเมลและรหัสผ่านของบัญชี SAT Checkpoint';
  notify('');
}

byId('show-login').addEventListener('click', () => showAccessMode(false));
byId('show-register').addEventListener('click', () => showAccessMode(true));

registerForm.addEventListener('input', () => {
  registerForm.elements.display_name.setCustomValidity('');
  registerForm.elements.confirm_password.setCustomValidity('');
});

registerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const registration = event.currentTarget;
  const values = new FormData(registration);
  const displayName = values.get('display_name').trim();
  registration.elements.display_name.setCustomValidity(displayName ? '' : 'กรุณากรอกชื่อหรือชื่อเล่น');
  registration.elements.confirm_password.setCustomValidity(
    values.get('password') === values.get('confirm_password') ? '' : 'รหัสผ่านทั้งสองช่องไม่ตรงกัน'
  );
  if (!registration.reportValidity()) return;
  const control = registration.querySelector('button[type="submit"]');
  if (control.disabled) return;
  control.disabled = true;
  try {
    const { data, error } = await db.auth.signUp({
      email: values.get('email').trim(),
      password: values.get('password'),
      options: {
        data: { student_code: values.get('student_code').trim(), display_name: displayName, ...privacy.signup() },
        emailRedirectTo,
      },
    });
    if (error) throw error;
    registration.reset();
    if (data.session) await showSession(data.user);
    else showConfirmation(values.get('email').trim());
  } catch (error) {
    const messages = {
      over_email_send_rate_limit: 'ส่งอีเมลยืนยันเกินจำนวนที่กำหนด กรุณารอสักพักแล้วลองใหม่',
      email_address_not_authorized: 'ระบบส่งอีเมลยืนยันไปยังอีเมลนี้ไม่ได้ กรุณาติดต่อผู้ดูแลระบบ',
      email_address_invalid: 'กรุณาใช้อีเมลจริงที่เปิดรับลิงก์ยืนยันได้',
      weak_password: 'กรุณาตั้งรหัสผ่านให้รัดกุมขึ้นแล้วลองใหม่',
    };
    notify(messages[error?.code] || 'สมัครบัญชีไม่สำเร็จ กรุณาตรวจอีเมลและรหัสผ่านแล้วลองใหม่');
  } finally {
    control.disabled = false;
  }
});

byId('claim-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const user = signedInUser;
  const code = event.currentTarget.elements.student_code.value.trim();
  const { data, error } = await db.rpc('claim_student_access', { p_student_code: code });
  if (signedInUser !== user) return;
  if (error || data !== true) {
    notify('ยังยืนยันสิทธิ์ไม่ได้ กรุณาตรวจรหัสและอีเมลที่ลงทะเบียนเรียน');
    return;
  }
  notify('');
  await showSession(user);
});

byId('logout').addEventListener('click', logout);
async function logout() {
  const { error } = await db.auth.signOut({ scope: 'local' });
  if (error) {
    notify('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง');
    return;
  }
  notify('');
  await showSession(null);
}
privacy.onLogout = logout;

async function start() {
  if (!projectUrl || !publishableKey) {
    notify('กรุณาตั้งค่า Supabase ใน config.js');
    return;
  }
  try {
    const callback = new URLSearchParams(location.hash.slice(1));
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    db = createClient(projectUrl, publishableKey);
    const rpc = db.rpc.bind(db);
    const sharedCalls = new Set(['slot_exam','slot_exam_timing','calendar_booking_modes','calendar_booking_week','checkpoint_past_papers','seven_exam']);
    db.rpc = (name,...args) => {
      const verbal = document.body.dataset.adminSubject === 'verbal';
      const scoped = name.startsWith('admin_') || sharedCalls.has(name);
      return rpc(verbal && scoped ? 'v_' + name : name,...args);
    };
    avatar = createAvatarPicker(db);
    exams = createExams(db, {
      onRoundChange: () => calendar?.refresh(),
      onStudentFinish: (...args) => {
        avatar.celebrate(...args);
        if (activeSection === 'appointments') void loadAppointments();
      },
      onPracticeCount: count => home?.practiceCount(count),
      onMathHome: () => selectSection('booking'),
    });
    home = createStudentHome({ db, exams, selectSection, fetchAppointments, dashboardInfo, refreshAppointments: loadAppointments, refreshCalendar: () => calendar.refresh() });
    byId('exam-dialog').addEventListener('close', () => {
      if (currentUser?.role !== 'student') return;
      if (activeSection === 'appointments') void loadAppointments();
      else if (activeSection === 'booking') void home.refresh();
    });
    operations = createOperations(db);
    calendar = createCalendar(db, slot => exams.open(slot), () => home.refresh(), () => selectSection('appointments'));
    db.auth.onAuthStateChange((event, session) => {
      if (event === 'USER_UPDATED' && session?.user.id === currentUser?.id) signedInUser = session.user;
      if (event === 'SIGNED_IN' && signedInUser && session?.user.id !== signedInUser.id) {
        setTimeout(() => showSession(session.user), 0);
      }
      if (event === 'SIGNED_OUT' && (signedInUser || !byId('registered').hidden)) {
        setTimeout(() => showSession(null), 0);
      }
    });
    const { data, error } = await db.auth.getSession();
    if (error) throw error;
    const signup = callback.get('type') === 'signup';
    if (signup || callback.has('error')) {
      const token = callback.get('access_token');
      const verified = signup && token && !callback.has('error') && token === data.session?.access_token
        ? await db.auth.getUser() : null;
      const user = verified?.data?.user;
      await showSession(null);
      if (user?.email_confirmed_at && user.id === data.session?.user.id && !verified.error) {
        byId('access-forms').hidden = true;
        byId('registered').hidden = false;
        byId('registered-title').focus();
      } else {
        notify('ตรวจสอบลิงก์ไม่สำเร็จ กรุณาเปิดลิงก์จากอีเมลฉบับล่าสุด หรือลองเข้าสู่ระบบ');
      }
    } else {
      await showSession(data.session?.user);
    }
    setInterval(async () => {
      const profile = currentUser;
      if (profile?.role === 'admin') {
        const result = await db.rpc('cp_my_subjects');
        if (currentUser === profile && !result.error && ['math','verbal','owner'].some(k => result.data?.[k] !== profile.scopes[k])) location.reload();
        return;
      }
      if (profile?.role !== 'student') return;
      const access = await db.rpc('checkpoint_permissions');
      if (currentUser !== profile) return;
      if (access.error || !access.data?.site_access || JSON.stringify(access.data.course_flags) !== JSON.stringify(profile.course_flags) || access.data.papers !== profile.papers || access.data.seven_days !== profile.seven_days || access.data.booking !== profile.booking) {
        await showSession(signedInUser);
      } else {
        Object.assign(profile, access.data, { seven_days: access.data.seven_days === true });
        showStudentAccess(profile);
      }
    }, 60000);
  } catch {
    notify('เชื่อมต่อ Supabase ไม่สำเร็จ กรุณาตรวจการตั้งค่าแล้วลองใหม่');
  }
}

start();

window.addEventListener('hashchange', () => {
  if (location.hash === '#appointments') void selectSection('appointments');
});
