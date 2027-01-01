const text = (th, en) => document.documentElement.lang === 'en' ? en : th;
function add(parent, tag, value = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  parent.append(node);
  return node;
}

// A heading can be a separate row, repeated per file, or left blank on subsequent rows.
export function groupPapers(rows) {
  const tips = [], groups = new Map();
  let heading = '';
  for (const row of rows) {
    heading = String(row.heading || '').trim() || heading;
    const url = String(row.url || '').trim();
    const link = /^https?:\/\//i.test(url);
    const note = String(row.note || '').trim();
    if (!link && !note) continue;
    if (!link && !groups.size && !/^\d{4}$/.test(heading)) {
      tips.push(note);
      continue;
    }
    if (!groups.has(heading)) groups.set(heading, []);
    const title = String(row.title || heading).replace(/^\s*▶\uFE0F?\s*/, '').trim();
    groups.get(heading).push({ title, url: link ? url : '', note });
  }
  const years = [...groups.keys()].filter(key => /^\d{4}$/.test(key)).sort().reverse();
  return { tips, groups, years };
}

const bookIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14"/></svg>';

// A Bluebook folder may have its own heading, or be a single named link under a year.
export function studentCollections(rows) {
  const blue = /blue[\s-]*book/i;
  const { tips, groups, years } = groupPapers(rows);
  const solutions = [], collections = [];
  for (const key of [...years, ...[...groups.keys()].filter(key => !years.includes(key))]) {
    const files = [];
    for (const row of groups.get(key)) {
      if (blue.test(key) || blue.test(row.title)) solutions.push(row);
      else files.push(row);
    }
    if (files.length) collections.push({ key, files });
  }
  if (solutions.length) collections.push({ key: 'bluebook', files: solutions, bluebook: true });
  // The bilingual steps below replace the original single paragraph from the sheet.
  const notes = tips.filter(tip => !(/Digital SAT/i.test(tip) && /Desmos/i.test(tip) && /เฉลย/.test(tip)));
  return { collections, notes };
}

function practiceGuide(target, notes, open) {
  const guide = add(target, 'details', '', 'paper-guide');
  guide.open = !!open;
  add(guide, 'summary', text('แนะนำวิธีฝึกก่อนเริ่มทำ', 'How to practice'));
  const list = add(guide, 'ol');
  const steps = [
    [text('เริ่มจากข้อสอบ 2 ปีล่าสุด', 'Start with the two most recent years'),
      text('ทำข้อสอบ Digital SAT ของทั้งสองปีให้ครบก่อน เพราะโจทย์บางแนวออกซ้ำ', 'Complete both years of Digital SAT papers first. Similar questions may appear again.')],
    [text('จับเวลาเหมือนสอบจริง', 'Practice under timed conditions'),
      text('ทำให้ครบ 22 ข้อต่อ Module ภายใน 35 นาที แล้วดูว่าข้อไหนใช้เวลามากหรือยังไม่แม่น', 'Allow 35 minutes for the 22 questions in each module. Note where you slow down or feel unsure.')],
    [text('ฝึกใช้เครื่องคิดเลขและ Desmos', 'Get comfortable with your tools'),
      text('ลองใช้ทั้งสองอย่างให้คล่องก่อนวันสอบ', 'Practice using both your calculator and Desmos as you work through the questions.')],
    [text('ทบทวนทุกข้อที่ผิด', 'Review every mistake'),
      text('อ่านเฉลยละเอียด แล้วลองทำซ้ำด้วยตัวเอง', 'Read the full solution and try the question again until you understand the reasoning.')],
    [text('ถ้ายังมีข้อสงสัย ถามพี่ได้เลย', 'Ask your tutor for help'),
      text('บอกปี เดือน และเลขข้อที่อยากให้พี่ช่วยอธิบาย', 'Include the year, month and question number so your tutor can find the question.')]
  ];
  for (const [title, detail] of steps) {
    const step = add(add(list, 'li'), 'div');
    add(step, 'strong', title);
    add(step, 'span', detail);
  }
  for (const note of notes) add(guide, 'p', note, 'paper-note');
  return guide;
}

function studentPapers(target, rows, { selected, guideOpen }) {
  const { collections, notes } = studentCollections(rows);
  if (!collections.length) return false;
  const controls = add(target, 'div', '', 'paper-controls');
  const heading = add(controls, 'h2', text('เลือกชุดข้อสอบ', 'Choose a collection'));
  heading.id = 'paper-years';
  const sources = add(controls, 'div', '', 'paper-sources');
  sources.setAttribute('role', 'group');
  sources.setAttribute('aria-labelledby', heading.id);
  const years = add(sources, 'div', '', 'paper-years');
  const guide = practiceGuide(target, notes, guideOpen);
  let active;
  const tabs = collections.map(({ key, files, bluebook }, index) => {
    const id = bluebook || /^\d{4}$/.test(key) ? key : 'extra-' + index;
    const tab = add(bluebook ? sources : years, 'button', '', bluebook ? 'pp-blue' : 'pp-tab');
    tab.id = 'paper-tab-' + id;
    tab.type = 'button';
    const page = add(target, 'section', '', 'pp-page');
    page.id = 'paper-list-' + id;
    page.hidden = true;
    tab.setAttribute('aria-controls', page.id);
    tab.setAttribute('aria-pressed', 'false');
    page.setAttribute('aria-labelledby', tab.id);
    if (bluebook) {
      tab.innerHTML = bookIcon;
      tab.append(text('เฉลย Bluebook', 'Bluebook solutions'));
      const banner = add(page, 'div', '', 'blue-title');
      banner.innerHTML = bookIcon;
      const copy = add(banner, 'div');
      add(copy, 'h3', text('รวมเฉลย Bluebook', 'Bluebook solutions'));
      add(copy, 'p', text('เฉลยข้อสอบฝึกทำ SAT Math ใน Bluebook', 'Answer explanations for SAT Math practice tests in Bluebook.'));
    } else tab.textContent = key || text('ข้อสอบเก่า', 'Past papers');
    for (const row of files) {
      if (row.url) paperLink(page, row, true, bluebook);
      if (row.note) add(page, 'p', row.note, 'paper-note');
    }
    tab.onclick = () => {
      if (active) {
        active.tab.setAttribute('aria-pressed', 'false');
        active.page.hidden = true;
      }
      tab.setAttribute('aria-pressed', 'true');
      guide.hidden = !!bluebook;
      page.hidden = false;
      active = { tab, page };
    };
    return tab;
  });
  years.hidden = !years.childElementCount;
  (tabs.find(tab => tab.id === selected) || tabs[0]).click();
  return true;
}

function paperLink(parent, row, student, bluebook = false) {
  const line = student ? add(parent, 'div', '', 'pp-row') : parent;
  const title = row.title || text('ข้อสอบ', 'Paper');
  if (student) paperTitle(line, title, bluebook);
  const label = bluebook ? text('เปิดเฉลย', 'Open solutions') : text('เปิดข้อสอบ', 'Open paper');
  const link = add(line, 'a', student ? label : title);
  link.href = row.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  if (student) {
    link.className = 'pp-open';
    link.setAttribute('aria-label', label + ' ' + title + text(' ในแท็บใหม่', ' in a new tab'));
  }
}

function paperTitle(line, title, bluebook) {
  const file = add(line, 'span', '', 'pp-file');
  file.innerHTML = bluebook ? bookIcon : '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 2h9l5 5v14H5ZM14 2v6h5M9 12h6m-6 4h6"/></svg>';
  const prefix = title.match(/^SAT Math\s+/i)?.[0] || '';
  const name = add(line, 'span', prefix, 'pp-name');
  add(name, 'b', title.slice(prefix.length));
}

export function renderPapers(target, rows, student, options = {}) {
  if (student) return studentPapers(target, rows, options);
  const { tips, groups, years } = groupPapers(rows);
  if (tips.length) {
    const intro = add(target, 'details');
    add(intro, 'summary', 'แนะนำวิธีฝึกก่อนเริ่มทำ');
    for (const tip of tips) add(intro, 'p', tip, 'paper-note');
  }
  // Preserve the source order of files and notes within each year.
  for (const [heading, files] of groups) {
    let page;
    if (years.includes(heading)) {
      page = add(target, 'details', '', 'paper-year');
      add(page, 'summary', heading);
      page.open = heading === years[0];
    } else {
      page = add(target, 'section');
      if (heading) add(page, 'h3', heading);
    }
    for (const row of files) {
      if (row.url) paperLink(page, row, false);
      if (row.note) add(page, 'p', row.note, 'paper-note');
    }
  }
  return groups.size > 0;
}
