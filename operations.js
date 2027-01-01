import { meetingProvider } from './live-classroom.js?v=2';
import { staffPeople } from './room-people.js?v=1';

export function createOperations(db) {
  const root = document.getElementById('operations');
  const content = root.querySelector('.operation-content');
  const status = root.querySelector('[role="status"]');
  const time = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const percent = new Intl.NumberFormat('th-TH', { style: 'percent', maximumFractionDigits: 1 });
  let version = 0;
  const viewers = new Map();
  function stopViewers() {
    for (const stop of viewers.values()) stop();
    viewers.clear();
  }

  function add(parent, tag, text = '') {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.append(element);
    return element;
  }

  function table(parent, caption, columns) {
    const container = add(parent, 'div');
    container.className = 'operation-table';
    container.tabIndex = 0;
    container.setAttribute('role', 'region');
    container.setAttribute('aria-label', caption);
    const table = add(container, 'table');
    add(table, 'caption', caption);
    const header = add(add(table, 'thead'), 'tr');
    for (const column of columns) add(header, 'th', column).scope = 'col';
    return add(table, 'tbody');
  }

  function questionResult(students, i) {
    const answers = students.filter(student => typeof student.correct?.[i] === 'boolean');
    const wrong = answers.filter(student => !student.correct[i]);
    return {
      number: i + 1, count: wrong.length, total: answers.length,
      names: wrong.map(student => student.name).join(', '),
      rate: answers.length ? percent.format(wrong.length / answers.length) : '—',
    };
  }

  function attendanceChart(section, students, questions) {
    const results = Array.from({ length: questions }, (_, i) => questionResult(students, i));
    const peak = Math.max(1, ...results.map(r => r.count));
    const step = Math.ceil(peak / 5);
    const top = Math.ceil(peak / step) * step;
    const figure = add(section, 'figure');
    figure.className = 'wrong-chart';
    add(figure, 'figcaption', 'ข้อที่ผู้มาเรียนตอบผิด');
    add(figure, 'div', 'จำนวนนักเรียนที่ตอบผิด (คน)').className = 'wrong-unit';
    const frame = add(figure, 'div');
    frame.className = 'wrong-frame';
    const axis = add(frame, 'div');
    axis.className = 'wrong-axis';
    axis.setAttribute('aria-hidden', 'true');
    const viewport = add(frame, 'div');
    viewport.className = 'wrong-scroll';
    const plot = add(viewport, 'div');
    plot.className = 'wrong-plot';
    plot.style.minWidth = questions * 44 + 'px';
    for (let n = 0; n <= top; n += step) {
      const position = n / top * 100 + '%';
      add(axis, 'span', String(n)).style.bottom = position;
      add(plot, 'i').style.bottom = position;
    }
    add(figure, 'div', 'เลขข้อ').className = 'wrong-x';
    const detail = add(figure, 'div', 'เลือกแท่งหรือเลขข้อเพื่อดูรายชื่อและร้อยละ');
    detail.className = 'wrong-detail';
    detail.setAttribute('role', 'status');
    let selected;
    for (const r of results) {
      const button = add(plot, 'button');
      button.type = 'button';
      const label = 'ข้อ ' + r.number + ' · ' + (r.total
        ? 'ตอบผิด ' + r.count + ' จาก ' + r.total + ' คน (' + r.rate + ')' : 'ยังไม่มีคำตอบ');
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-pressed', 'false');
      const bar = add(button, 'span');
      bar.style.height = r.count / top * 100 + '%';
      add(bar, 'b', r.total ? String(r.count) : '—');
      add(button, 'strong', String(r.number));
      button.addEventListener('click', () => {
        selected?.setAttribute('aria-pressed', 'false');
        selected = button;
        button.setAttribute('aria-pressed', 'true');
        detail.textContent = label + (r.names ? ' · ' + r.names : '');
      });
    }
  }

  function wrongAnswers(section, caption, students, questions) {
    const summary = table(section, caption, ['ข้อ', 'ตอบผิด / ผู้ส่ง', 'นักเรียนที่ตอบผิด', 'ร้อยละ']);
    for (let i = 0; i < questions; i++) {
      const row = add(summary, 'tr');
      const result = questionResult(students, i);
      add(row, 'th', String(result.number)).scope = 'row';
      add(row, 'td', result.count + '/' + result.total);
      add(row, 'td', result.names || '—');
      add(row, 'td', result.rate);
    }
  }

  function zoomPanel(section, round) {
    const slot = round.parent_id || round.id;
    const online = round.students.filter(s => s.mode === 'online');
    const eligible = online.filter(s => s.required && s.done === s.required).length;
    const panel = add(section, 'form');
    panel.className = 'math-zoom';
    const label = add(panel, 'label', 'Live Classroom · ลิงก์ Zoom หรือ Google Meet');
    const input = add(label, 'input');
    input.type = 'url';
    input.required = true;
    input.maxLength = 2048;
    input.placeholder = 'https://…zoom.us/j/… หรือ https://meet.google.com/…';
    const save = add(panel, 'button', 'บันทึกลิงก์');
    save.type = 'submit';
    const resend = add(panel, 'button', 'ส่งลิงก์ใหม่อีกครั้ง');
    resend.type = 'button';
    resend.className = 'secondary';
    const note = add(panel, 'strong');
    note.setAttribute('role','status');
    const counts = add(panel, 'div');
    const compose = add(panel,'div');
    compose.className = 'lc-compose';
    const box = add(compose,'label','ประกาศถึงนักเรียน Online เฉพาะรอบนี้');
    const text = add(box,'textarea');
    text.maxLength = 500;
    text.rows = 2;
    text.placeholder = 'พิมพ์ข้อความแจ้งนักเรียนที่นี่';
    const send = add(compose,'button','ส่งประกาศ');
    const offline = add(compose,'button','ตั้งเป็น Offline');
    send.type = offline.type = 'button';
    offline.className = 'secondary';
    const feedback = add(compose,'div');
    feedback.setAttribute('role','status');
    const preview = add(compose,'div');
    preview.className = 'lc-preview';
    add(compose,'small','ลบประกาศวันถัดไป เวลา 00:05 น. · เปลี่ยนห้องโดยบันทึกลิงก์ใหม่ด้านบน');
    function messages(posts) {
      preview.replaceChildren();
      for (const post of (posts||[]).slice(-3)) {
        add(preview,'p',time.format(new Date(post.posted_at))+' · '+post.message);
      }
      preview.scrollTop=preview.scrollHeight;
    }
    let sending=false;
    let current, busy = false, timer;
    function buttons() {
      const closed = Date.now() >= Date.parse(round.ends_at);
      input.disabled = closed || busy || !current;
      offline.disabled = closed || busy || !current?.url;
      send.disabled = closed || busy || sending || !current || !text.value.trim();
      text.disabled = closed || sending;
      save.disabled = input.disabled || sending || current?.url === input.value.trim();
      resend.hidden = !current?.sent || closed;
      resend.disabled = input.disabled || sending || !current?.url || current.url !== input.value.trim();
    }
    async function sync(action) {
      if (busy || sending || !panel.isConnected) return;
      if (action==='save' && !meetingProvider(input.value.trim())) {
        note.textContent = 'กรุณาใช้ลิงก์เข้าประชุม Zoom หรือ Google Meet ที่ถูกต้อง';
        return;
      }
      clearTimeout(timer);
      busy = true;
      buttons();
      const { data, error } = await db.rpc('admin_math_zoom', {
        p_slot:slot, p_url:action==='offline' ? '' : action ? input.value.trim() : null, p_resend:action === 'resend',
      });
      if (!panel.isConnected) return;
      busy = false;
      if (error || !data) {
        note.textContent = 'โหลดหรือบันทึกไม่สำเร็จ กรุณาตรวจลิงก์และโหลดข้อมูลใหม่';
        note.className = 'math-missing';
      } else {
        if (!current || action || input.value === current.url) input.value = data.url;
        current = data;
        messages(data.posts);
        const due = Date.parse(data.due);
        const closed = Date.now() >= Date.parse(round.ends_at);
        note.className = data.url || closed ? '' : 'math-missing';
        note.textContent = closed ? 'สิ้นสุดรอบเรียนแล้ว' : !data.url ? 'Offline · ยังไม่มีลิงก์เข้าเรียน'
          : action === 'save' && data.sent ? 'อัปเดตห้องแล้ว · นักเรียนใช้อีเมล Live Classroom ฉบับเดิมได้'
          : 'บันทึกลิงก์แล้ว · ' + (Date.now() < due ? 'ส่งอัตโนมัติ ' + time.format(new Date(due)) + ' น.'
            : data.sent < eligible ? 'รอส่งอัตโนมัติรอบถัดไป' : 'ไม่มีรายการรอส่ง');
        save.textContent = data.url ? 'บันทึกการแก้ไข' : 'บันทึกลิงก์';
        counts.textContent = 'Online ' + online.length + ' คน · ส่งครบ ' + eligible + ' · ไม่ครบ ' +
          (online.length-eligible) + ' · ส่งอีเมลแล้ว ' + data.sent + '/' + eligible;
        if (!closed) timer = setTimeout(() => sync(), 20000);
      }
      buttons();
    }
    input.oninput = buttons;
    text.oninput = buttons;
    offline.onclick = () => {
      if (window.confirm('ซ่อนปุ่มเปิดห้องเดิมบนเว็บและแสดง Offline สำหรับรอบนี้? ห้องประชุมจริงจะไม่ถูกปิด')) sync('offline');
    };
    send.onclick = async () => {
      const msg=text.value.trim();
      if (send.disabled || !msg) return;
      sending=true;
      clearTimeout(timer);
      buttons();
      const {data,error}=await db.rpc('admin_math_announce',{p_slot:slot,p_message:msg});
      sending=false;
      if (error) feedback.textContent = 'ส่งไม่สำเร็จ โปรดตรวจรอบเรียนและใส่ลิงก์ในช่องลิงก์เท่านั้น';
      else {
        text.value='';
        messages(data);
        feedback.textContent='ส่งประกาศแล้ว';
      }
      buttons();
      timer=setTimeout(()=>sync(),20000);
    };
    panel.onsubmit = event => { event.preventDefault(); if (!save.disabled) sync('save'); };
    resend.onclick = () => {
      if (window.confirm('ส่งอีเมล Live Classroom อีกครั้งให้ผู้มีสิทธิ์ทุกคนในรอบนี้?')) sync('resend');
    };
    sync();
  }

  function renderRound(round, host = content) {
    const slot = round.parent_id || round.id;
    viewers.get(slot)?.();
    viewers.delete(slot);
    const section = add(host, 'section');
    section.className = 'operation-round';
    add(section, 'h3', round.title + ' · ' + time.formatRange(new Date(round.starts_at), new Date(round.ends_at)));
    if (round.owners.length) add(section, 'p', 'ผู้รับผิดชอบ · ' + round.owners.join(', '));
    if (document.body.dataset.adminSubject !== 'verbal') zoomPanel(section, round);
    add(section, 'p', round.exam_title ? 'ชุดข้อสอบ · ' + round.exam_title : 'รอบนี้ยังไม่ได้ผูกชุดข้อสอบ');
    // A submitted set with zero correct answers still contributes to the summary.
    const eligible = round.students.filter(student => !student.onsitePending);
    const cohort = eligible.filter(student => student.before_cutoff && student.correct?.length);
    const present = eligible.filter(student => student.checked_in);
    add(section, 'p', 'จอง ' + round.students.length + ' คน · ส่งชุดนี้ทันเวลาและรวมในสรุป ' + cohort.length +
      ' คน · เช็คชื่อแล้ว ' + present.length + ' คน').className = 'admin-summary';
    const cancelled = round.cancelled_students || [];
    if (!round.students.length && !cancelled.length) return;

    const live = round.students.length && document.body.dataset.adminSubject !== 'verbal'
      ? add(section,'div') : null;
    const entries = new Map();
    const roster = table(section, 'รายชื่อนักเรียนที่จอง', ['นักเรียน', 'รูปแบบ', 'ส่งชุดนี้', 'คะแนน', 'ยืนยันนัด', 'ส่งทันเวลา', 'สิทธิ์เข้าเรียน', 'เช็คชื่อ', 'No-show', 'รับทราบ']);
    roster.className = 'operation-roster';
    for (const student of round.students) {
      const row = add(roster, 'tr');
      const wrong = student.correct?.flatMap((correct, i) => correct ? [] : [i + 1]);
      const studentName = add(row, 'th', /[@＠﹫]/.test(student.name) ? 'นักเรียน' : student.name);
      entries.set(student.id,{cell:studentName,row});
      studentName.scope = 'row';
      studentName.dataset.initial = Array.from(studentName.textContent || '–')[0];
      add(row, 'td', { onsite: 'Onsite', online: 'Online' }[student.mode] || '—');
      add(row, 'td', student.submitted_at
        ? time.format(new Date(student.submitted_at)) + (student.before_cutoff ? '' : ' · หลังเวลาสรุป')
        : 'ยังไม่ส่ง');
      add(row, 'td', wrong ? (student.correct.length - wrong.length) + '/' + student.correct.length : '—');
      const response = add(add(row, 'td'), 'span', 'confirmed_at' in student ? 'รอตอบ' : '—');
      if ('confirmed_at' in student) response.className = 'attendance-pending';
      if (student.confirmed_at) {
        response.textContent = 'ยืนยันแล้ว · ' + time.format(new Date(student.confirmed_at));
        response.className = 'attendance-confirmed';
      }
      const { done, required, absent, ready, onsitePending } = student;
      add(row, 'td', required ? done + '/' + required + ' ชุด' : 'ไม่มีชุด');
      const access = add(row, 'td');
      if (student.mode === 'online' || student.mode === 'onsite') {
        add(access, 'span', ready ? 'พร้อมเข้าเรียน' : 'ยังไม่ผ่านเงื่อนไข').className =
          ready ? 'attendance-confirmed' : 'attendance-pending';
      } else access.textContent = '—';
      const blocked = 'Onsite ต้องส่งข้อสอบครบทุกชุดก่อน 16:00 น. จึงจะเช็กชื่อและรับทราบได้';
      const check = add(add(row, 'td'), 'button', student.checked_in ? 'เช็คชื่อแล้ว' : 'เช็คชื่อ');
      check.type = 'button';
      check.className = 'secondary';
      check.setAttribute('aria-pressed', String(!!student.checked_in));
      check.setAttribute('aria-label', (student.checked_in ? 'ยกเลิกการเช็คชื่อ ' : 'เช็คชื่อ ') + student.name);
      check.disabled = typeof student.checked_in !== 'boolean' || (onsitePending && !student.checked_in);
      if (check.disabled) check.title = onsitePending ? blocked : 'รอเปิดใช้ระบบเช็คชื่อ';
      check.addEventListener('click', async () => {
        check.disabled = true;
        const { data, error } = await db.rpc('admin_set_check_in', {
          p_slot: round.parent_id || round.id, p_student: student.id, p_present: !student.checked_in,
        });
        if (!check.isConnected) return;
        if (!error && data === true) return load();
        check.disabled = false;
        status.textContent = 'บันทึกการเช็คชื่อไม่สำเร็จ กรุณาโหลดข้อมูลใหม่';
      });
      const absence = add(row, 'td');
      if (absent == null || student.checked_in || Date.now() < Date.parse(round.ends_at)) {
        absence.textContent = '—';
      } else {
        const mark = add(absence, 'button', absent ? 'ยกเลิก No-show' : 'บันทึก No-show');
        mark.type = 'button';
        mark.className = 'secondary';
        mark.setAttribute('aria-pressed', String(absent));
        mark.onclick = async () => {
          mark.disabled = true;
          const result = await db.rpc('admin_math_absence', {
            p_slot: round.parent_id || round.id, p_student: student.id, p_absent: !absent,
          });
          if (!mark.isConnected) return;
          if (!result.error && result.data === true) return load();
          mark.disabled = false;
          status.textContent = 'บันทึก No-show ไม่สำเร็จ กรุณาโหลดข้อมูลใหม่';
        };
      }
      const action = add(row, 'td');
      if (onsitePending) {
        const acknowledge = add(action, 'button', 'รับทราบ');
        acknowledge.type = 'button';
        acknowledge.disabled = true;
        acknowledge.title = blocked;
      } else if (!student.submitted_at) {
        action.textContent = '—';
      } else if (student.practice_numbers) {
        action.textContent = (student.practice_submitted_at ? 'ส่งแบบฝึกแล้ว' : 'มอบหมายแล้ว') +
          ' · ข้อ ' + student.practice_numbers.join(', ');
      } else if (student.acknowledged_at && !wrong?.length) {
        action.textContent = 'รับทราบแล้ว · ' + time.format(new Date(student.acknowledged_at));
      } else {
        if (wrong?.length && !round.practice_title) {
          action.textContent = 'กรุณาผูกชุดฝึกก่อน';
          continue;
        }
        const button = add(action, 'button', 'รับทราบ');
        button.type = 'button';
        if (wrong?.length) {
          const note = add(action, 'details');
          note.className = 'practice-note';
          add(note, 'summary', 'แบบฝึก ' + wrong.length + ' ข้อ');
          add(note, 'p', 'ข้อ ' + wrong.join(', ') + ' จาก ' + round.practice_title);
        }
        button.setAttribute('aria-label', 'รับทราบผลสอบของ ' + student.name);
        button.addEventListener('click', async () => {
          button.disabled = true;
          const { data, error } = await db.rpc('admin_acknowledge_and_assign_practice', { p_slot: round.id, p_student: student.id });
          if (!button.isConnected) return;
          if (['assigned', 'already_assigned', 'acknowledged'].includes(data)) {
            await load();
          } else {
            button.disabled = false;
            status.textContent = data === 'sets_pending' ? blocked : !error && ['unlinked', 'incomplete'].includes(data)
              ? 'ตรวจการผูกชุดฝึกและคู่ข้อก่อนมอบหมาย'
              : 'บันทึกรับทราบไม่สำเร็จ กรุณาโหลดข้อมูลใหม่แล้วลองอีกครั้ง';
          }
        });
      }
    }
    const cancelledRows = [];
    for (const student of cancelled) {
      const row = add(roster, 'tr');
      cancelledRows.push(row);
      add(row, 'th', /[@＠﹫]/.test(student.name) ? 'นักเรียน' : student.name).scope = 'row';
      add(row, 'td', { onsite: 'Onsite', online: 'Online' }[student.mode] || '—');
      add(row, 'td', '—');
      add(row, 'td', '—');
      add(row, 'td', 'ยกเลิกแล้ว · ' + time.format(new Date(student.cancelled_at))).className = 'attendance-cancelled';
      add(row, 'td', '—');
      add(row, 'td', '—');
    }
    if (live) viewers.set(slot,staffPeople(db,round,live,entries,cancelledRows));
    add(section, 'h4', 'นักเรียนที่เช็คชื่อแล้ว · ' + present.length + ' คน');
    if (present.length) {
      add(section, 'p', present.map(student => student.name + (student.submitted_at ? '' : ' (ยังไม่ส่งข้อสอบ)')).join(', '));
    }
    const respondents = present.filter(student => student.correct?.length);
    if (round.questions && respondents.length) {
      attendanceChart(section, respondents, round.questions);
    } else if (round.questions) {
      add(section, 'p', 'ยังไม่มีผู้มาเรียนที่ส่งคำตอบสำหรับแสดงกราฟ').className = 'muted';
    }
    if (round.questions && cohort.length) {
      const early = add(section, 'details');
      add(early, 'summary', 'ข้อที่ตอบผิดจากผู้ส่งก่อน 16:00 น. · ' + cohort.length + ' คน');
      wrongAnswers(early, 'ข้อที่นักเรียนตอบผิดจากคำตอบที่ส่งก่อน 16:00 น.', cohort, round.questions);
    }
  }

  async function load() {
    const request = ++version;
    stopViewers();
    content.replaceChildren();
    status.textContent = 'กำลังโหลดข้อมูลวันนี้…';
    const [{ data, error }, { data: absences }] = await Promise.all([
      db.rpc('admin_operations_today'), db.rpc('admin_math_absences'),
    ]);
    if (request !== version) return;
    if (error || !data) {
      status.textContent = 'โหลด Operation ไม่สำเร็จ กรุณาลองใหม่';
      return;
    }
    status.textContent = 'วันที่ ' + data.day.split('-').reverse().join('/') + ' · เวลาไทย';
    status.textContent += absences ? ' · No-show วันนี้ ' + absences.today.length +
      ' ครั้ง · สะสม ' + absences.total + ' ครั้ง' : ' · โหลดสถิติ No-show ไม่สำเร็จ';
    if (!data.rounds.length) add(content, 'p', 'วันนี้ไม่มีรอบที่จัดเรียน');
    const groups = new Map();
    for (const round of data.rounds) {
      const key = round.parent_id || round.id;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(round);
    }
    for (const rounds of groups.values()) {
      const units = rounds.filter(unit => unit.exam_title || unit.questions);
      for (const round of rounds) {
        for (const student of round.students) {
          student.required = units.length;
          student.done = units.filter(unit => unit.students.some(s =>
            s.id === student.id && s.submitted_at && s.before_cutoff)).length;
          student.ready = student.required > 0 && student.done === student.required;
          student.onsitePending = student.mode === 'onsite' && !student.ready;
          student.absent = absences?.today.some(a =>
            a.slot === (round.parent_id || round.id) && a.student === student.id);
        }
      }
      if (rounds.length === 1) { renderRound(rounds[0]); continue; }
      rounds.sort((a,b) => a.ordinal - b.ordinal);
      const choices = add(content, 'div');
      const host = add(content, 'div');
      for (const round of rounds) {
        const pick = add(choices, 'button', 'ชุดที่ ' + round.ordinal + ' · ' + round.exam_title);
        pick.type = 'button';
        pick.onclick = () => {
          for (const b of choices.children) b.className = b === pick ? 'primary' : 'secondary';
          host.replaceChildren();
          renderRound(round, host);
        };
      }
      choices.firstChild.click();
    }
  }

  root.querySelector('button').addEventListener('click', load);
  return { load, clear() { version++; stopViewers(); content.replaceChildren(); status.textContent = ''; } };
}
