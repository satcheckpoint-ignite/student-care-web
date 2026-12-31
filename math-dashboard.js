// Read-only snapshots. The existing exam dialog rechecks the release window,
// membership and set order on the server before it offers Start.
function unit(data) {
  const { status, duration_minutes, deadline, math_timer: clock } = data;
  return {
    status, minutes: duration_minutes, deadline,
    started: !!(clock?.started_at || deadline),
    pending: ['closed','expired'].includes(status) && clock?.revision != null,
    decision: !clock?.extended_at && clock?.recommended_until,
    answered: clock?.draft?.answers?.filter(a => a != null && String(a).trim() !== '').length ?? (clock?.started_at ? 0 : null),
    count: data.questions?.length,
  };
}

export async function readMathDashboard(db, row) {
  const read = async id => {
    const { data, error } = await db.rpc('slot_exam', { p_slot_id: id });
    return error || !data || ['none','denied','removed'].includes(data.status) ? null : data;
  };
  const first = await read(row.slot_id);
  if (!first) return null;
  const offset = Date.parse(first.server_now) - Date.now();
  const sets = [unit(first)];
  if (first.second_slot_id) {
    const second = await read(first.second_slot_id);
    if (!second) return null;
    sets.push(unit(second));
  }
  if (row.required > sets.length) return null;
  const onsite = first.resources?.mode === 'onsite' && first.resources.unlocked === true ? first.resources : null;
  return { sets, opens: first.opens_at, closes: first.closes_at, offset: offset || 0, onsite };
}

export function examStage(info, now = Date.now() + info.offset) {
  const next = info.sets.findIndex(s => s.status !== 'submitted');
  if (next < 0) return 'done';
  const set = info.sets[next];
  if (now >= Date.parse(info.closes) || ['expired','closed'].includes(set.status)) return 'expired';
  if (now < Date.parse(info.opens) || set.status === 'early') return 'early';
  if (set.status === 'open' && set.started) return 'work';
  if (!['ready','open'].includes(set.status)) return null;
  return next ? 'second' : 'ready';
}

const text = (th, en) => document.documentElement.lang === 'en' ? en : th;
function stamp(iso) {
  if (!iso) return '';
  const at = new Date(iso);
  const day = at.toLocaleDateString(text('th-TH','en-GB'), {
    timeZone: 'Asia/Bangkok', day: 'numeric', month:'short',
  });
  return day + ' ' + at.toLocaleTimeString('en-GB', {
    timeZone:'Asia/Bangkok', hour:'2-digit', minute:'2-digit', hourCycle:'h23',
  }) + text(' น.', '');
}

function add(parent, tag, value, name) {
  const node = document.createElement(tag);
  if (name) node.className = name;
  if (value != null) node.textContent = value;
  parent.append(node);
  return node;
}

const icons = {
  early: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  expired: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  done: '<path d="m4 12 5 5L20 6"/>',
  arrow: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
};

export function setExamAction(button, info, open, note) {
  const stage = info && examStage(info);
  button.classList.toggle('exam-action', !!stage);
  button.disabled = stage === 'early' || stage === 'expired';
  button.onclick = button.disabled ? null : () => open(stage === 'done');
  button.removeAttribute('title');
  delete button.dataset.stage;
  if (!stage) {
    button.textContent = text('ข้อสอบและข้อมูลเข้าเรียน','Exam and class details');
    return;
  }
  button.dataset.stage = stage;
  const n = info.sets.length;
  const submitted = info.sets.filter(s => s.status === 'submitted').length;
  const count = submitted + '/' + n + text(' ชุด', n === 1 ? ' set' : ' sets');
  const label = {
    early: text('เปิดสอบ ', 'Opens ') + stamp(info.opens),
    ready: text('เริ่มทำข้อสอบ', 'Start exam'),
    work: text('ทำข้อสอบต่อ', 'Resume exam'),
    second: text('เริ่มทำข้อสอบชุดที่ 2', 'Start Set 2'),
    done: text('ส่งข้อสอบครบแล้ว', 'Submitted') + ' (' + count + ')',
    expired: text('หมดเวลาส่งข้อสอบ', 'Submission closed'),
  }[stage];
  const icon = document.createElementNS('http://www.w3.org/2000/svg','svg');
  icon.setAttribute('aria-hidden','true');
  icon.setAttribute('viewBox','0 0 24 24');
  icon.innerHTML = '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    (icons[stage] || icons.arrow) + '</g>';
  button.replaceChildren();
  add(button, 'span', label);
  if (icons[stage]) button.prepend(icon);
  else button.append(icon);
  if (stage === 'done') button.title = text('ดูคะแนนสอบ', 'View scores');
  if (!note) return;
  const due = text('ส่งก่อน ', 'Due by ') + stamp(info.closes);
  const active = info.sets[submitted];
  let progress = text('ข้อสอบ ' + n + ' ชุด', n + (n === 1 ? ' set' : ' sets'));
  if (stage === 'work') {
    progress = text('ชุดที่ ', 'Set ') + (submitted + 1);
    if (Date.parse(active.decision) <= Date.now() + info.offset) {
      progress += text(' · รอเลือกส่งหรือขอเวลาเพิ่ม', ' · Submit or request more time');
    } else if (active.count && active.answered != null) {
      progress += text(' · ตอบแล้ว ', ' · Answered ') + active.answered + '/' + active.count + text(' ข้อ','');
    }
  }
  if (stage === 'second' || stage === 'expired') progress = text('ส่งแล้ว ', 'Submitted ') + count;
  note.textContent = stage === 'done' ? text('แตะเพื่อดูคะแนนสอบ', 'Tap to view scores')
    : progress + ' · ' + (stage === 'expired' ? text('ไม่สามารถเข้าติวรอบนี้ได้','Not eligible for this class') : due);
}

export function describeMathExam(panel, info) {
  panel.replaceChildren();
  panel.hidden = !info;
  if (!info) return;
  const n = info.sets.length;
  const summary = add(panel, 'div', null, 'app-summary');
  add(summary, 'strong', text('ข้อสอบ ' + n + ' ชุด', n + (n === 1 ? ' exam set' : ' exam sets')));
  const minutes = value => value + text(' นาที',' min');
  if (n > 1 && info.sets.every(s => s.minutes > 0)) {
    const total = minutes(info.sets.reduce((sum, s) => sum + Number(s.minutes), 0));
    add(summary, 'span', text('รวม ', 'Total ') + total);
  }
  const list = add(panel, 'div', null, 'app-sets');
  info.sets.forEach((s, i) => {
    const el = add(list, 'span', null, 'app-unit');
    add(el, 'span', (s.status === 'submitted' ? '✓ ' : '') + text('ชุดที่ ', 'Set ') + (i + 1));
    add(el, 'strong', s.minutes > 0 ? minutes(s.minutes) : text('ไม่กำหนดเวลา', 'Untimed'));
  });
  const dates = add(panel, 'div', null, 'app-dates');
  const ready = ['ready','work','second'].includes(examStage(info));
  const start = add(dates, 'span', null, ready ? 'ready' : '');
  add(start, 'span', ready ? text('เปิดสอบแล้ว','Open now') : text('เปิดสอบ','Opens'));
  add(start, 'strong', stamp(info.opens));
  const end = add(dates, 'span', null, 'app-due');
  add(end, 'span', text('ส่งก่อน','Submit before'));
  add(end, 'strong', stamp(info.closes));
}
