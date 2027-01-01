import { setExamAction } from './math-dashboard.js?v=1';
import { t, dateFormatter } from './student-language.js?v=11';
import { mathTopic } from './calendar.js?v=65';

const byId = id => document.getElementById(id);
function setTabCount(id, value) {
  const badge = byId(id);
  badge.classList.toggle('practice-badge', value > 0);
  badge.textContent = value == null ? '–' : String(value);
}

const text = (th, en) => document.documentElement.lang === 'en' ? en : th;
const format = options => dateFormatter({ timeZone: 'Asia/Bangkok', ...options });
const classDate = format({ day: 'numeric', month: 'short', year: 'numeric' });
const monthLabel = format({ month: 'short' });
const dayLabel = format({ day: 'numeric' });
const timeLabel = format({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const day = value => new Date(+new Date(value) + 7 * 3600000).toISOString().slice(0, 10);
const time = date => timeLabel().format(new Date(date));
const times = row => time(row.starts_at) + (row.ends_at ? '–' + time(row.ends_at) : '') + text(' น.', '');
const lessonTopics = ['Algebra', 'Coordinates & Graphs', 'Function', 'Problem Solving', 'Data Analysis', 'Geometry & Trigonometry'];
const historyDotCount = 2;

const paths = {
  house: 'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
  lock: 'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3',
  cal: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2zM7 3v4m10-4v4M3 10h18M7 14h1m3 0h1m4 0h1M7 17h1m3 0h1',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
  folder: 'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18',
  external: 'M5 19 19 5M6 5h13v13',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2Q4 12 12 22Q20 12 12 2Z',
  cap: 'M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6m4-2v7',
  stopwatch: 'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M10 2h4m-2 0v4m6 2 2-2m-8 8 3-3',
  down: 'm6 9 6 6 6-6', next: 'm9 6 6 6-6 6', go: 'M4 12h16m-6-6 6 6-6 6',
  ok: 'm5 12 5 5 10-11', time: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  video: 'M4 6h10q2 0 2 2v8q0 2-2 2H4q-2 0-2-2V8q0-2 2-2zm12 4 6-3v10l-6-3',
  pin: 'M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
};

function icon(key) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('home-icon');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', paths[key]);
  svg.append(path);
  return svg;
}

function add(parent, tag, content, className) {
  const node = document.createElement(tag);
  if (content) node.textContent = content;
  if (className) node.className = className;
  parent.append(node);
  return node;
}

// The same nav is moved back to Admin on logout. Keep the indicator student-only.
function trackTab(nav) {
  const bar = add(nav, 'span', '', 'student-tab-line');
  bar.setAttribute('aria-hidden', 'true');
  let previous;
  function update() {
    const selected = nav.querySelector('button[aria-pressed="true"]');
    if (!selected?.offsetWidth) {
      previous = null;
      bar.hidden = true;
      return;
    }
    const rect = selected.getBoundingClientRect();
    const parent = nav.getBoundingClientRect();
    bar.hidden = false;
    bar.style.transitionProperty = previous ? '' : 'none';
    bar.style.transform = 'translateX(' + (rect.left - parent.left) + 'px)';
    bar.style.width = rect.width + 'px';
    bar.style.top = (rect.bottom - parent.top - 4) + 'px';
    previous = selected;
  }
  const observer = new ResizeObserver(update);
  observer.observe(nav);
  nav.querySelectorAll('button').forEach(b => observer.observe(b));
  return { update, remove() { observer.disconnect(); bar.remove(); } };
}

export function createStudentHome({ db, exams, selectSection, fetchAppointments, dashboardInfo, refreshAppointments, refreshCalendar }) {
  const account = byId('home-account');
  const menu = byId('home-menu');
  const hero = byId('home-hero');
  const side = byId('home-side');
  const task = byId('home-task');
  const legend = document.querySelector('.home-legend');
  const list = byId('home-upcoming');
  const appointmentCard = list.closest('section');
  const nav = document.querySelector('.checkpoint-tabs');
  const action = hero.querySelector('.home-actions button');
  const note = hero.querySelector('.home-actions span');
  const viewAll = side.querySelector('.home-side-heading button');
  const historyButton = byId('show-learning-history');
  const historyDialog = byId('learning-history');
  const historyBody = byId('lesson-list');
  let historyVersion = 0;
  let rwNext, viewRW;
  const restore = [];
  const indicators = [];
  let user, section, appointments, exam, nextTask, count, failed, timer, lastRefresh;
  let version = 0, taskVersion = 0;

  account.querySelector('summary').append(icon('down'));
  byId('home-language').prepend(icon('globe'));
  hero.querySelector('.home-date').prepend(icon('cal'));
  viewAll.onclick = () => selectSection('appointments');
  task.querySelector('button').onclick = () => selectSection('practice', nextTask?.slot_id);
  historyButton.onclick = () => {
    account.open = false;
    account.querySelector('summary').focus();
    historyDialog.showModal();
    loadHistory();
  };
  historyDialog.addEventListener('close', () => {
    historyVersion++;
    historyBody.replaceChildren();
    if (user?.booking && section === 'booking') refreshCalendar();
  });

  async function loadHistory() {
    const id = ++historyVersion;
    const status = byId('lesson-status');
    historyBody.replaceChildren();
    status.textContent = text('กำลังโหลดประวัติการเรียน…', 'Loading learning history…');
    const { data, error } = await db.rpc('my_learning_history');
    if (id !== historyVersion || !historyDialog.open) return;
    if (error || !Array.isArray(data)) {
      status.textContent = text('โหลดประวัติการเรียนไม่สำเร็จ', 'Could not load learning history.');
      const retry = add(historyBody, 'button', text('ลองอีกครั้ง', 'Retry'), 'secondary');
      retry.type = 'button';
      retry.onclick = loadHistory;
      return;
    }
    status.textContent = data.length ? '' : text('ยังไม่มีประวัติการเช็คชื่อ', 'No check-ins yet.');
    const groups = new Map(lessonTopics.map(topic => [topic, []]));
    for (const row of data) {
      const topic = mathTopic(row.topic);
      if (!groups.has(topic)) groups.set(topic, []);
      groups.get(topic).push(row);
    }
    for (const [topic, rows] of groups) {
      const group = add(historyBody, 'details');
      const heading = add(group, 'summary');
      add(heading, 'span', topic);
      const dots = add(heading, 'span', '', 'lesson-dots');
      dots.setAttribute('role', 'img');
      dots.setAttribute('aria-label', text('เข้าเรียนแล้ว ' + rows.length + ' ครั้ง',
        rows.length + (rows.length === 1 ? ' class attended' : ' classes attended')));
      for (let i = 0; i < historyDotCount; i++) add(dots, 'i', '', i < rows.length ? 'attended' : '');
      if (!rows.length) add(group, 'p', text('ยังไม่มีประวัติการเช็คชื่อ', 'No check-ins yet.'));
      for (const row of rows) {
        const entry = add(group, 'div', '', 'lesson-entry');
        add(entry, 'strong', row.lesson_title);
        add(entry, 'time', classDate().format(new Date(row.starts_at))).dateTime = row.starts_at;
        renderMode(entry, row);
      }
    }
  }
  document.addEventListener('click', e => {
    for (const menu of resources.querySelectorAll('details[open]')) {
      if (!menu.querySelector('summary').contains(e.target)) menu.open = false;
    }
    if (account.open && !account.contains(e.target)) account.open = false;
  });
  document.addEventListener('keydown', e => {
    const openMenu = e.key === 'Escape' && resources.querySelector('details[open]');
    if (openMenu) {
      openMenu.open = false;
      openMenu.querySelector('summary').focus();
    }
    if (e.key === 'Escape' && account.open && !document.querySelector('dialog[open]')) {
      account.open = false;
      account.querySelector('summary').focus();
    }
  });

  // Move the existing controls, preserving listeners and returning them for Admin.
  function move(node, parent, before = null) {
    const mark = document.createComment(node.id);
    node.before(mark);
    parent.insertBefore(node, before);
    restore.push(() => mark.replaceWith(node));
  }

  const subjects = byId('subject-switch');
  const resources = byId('rw-resources');
  const landing = byId('student-landing');
  const rwLibrary = byId('rw-papers');
  const routes = {
    home: '#math/home', booking: '#math/checkpoint', appointments: '#appointments',
    practice: '#math/practice', papers: '#math/papers', studentSeven: '#math/seven',
    rwHome: '#rw/home', rwBooking: '#rw/checkpoint', rwPapers: '#rw/papers', rwResources: '#rw/resources'
  };
  function canSelect(name) {
    if (!user || !Object.hasOwn(routes, name)) return false;
    if (name === 'home' || name === 'rwHome') {
      return !subjects.querySelector(name === 'home' ? '[data-subject="math"]' : '[data-subject="verbal"]').disabled;
    }
    if (name.startsWith('rw')) return !!resources.querySelector('[data-view="' + name + '"]');
    return !!user[name];
  }
  function route() {
    const name = Object.keys(routes).find(key => routes[key] === location.hash);
    return canSelect(name) ? name : canSelect('home') ? 'home' : 'rwHome';
  }
  function homeTab(parent, name) {
    const button = add(parent, 'button', '', 'return-home');
    button.type = 'button';
    button.setAttribute('aria-controls', landing.id);
    button.append(icon('house'));
    addLabel(button, 'หน้าหลัก', 'Home');
    button.onclick = () => selectSection(name);
    parent.prepend(button);
    return button;
  }
  function renderLanding() {
    const verbal = section === 'rwHome';
    const intro = document.createElement('div');
    intro.className = 'intro';
    add(intro, 'small', verbal ? 'SAT READING & WRITING' : 'SAT MATH');
    const heading = add(intro, 'h1', text('สวัสดี ', 'Welcome, '));
    heading.id = 'landing-heading';
    add(heading, 'span', user.display_name);
    add(intro, 'p', text('วันนี้อยากเริ่มจากอะไรดี', 'What would you like to do today?'));
    landing.replaceChildren(intro);
    const grid = add(landing, 'div', '', 'launcher');
    const papers = text('ข้อสอบเก่า', 'Past papers');
    const browse = text('เลือกข้อสอบ', 'Browse papers');
    const cards = verbal ? [
      ['rwBooking', 'checkpoint', 'Checkpoint', text('จองรอบติวและฝึกโจทย์แยกตามหัวข้อ', 'Book a session and practice by topic.'), text('ดูรอบติว', 'View sessions')],
      ['rwPapers', 'papers', papers, text('เปิดข้อสอบเปล่าและเฉลยสำหรับฝึกทำ', 'Browse blank tests and answer keys.'), browse],
      ['rwResources', 'resources', text('เอกสารเสริม', 'Resources'), text('ทบทวนบทเรียนและฝึกคำศัพท์ด้วย Quizlet', 'Review class materials and study with Quizlet.'), text('ดูเอกสาร', 'View resources')]
    ] : [
      ['booking', 'checkpoint', 'Checkpoint', text('จองรอบติว ดูนัดหมาย\nและทำแบบฝึกหัดเสริม', 'Book a session, check appointments and practice.'), text('ดูปฏิทิน', 'View calendar')],
      ['papers', 'papers', papers, text('ฝึกทำข้อสอบแยกตามปี\nพร้อมเฉลย Bluebook', 'Browse papers by year and find Bluebook solutions.'), browse],
      ['studentSeven', 'seven', '7Days11Tests Pro Max', text('ทำข้อสอบแบบจับเวลา\nแล้วดูผลสอบรายชุด', 'Take timed tests and view your reports.'), text('ดูตารางสอบ', 'View schedule')]
    ];
    for (const [name, art, title, description, cta] of cards) {
      const card = add(grid, 'button', '', 'choice');
      card.type = 'button';
      card.dataset.section = name;
      card.disabled = !canSelect(name);
      card.onclick = () => selectSection(name);
      const image = add(card, 'img', '', 'illustration');
      image.alt = '';
      image.width = 260;
      image.height = 205;
      image.src = 'launch-' + art + '.svg';
      const copy = add(card, 'span', '', 'copy');
      add(copy, 'strong', title);
      add(copy, 'span', card.disabled ? text('สำหรับนักเรียนที่มีสิทธิ์คอร์สนี้', 'Available with course access.') : description, 'desc');
      const launch = add(card, 'span', '', 'launch');
      if (card.disabled) launch.append(icon('lock'), text('ยังไม่มีสิทธิ์', 'No access'));
      else launch.append(cta, icon('go'));
    }
    if (!grid.querySelector('button:enabled')) {
      const courses = add(landing, 'button', text('ดูคอร์สที่ซื้อ', 'View my courses'), 'landing-courses');
      courses.type = 'button';
      courses.onclick = () => byId('show-courses').click();
    }
  }
  function addLabel(parent, th, en) {
    const label = add(parent, 'span', text(th, en));
    label.dataset.th = th;
    label.dataset.en = en;
  }
  const isFolder = url => typeof url === 'string' && url.startsWith('https://drive.google.com/drive/folders/');
  const quizlet = 'https://quizlet.com/join/7rKQHyw5C?i=5mk7mv&x=1bqt';
  function addResource(parent, key, url, th, en = th) {
    if (url !== quizlet && !isFolder(url)) return;
    const line = add(parent, 'div', '', 'pp-row');
    add(line, 'span', '', 'pp-file').append(icon(key));
    addLabel(line, th, en);
    const link = add(line, 'a', '', 'pp-open');
    if (url === quizlet) addLabel(link, 'เปิด Quizlet', 'Open Quizlet');
    else addLabel(link, 'เปิดโฟลเดอร์', 'Open folder');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.append(icon('external'));
  }
  // R&W materials are existing course folders, independent of the Math papers RPC.
  function rwTab(page, key, th, en) {
    const tab = add(resources, 'button');
    tab.type = 'button';
    tab.dataset.view = page;
    tab.setAttribute('aria-controls', page === 'rwBooking' ? 'rw-booking' : 'rw-papers');
    tab.append(icon(key));
    addLabel(tab, th, en);
    tab.onclick = () => selectSection(page);
  }

  function setSubject(verbal) {
    document.body.classList.toggle('student-verbal', verbal);
    for (const button of subjects.children) {
      button.setAttribute('aria-pressed', String((button.dataset.subject === 'verbal') === verbal));
    }
    account.open = false;
  }
  for (const button of subjects.children) {
    button.onclick = () => {
      if (!user || button.getAttribute('aria-pressed') === 'true') return;
      selectSection(button.dataset.subject === 'verbal' ? 'rwHome' : 'home');
    };
  }

  function mount(profile) {
    subjects.hidden = false;
    const math = profile.papers || profile.booking || profile.seven_days;
    subjects.querySelector('[data-subject="math"]').disabled = !math;
    const rwPapers = profile.course_flags?.includes('verbal_papers');
    subjects.querySelector('[data-subject="verbal"]').disabled = !rwPapers &&
      !profile.course_flags?.includes('verbal_checkpoint') && !profile.course_flags?.includes('marathon');
    resources.replaceChildren();
    rwLibrary.replaceChildren();
    const back = homeTab(nav, 'home');
    restore.push(() => back.remove());
    homeTab(resources, 'rwHome');
    const hasClasses = profile.course_flags?.includes('verbal_checkpoint');
    if (hasClasses) rwTab('rwBooking', 'cal', 'Checkpoint', 'Checkpoint');
    if (rwPapers) {
      const item = profile.course_items?.find(i => i.end >= profile.today && i.rw_papers && i.rw_materials);
      add(rwLibrary, 'h2').id = 'rw-papers-heading';
      if (isFolder(item?.rw_papers)) {
        rwTab('rwPapers', 'book', 'ข้อสอบเก่า', 'Past papers');
        const papers = add(rwLibrary, 'div', '', 'pp-page');
        papers.dataset.view = 'rwPapers';
        addResource(papers, 'book', 'https://drive.google.com/drive/folders/1hCHN3cJc3F7eFOfgjL5WWTeh7WpdMUVx?usp=drive_link', 'ข้อสอบเปล่า', 'Blank tests');
        addResource(papers, 'ok', 'https://drive.google.com/drive/folders/1sYJa2Wyq8JYCsKbICrw7ONEZQ7Xg1uR4?usp=drive_link', 'เฉลย', 'Answer keys');
      }
      if (isFolder(item?.rw_materials)) {
        rwTab('rwResources', 'folder', 'เอกสารเสริม', 'Resources');
        const choices = add(rwLibrary, 'div', '', 'pp-page');
        choices.dataset.view = 'rwResources';
        addResource(choices, 'folder', item.rw_materials, 'Extra Material');
        addResource(choices, 'cap', quizlet, 'Quizlet');
      }
    }
    user = profile;
    const brand = document.querySelector('.wordmark-app');
    const originalBrand = brand.textContent;
    brand.textContent = 'SAT Checkpoint';
    const brandHome = add(brand.parentElement, 'button', '', 'brand-home');
    brandHome.type = 'button';
    brandHome.onclick = () => selectSection(section?.startsWith('rw') ? 'rwHome' : 'home');
    restore.push(() => brandHome.remove());
    restore.push(() => { brand.textContent = originalBrand; });
    document.body.classList.add('student-home', 'student-classic');
    move(nav, account.parentNode, byId('home-language'));
    move(document.querySelector('.profile-identity'), menu, byId('show-courses'));
    for (const node of [byId('access-expiry'), byId('privacy-profile'), byId('logout')]) move(node, menu);
    const heading = document.querySelector('.calendar-heading');
    move(byId('calendar-month'), heading, heading.firstChild);
    for (const [id, key] of [['bookings','cal'], ['papers','book'], ['student-seven','stopwatch']]) {
      const symbol = icon(key);
      byId('show-' + id).prepend(symbol);
      restore.push(() => symbol.remove());
    }
    account.hidden = false;
    indicators.push(trackTab(nav), trackTab(byId('booking-subnav')));
    byId('home-name').textContent = user.display_name;
    legend.hidden = false;
    localize();
  }

  function reset() {
    rwNext = viewRW = null;
    subjects.hidden = true;
    resources.hidden = true;
    rwLibrary.hidden = true;
    rwLibrary.replaceChildren();
    document.body.classList.remove('student-classic', 'view-rw-papers', 'view-landing');
    landing.hidden = true;
    landing.replaceChildren();
    nav.hidden = false;
    resources.replaceChildren();
    document.body.classList.remove('student-verbal');
    historyVersion++;
    if (historyDialog.open) historyDialog.close();
    historyBody.replaceChildren();
    version++;
    taskVersion++;
    clearTimeout(timer);
    hero.classList.remove('paper-hero', 'seven-hero');
    user = section = appointments = exam = nextTask = count = undefined;
    failed = false;
    account.open = false;
    account.hidden = hero.hidden = side.hidden = task.hidden = legend.hidden = true;
    while (indicators.length) indicators.pop().remove();
    while (restore.length) restore.pop()();
    document.body.classList.remove('student-home', 'math-notebook');
    setTabCount('appointments-count', 0);
    byId('home-name').textContent = '';
    list.replaceChildren();
    hero.querySelector('h1 span').textContent = '';
    hero.querySelector('p').replaceChildren();
    task.querySelector('h3').textContent = '';
    action.onclick = null;
  }

  function localize() {
    if (!user) return;
    byId('show-courses').replaceChildren(icon('cap'), text('คอร์สที่ซื้อ', 'Courses'), icon('next'));
    byId('calendar-today').firstChild.nodeValue = text('เดือนนี้', 'Today');
    byId('show-appointments').firstChild.nodeValue = text('นัดหมายของฉัน ', 'My appointments ');
    byId('math-appointment-heading').textContent = text('นัดหมายของฉัน', 'My appointments');
    account.querySelector('summary').ariaLabel = text('โปรไฟล์ ', 'Profile ') + user.display_name;
    document.querySelector('.brand-home').ariaLabel = text('SAT Checkpoint หน้าหลัก', 'SAT Checkpoint Home');
    for (const label of document.querySelectorAll('.return-home [data-th], #rw-resources [data-th], #rw-papers [data-th]')) {
      label.textContent = text(label.dataset.th, label.dataset.en);
    }
    for (const button of document.querySelectorAll('.return-home')) button.ariaLabel = text('หน้าหลัก', 'Home');
    for (const link of document.querySelectorAll('#rw-resources a, #rw-papers a')) {
      link.title = text('เปิดในแท็บใหม่', 'Open in a new tab');
      if (link.classList.contains('pp-open')) link.ariaLabel = [link.textContent, link.previousElementSibling.textContent, link.title].join(' · ');
    }
    historyButton.replaceChildren(icon('book'), text('ประวัติการเรียน', 'Learning history'), icon('next'));
    byId('lesson-heading').textContent = text('ประวัติการเรียน', 'Learning history');
    historyDialog.querySelector('button').ariaLabel = text('ปิด', 'Close');
    appointmentCard.querySelector('h2').textContent = text('นัดหมายอื่น ๆ', 'Other appointments');
    viewAll.replaceChildren(text('ดูทั้งหมด', 'View all'), icon('next'));
    legend.replaceChildren();
    for (const [state, th, en] of [
      ['available','เปิดจอง','Available'], ['booked','จองแล้ว','Booked'],
      ['full','ที่นั่งเต็ม','Fully booked'], ['cancelled','ยกเลิกแล้ว','Cancelled']
    ]) add(legend, 'span', text(th, en)).id = 'home-legend-' + state;
    render();
    renderPractice();
  }

  function updateSidebar() {
    appointmentCard.hidden = section === 'appointments' || !list.childElementCount;
    side.hidden = !user?.booking || !['booking', 'appointments', 'practice'].includes(section) || (appointmentCard.hidden && task.hidden);
  }

  function select(name) {
    if (!user) return;
    const first = !section;
    if (!first && section !== name && route() !== name) {
      window.history.pushState(null, '', routes[name]);
    }
    section = name;
    const verbal = name.startsWith('rw');
    setSubject(verbal);
    const atHome = name === 'home' || name === 'rwHome';
    landing.hidden = !atHome;
    nav.hidden = atHome || verbal;
    resources.hidden = atHome || !verbal;
    document.body.classList.toggle('view-landing', atHome);
    if (atHome) renderLanding();
    render();
    updateSidebar();
    indicators.forEach(indicator => indicator.update());
    if (first && user.booking && name !== 'appointments') refresh();
    if (!first && window.scrollY > 0) window.scrollTo(0, 0);
  }

  function open(row, receipt = false) {
    if (!row?.slot_id) return selectSection('appointments');
    return exams.open({ ...row, id: row.slot_id, lesson_title: row.title, receipt });
  }

  function renderMode(parent, row) {
    const online = row.attendance_mode === 'online';
    const mode = online ? 'Online' : row.attendance_mode === 'onsite' ? 'Onsite' : row.location;
    if (mode) add(parent, 'span', mode, online ? 'home-online' : 'home-onsite').prepend(icon(online ? 'video' : 'pin'));
  }

  function renderAppointment(row) {
    const start = new Date(row.starts_at);
    const item = add(list, 'button', '', 'home-item');
    item.type = 'button';
    item.onclick = () => open(row);
    const tile = add(item, 'span', '', 'home-tile');
    if (day(start) === day(Date.now())) tile.classList.add('today');
    add(tile, 'b', dayLabel().format(start));
    tile.append(monthLabel().format(start));
    const description = add(item, 'span');
    add(description, 'strong', row.title);
    add(description, 'span', times(row), 'home-meta').prepend(icon('time'));
    renderMode(description, row);
    item.append(icon('next'));
  }

  function render() {
    if (!user || !section) return;
    const verbal = document.body.classList.contains('student-verbal');
    const papers = section === 'papers' && user.papers;
    const seven = section === 'studentSeven' && user.studentSeven;
    document.body.classList.toggle('math-notebook', !verbal && user.booking && ['booking','appointments'].includes(section));
    const rwPapers = section === 'rwPapers' || section === 'rwResources';
    const materials = section === 'rwResources';
    const showPapers = verbal ? rwPapers : Boolean(papers);
    rwLibrary.hidden = !rwPapers;
    if (rwPapers) {
      byId('rw-papers-heading').textContent = materials ? text('เอกสารเสริม', 'Resources') : text('เลือกเอกสาร', 'Choose materials');
      for (const page of rwLibrary.querySelectorAll('[data-view]')) page.hidden = page.dataset.view !== section;
    }
    document.body.classList.toggle('view-rw-papers', rwPapers);
    for (const tab of resources.querySelectorAll('button[data-view]')) {
      tab.setAttribute('aria-pressed', String(tab.dataset.view === section));
    }
    const showSeven = !verbal && seven;
    hero.classList.toggle('paper-hero', showPapers);
    hero.classList.toggle('seven-hero', showSeven);
    const subject = verbal ? 'R&W' : 'Math';
    hero.querySelector('h1 span').textContent = materials ? text('เอกสารเสริม R&W', 'Resources · R&W')
      : showSeven ? '7Days11Tests Pro Max'
      : (showPapers ? text('ข้อสอบเก่า ', 'Past papers · ') : 'Checkpoint ') + subject;
    hero.hidden = !(rwPapers || section === 'rwBooking' || papers || seven || (section === 'booking' && user.booking));
    const now = Date.now();
    const today = day(now);
    const row = appointments?.[0];
    const date = row && new Date(row.starts_at);
    hero.querySelector('.home-date span').textContent = verbal ? 'SAT READING & WRITING' : 'SAT MATH';
    const line = hero.querySelector('p');
    list.replaceChildren();
    appointments?.slice(1, 3).forEach(renderAppointment);
    updateSidebar();
    note.replaceChildren();
    action.onclick = null;
    action.removeAttribute('aria-controls');
    action.classList.remove('exam-action');
    action.disabled = false;
    action.removeAttribute('title');
    delete action.dataset.stage;
    if (hero.hidden) return;
    if (showPapers) {
      action.hidden = true;
      line.textContent = materials ? text('ทบทวนบทเรียนและฝึกคำศัพท์ด้วย Quizlet', 'Review class materials and study with Quizlet.')
        : verbal ? text('เลือกเปิดข้อสอบเปล่าหรือเฉลย', 'Choose blank tests or answer keys.')
        : text('เลือกข้อสอบตามปี หรือเปิดเฉลย Bluebook', 'Choose a year or open Bluebook solutions.');
      return;
    }
    if (verbal) {
      if (user.course_flags?.includes('verbal_checkpoint')) {
        action.hidden = false;
        action.classList.add('exam-action');
        action.setAttribute('aria-controls','rw-booking');
        if (rwNext) {
          line.replaceChildren(text('นัดถัดไป ', 'Next class · '));
          add(line, 'strong', rwNext.lesson_title);
          const meta = add(line, 'span', '', 'home-class-meta');
          add(meta, 'span', classDate().format(new Date(rwNext.starts_at)) + ' · ' + times(rwNext)).prepend(icon('cal'));
          renderMode(meta, {attendance_mode:rwNext.my_mode});
          action.replaceChildren(text('ดูนัดหมาย','View booking'), icon('go'));
          action.onclick = viewRW;
        } else {
          action.hidden = true;
          line.textContent = text('เลือกรอบติว R&W หรือฝึกโจทย์รายหัวข้อได้เลย', 'Book an R&W class or practice by topic.');
        }
        return;
      }
      line.textContent = user.course_flags?.includes('verbal_papers') ? text('เปิดข้อสอบเก่าและเอกสารเสริมได้จากเมนูด้านบน', 'Open past papers and extra materials from the menu above.') : text('ดูสิทธิ์ของคุณในเมนูคอร์สที่ซื้อ', 'See your access in My courses.');
      action.hidden = true;
      action.replaceChildren();
      return;
    }
    if (seven) {
      action.hidden = true;
      line.textContent = text('2 Modules · Module ละ 22 ข้อ สูงสุด 35 นาที', '2 modules · 22 questions and up to 35 minutes each');
      return;
    }
    action.hidden = !row;
    if (!row) {
      line.textContent = failed ? t('โหลดนัดหมายไม่สำเร็จ กรุณาเปิดแท็บนี้อีกครั้ง')
        : !appointments ? t('กำลังโหลดนัดหมาย…') : text('เลือกวันและบทเรียนในปฏิทินเพื่อจองที่นั่ง', 'Choose a date and lesson on the calendar to book a seat.');
      return;
    }
    const sameDay = day(date) === today;
    line.replaceChildren(sameDay ? text('วันนี้มีเรียน ', 'Today’s class · ') : text('นัดถัดไป ', 'Next class · '));
    add(line, 'strong', row.title);
    const meta = add(line, 'span', '', 'home-class-meta');
    const when = sameDay ? '' : classDate().format(date) + ' · ';
    add(meta, 'span', when + times(row)).prepend(icon(sameDay ? 'time' : 'cal'));
    renderMode(meta, row);
    if (row.slot_id && exam === undefined) {
      action.textContent = t('กำลังโหลด…');
      action.disabled = true;
    } else if (row.slot_id) setExamAction(action, exam, receipt => open(row, receipt), note);
    else {
      action.replaceChildren(t('นัดหมาย'), icon('go'));
      action.onclick = () => open(row);
    }
  }

  // Only slot_exam reads status. Starting an attempt stays behind the existing Start Exam action.
  function schedule(infos = []) {
    clearTimeout(timer);
    if (!user?.booking) return;
    const now = Date.now();
    const row = appointments?.[0];
    const boundaries = [Date.parse(row?.ends_at || row?.starts_at)].filter(value => value > now);
    for (const info of infos) {
      if (!info) continue;
      const next = info.sets.find(set => set.status !== 'submitted');
      if (!next) continue;
      for (const iso of [info.opens, info.closes, next.deadline, next.decision]) {
        const at = Date.parse(iso) - info.offset;
        if (at > now) boundaries.push(at);
      }
      // A scheduled submission may be committed shortly after the attempt deadline.
      if (next.pending) boundaries.push(now + 15000);
    }
    const midnight = Date.parse(day(now) + 'T00:00:00+07:00') + 86400000;
    timer = setTimeout(refreshVisible, Math.min(midnight, ...boundaries) - now + 500);
  }

  function refreshVisible() {
    if (section === 'appointments') return refreshAppointments();
    return refresh();
  }

  async function refresh(pending) {
    if (!user?.booking) return;
    lastRefresh = Date.now();
    const id = ++version;
    const { data, error } = await (pending || fetchAppointments());
    if (version !== id) return;
    failed = !!error;
    appointments = error ? null : data.filter(r => !r.cancelled && Date.parse(r.ends_at || r.starts_at) > Date.now())
      .sort((a,b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
    setTabCount('appointments-count', appointments?.length);
    exam = undefined;
    render();
    schedule();
    if (!appointments?.length) return;
    const rows = section === 'appointments' ? appointments : appointments.slice(0, 1);
    const infos = await Promise.all(rows.map(row => row.slot_id ? dashboardInfo(row) : null));
    if (id !== version) return;
    exam = infos[0];
    render();
    schedule(infos);
  }

  function renderPractice() {
    task.hidden = !user?.practice || !count;
    updateSidebar();
    if (task.hidden) return;
    task.querySelector('h2').textContent = t('แบบฝึกหัดเสริม');
    task.querySelector('h3').textContent = nextTask?.practice_title || text('รอทำ ' + count + ' ชุด', 'Pending · ' + count);
    const n = nextTask?.source_numbers?.length;
    task.querySelector('p').textContent = n ? text('ทบทวนข้อที่ผิด · ' + n + ' ข้อ', 'Review · ' + n + ' questions') : '';
    task.querySelector('button').replaceChildren(nextTask ? text('เริ่มทำ', 'Start practice') : text('ดูทั้งหมด', 'View all'), icon('go'));
  }

  async function practiceCount(value) {
    setTabCount('practice-badge', value);
    if (!user?.practice || value === count) return;
    count = value;
    user.pending_practice = value;
    nextTask = null;
    const request = ++taskVersion;
    renderPractice();
    if (!count) return;
    // Load only the summary. Fetch questions via the regular practice flow on click.
    const { data } = await db.rpc('my_exam_practice').select('slot_id,practice_title,source_numbers')
      .is('submitted_at', null).order('assigned_at', { ascending: false }).limit(1);
    if (request !== taskVersion) return;
    nextTask = data?.[0];
    renderPractice();
  }

  window.addEventListener('focus', () => {
    if (user?.booking && Date.now() - lastRefresh > 60000 && !document.querySelector('dialog[open]')) refreshVisible();
  });
  function rwBooking(slot, view) {
    rwNext = slot;
    viewRW = view;
    if (document.body.classList.contains('student-verbal')) render();
  }

  return { mount, reset, select, refresh, localize, practiceCount, rwBooking, route, canSelect };
}
