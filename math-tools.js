export function instructions(body, data, set, add) {
  const en = document.documentElement.lang === 'en';
  const count = data.question_count ?? data.questions?.length;
  const card = add(body, 'section');
  card.className = 'math-intro';
  const title = en ? 'Before you begin' : 'คำแนะนำก่อนเริ่มสอบ';
  add(card, 'h3', set ? title + (en ? ' · Set ' : ' · ชุดที่ ') + set : title);
  const stats = add(card, 'div');
  if (count) add(stats, 'b', count + (en ? (count === 1 ? ' question' : ' questions') : ' ข้อ'));
  const time = add(stats, 'b');
  const recommended = data.duration_minutes && data.math_timer;
  if (data.duration_minutes) time.textContent = (recommended ? (en ? 'Suggested time · ' : 'เวลาแนะนำ ') : '') +
    data.duration_minutes + (en ? ' minutes' : ' นาที');
  const list = add(card, 'ul');
  add(list, 'li', en ? 'Prepare blank scratch paper and a pencil.' : 'เตรียมกระดาษเปล่าและดินสอสำหรับทดเลข');
  add(list, 'li', en ? 'Use Reference for formulas and Desmos for calculations.' : 'กด Reference เพื่อดูสูตร และกด Desmos เพื่อใช้เครื่องคิดเลข');
  if (recommended) {
    const extra = data.duration_minutes / 2;
    add(stats, 'b', en ? 'Extra time · +' + extra + ' min' : 'ขอเพิ่มได้ ' + extra + ' นาที');
    add(list, 'li', en ? 'The clock counts up from 00:00, even if you leave. At the suggested time, the exam pauses for up to 30 seconds.'
      : 'เวลานับขึ้นจาก 00:00 แม้ออกจากหน้าสอบ เมื่อครบเวลาแนะนำ ข้อสอบจะพักให้ตัดสินใจ 30 วินาที');
    add(list, 'li', en ? 'Submit now or request extra time once. The clock turns red and resumes when you request it.'
      : 'เลือกส่งทันทีหรือขอเวลาเพิ่มได้ครั้งเดียว เมื่อกดขอ เวลาจะนับต่อเป็นสีแดง');
    add(list, 'li', en ? 'If you do not choose, extra time ends, or it is 4:00 PM on the class date (Thailand time), saved answers are submitted automatically. Unanswered questions count as Blank.'
      : 'ถ้าไม่เลือก หมดเวลาเพิ่ม หรือถึง 16:00 น. ของวันเรียน (เวลาไทย) ระบบจะส่งคำตอบที่บันทึกไว้ทันที ข้อที่เว้นนับเป็น Blank');
  } else {
    add(list, 'li', en ? 'Answer every question and submit before time runs out.' : 'ตอบให้ครบทุกข้อและกดส่งก่อนหมดเวลา');
  }
  if (data.duration_minutes && !recommended) add(list, 'li', en ? 'After you start, the timer keeps running even if you leave.' : 'หลังเริ่มสอบ เวลาจะเดินต่อแม้ออกจากหน้าสอบ');
  return left => {
    if (!data.duration_minutes) time.textContent = (en ? 'Time left · ' : 'เวลาที่เหลือ ') +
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
