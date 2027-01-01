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

function yearControls(target) {
  const controls = add(target, 'div', '', 'paper-controls');
  target.prepend(controls);
  const heading = add(controls, 'h2', text('เลือกปีข้อสอบ', 'Select a year'));
  heading.id = 'paper-years';
  const years = add(controls, 'div', '', 'paper-years');
  years.setAttribute('role', 'group');
  years.setAttribute('aria-labelledby', heading.id);
  let selected;
  return year => {
    const tab = add(years, 'button', year, 'pp-tab');
    tab.id = 'paper-tab-' + year;
    tab.type = 'button';
    const page = add(target, 'section', '', 'pp-page');
    page.id = 'paper-list-' + year;
    tab.setAttribute('aria-controls', page.id);
    tab.setAttribute('aria-pressed', 'false');
    page.setAttribute('aria-labelledby', tab.id);
    page.hidden = true;
    tab.onclick = () => {
      if (selected) {
        selected.tab.setAttribute('aria-pressed', 'false');
        selected.page.hidden = true;
      }
      tab.setAttribute('aria-pressed', 'true');
      page.hidden = false;
      selected = { tab, page };
    };
    if (!selected) tab.onclick();
    return page;
  };
}

function paperLink(parent, row, student) {
  const line = student ? add(parent, 'div', '', 'pp-row') : parent;
  const title = row.title || text('ข้อสอบ', 'Paper');
  if (student) paperTitle(line, title);
  const link = add(line, 'a', student ? text('เปิดข้อสอบ', 'Open paper') : title);
  link.href = row.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  if (student) {
    link.className = 'pp-open';
    link.setAttribute('aria-label', text('เปิดข้อสอบ ', 'Open paper ') + title + text(' ในแท็บใหม่', ' in a new tab'));
  }
}

function paperTitle(line, title) {
  const file = add(line, 'span', '', 'pp-file');
  file.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 2h9l5 5v14H5ZM14 2v6h5M9 12h6m-6 4h6"/></svg>';
  const prefix = title.match(/^SAT Math\s+/i)?.[0] || '';
  const name = add(line, 'span', prefix, 'pp-name');
  add(name, 'b', title.slice(prefix.length));
}

export function renderPapers(target, rows, student) {
  const { tips, groups, years } = groupPapers(rows);
  if (student) {
    const guide = add(target, 'details', '', 'paper-guide');
    add(guide, 'summary', text('แนะนำวิธีฝึกก่อนเริ่มทำ', 'Practice tips'));
    const list = add(guide, 'ol');
    const advice = tips.length ? tips : [
      text('เตรียมกระดาษทดและดินสอไว้ข้างตัว', 'Keep some scratch paper and a pencil handy.'),
      text('จับเวลาแยกแต่ละ Module แล้วจดเลขข้อที่อยากกลับมาทวน', 'Time each module and mark the questions you want to revisit.'),
      text('ตรวจคำตอบ แล้วลองทำข้อที่ผิดอีกครั้งโดยไม่ดูเฉลย', 'Check your answers and try solving missed questions again.')
    ];
    for (const tip of advice) add(list, 'li', tip);
  } else if (tips.length) {
    const intro = add(target, 'details');
    add(intro, 'summary', 'แนะนำวิธีฝึกก่อนเริ่มทำ');
    for (const tip of tips) add(intro, 'p', tip, 'paper-note');
  }
  // Preserve the source order of files and notes within each year.
  const chooseYear = student && years.length ? yearControls(target) : null;
  const headings = [...groups.keys()];
  let nextYear = 0;
  for (const key of headings) {
    const yearly = years.includes(key);
    const heading = student && yearly ? years[nextYear++] : key;
    let page = target;
    if (student && yearly) {
      page = chooseYear(heading);
    } else if (yearly) {
      page = add(target, 'details', '', 'paper-year');
      add(page, 'summary', heading);
      page.open = heading === years[0];
    } else {
      const section = add(target, 'section');
      if (heading) add(section, 'h3', heading);
      page = student ? add(section, 'div', '', 'pp-page') : section;
    }
    for (const row of groups.get(heading)) {
      if (row.url) paperLink(page, row, student);
      if (row.note) add(page, 'p', row.note, 'paper-note');
    }
  }
  return groups.size > 0;
}
