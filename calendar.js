import { mountNotebook } from './math-notebook.js?v=2';
import { mathDeadline } from './math-deadline.js?v=1';
import { examFields, roundError, confirmMathDocuments } from './round-exams.js?v=4';
import { t, dateFormatter } from './student-language.js?v=11';
import { rwCounts, dailySeats, adminPopup, closeAdminPopup, adminSession, updateSessionState, slotState, stateText } from './admin-ui.js?v=9';
// Match the topic at the start of a round title, including numbered sets.
export function lessonArtwork(title) {
  const name = String(title).trim().toLowerCase().replace(/[^a-z]+/g, ' ');
  if (/^algebra\b/.test(name)) return 'algebra';
  if (/^(coordinates?|graphs?)\b/.test(name)) return 'graphs';
  if (/^functions?\b/.test(name)) return 'function';
  if (/^(problem ?solving|word ?problems?)\b/.test(name)) return 'problem';
  if (/^data ?analysis\b/.test(name)) return 'data';
  if (/^(geometry|trigonometry|trig)\b/.test(name)) return 'geometry';
  return 'general';
}

// Match the six standard chapters, including titles from before numbered sets were grouped.
export function mathTopic(title) {
  const base = String(title).trim().replace(/[\s#()_.0-9–—-]+$/, '');
  const key = base.toLowerCase().replace(/[\s&+_./-]+/g, '').replace(/sets?$/, '');
  if (/^(coordinates?(and)?graphs|coordinates?|graphs?)$/.test(key)) return 'Coordinates & Graphs';
  if (/^(geometry(and)?trigonometry|geometry|trig|trigonometry)$/.test(key)) return 'Geometry & Trigonometry';
  if (/^(wordproblems?|problemsolving)$/.test(key)) return 'Problem Solving';
  if (/^functions?$/.test(key)) return 'Function';
  if (key === 'algebra') return 'Algebra';
  if (key === 'dataanalysis') return 'Data Analysis';
  return base || String(title).trim();
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const BANGKOK_OFFSET = 7 * HOUR;
const ADVANCE_LIMIT = 10;
const monthLabel = dateFormatter({ timeZone: 'UTC', month: 'long', year: 'numeric' });
const dayLabel = dateFormatter({ timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const byId = (id) => document.getElementById(id);
const modeLabels = { onsite: 'Onsite', online: 'Online' };

function firstOfMonth(date, offset = 0) {
  const value = new Date(date);
  return Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + offset, 1);
}

function weekdayIndex(date) {
  return (new Date(date).getUTCDay() + 6) % 7;
}

function visibleDay(date) {
  const index = weekdayIndex(date);
  if (index < 5) return date;
  const next = date + (7 - index) * DAY;
  return firstOfMonth(next) === firstOfMonth(date) ? next : date - (index - 4) * DAY;
}

function localInput(instant) {
  return new Date(new Date(instant).getTime() + BANGKOK_OFFSET).toISOString().slice(0, 19);
}

function bangkokDay(instant = Date.now()) {
  return Date.parse(localInput(instant).slice(0, 10));
}

export function bookingWindow(start, instant = Date.now()) {
  const local = localInput(instant);
  if (local.slice(0, 10) !== localInput(start).slice(0, 10)) return 'regular';
  const minute = local.slice(11, 16);
  return minute >= '15:31' ? 'cutoff' : minute >= '12:00' ? 'late' : 'regular';
}

export function showDeadline(start, bookedAt, now = Date.now()) {
  return bookedAt && bookingWindow(start, bookedAt) === 'late'
    && localInput(now).slice(0, 10) === localInput(start).slice(0, 10)
    && localInput(now).slice(11, 16) < '16:00';
}

export const examDeadline = () => mathDeadline().text;
const cutoffMessage = () => t('ปิดรับจองสำหรับวันนี้แล้ว เวลาเปิดรับจองถึง 15:30 น. เพื่อให้ทีมงานเตรียมข้อมูล');
const limitMessage = () => document.documentElement.lang === 'en'
  ? 'You’ve attended this topic twice. No further bookings are available.' : 'เช็กชื่อบทนี้ครบ 2 ครั้งแล้ว จึงจองเพิ่มไม่ได้';

function dateText(isoDate) {
  return isoDate.slice(0, 10).split('-').reverse().join('/');
}

function parseTime(day, time) {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(day) || !/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time)) return NaN;
  const iso = day.split('/').reverse().join('-');
  const instant = Date.parse(iso + 'T' + time + '+07:00');
  return Number.isFinite(instant) && localInput(instant).startsWith(iso) ? instant : NaN;
}

function add(parent, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

export function createCalendar(db, openExam, onBookingChange, viewAppointments) {
  const form = byId('calendar-form');
  const editor = byId('calendar-editor');
  const days = byId('calendar-days');
  const previous = byId('calendar-prev');
  const next = byId('calendar-next');
  const details = byId('calendar-day-details');
  const save = byId('calendar-save');
  const reset = byId('calendar-reset');
  const status = byId('calendar-status');
  const retry = byId('calendar-retry');
  retry.onclick = () => load();
  let advanceUsed = null;
  let user = null;
  const dayDialog = byId('home-day');
  const statusHost = status.parentNode;
  let notebook;
  function closeDay() {
    if (!dayDialog?.open) return;
    dayDialog.close();
    // Dismiss the dialog's feedback with it, keeping the calendar header in place.
    if (days.childElementCount) status.replaceChildren();
    else status.querySelector('.booking-check')?.remove();
    statusHost.insertBefore(status, statusHost.querySelector('.calendar-weekdays'));
    dayDialog.after(details);
  }
  if (dayDialog) {
    dayDialog.querySelector('button').onclick = closeDay;
    dayDialog.oncancel = event => { event.preventDefault(); closeDay(); };
    dayDialog.onclick = event => {
      if (event.target !== dayDialog) return;
      const r = dayDialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeDay();
    };
  }
  let month;
  let selectedDay;
  let slotsByDay = new Map();
  let editing = null;
  let request = 0;
  let cancellationChannel;

  function advanceMessage() {
    const en = document.documentElement.lang === 'en';

    return en ? 'You can book again when a class day arrives or you cancel a future booking.'
      : 'จองล่วงหน้าครบแล้ว จองเพิ่มได้เมื่อถึงวันนัดหรือยกเลิกนัดล่วงหน้า';
  }

  function showAllowance(used) {
    advanceUsed = used;
    retry.hidden = used !== null;
    retry.textContent = document.documentElement.lang === 'en' ? 'Retry' : 'ลองโหลดอีกครั้ง';
  }

  function advanceBlocked(slot, today) {
    return advanceUsed >= ADVANCE_LIMIT && bangkokDay(slot.starts_at) > today
      && !slot.booked_by_me && !slot.day_booked_by_me && slot.can_book && slot.is_open && slot.day_count < dailySeats();
  }

  const choices = byId('round-choices');
  let selection, generation = 0;
  function resetEditor() {
    generation++;
    selection = null;
    choices.hidden = true;
    choices.replaceChildren();
    editing = null;
    form.reset();
    form.elements.booking_date.value = dateText(new Date(selectedDay).toISOString());
    reset.hidden = true;
    byId('calendar-editor-title').textContent = 'เปิดรอบจอง';
  }

  function edit(slot) {
    resetEditor();
    editing = slot.id;
    form.elements.booking_date.value = dateText(localInput(slot.starts_at));
    form.elements.start_time.value = localInput(slot.starts_at).slice(11);
    form.elements.end_time.value = localInput(slot.ends_at).slice(11);
    form.elements.lesson_title.value = slot.lesson_title;
    form.elements.lesson_details.value = slot.lesson_details;
    form.elements.is_open.checked = slot.is_open || slot.paused;
    byId('calendar-editor-title').textContent = 'แก้ไขช่วงเวลา';
    reset.hidden = false;
    showEditor('แก้ไขรอบเรียน');
    if (slot.paused) status.textContent = 'พักรับจองชั่วคราว · กดบันทึกช่วงเวลาเพื่อเพิ่มเอกสาร หรือบันทึกเป็นร่าง';
    form.elements.lesson_title.focus();
  }

  function showEditor(title) {
    status.textContent = '';
    adminPopup(title, [form, status], resetEditor);
  }
  async function createSlot() {
    if (user?.role !== 'admin' || save.disabled) return;
    resetEditor();
    showEditor('เพิ่มรอบเรียน');
    if (user.subject === 'verbal') return;
    const ticket = generation;
    status.textContent = 'กำลังโหลดชุดข้อสอบ…';
    const {data,error} = await db.rpc('admin_round_choices', {p_slot:null});
    if (ticket !== generation || user?.role !== 'admin') return;
    if (error || !data) {
      status.textContent = 'โหลดชุดข้อสอบไม่ได้ กรุณาปิดแล้วเปิดใหม่';
      return;
    }
    choices.hidden = false;
    selection = examFields(choices, data);
    status.textContent = '';
  }

  async function book(slot, mode, control) {
    const owner = user;
    const day = selectedDay;
    control.disabled = true;
    const { data, error } = await db.rpc('book_calendar_slot', { p_slot_id: slot.id, p_mode: mode });
    if (owner !== user) return;
    onBookingChange?.();
    const message = {
      booked: t('จองที่นั่งสำเร็จ'),
      booked_late: t('จองและยืนยันนัดแล้ว'),
      cutoff: cutoffMessage(),
      already_booked: t('คุณจองรอบเรียนในวันนี้แล้ว'),
      full: t('ที่นั่งของวันนี้เต็มแล้ว'),
      lesson_limit: limitMessage(),
      advance_limit: advanceMessage(),
      closed: t('รอบนี้ปิดรับจองแล้ว'),
      not_eligible: t('บัญชีนี้ยังไม่มีสิทธิ์จอง'),
      mode_required: t('กรุณาเลือกรูปแบบการเรียนก่อนจอง'),
    };
    await load();
    if (owner !== user || selectedDay !== day) return;
    status.textContent = error
      ? t('จองไม่สำเร็จ กรุณาตรวจสถานะแล้วลองใหม่')
      : message[data] || t('ตรวจสถานะการจองไม่สำเร็จ');
    if (dayDialog?.open && !error && (data === 'booked' || data === 'booked_late')) {
      status.insertAdjacentHTML('afterbegin', `
        <svg class="booking-check" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="41" fill="#def5e9"/>
          <circle cx="50" cy="50" r="31" fill="#187352"/>
          <path pathLength="1" d="M35 51L45 61L65 39" stroke="white" fill="none" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>
          <g fill="#f4aa17"><path d="M9 16Q10 25 18 26Q10 27 9 36Q8 27 0 26Q8 25 9 16M81 4Q82 11 88 12Q82 13 81 20Q80 13 74 12Q80 11 81 4M91 66Q92 75 100 76Q92 77 91 86Q90 77 82 76Q90 75 91 66"/></g>
        </svg>`);
      notebook?.confirmed(day);
      const en = document.documentElement.lang === 'en';
      const actions = add(status, 'span', '');
      actions.className = 'a2-actions';
      const back = add(actions, 'button', en ? 'Back to calendar' : 'กลับไปดูปฏิทิน');
      back.type = 'button';
      back.className = 'a2-back';
      back.onclick = closeDay;
      if (user.appointments && viewAppointments) {
        const view = add(actions, 'button', en ? 'My appointments' : 'ดูนัดหมายของฉัน');
        view.type = 'button';
        view.onclick = () => { closeDay(); viewAppointments(); };
        view.focus({preventScroll:true});
      }
      dayDialog.scrollTop = 0;
    }
  }

  function cancellationControl(item, slot) {
    const wrapper = add(item, 'div', '');
    wrapper.className = 'calendar-cancellation';
    const start = add(wrapper, 'button', t('ยกเลิกการจอง'));
    start.type = 'button';
    start.className = 'secondary';
    const confirmation = add(wrapper, 'div', '');
    confirmation.hidden = true;
    add(confirmation, 'p', t('ยืนยันยกเลิกการจองรอบนี้ไหม?'));
    const actions = add(confirmation, 'div', '');
    actions.className = 'actions';
    const submit = add(actions, 'button', t('ยืนยันยกเลิก'));
    submit.type = 'button';
    const keep = add(actions, 'button', t('เก็บการจองไว้'));
    keep.type = 'button';
    keep.className = 'secondary';

    start.addEventListener('click', () => {
      start.hidden = true;
      confirmation.hidden = false;
      keep.focus();
    });
    keep.addEventListener('click', () => {
      confirmation.hidden = true;
      start.hidden = false;
      start.focus();
    });
    submit.addEventListener('click', async () => {
      const owner = user;
      submit.disabled = true;
      keep.disabled = true;
      const { data, error } = await db.rpc('cancel_calendar_booking', { p_slot_id: slot.id });
      if (owner !== user) return;
      onBookingChange?.();
      const messages = {
        cancelled: t('ยกเลิกการจองแล้ว ที่นั่งคืนเข้าโควตาของวันนี้แล้ว'),
        started: t('รอบเรียนเริ่มแล้ว จึงยกเลิกไม่ได้'),
        not_booked: t('ไม่พบการจองของคุณในรอบนี้'),
      };
      await load();
      if (owner === user) status.textContent = error
        ? t('ยกเลิกไม่สำเร็จ กรุณาตรวจสถานะการจองแล้วลองใหม่')
        : messages[data] || t('ตรวจสถานะการยกเลิกไม่สำเร็จ');
    });
  }

  async function loadSlotDetails(range) {
    const result = await db.rpc('admin_slot_resources', range);
    if (result.error?.code !== 'PGRST202') return result;
    return { ...await db.rpc('admin_slot_details', range), legacy: true };
  }

  function slotEditor(slot, update) {
    const panel = document.createElement('form');
    panel.className = 'slot-settings';
    function field(title, value, limit) {
      const label = add(panel, 'label', title);
      const input = add(label, 'input');
      input.maxLength = limit;
      input.value = value;
      return input;
    }
    const names = field('ตั้งผู้รับผิดชอบ', slot.owners.join(', '), 300);
    function urlField(title, value) {
      const input = field(title, value || '', 2048);
      input.type = 'url';
      input.placeholder = 'https://';
      input.pattern = 'https?://.+';
      input.title = 'กรอกลิงก์ที่ขึ้นต้นด้วย https:// หรือ http://';
      return input;
    }
    const link = isRWAdmin() ? urlField('ลิงก์นัดหมาย Online', slot.online_url) : null;
    const place = field('สถานที่ Onsite', slot.onsite_location || '', 300);
    const handout = isRWAdmin() ? urlField('ลิงก์เอกสารแจก', slot.handout_url) : null;
    if (handout) handout.disabled = slot.legacy;
    const actions = add(panel, 'div');
    const submit = add(actions, 'button', 'บันทึกข้อมูล');
    submit.type = 'submit';
    const feedback = add(actions, 'span', '');
    feedback.setAttribute('role', 'status');
    if (slot.legacy && handout) feedback.textContent = 'รัน SQL เพื่อเปิดใช้ลิงก์เอกสารแจก';
    panel.addEventListener('input', () => { feedback.textContent = ''; });
    panel.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const params = {
        p_slot: slot.id, p_names: names.value.trim(),
        p_online_url: link ? link.value.trim() : slot.online_url || '', p_onsite_location: place.value.trim(),
      };
      if (!slot.legacy) params.p_handout_url = handout?.value.trim() || '';
      if (link) link.readOnly = true;
      submit.disabled = names.readOnly = place.readOnly = true;
      if (handout) handout.readOnly = true;
      feedback.textContent = 'กำลังบันทึก…';
      try {
        const result = await db.rpc(slot.legacy ? 'admin_save_slot_details' : 'admin_save_slot_resources', params);
        if (result.error || !result.data) {
          feedback.textContent = 'บันทึกไม่สำเร็จ กรุณาตรวจสอบข้อมูลอีกครั้ง';
          return;
        }
        slot.owners = [...new Set(params.p_names.split(',').map(name => name.trim()).filter(Boolean))];
        names.value = slot.owners.join(', ');
        if (link) slot.online_url = link.value.trim();
        if (handout) slot.handout_url = handout.value.trim();
        slot.onsite_location = place.value.trim();
        if (panel.isConnected) {
          renderMonth(firstOfMonth(month, 1));
          update();
          closeAdminPopup();
          status.textContent = 'บันทึกข้อมูลรอบเรียนแล้ว';
        }
      } catch {
        feedback.textContent = 'บันทึกไม่สำเร็จ กรุณาลองใหม่';
      } finally {
        if (link) link.readOnly = false;
        submit.disabled = names.readOnly = place.readOnly = false;
        if (handout) handout.readOnly = false;
      }
    });
    adminPopup('ข้อมูลรอบเรียน · ' + slot.lesson_title, [panel]);
  }

  let labelTimer;
  async function load(date = selectedDay) {
    clearTimeout(labelTimer);
    const version = ++request;
    const turn = notebook?.before(month, firstOfMonth(date));
    days.replaceChildren();
    details.replaceChildren();
    if (!user) return;
    const currentDay = bangkokDay();
    const currentMonth = firstOfMonth(currentDay);
    const lastMonth = firstOfMonth(currentDay, 2);
    const student = user.role === 'student';
    const requestedMonth = firstOfMonth(date);
    if (student && (requestedMonth < currentMonth || requestedMonth > lastMonth)) {
      closeDay();
      date = requestedMonth < currentMonth ? currentDay : lastMonth;
    }
    selectedDay = isRWAdmin() ? date : visibleDay(date);
    month = firstOfMonth(date);
    previous.disabled = student && month === currentMonth;
    next.disabled = student && month === lastMonth;
    if (!editing) form.elements.booking_date.value = dateText(new Date(selectedDay).toISOString());
    byId('calendar-month').textContent = monthLabel().format(month);
    status.textContent = t('กำลังโหลดช่วงเวลา…');
    const monthEnd = firstOfMonth(month, 1);
    const requests = [];
    for (let start = month; start < monthEnd; start += 7 * DAY) {
      requests.push(db.rpc(student ? 'student_calendar_booking_modes' : 'calendar_booking_modes', {
        p_start: new Date(start - BANGKOK_OFFSET).toISOString(),
        p_end: new Date(Math.min(start + 7 * DAY, monthEnd) - BANGKOK_OFFSET).toISOString(),
      }));
    }
    const ownersRequest = user.role === 'admin' ? loadSlotDetails({
      p_start: new Date(month - BANGKOK_OFFSET).toISOString(),
      p_end: new Date(monthEnd - BANGKOK_OFFSET).toISOString(),
    }) : null;
    const cancellationRequest = user.subject === 'verbal' ? db.rpc('v_slot_status',{
      p_start:new Date(month - BANGKOK_OFFSET).toISOString(),p_end:new Date(monthEnd - BANGKOK_OFFSET).toISOString()
    }) : user.role === 'admin' ? db.from('calendar_slots').select('id,cancelled_at,is_open')
      .gte('starts_at', new Date(month - BANGKOK_OFFSET).toISOString())
      .lt('starts_at', new Date(monthEnd - BANGKOK_OFFSET).toISOString()) : null;
    const studentCancelled = user.role === 'student' ? db.from('calendar_cancelled_rounds')
      .select('id,starts_at,ends_at,lesson_title')
      .gte('starts_at', new Date(month - BANGKOK_OFFSET).toISOString())
      .lt('starts_at', new Date(monthEnd - BANGKOK_OFFSET).toISOString()) : null;
    const actionsRequest = user.role === 'admin' ? db.rpc('admin_calendar_actions', {
      p_start: new Date(month - BANGKOK_OFFSET).toISOString(),
      p_end: new Date(monthEnd - BANGKOK_OFFSET).toISOString(),
    }) : null;
    // Count all active calendar reservations from tomorrow, including other months.
    // Legacy appointments without a slot do not reserve a seat.
    const upcoming = student ? db.rpc('my_appointments_with_response').select('slot_id')
      .eq('cancelled', false).gte('starts_at', new Date(currentDay + DAY - BANGKOK_OFFSET).toISOString()) : null;
    const [results, owners, cancellation, published, actionResult, reservations, attendance] = await Promise.all([
      Promise.all(requests), ownersRequest, cancellationRequest, studentCancelled, actionsRequest, upcoming,
      student ? db.rpc('my_learning_history').select('topic') : null
    ]);
    const actions = new Map((actionResult?.data || []).map(row => [row.id, row.action]));
    const enabled = new Set((cancellation?.data || []).filter(s=>s.is_open).map(s=>s.id));
    const cancellationBySlot = new Map((cancellation?.data || []).map(s => [s.id, s.cancelled_at]));
    if (version !== request) return;
    if (student && bangkokDay() !== currentDay) return load();
    if (student) showAllowance(reservations.error ? null : reservations.data.filter(row => row.slot_id).length);
    if (results.some(result => result.error)) {
      status.textContent = t('โหลดปฏิทินไม่สำเร็จ กรุณาลองใหม่');
      return;
    }
    status.textContent = actionResult?.error ? 'โหลดสิทธิ์จัดการรอบไม่สำเร็จ กรุณาโหลดปฏิทินอีกครั้ง'
      : owners?.error ? 'โหลดผู้รับผิดชอบไม่สำเร็จ' : '';
    const settings = new Map((owners?.data || []).map(row => [row.slot_id, row]));
    slotsByDay = new Map();
    const rounds = new Map(results.flatMap(result => result.data).map(slot => [slot.id, slot]));
    // Older calendar RPCs used four check-ins. Never override a server denial or hide an existing seat.
    if (student && Array.isArray(attendance?.data)) {
      const counts = new Map();
      for (const { topic } of attendance.data) {
        const key = mathTopic(topic);
        counts.set(key, (counts.get(key) || 0) + 1);
      }
      for (const slot of rounds.values()) {
        if (!slot.booked_by_me && counts.get(mathTopic(slot.lesson_title)) >= 2) {
          slot.can_book = false;
          slot.lesson_limit_reached = true;
        }
      }
    }
    for (const row of published?.data || []) {
      rounds.set(row.id, { ...row, is_open: false, can_book: false, booked_by_me: false, day_count: 0, day_bookings: [] });
      cancellationBySlot.set(row.id, true);
    }
    for (const slot of Array.from(rounds.values()).sort((a,b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))) {
      const key = Date.parse(localInput(slot.starts_at).slice(0, 10));
      if (!slotsByDay.has(key)) slotsByDay.set(key, []);
      if (isRWAdmin()) slot.rwCounts = rwCounts(slot.day_bookings || []);
      slotsByDay.get(key).push({ ...slot, paused: !slot.is_open && enabled.has(slot.id) && !isRWAdmin(), cleanup: actions.get(slot.id), cancellationAvailable: cancellationBySlot.has(slot.id), cancelled: !!cancellationBySlot.get(slot.id), owners: settings.get(slot.id)?.names || [], ownersLoaded: !owners?.error,
        legacy: !!owners?.legacy, online_url: settings.get(slot.id)?.online_url,
        handout_url: settings.get(slot.id)?.handout_url, onsite_location: settings.get(slot.id)?.onsite_location });
    }
    renderMonth(monthEnd);
    renderDay();
    notebook?.after(turn);
  }

  function renderMonth(monthEnd) {
    clearTimeout(labelTimer);
    days.replaceChildren();
    const now = Date.now();
    const today = bangkokDay(now);
    const midnight = today - BANGKOK_OFFSET;
    const cutoff = midnight + (15 * 60 + 31) * 60000;
    let nextChange = cutoff > now ? cutoff : midnight + DAY;
    for (let date = month; date < monthEnd; date += DAY) {
      const column = weekdayIndex(date);
      if (!isRWAdmin() && column >= 5) continue;
      const iso = new Date(date).toISOString().slice(0, 10);
      const cell = add(days, 'button', '');
      const dayNumber = add(cell, 'span', String(new Date(date).getUTCDate()));
      cell.className = 'calendar-cell';
      if (notebook) cell.dataset.slotKey = iso;
      cell.style.gridColumnStart = String(column + 1);
      const slots = slotsByDay.get(date);
      cell.type = 'button';
      const cancelledLabel = document.documentElement.lang === 'en' ? 'Cancelled' : 'ยกเลิกแล้ว';
      const titles = slots?.map(slot => slot.lesson_title + (slot.cancelled ? ' · ' + cancelledLabel : '')) || [];
      cell.setAttribute('aria-label', dayLabel().format(date)
        + (titles.length ? ' ' + titles.join(', ') : ''));
      cell.setAttribute('aria-pressed', String(date === selectedDay));
      if (date === today) cell.setAttribute('aria-current', 'date');
      if (slots) {
        if (slots.every(slot => slot.cancelled)) {
          dayNumber.classList.add('cancelled-date');
          cell.disabled = user.role !== 'admin';
        }
        for (const slot of slots) {
          const label = add(cell, 'span', '');
          label.className = 'calendar-cell-title';
          const name = add(label, slot.cancelled ? 'del' : 'span', slot.lesson_title);
          if (notebook && /[a-zA-Z]{11,}/.test(slot.lesson_title)) name.className = 'long-lesson-name';
          if (slot.cancelled) add(label, 'small', ' · ' + cancelledLabel);
          if (slot.booked_by_me) label.classList.add('booked-round');
          if (user.role === 'admin') {
            const end = Date.parse(slot.ends_at);
            const start = Date.parse(slot.starts_at);
            if (start > now) nextChange = Math.min(nextChange, start);
            if (end > now) nextChange = Math.min(nextChange, end);
            const state = slotState(slot, adminCutoff(slot, now), now);
            label.dataset.state = state;
            label.title = slot.lesson_title + ' · ' + stateText[state];
            label.setAttribute('aria-label', label.title);
          } else if (user.role === 'student') {
            const hours = localInput(slot.starts_at).slice(11, 16) + '–' + localInput(slot.ends_at).slice(11, 16);
            add(label, 'span', hours).className = 'calendar-slot-hours';
            const end = Date.parse(slot.ends_at);
            if (end > now) nextChange = Math.min(nextChange, end);
            const limited = advanceBlocked(slot, today);
            const available = !limited && slot.is_open && slot.can_book && !slot.day_booked_by_me && slot.day_count < dailySeats() &&
              bookingWindow(slot.starts_at, now) !== 'cutoff';
            const state = slot.cancelled ? 'cancelled' : end <= now ? 'past'
              : slot.booked_by_me ? 'booked' : slot.day_count >= dailySeats() ? 'full' : available ? 'available' : 'closed';
            label.dataset.state = state;
            const text = state === 'past' ? (document.documentElement.lang === 'en' ? 'Past' : 'ผ่านแล้ว')
              : state === 'closed' && limited ? advanceMessage()
              : state === 'closed' && slot.lesson_limit_reached ? limitMessage()
              : state === 'closed' ? t('รอบนี้ปิดรับจองแล้ว') : byId('home-legend-' + state)?.textContent;
            label.title = [slot.lesson_title, hours, text].filter(Boolean).join(' · ');
          }
        }
        const labels = Array.from(cell.querySelectorAll('.calendar-cell-title'), label => label.title || label.textContent);
        cell.setAttribute('aria-label', dayLabel().format(date) + ' ' + labels.join(', '));
        // The day dialog lists every session when more than two share a date.
        if (user.role === 'student' && slots.length > 2) {
          const featured = cell.querySelector('[data-state=booked]') || cell.querySelector('[data-state=available]')
            || cell.querySelector('[data-state=full]') || cell.querySelector('.calendar-cell-title');
          cell.replaceChildren(dayNumber, featured);
          const count = slots.length - 1;
          const more = add(cell, 'span', document.documentElement.lang === 'en' ? `+${count} more` : `อีก ${count} รอบ`);
          more.className = 'calendar-cell-title';
          more.title = labels.join('\n');
        }
        if (user.role === 'admin') {
          const names = [...new Set(slots.filter(slot => slot.is_open).flatMap(slot => slot.owners))];
          for (const name of names) add(cell, 'span', name).className = 'calendar-owner-tag';
          if (names.length) cell.setAttribute('aria-label', cell.getAttribute('aria-label') + ' · ผู้รับผิดชอบ ' + names.join(', '));
        }
        // Math seats are shared across the day. Show a single stamp unless this student already has a seat.
        if (slots.some(slot => slot.booked_by_me)) {
          cell.classList.add('calendar-booked');
        } else if (user.role === 'student' && cell.querySelector('[data-state=full]')) {
          cell.classList.add('calendar-full');
          const stamp = add(dayNumber, 'span', document.documentElement.lang === 'en' ? 'Full' : 'เต็ม');
          stamp.className = 'calendar-full-stamp';
          stamp.setAttribute('aria-hidden', 'true');
        }
      }
      cell.addEventListener('click', () => {
        days.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
        selectedDay = date;
        cell.setAttribute('aria-pressed', 'true');
        if (user.role === 'admin' && matchMedia('(max-width:55rem)').matches) {
          requestAnimationFrame(() => details.scrollIntoView({block: 'start'}));
        }
        if (!editing) form.elements.booking_date.value = dateText(iso);
        renderDay();
        if (user.role === 'student' && dayDialog) {
          status.textContent = '';
          dayDialog.append(status, details);
          dayDialog.showModal();
        }
      });
    }
    // Refresh labels at a cutoff without replacing an open form.
    if (user.role === 'admin') {
      const sessions = slotsByDay.get(selectedDay) || [];
      details.querySelectorAll('article').forEach((item, i) => {
        const slot = sessions[i];
        if (slot) updateSessionState(item, slot, adminCutoff(slot, now), now);
      });
    }
    notebook?.decorate();
    labelTimer = setTimeout(() => {
      // At Bangkok midnight today's reservations stop using the advance allowance.
      if (user.role === 'student' && today !== bangkokDay()) return load();
      renderMonth(monthEnd);
    }, nextChange - now + 250);
  }

  let bookingTimer;
  function isRWAdmin() {
    return user?.role === 'admin' && user.subject === 'verbal';
  }

  function adminCutoff(slot, now = Date.now()) {
    return !isRWAdmin() && bookingWindow(slot.starts_at, now) === 'cutoff';
  }

  function renderDay() {
    clearTimeout(bookingTimer);
    const updates = [];
    const date = selectedDay;
    const dateKey = new Date(date).toISOString().slice(0, 10);
    details.replaceChildren();
    const heading = add(details, 'h4', dayLabel().format(date));
    heading.id = 'home-day-heading';
    const slots = slotsByDay.get(date) || [];
    const admin = user.role === 'admin';
    if (!slots.length) add(details, 'p', t('ไม่มีรอบจองในวันนี้')).className = 'muted';

    const summary = slots[0];
    const roster = document.createElement('div');
    if (admin && summary) heading.hidden = true;
    if (admin && summary && !isRWAdmin()) {
      roster.className = 'calendar-roster';
      if (summary.day_bookings.length) {
        const names = add(roster, 'ol', '');
        for (const booking of summary.day_bookings) {
          add(names, 'li', booking.name + ' · ' + (modeLabels[booking.mode] || 'ยังไม่ระบุรูปแบบ'));
        }
      } else {
        add(roster, 'p', 'ยังไม่มีผู้จอง').className = 'muted';
      }
    }
    function arrange(item, slot) {
      slot.math = !isRWAdmin();
      adminSession(item, slot, heading.textContent, summary, slots.length > 1, roster,
        update => slotEditor(slot, update));
      updateSessionState(item, slot, adminCutoff(slot));
      if (slot.math && !slot.cancelled && !slot.is_open && Date.parse(slot.starts_at) > Date.now()) {
        add(item.querySelector('.admin-capacity'), 'strong', slot.paused
          ? 'พักรับจองจนกว่าเอกสารจะครบ · กดแก้ไขเพื่อจัดการ' : 'ร่าง · ยังไม่เปิดรับจอง');
      }
    }
    for (const slot of slots) {
      const item = add(details, 'article', '');
      const starts = localInput(slot.starts_at);
      const ends = localInput(slot.ends_at);
      const endLabel = starts.slice(0, 10) === ends.slice(0, 10)
        ? ends.slice(11)
        : dateText(ends) + ' ' + ends.slice(11);
      const lesson = add(item, 'div', '');
      lesson.className = 'calendar-lesson';
      if (admin) lesson.dataset.art = lessonArtwork(slot.lesson_title);
      add(lesson, 'strong', slot.lesson_title);
      const timeLabel = starts.slice(11) + '–' + endLabel;
      const simple = starts.slice(0, 10) === ends.slice(0, 10) && starts.endsWith(':00') && ends.endsWith(':00');
      const suffix = admin || document.documentElement.lang !== 'en' ? ' น.' : '';
      add(lesson, 'span', simple ? starts.slice(11,16) + '–' + ends.slice(11,16) + suffix : timeLabel).className = 'calendar-time';
      if (!admin && slot === summary && !slot.cancelled && Date.parse(slot.ends_at) > Date.now()) add(item, 'p', summary.day_count + '/' + dailySeats() + t(' จองแล้ว')).className = 'calendar-quota';
      if (slot.lesson_details) add(item, 'p', slot.lesson_details).className = 'calendar-details';
      if (admin && (slot.cleanup === 'delete' || (slot.cancelled && slot.cleanup === 'hide'))) {
        const hide = slot.cleanup === 'hide';
        const host = slot.cancelled ? add(item, 'div', '') : item;
        if (slot.cancelled) host.className = 'admin-round-actions';
        const remove = add(host, 'button', hide ? 'ซ่อนจากปฏิทิน' : 'ลบรอบเรียน');
        remove.type = 'button';
        remove.className = 'secondary';
        remove.addEventListener('click', async () => {
          const title = slot.lesson_title + ' ' + heading.textContent + ' เวลา ' + starts.slice(11,16) + ' น.';
          const message = hide
            ? 'ซ่อนรอบ ' + title + ' จากปฏิทินของ Admin และนักเรียนหรือไม่? ระบบจะเก็บประวัติไว้'
            : 'ลบรอบ ' + title + ' อย่างถาวรหรือไม่? เมื่อลบแล้วจะกู้คืนไม่ได้';
          if (remove.disabled || !window.confirm(message)) return;
          const owner = user;
          remove.disabled = true;
          const {data,error} = slot.cancelled
            ? await db.rpc('admin_cleanup_cancelled_round', {p_slot:slot.id,p_action:slot.cleanup})
            : await db.rpc('admin_delete_unused_round', {p_slot:slot.id});
          if (user !== owner) return;
          if (editing === slot.id && data === 'deleted') resetEditor();
          closeAdminPopup();
          await load();
          if (user !== owner) return;
          const messages = {
            deleted: 'ลบรอบเรียนแล้ว',
            hidden: 'ซ่อนรอบเรียนจากปฏิทินแล้ว และเก็บประวัติไว้',
            missing: 'ไม่พบรอบเรียนนี้แล้ว',
            protected: 'สถานะหรือประวัติรอบเรียนเปลี่ยนไป กรุณาตรวจสอบอีกครั้ง',
          };
          status.textContent = !error && messages[data] || 'ตรวจผลไม่สำเร็จ กรุณาโหลดปฏิทินอีกครั้ง';
        });
      }
      if (slot.cancelled) {
        lesson.classList.add('cancelled-date');
        if (admin) arrange(item, slot);
        else add(item, 'p', document.documentElement.lang === 'en' ? 'Class cancelled' : 'ยกเลิกรอบเรียนแล้ว');
        continue;
      }
      if (user.role === 'admin') {
        const control = add(lesson, 'button', 'แก้ไข');
        control.type = 'button';
        control.className = 'secondary calendar-edit';
        control.setAttribute('aria-label', 'แก้ไข ' + slot.lesson_title + ' ' + heading.textContent);
        control.addEventListener('click', () => edit(slot));
        if (slot.cancellationAvailable && Date.parse(slot.ends_at) > Date.now()) {
          const panel = add(item, 'details', '');
          add(panel, 'summary', 'ยกเลิกรอบและแจ้งนักเรียน');
          const cancelForm = add(panel, 'form', '');
          const label = add(cancelForm, 'label', 'เหตุผลที่จะแจ้งให้นักเรียนทราบ');
          const reason = add(label, 'textarea', '');
          reason.required = true;
          reason.maxLength = 300;
          const submit = add(cancelForm, 'button', 'ยืนยันยกเลิกรอบและแจ้งนักเรียน');
          cancelForm.addEventListener('submit', async event => {
            event.preventDefault();
            const explanation = reason.value.trim();
            if (!explanation || submit.disabled) return;
            if (!window.confirm('ยกเลิก ' + slot.lesson_title + ' ' + heading.textContent + ' เวลา ' + starts.slice(11,16) +
              ' และแจ้งนักเรียนทุกคนที่จองรอบนี้?')) return;
            submit.disabled = true;
            const owner = user;
            const { data, error } = await db.rpc('admin_cancel_class', {p_slot: slot.id, p_reason: explanation});
            if (owner !== user) return;
            if (error) {
              const notice = 'ยืนยันผลการยกเลิกไม่ได้ กรุณาโหลดปฏิทินอีกครั้งเพื่อตรวจสถานะ';
              status.textContent = notice;
              window.alert(notice);
              submit.disabled = false;
              return;
            }
            closeAdminPopup();
            await load();
            if (owner === user) status.textContent = data.already ? 'รอบนี้ถูกยกเลิกแล้ว' :
              'ยกเลิกรอบแล้ว · สร้างประกาศสำหรับนักเรียนที่จอง ' + data.count + ' คน';
          });
        }
      } else if (slot.booked_by_me) {
        const mode = modeLabels[slot.my_mode];
        add(item, 'p', t('คุณจองรอบนี้แล้ว') + (mode ? ' · ' + mode : '')).className = 'calendar-quota';
        if (Date.parse(slot.starts_at) > Date.now()) cancellationControl(item, slot);
      } else if (!admin && Date.parse(slot.ends_at) <= Date.now()) {
        add(item, 'p', document.documentElement.lang === 'en' ? 'Past' : 'ผ่านแล้ว').className = 'muted';
      } else if (!admin && slot.lesson_limit_reached && Date.parse(slot.starts_at) > Date.now()) {
        add(item, 'p', limitMessage()).className = 'calendar-quota';
      } else if (!admin && advanceBlocked(slot, bangkokDay())) {
        add(item, 'p', advanceMessage()).className = 'calendar-quota';
      } else if (!slot.day_booked_by_me && slot.is_open && bookingWindow(slot.starts_at) === 'cutoff') {
        add(item, 'p', cutoffMessage());
      } else if (slot.can_book && !slot.day_booked_by_me && slot.day_count < dailySeats()) {
        const notice = add(item, 'p', '');
        notice.className = 'calendar-quota';
        notice.setAttribute('role', 'status');
        const bookingForm = add(item, 'form', '');
        bookingForm.className = 'booking-mode-form';
        const label = add(bookingForm, 'label', t('รูปแบบการเรียน'));
        const mode = add(label, 'select', '');
        mode.required = true;
        mode.add(new Option(t('เลือก Onsite หรือ Online'), ''));
        for (const [value, text] of Object.entries(modeLabels)) mode.add(new Option(text, value));
        const control = add(bookingForm, 'button', t('จองที่นั่ง'));
        control.type = 'submit';
        function updateWindow() {
          const closed = bookingWindow(slot.starts_at) === 'cutoff';
          notice.hidden = !closed;
          if (closed) {
            notice.textContent = cutoffMessage();
            bookingForm.remove();
          }
          return !closed;
        }
        updates.push(updateWindow);
        bookingForm.addEventListener('submit', (event) => {
          event.preventDefault();
          if (updateWindow()) book(slot, mode.value, control);
        });
      } else if (slot.day_booked_by_me) {
        add(item, 'p', t('คุณจองอีกช่วงของวันนี้แล้ว'));
      } else if (!admin && slot.day_count >= dailySeats()) {
        add(item, 'p', t('ที่นั่งของวันนี้เต็มแล้ว')).className = 'calendar-quota';
      }
      if (user.subject !== 'verbal' && (user.role === 'admin' || slot.booked_by_me)) {
        const exam = add(item, 'button', user.role === 'admin' ? 'จัดการข้อสอบของรอบ' : t('ข้อสอบและข้อมูลเข้าเรียน'));
        exam.type = 'button';
        exam.className = 'secondary calendar-exam';
        exam.addEventListener('click', () => openExam(slot));
      }
      if (admin) arrange(item, slot);
    }
    if (admin) {
      const create = add(details, 'button', 'เพิ่มรอบเรียน');
      create.type = 'button';
      create.className = 'secondary admin-create-round';
      create.onclick = createSlot;
      const back = add(details, 'button', '↑ กลับไปที่ปฏิทิน');
      back.className = 'admin-back secondary';
      back.type = 'button';
      back.onclick = () => {
        byId('calendar').scrollIntoView();
        days.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
      };
    }
    function refreshBookingForms() {
      if (updates.map(update => update()).includes(true)) {
        bookingTimer = setTimeout(refreshBookingForms, 60000 - Date.now() % 60000);
      }
    }
    refreshBookingForms();
  }

  previous.addEventListener('click', () => load(firstOfMonth(month, -1)));
  next.addEventListener('click', () => load(firstOfMonth(month, 1)));
  byId('calendar-today').addEventListener('click', () => load(bangkokDay()));
  reset.addEventListener('click', closeAdminPopup);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (user?.role !== 'admin' || save.disabled) return;
    const owner = user;
    if (!editing && owner.subject !== 'verbal' && !selection) {
      status.textContent = 'กรุณารอรายการข้อสอบและเลือกอย่างน้อย 1 ชุด';
      return;
    }
    const day = form.elements.booking_date.value.trim();
    const start = parseTime(day, form.elements.start_time.value.trim());
    const end = parseTime(day, form.elements.end_time.value.trim());
    const title = form.elements.lesson_title.value.trim();
    if (!(end > start) || !title) {
      status.textContent = 'กรุณากรอกวันที่ DD/MM/YYYY เวลา HH:MM:SS และระบุหัวข้อ โดยเวลาสิ้นสุดต้องอยู่หลังเวลาเริ่ม';
      return;
    }
    if (owner.subject !== 'verbal' && weekdayIndex(Date.parse(localInput(start).slice(0, 10))) >= 5) {
      status.textContent = 'กรุณาเลือกวันจันทร์ถึงวันศุกร์';
      return;
    }
    const values = {
      starts_at: new Date(start).toISOString(),
      ends_at: new Date(end).toISOString(),
      lesson_title: title,
      lesson_details: form.elements.lesson_details.value.trim(),
      is_open: form.elements.is_open.checked,
    };
    save.disabled = true;
    const ticket = generation;
    const current = () => owner === user && ticket === generation;
    const selected = editing ? null : selection?.();
    try {
      if (values.is_open && owner.subject !== 'verbal') {
        const action = await confirmMathDocuments(db, editing, selected, current);
        if (!current() || action === 'cancel') return;
        if (action === 'draft') values.is_open = form.elements.is_open.checked = false;
      }
      const { error } = editing
        ? owner.subject === 'verbal' ? await db.rpc('v_edit_slot',{p_id:editing,p_values:values}) : await db.rpc('admin_math_schedule',{p_slot:editing,p_values:values})
        : owner.subject === 'verbal' ? await db.rpc('v_create_slot',{p_values:values})
        : await db.rpc('admin_save_round_exams', {p_slot:null,p_values:values,...selected});
      if (!current()) return;
      if (error) {
        status.textContent = roundError(error) || (error.message === 'booked_day_cannot_change'
          ? 'รอบนี้มีผู้จองแล้ว จึงย้ายไปวันอื่นไม่ได้'
          : error.message === 'exam_already_open'
          ? 'ข้อสอบเปิดแล้ว จึงเปลี่ยนเวลาเริ่มของรอบไม่ได้'
          : error.code === '23P01'
          ? 'ช่วงเวลานี้ซ้อนกับช่วงเวลาที่เปิดอยู่ กรุณาเลือกเวลาใหม่'
          : 'บันทึกช่วงเวลาไม่สำเร็จ กรุณาลองใหม่');
        return;
      }
      closeAdminPopup();
      await load(bangkokDay(start));
      if (user === owner && !status.textContent) status.textContent = !values.is_open && owner.subject !== 'verbal'
        ? 'บันทึกเป็นร่างแล้ว · ยังไม่เปิดรับจอง' : 'บันทึกช่วงเวลาแล้ว';
    } catch (err) {
      if (current()) status.textContent = err.message || 'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง';
    } finally {
      save.disabled = false;
    }
  });

  return {
    refresh() { return load(); },
    showFor(profile) {
      clearTimeout(bookingTimer);
      closeAdminPopup();
      if (cancellationChannel) db.removeChannel(cancellationChannel);
      cancellationChannel = null;
      closeDay();
      notebook?.destroy();
      notebook = profile?.role === 'student' ? mountNotebook(days, dayDialog) : null;
      user = profile;
      advanceUsed = null;
      retry.hidden = true;
      if (profile?.role === 'student') {
        cancellationChannel = db.channel('calendar-cancellations-' + profile.id)
          .on('postgres_changes', {event: '*', schema: 'public', table: 'calendar_cancelled_rounds'}, () => {
            if (user === profile) load();
          }).subscribe(state => { if (state === 'SUBSCRIBED' && user === profile) load(); });
      }
      editor.hidden = true;
      editor.open = false;
      selectedDay = bangkokDay();
      resetEditor();
      return load();
    },
  };
}
