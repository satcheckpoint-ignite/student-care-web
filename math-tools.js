export const firstRequired = () => document.documentElement.lang === 'en'
  ? 'Please submit Set 1 first.' : 'กรุณาส่งคำตอบชุดที่ 1 ก่อน';

export function mathSetTabs(parent, slot, data, add, running = false) {
  if (!slot?.mathSets) return;
  const en = document.documentElement.lang === 'en';
  const tabs = add(parent, 'div');
  tabs.className = 'math-set-tabs';
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', en ? 'Exam sets' : 'ชุดข้อสอบ');
  const states = en
    ? { early: 'Not open yet', ready: 'Not started', open: 'In progress', submitted: 'Submitted',
        expired: 'Time is up', closed: 'Closed', removed: 'Removed' }
    : { early: 'ยังไม่เปิดสอบ', ready: 'ยังไม่เริ่ม', open: 'กำลังทำ', submitted: 'ส่งคำตอบแล้ว',
        expired: 'หมดเวลา', closed: 'ปิดรับคำตอบแล้ว', removed: 'ข้อสอบถูกลบ' };
  slot.mathSets.forEach((saved, i) => {
    const active = slot.setNumber === i + 1;
    const item = active ? data : saved;
    const locked = i === 1 && (slot.mathSets[0].status !== 'submitted' || item.status === 'locked');
    const done = item.status === 'submitted';
    const pending = !running && item.status === 'open' && !item.deadline;
    const card = add(tabs, running ? 'div' : 'button');
    card.className = 'math-set-tab';
    if (active) card.setAttribute('aria-current', 'step');
    if (locked) card.classList.add('is-locked');
    if (done) card.classList.add('is-done');
    if (!running) {
      card.type = 'button';
      card.disabled = locked || active;
      if (!card.disabled) card.onclick = () => slot.pickSet(i);
    }
    add(card, 'span', done ? '✓' : String(i+1)).setAttribute('aria-hidden','true');
    const text = add(card, 'span');
    add(text, 'b', item.title || (en ? 'Math exam' : 'ข้อสอบ Math'));
    const state = locked || (item.math_timer?.extended_at && !done) ? ''
      : states[pending ? 'ready' : item.status] || '';
    const caption = add(text, 'small', (en ? 'Set ' : 'ชุดที่ ') + (i+1) + (state ? ' ' + state : ''));
    if (locked) {
      const lock = add(caption, 'span');
      lock.className = 'math-set-lock';
      lock.setAttribute('role', 'img');
      lock.setAttribute('aria-label', firstRequired());
      lock.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></svg>';
    }
    if (!locked && item.status === 'ready' && item.duration_minutes) {
      add(card, 'em', item.duration_minutes + (en ? ' min' : ' นาที'));
    }
  });
}

export function instructions(body, data, set, add) {
  const en = document.documentElement.lang === 'en';
  const count = data.question_count ?? data.questions?.length;
  const name = data.title?.replace(/^Checkpoint(?: Math)?\s*[:·]\s*/i,'');
  add(body, 'div', 'Checkpoint Math' + (name ? ': ' + name : '')).className = 'math-exam-name';
  if (set) add(body, 'h3', en ? 'Set ' + set + ' of 2' : 'ชุดที่ ' + set + ' จาก 2 ชุด').className = 'math-set-number';
  const card = add(body, 'section');
  card.className = 'math-intro';
  add(card, 'h3', en ? 'Before you begin' : 'คำแนะนำก่อนเริ่มสอบ');
  const stats = add(card, 'div');
  if (count) add(stats, 'b', count + (en ? (count === 1 ? ' question' : ' questions') : ' ข้อ'));
  const time = add(stats, 'b');
  if (data.duration_minutes) time.textContent = (en ? 'Time limit ' : 'เวลาที่กำหนด ') +
    data.duration_minutes + (en ? ' min' : ' นาที');
  add(add(card, 'ul'), 'li', en ? 'Prepare blank scratch paper and a pencil.' : 'เตรียมกระดาษเปล่าและดินสอสำหรับทดเลข');
  const onsite = data.resources?.mode === 'onsite';
  if (onsite || (set && data.resources?.mode === 'online')) {
    const notice = add(card, 'p');
    notice.className = 'math-online-notice';
    notice.id = 'math-online-notice';
    notice.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 4.2a2 2 0 0 1 3.4 0l8.2 14.1a1.8 1.8 0 0 1-1.6 2.7H3.7a1.8 1.8 0 0 1-1.6-2.7zM12 9v5m0 3v.1"/></svg>';
    const deadline = new Intl.DateTimeFormat(en ? 'en-US' : 'th-TH', {
      timeZone:'Asia/Bangkok', hour:en ? 'numeric' : '2-digit', minute:'2-digit', hour12:en,
    }).format(new Date(data.closes_at));
    const message = add(notice, 'span', set
      ? (en ? 'Submit both sets ' : 'กรุณาส่งข้อสอบให้ครบทั้ง 2 ชุด')
      : (en ? 'Submit your exam ' : 'กรุณาส่งข้อสอบ'));
    add(message, 'strong', en ? 'before ' + deadline : 'ก่อน ' + deadline + ' น.');
    if (onsite) {
      message.append(en
        ? ' (Thailand time) on the day of class for handouts, check-in and instructor acknowledgement. Otherwise, you may still attend in person to listen.'
        : ' ของวันเรียน เพื่อดาวน์โหลดเอกสารและให้ผู้สอนเช็กชื่อและรับทราบผลสอบ หากส่งไม่ครบยังมานั่งฟังได้');
    } else {
      message.append(en ? ' (Thailand time) on the day of class to join online.' : ' ของวันเรียน เพื่อรับสิทธิ์เข้าเรียน Online');
    }
  }
  return left => {
    if (!data.duration_minutes) time.textContent = (en ? 'Time left ' : 'เวลาที่เหลือ ') +
      Math.max(0, Math.ceil(left / 60000)) + (en ? ' min' : ' นาที');
  };
}

const directions = `
  <summary>Student-produced response directions</summary>
  <ul>
    <li>If you find <b>more than one correct answer</b>, enter only one answer.</li>
    <li>You can enter up to 5 characters for a <b>positive answer</b> and up to 6 characters (including the negative sign) for a <b>negative answer</b>.</li>
    <li>If your answer is a <b>fraction</b> that doesn’t fit in the provided space, enter the decimal equivalent.</li>
    <li>If your answer is a <b>decimal</b> that doesn’t fit in the provided space, enter it by truncating or rounding at the fourth digit.</li>
    <li>If your answer is a <b>mixed number</b> (such as 3½), enter it as an improper fraction (7/2) or its decimal equivalent (3.5).</li>
    <li>Don’t enter <b>symbols</b> such as a percent sign, comma, or dollar sign.</li>
  </ul>
  <table><caption>Examples</caption>
    <thead><tr><th>Answer</th><th>Acceptable ways to enter answer</th><th>Unacceptable: will NOT receive credit</th></tr></thead>
    <tbody>
      <tr><td>7/2</td><td><code>7/2</code><code>3.5</code><code>3.50</code></td><td><code>31/2</code><code>3 1/2</code></td></tr>
      <tr><td>2/3</td><td><code>2/3</code><code>.6666</code><code>.6667</code><code>0.666</code><code>0.667</code></td><td><code>0.66</code><code>.66</code><code>0.67</code><code>.67</code></td></tr>
      <tr><td>−1/3</td><td><code>-1/3</code><code>-.3333</code><code>-0.333</code></td><td><code>-.33</code><code>-0.33</code></td></tr>
    </tbody>
  </table>`;

export function mathTools({desk, tools, calc, add, action, calculator}) {
  const guide = add(desk, 'details');
  guide.lang = 'en';
  guide.className = 'math-directions';
  guide.innerHTML = directions;
  const ref = add(desk, 'section');
  ref.className = 'math-reference';
  ref.lang = 'en';
  ref.hidden = true;
  const toggle = action(tools, 'Reference', () => show(ref.hidden));
  calc.after(toggle);
  toggle.setAttribute('aria-expanded', 'false');
  const head = add(ref, 'div');
  add(head, 'strong', 'Reference Sheet');
  const collapse = action(head, 'Collapse', () => {
    content.hidden = !content.hidden;
    collapse.textContent = content.hidden ? 'Expand' : 'Collapse';
    collapse.setAttribute('aria-expanded', String(!content.hidden));
  });
  const close = action(head, '×', () => show(false));
  close.setAttribute('aria-label','Close reference sheet');
  const content = add(ref, 'section');
  content.tabIndex = 0;
  const picture = action(content, '', () => {
    const zoom = picture.classList.toggle('zoom');
    picture.setAttribute('aria-pressed', String(zoom));
  }, 'formula-image');
  picture.setAttribute('aria-label', 'Zoom reference sheet');
  picture.setAttribute('aria-pressed', 'false');
  const image = add(picture, 'img');
  image.src = './math-reference.png';
  image.alt = 'Geometry formulas for circles, rectangles, triangles, special right triangles, rectangular prisms, cylinders, spheres, cones, and pyramids. A circle has 360 degrees or 2π radians. Triangle angles total 180 degrees.';
  function show(on) {
    ref.hidden = !on;
    toggle.setAttribute('aria-expanded', String(on));
    if (on) {
      if (calc.getAttribute('aria-pressed') === 'true') calculator(false);
      content.hidden = false;
      collapse.textContent = 'Collapse';
      collapse.setAttribute('aria-expanded', 'true');
      collapse.focus({preventScroll:true});
    } else toggle.focus({preventScroll:true});
  }
  ref.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); show(false); }
  });
  function setQuestion(question) {
    guide.hidden = question.kind !== 'grid';
    guide.open = !guide.hidden;
    guide.scrollTop = 0;
    closeReference();
  }
  function closeReference() {
    if (!ref.hidden) show(false);
  }
  return {setQuestion, closeReference};
}
