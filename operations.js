export function createOperations(db) {
  const root = document.getElementById('operations');
  const content = root.querySelector('.operation-content');
  const status = root.querySelector('[role="status"]');
  const time = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const percent = new Intl.NumberFormat('th-TH', { style: 'percent', maximumFractionDigits: 1 });
  let version = 0;

  function add(parent, tag, text = '') {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.append(element);
    return element;
  }

  function table(parent, caption, columns) {
    const container = add(parent, 'div');
    container.className = 'operation-table';
    const table = add(container, 'table');
    add(table, 'caption', caption);
    const header = add(add(table, 'thead'), 'tr');
    for (const column of columns) add(header, 'th', column).scope = 'col';
    return add(table, 'tbody');
  }

  function wrongAnswers(section, caption, students, questions) {
    const summary = table(section, caption, ['ข้อ', 'ตอบผิด / ผู้ส่ง', 'นักเรียนที่ตอบผิด', 'ร้อยละ']);
    for (let i = 0; i < questions; i++) {
      const row = add(summary, 'tr');
      const answers = students.filter(student => typeof student.correct?.[i] === 'boolean');
      const wrong = answers.filter(student => !student.correct[i]);
      add(row, 'th', String(i + 1)).scope = 'row';
      add(row, 'td', wrong.length + '/' + answers.length);
      add(row, 'td', wrong.map(student => student.name).join(', ') || '—');
      add(row, 'td', answers.length ? percent.format(wrong.length / answers.length) : '—');
    }
  }

  function renderRound(round) {
    const section = add(content, 'section');
    section.className = 'operation-round';
    add(section, 'h3', round.title + ' · ' + time.formatRange(new Date(round.starts_at), new Date(round.ends_at)));
    if (round.owners.length) add(section, 'p', 'ผู้รับผิดชอบ · ' + round.owners.join(', '));
    add(section, 'p', round.exam_title ? 'ชุดข้อสอบ · ' + round.exam_title : 'รอบนี้ยังไม่ได้ผูกชุดข้อสอบ');
    const cohort = round.students.filter(student => student.before_cutoff && student.correct?.length);
    add(section, 'p', 'จอง ' + round.students.length + ' คน · ส่งก่อน 16:30 น. ' + cohort.length + ' คน');
    const cancelled = round.cancelled_students || [];
    if (!round.students.length && !cancelled.length) return;

    const roster = table(section, 'รายชื่อนักเรียนที่จอง', ['นักเรียน', 'รูปแบบ', 'ส่งข้อสอบ', 'คะแนน', 'Confirm ไหม', 'เช็คชื่อ', 'รับทราบ']);
    roster.className = 'operation-roster';
    for (const student of round.students) {
      const row = add(roster, 'tr');
      const wrong = student.correct?.flatMap((correct, i) => correct ? [] : [i + 1]);
      add(row, 'th', student.name).scope = 'row';
      add(row, 'td', { onsite: 'Onsite', online: 'Online' }[student.mode] || '—');
      add(row, 'td', student.submitted_at
        ? time.format(new Date(student.submitted_at)) + (student.before_cutoff ? '' : ' · หลังเวลาสรุป')
        : 'ยังไม่ส่ง');
      add(row, 'td', wrong ? (student.correct.length - wrong.length) + '/' + student.correct.length : '—');
      const response = add(row, 'td', 'confirmed_at' in student ? 'รอตอบ' : '—');
      if (student.confirmed_at) {
        response.textContent = 'ยืนยันแล้ว · ' + time.format(new Date(student.confirmed_at));
        response.className = 'attendance-confirmed';
      }
      const check = add(add(row, 'td'), 'button', student.checked_in ? 'เช็คชื่อแล้ว' : 'เช็คชื่อ');
      check.type = 'button';
      check.className = 'secondary';
      check.setAttribute('aria-pressed', String(!!student.checked_in));
      check.setAttribute('aria-label', (student.checked_in ? 'ยกเลิกการเช็คชื่อ ' : 'เช็คชื่อ ') + student.name);
      check.disabled = typeof student.checked_in !== 'boolean';
      if (check.disabled) check.title = 'รอเปิดใช้ระบบเช็คชื่อ';
      check.addEventListener('click', async () => {
        check.disabled = true;
        const { data, error } = await db.rpc('admin_set_check_in', {
          p_slot: round.id, p_student: student.id, p_present: !student.checked_in,
        });
        if (!check.isConnected) return;
        if (!error && data === true) return load();
        check.disabled = false;
        status.textContent = 'บันทึกการเช็คชื่อไม่สำเร็จ กรุณาโหลดข้อมูลใหม่';
      });
      const action = add(row, 'td');
      if (!student.submitted_at) {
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
        if (wrong?.length) add(action, 'p', 'แบบฝึกข้อ ' + wrong.join(', ') + ' จาก ' + round.practice_title).className = 'practice-note';
        button.setAttribute('aria-label', 'รับทราบผลสอบของ ' + student.name);
        button.addEventListener('click', async () => {
          button.disabled = true;
          const { data, error } = await db.rpc('admin_acknowledge_and_assign_practice', { p_slot: round.id, p_student: student.id });
          if (!button.isConnected) return;
          if (['assigned', 'already_assigned', 'acknowledged'].includes(data)) {
            await load();
          } else {
            button.disabled = false;
            status.textContent = !error && ['unlinked', 'incomplete'].includes(data)
              ? 'ตรวจการผูกชุดฝึกและคู่ข้อก่อนมอบหมาย'
              : 'บันทึกรับทราบไม่สำเร็จ กรุณาโหลดข้อมูลใหม่แล้วลองอีกครั้ง';
          }
        });
      }
    }
    for (const student of cancelled) {
      const row = add(roster, 'tr');
      add(row, 'th', student.name).scope = 'row';
      add(row, 'td', { onsite: 'Onsite', online: 'Online' }[student.mode] || '—');
      add(row, 'td', '—');
      add(row, 'td', '—');
      add(row, 'td', 'ยกเลิกแล้ว · ' + time.format(new Date(student.cancelled_at))).className = 'attendance-cancelled';
      add(row, 'td', '—');
      add(row, 'td', '—');
    }
    const present = round.students.filter(student => student.checked_in);
    add(section, 'h4', 'นักเรียนที่เช็คชื่อแล้ว · ' + present.length + ' คน');
    if (present.length) {
      add(section, 'p', present.map(student => student.name + (student.submitted_at ? '' : ' (ยังไม่ส่งข้อสอบ)')).join(', '));
      if (round.questions && present.some(student => student.correct?.length)) {
        wrongAnswers(section, 'ข้อที่ผู้มาเรียนตอบผิด', present, round.questions);
      }
    }
    if (round.questions && cohort.length) {
      wrongAnswers(section, 'ข้อที่นักเรียนตอบผิดจากคำตอบที่ส่งก่อน 16:30 น.', cohort, round.questions);
    }
  }

  async function load() {
    const request = ++version;
    content.replaceChildren();
    status.textContent = 'กำลังโหลดข้อมูลวันนี้…';
    const { data, error } = await db.rpc('admin_operations_today');
    if (request !== version) return;
    if (error || !data) {
      status.textContent = 'โหลด Operation ไม่สำเร็จ กรุณาลองใหม่';
      return;
    }
    status.textContent = 'วันที่ ' + data.day.split('-').reverse().join('/') + ' · เวลาไทย';
    if (!data.rounds.length) add(content, 'p', 'วันนี้ไม่มีรอบเรียนในปฏิทิน');
    for (const round of data.rounds) renderRound(round);
  }

  root.querySelector('button').addEventListener('click', load);
  return { load, clear() { version++; content.replaceChildren(); status.textContent = ''; } };
}
