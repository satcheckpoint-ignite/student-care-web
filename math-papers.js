import { stickers } from './math-stickers.js?v=1';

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

function yearPage(parent, year, index) {
  const sheet = add(parent, 'section', '', 'pp-sheet pp-tone-' + index % 3);
  const tab = add(add(sheet, 'h2'), 'button', '', 'pp-tab');
  tab.type = 'button';
  tab.id = 'paper-tab-' + year;
  add(tab, 'span', '', 'pp-tape');
  // Use a separate SVG clip path for each year, even when the same pet appears on the calendar.
  const pet = add(tab, 'span', '', 'pp-pet');
  pet.setAttribute('aria-hidden', 'true');
  pet.innerHTML = stickers[index % stickers.length].replaceAll(/fur\d+/g, 'paper-fur-' + year);
  add(tab, 'span', year, 'pp-year');
  add(tab, 'span', '', 'pp-fold');
  const panel = add(sheet, 'div', '', 'pp-foldout');
  panel.id = 'paper-list-' + year;
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-labelledby', tab.id);
  tab.setAttribute('aria-controls', panel.id);
  function expand(open) {
    panel.inert = !open;
    tab.setAttribute('aria-expanded', String(open));
  }
  expand(index === 0);
  tab.onclick = () => {
    expand(panel.inert);
    if (!panel.inert && tab.getBoundingClientRect().bottom > innerHeight - 175) {
      tab.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  };
  return add(add(panel, 'div', '', 'pp-crop'), 'div', '', 'pp-page');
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
  file.innerHTML = '<svg aria-hidden="true" viewBox="0 0 36 40" stroke="#96602d" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M6 4h17l8 8v21a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z" fill="#fffdf5"/><path d="M23 4v6q0 2 2 2h6" fill="#ffdc7b"/><path stroke="#db9a46" d="M10 16h13M10 22h13M10 28h8"/><path stroke="#bca581" d="M8.5 11.1h6"/></svg>';
  const prefix = title.match(/^SAT Math\s+/i)?.[0] || '';
  const name = add(line, 'span', prefix, 'pp-name');
  add(name, 'b', title.slice(prefix.length));
}

export function renderPapers(target, rows, student) {
  const { tips, groups, years } = groupPapers(rows);
  if (student) {
    const list = document.getElementById('paper-advice');
    list.replaceChildren();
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
  // Keep the source order of the files and their notes. Only sort year headings in the student notebook.
  const headings = [...groups.keys()];
  let nextYear = 0;
  for (const key of headings) {
    const yearly = years.includes(key);
    const heading = student && yearly ? years[nextYear++] : key;
    let page = target;
    if (student && yearly) {
      page = yearPage(target, heading, nextYear - 1);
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
