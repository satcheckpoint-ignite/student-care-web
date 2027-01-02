import { instructions, mathTools, mathSetTabs, firstRequired } from './math-tools.js?v=9';
import { addMathDeadline } from './math-deadline.js?v=1';
import { mathProgress, finishMathTimer } from './math-progress.js?v=1';
import { mathHistory } from './math-history.js?v=2';
import { displayTitle } from './seven-name.js?v=1';
import { verbalTags } from './verbal-skills.js';
import { examFields, roundError, confirmMathDocuments } from './round-exams.js?v=4';
import { adminIcon, adminPopup, closeAdminPopup } from './admin-ui.js?v=9';
import { createExamClock, examWindow, timerReading } from './exam-clock.js?v=4';
import { mathRoom, showDocuments } from './math-room.js?v=5';
import { createSeven, sevenTags, sevenWindow, scheduleNotice } from './seven.js?v=35';
import { t, dateFormatter } from './student-language.js?v=11';
import { enhanceExamField, renderExamContent, validGridAnswer, validGridEntry } from './exam-content.js?v=17';

const byId = id => document.getElementById(id);
const labels = ['A', 'B', 'C', 'D'];
const thaiTime = dateFormatter({
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
});

function add(parent, tag, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}

function control(parent, label, tag, max) {
  const field = add(add(parent, 'label', label), tag);
  field.required = true;
  if (max) field.maxLength = max;
  return field;
}

function selectOption(select, label, value) {
  select.add(new Option(label, value));
}

const checkpointSubjects = new Map([
  ['Algebra', ['Linear Equations in One Variable', 'Linear Equations in Two Variables',
    'Linear Functions', 'Systems of Linear Equations', 'Linear Inequalities']],
  ['Advanced Math', ['Equivalent Expressions', 'Quadratic Equations', 'Nonlinear Equations',
    'Nonlinear Functions', 'Absolute Value Equations', 'Rational Equations']],
  ['Problem-Solving and Data Analysis', ['Ratios, Rates and Proportions', 'Percentages',
    'One-Variable Data', 'Two-Variable Data', 'Probability', 'Statistical Inference', 'Study Design']],
  ['Geometry and Trigonometry', ['Area and Volume', 'Lines, Angles and Triangles',
    'Right Triangles and Trigonometry', 'Circles']],
]);

function questionTags(editor, subjects) {
  const group = add(editor, 'div');
  group.className = 'question-tags';
  const domain = control(group, 'Domain', 'select');
  const subject = control(group, 'Skill', 'select');
  domain.required = subject.required = false;
  selectOption(domain, 'เลือก Domain', '');
  for (const name of subjects.keys()) selectOption(domain, name, name);
  function populate(value = '') {
    subject.replaceChildren();
    selectOption(subject, 'เลือก Skill', '');
    const options = subjects.get(domain.value) || [];
    for (const name of options) selectOption(subject, name, name);
    if (value && !options.includes(value)) selectOption(subject, value, value);
    subject.value = value;
    subject.disabled = !domain.value;
  }
  let original = [];
  function load(tags) {
    original = tags;
    const [first = '', second = ''] = tags;
    if (first && !subjects.has(first)) selectOption(domain, first, first);
    domain.value = first;
    populate(second);
  }
  domain.addEventListener('change', () => populate());
  populate();
  function read() {
    const values = [domain.value, subject.value].filter(Boolean);
    // Preserve additional legacy tags until the classification is edited.
    return original.length > 2 && values[0] === original[0] && values[1] === original[1] ? original : values;
  }
  return { load, read };
}

export function createExams(db, { onPracticeCount, onMathHome, onStudentFinish, onRoundChange } = {}) {
  const dialog = byId('exam-dialog');
  const body = byId('exam-dialog-body');
  const status = byId('exam-dialog-status');
  const author = byId('exam-author');
  const reportRound = byId('report-round');
  const reportExam = byId('report-exam');
  const reportRows = byId('report-rows');
  const reportSummary = byId('report-summary');
  const reportMessage = byId('report-status');
  const refreshDashboard = byId('report-refresh');
  let reportRounds = [];
  let reportVersion = 0;
  const questions = byId('exam-questions');
  const nextQuestion = byId('exam-next-question');
  const previousQuestion = byId('exam-previous-question');
  const questionCount = byId('exam-question-count');
  const saveButton = author.querySelector('button[type="submit"]');
  const workspace = byId('exam-workspace');
  const content = author.querySelector('.author-content');
  const mode = byId('exam-author-mode');
  const message = byId('exam-list-status');
  const visibilityNote=document.createElement('div');
  byId('exam-sets-title').parentElement.after(visibilityNote);
  let visibility;
  function clearVisibility(){
    visibility?.stop();
    visibility=null;
    visibilityNote.replaceChildren();
  }
  let sevenPrefix = '7Days11Tests · ', verbal = false;
  const titleLimit = author.elements.title.maxLength;
  let collection = 'exams';
  let listVersion = 0;

  const search = byId('exam-search');
  const matches = byId('exam-matches');
  function filterSets() {
    const term = search.value.trim().toLowerCase();
    const groups = byId('exam-list').children;
    let count = 0;
    for (const group of groups) {
      // Keep linked sets together even if only one title matches.
      group.hidden = !!term && !Array.from(group.querySelectorAll('.admin-set-title'))
        .some(title => title.textContent.toLowerCase().includes(term));
      if (!group.hidden) count++;
    }
    matches.textContent = !groups.length ? '' : count ? 'แสดง ' + count + ' รายการ' : 'ไม่พบชุดข้อสอบที่ค้นหา';
  }
  search.addEventListener('input', filterSets);
  const searchToggle = byId('exam-search-toggle');
  const searchPanel = byId('exam-search-panel');
  function toggleSearch(open, focus = true) {
    searchPanel.hidden = !open;
    searchToggle.setAttribute('aria-expanded', String(open));
    if (!open) search.value = '';
    filterSets();
    if (focus) (open ? search : searchToggle).focus();
  }
  searchToggle.onclick = () => toggleSearch(searchPanel.hidden);
  byId('exam-search-close').onclick = () => toggleSearch(false);
  search.onkeydown = event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      toggleSearch(false);
    }
  };

  function selectCollection(next) {
    if (user?.role !== 'admin') return false;
    if (next !== collection) {
      if (saveButton.disabled || (hasUnsavedChanges() && !window.confirm('เปลี่ยนแท็บแล้วละทิ้งการแก้ไขที่ยังไม่ได้บันทึกหรือไม่?'))) return false;
      collection = next;
      toggleSearch(false, false);
      matches.textContent = '';
      resetDraft();
      byId('exam-list').replaceChildren();
      clearVisibility();
      message.textContent = '';
    }
    byId('exam-sets-title').textContent = byId(next === 'seven' ? 'show-seven' : 'show-exams').textContent;
    return true;
  }

  function copyTitle(title) {
    return title.startsWith(sevenPrefix)
      ? sevenPrefix + 'สำเนา ' + title.slice(sevenPrefix.length)
      : 'สำเนา ' + title;
  }

  let selectedExam = null;
  let loadedQuestions = [];

  function annotations() {
    return draft.map(entry => ({ tags: entry.tags.read(), solution: entry.solution.value.trim() }));
  }

  function annotationsChanged() {
    return annotations().some(({ tags, solution }, i) =>
      solution !== (loadedQuestions[i]?.solution || '') ||
      JSON.stringify(tags) !== JSON.stringify(loadedQuestions[i]?.tags || []));
  }
  let loadVersion = 0;
  let user = null;
  let dialogRequest = 0;
  let stopAttempt = () => {};
  let draft = [];
  let authorIndex = 0;
  const seven = createSeven(db, (slot, data) => {
    const request = ++dialogRequest;
    stopAttempt();
    status.textContent = '';
    body.replaceChildren();
    byId('exam-dialog-title').textContent = displayTitle(data.title || sevenPrefix.slice(0,-3));
    showExamMode(slot, data, request);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  });
  const draftLabel = i => 'Question ' + (i+1) + ' / 22';
  const sevenLabel = i => 'Module ' + (i < 22 ? 1 : 2) + ' · Question ' + (i % 22 + 1) + ' / 22';
  function sevenFields(loaded = false) {
    const isSeven = collection === 'seven';
    byId('seven-settings').hidden = !isSeven || loaded;
    const durationLabel = author.elements.exam_minutes.parentElement;
    durationLabel.hidden = isSeven;
    durationLabel.firstChild.textContent = !isSeven && !verbal ? 'เวลาที่แนะนำ (นาที)' : 'เวลาทำข้อสอบ (นาที)';
  }

  function updateQuestions() {
    authorIndex = Math.min(authorIndex, Math.max(0, draft.length - 1));
    draft.forEach((q, i) => {
      q.legend.textContent = collection === 'seven' ? draftLabel(i) : t('ข้อ ') + (i + 1);
      q.remove.disabled = draft.length === 1;
      q.row.hidden = i !== authorIndex;
    });
    previousQuestion.disabled = authorIndex === 0;
    nextQuestion.disabled = authorIndex >= draft.length - 1 && (Boolean(selectedExam) || draft.length >= (collection === 'seven' ? 22 : 50));
    questionCount.textContent = collection === 'seven' ? draftLabel(authorIndex) : t('ข้อ ') + (authorIndex + 1) + t(' จาก ') + draft.length;
    draft[authorIndex]?.updatePreview();
  }

  function showAuthorQuestion(index) {
    authorIndex = index;
    updateQuestions();
  }
  function addQuestion() {
    const row = add(questions, 'fieldset');
    const legend = add(row, 'legend');
    const layout = add(row, 'div');
    layout.className = 'exam-edit-layout';
    const editor = add(layout, 'div');
    editor.className = 'exam-editor';
    const kind = control(editor, 'รูปแบบคำตอบ', 'select');
    selectOption(kind, 'เลือกตอบ A–D', 'choice');
    selectOption(kind, 'Grid-in (กรอกตัวเลข)', 'grid');
    const tags = questionTags(editor, verbal ? verbalTags : collection === 'seven' ? sevenTags : checkpointSubjects);
    const prompt = control(editor, 'โจทย์', 'textarea', 8000);
    prompt.rows = 9;
    prompt.placeholder = 'พิมพ์โจทย์ หรือใช้ปุ่มช่วยแทรกสมการ รูป และตาราง';
    const tools = [enhanceExamField(prompt, db, true)];
    const choices = labels.map(label => {
      const choice = control(editor, 'ตัวเลือก ' + label, 'textarea', 8000);
      choice.rows = 2;
      tools.push(enhanceExamField(choice, db));
      return choice;
    });
    const correct = control(editor, 'คำตอบที่ถูก', 'select');
    selectOption(correct, 'เลือกคำตอบ', '');
    labels.forEach((label, index) => selectOption(correct, label, String(index)));
    const remove = add(editor, 'button', 'เอาข้อนี้ออก');
    remove.type = 'button';
    remove.className = 'secondary';
    const grid = control(editor, 'เฉลย Grid-in', 'input', 32);
    grid.placeholder = 'เช่น -3, 0.5 หรือ 1/2';
    const solution = control(editor, 'วิธีทำ (แสดงหลังส่งแบบฝึกหัดเสริม)', 'textarea', 8000);
    solution.required = false;
    solution.rows = 5;
    solution.placeholder = 'อธิบายทีละขั้น ใช้ $...$ สำหรับสูตรในบรรทัด หรือ $$...$$ สำหรับสมการกลางบรรทัด';
    const preview = add(editor, 'button', 'ดูตัวอย่างแบบนักเรียน');
    preview.type = 'button';
    preview.className = 'secondary';
    const pane = add(layout, 'aside');
    pane.className = 'exam-preview';
    add(pane, 'h4', 'ตัวอย่างแบบนักเรียน');
    add(pane, 'p', 'เฉลยที่ไฮไลต์แสดงเฉพาะแอดมิน').className = 'muted';
    const output = add(pane, 'div');
    output.className = 'exam-attempt';
    const images = new Map();
    let updateTimer;
    const entry = { row, legend, kind, tags, solution, prompt, choices, correct, grid, remove, refresh, updatePreview };
    function updatePreview() {
      const index = draft.indexOf(entry);
      if (index === -1 || row.hidden) return;
      output.replaceChildren();
      const question = readQuestion(entry);
      const key = question.kind === 'grid' ? grid.value.trim() : correct.value;
      showQuestion(output, question, index, draft.length, null, () => {}, { key, images });
      if (question.solution) {
        add(output, 'strong', 'วิธีทำ');
        renderExamContent(add(output, 'div'), question.solution, db);
      }
    }
    editor.addEventListener('input', () => {
      clearTimeout(updateTimer);
      updateTimer = setTimeout(updatePreview, 120);
    });
    editor.addEventListener('change', updatePreview);
    function refresh() {
      const isGrid = kind.value === 'grid';
      choices.forEach((choice, index) => {
        choice.required = !isGrid;
        choice.parentElement.hidden = isGrid;
        tools[index + 1].hidden = isGrid || choice.readOnly;
      });
      correct.required = !isGrid;
      correct.parentElement.hidden = isGrid;
      grid.required = isGrid;
      grid.parentElement.hidden = !isGrid;
      tools[0].hidden = prompt.readOnly;
      updatePreview();
    }
    kind.addEventListener('change', refresh);
    refresh();
    preview.addEventListener('click', () => {
      if (dialog.open) return;
      body.replaceChildren();
      status.textContent = '';
      byId('exam-dialog-title').textContent = 'ตัวอย่างแบบนักเรียน';
      dialog.showModal();
      const example = add(body, 'div');
      example.className = 'exam-attempt';
      showQuestion(example, readQuestion(entry), draft.indexOf(entry), draft.length, null, () => {});
    });
    draft.push(entry);
    remove.addEventListener('click', () => {
      draft = draft.filter(question => question !== entry);
      clearTimeout(updateTimer);
      row.remove();
      updateQuestions();
    });
    updateQuestions();
  }

  function readQuestion(entry) {
    const kind = entry.kind.value;
    return {
      kind,
      tags: entry.tags.read(),
      solution: entry.solution.value.trim(),
      prompt: entry.prompt.value.trim(),
      choices: kind === 'grid' ? [] : entry.choices.map(choice => choice.value.trim()),
      correct: kind === 'grid' ? entry.grid.value.trim() : Number(entry.correct.value),
    };
  }

  function showQuestion(parent, question, index, count, answer, onAnswer, preview = null) {
    const fieldset = add(parent, 'fieldset');
    const legend = add(fieldset, 'legend', t('ข้อ ') + (index + 1) + t(' จาก ') + count);
    legend.tabIndex = -1;
    const prompt = add(fieldset, 'div');
    prompt.className = 'exam-question-text';
    if (preview && !question.prompt) add(prompt, 'p', 'ยังไม่ได้พิมพ์โจทย์').className = 'muted';
    else renderExamContent(prompt, question.prompt, db, preview?.images);
    if (question.kind === 'grid') {
      const mathExam = parent.closest('.cp-math');
      const input = control(fieldset, mathExam ? 'Answer' : t('คำตอบ Grid-in'), 'input', 6);
      input.required = false;
      input.value = answer ?? '';
      input.disabled = Boolean(preview);
      if (preview?.key) add(fieldset, 'p', 'เฉลย ' + preview.key).className = 'exam-preview-key';
      if (!mathExam) add(fieldset, 'small', t('กรอกได้ 5 อักขระ หรือ 6 ถ้ามีเครื่องหมายลบ สำหรับทศนิยมซ้ำให้กรอกเต็มช่อง โดยปัดหรือตัดที่หลักสุดท้าย'));
      input.addEventListener('input', () => onAnswer(input.value.trim() || null));
      return;
    }
    question.choices.forEach((choice, i) => {
      const label = add(fieldset, 'label');
      const radio = add(label, 'input');
      radio.type = 'radio';
      if (preview) radio.disabled = true;
      else radio.name = 'answer';
      if (preview?.key === String(i)) label.classList.add('exam-preview-key');
      radio.checked = answer === i;
      radio.addEventListener('change', () => onAnswer(i));
      const content = add(label, 'span', parent.closest('.cp-mode') ? '' : labels[i] + '. ');
      content.className = 'exam-choice-content';
      renderExamContent(content, choice, db, preview?.images);
    });
  }

  const mathSet = () => collection === 'exams' && !verbal;

  function resetDraft() {
    loadVersion++;
    selectedExam = null;
    loadedQuestions = [];
    mode.textContent = 'สร้างชุดข้อสอบ';
    saveButton.textContent = 'บันทึกชุดข้อสอบ';
    authorIndex = 0;
    byId('seven-title-hint').hidden = collection !== 'seven';
    author.elements.title.maxLength = titleLimit - (collection === 'seven' ? sevenPrefix.length : 0);
    author.elements.title.readOnly = false;
    author.reset();
    sevenFields();
    questions.replaceChildren();
    draft = [];
    addQuestion();
  }

    async function linkPractice(source, sets, trigger) {
    const owner = user;
    trigger.disabled = true;
    const [mapping, rounds] = await Promise.all([
      db.rpc('admin_exam_practice_link', { p_source: source.id }),
      db.rpc('admin_exam_report_rounds'),
    ]);
    const link = mapping.data;
    if (owner !== user || !trigger.isConnected) return;
    trigger.disabled = false;
    if (mapping.error || rounds.error) {
      message.textContent = 'โหลดการผูกชุดฝึกไม่สำเร็จ กรุณาลองใหม่';
      return;
    }

    const picker = add(document.body, 'dialog');
    picker.className = 'exam-library exam-practice-picker';
    picker.setAttribute('aria-label', 'ผูกชุดแบบฝึกหัดเสริม');
    add(picker, 'h2', 'ผูกชุดแบบฝึกหัดเสริม');
    add(picker, 'p', 'ชุดต้นฉบับ · ' + displayTitle(source.title));
    const form = add(picker, 'form');
    const label = add(form, 'label', 'ชุดฝึก');
    const select = add(label, 'select');
    select.required = true;
    select.add(new Option('เลือกชุดฝึก', ''));
    const attached = new Set(rounds.data.map(round => round.exam_id));
    const eligible = sets.filter(set => set.id !== source.id &&
      set.question_count >= source.question_count && !attached.has(set.id));
    add(form, 'small', 'ชุดที่ผูกกับรอบในปฏิทินจะเลือกได้เมื่อถอดออกจากทุกรอบ');
    for (const set of eligible) select.add(new Option(displayTitle(set.title) + ' · ' + set.question_count + t(' ข้อ'), set.id));
    const defaultCopy = eligible.filter(set => set.title === copyTitle(source.title));
    select.value = link?.practice_id || (defaultCopy.length === 1 ? defaultCopy[0].id : '');
    if (!select.value) select.value = '';
    const pairs = add(form, 'div');
    pairs.className = 'exam-practice-pairs';
    const feedback = add(form, 'p');
    feedback.setAttribute('role', 'status');
    const actions = add(form, 'div');
    actions.className = 'actions';
    if (link) {
      const unlink = add(actions, 'button', 'ยกเลิกการผูก');
      unlink.type = 'button';
      unlink.className = 'secondary exam-remove';
      unlink.addEventListener('click', async () => {
        if (!window.confirm('ยกเลิกการผูกชุดฝึกไหม')) return;
        const controls = [...form.querySelectorAll('button, select')];
        for (const control of controls) control.disabled = true;
        const result = await db.rpc('admin_unlink_exam_practice', { p_source: source.id });
        if (!picker.open || owner !== user) return;
        if (result.error || !result.data) {
          for (const control of controls) control.disabled = false;
          feedback.textContent = 'ยกเลิกการผูกไม่สำเร็จ กรุณาลองใหม่';
          return;
        }
        picker.close();
        await showSets();
        if (owner === user) message.textContent = 'ยกเลิกการผูกชุดฝึกแล้ว';
      });
    }
    const save = add(actions, 'button', 'บันทึกการผูก');
    save.type = 'submit';
    const cancel = add(actions, 'button', t('ปิด'));
    cancel.type = 'button';
    cancel.className = 'secondary';
    cancel.addEventListener('click', () => picker.close());
    picker.addEventListener('close', () => picker.remove(), { once: true });

    function renderPairs() {
      const target = eligible.find(set => set.id === select.value);
      pairs.replaceChildren();
      save.disabled = !target;
      if (!target) return;
      for (let i = 1; i <= source.question_count; i++) {
        const label = add(pairs, 'label', t('ข้อ ') + i + ' → ข้อในชุดฝึก');
        const choice = add(label, 'select');
        for (let n = 1; n <= target.question_count; n++) choice.add(new Option(t('ข้อ ') + n, String(n)));
        choice.value = String(target.id === link?.practice_id ? link.question_map[i - 1] : i);
      }
    }

    select.addEventListener('change', renderPairs);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (save.disabled || owner !== user) return;
      const map = Array.from(pairs.querySelectorAll('select'), field => Number(field.value));
      if (new Set(map).size !== map.length) {
        feedback.textContent = 'เลือกข้อในชุดฝึกให้ต่างกันในแต่ละคู่';
        return;
      }
      save.disabled = select.disabled = true;
      const result = await db.rpc('admin_save_exam_practice_link', {
        p_source: source.id, p_practice: select.value, p_map: map,
      });
      if (!picker.open || owner !== user) return;
      if (result.error || !result.data) {
        save.disabled = select.disabled = false;
        feedback.textContent = 'บันทึกการผูกไม่สำเร็จ ตรวจว่าชุดฝึกไม่ได้ผูกกับรอบในปฏิทินและคู่ข้อถูกต้อง';
        return;
      }
      picker.close();
      await showSets();
      if (owner !== user) return;
      message.textContent = 'บันทึกการผูกชุดฝึกแล้ว';
    });
    if (!eligible.length) feedback.textContent = 'ต้องมีชุดฝึกอีกชุดที่มีจำนวนข้อเพียงพอ';
    renderPairs();
    picker.showModal();
  }

  function manageDocument(exam) {
    const owner = user;
    const form = document.createElement('form');
    add(form, 'strong', displayTitle(exam.title));
    const label = add(form, 'label', 'ลิงก์เอกสารประกอบการเรียน');
    const input = add(label, 'input');
    input.type = 'url';
    input.required = true;
    input.maxLength = 2048;
    input.placeholder = 'https://';
    input.value = exam.math_handout || '';
    add(form, 'small', 'ใช้กับทุกรอบที่ผูกชุดต้นฉบับนี้ รวมถึงรอบที่เปิดไว้แล้ว');
    const feedback = add(form, 'p');
    feedback.setAttribute('role', 'status');
    const actions = add(form, 'div');
    actions.className = 'actions';
    const save = add(actions, 'button', 'บันทึกลิงก์');
    save.type = 'submit';
    const cancel = add(actions, 'button', 'ยกเลิก');
    cancel.type = 'button';
    cancel.className = 'secondary';
    cancel.onclick = closeAdminPopup;
    input.oninput = () => input.setCustomValidity('');
    form.onsubmit = async event => {
      event.preventDefault();
      if (owner !== user || save.disabled) return;
      const url = input.value.trim();
      if (!/^https?:\/\/[^/\s]+\S*$/i.test(url)) {
        input.setCustomValidity('กรุณาใส่ลิงก์ที่ขึ้นต้นด้วย https:// หรือ http://');
        input.reportValidity();
        return;
      }
      save.disabled = input.readOnly = true;
      feedback.textContent = 'กำลังบันทึก…';
      const { data, error } = await db.rpc('admin_math_handout', {
        p_exam_id: exam.id, p_url: url, p_previous: exam.math_handout || '',
      });
      if (owner !== user) return;
      if (data === 'saved' && !error) {
        if (form.isConnected) closeAdminPopup();
        await showSets();
        if (owner === user && !message.textContent) message.textContent = 'บันทึกลิงก์เอกสารแล้ว · ' + displayTitle(exam.title);
        return;
      }
      save.disabled = input.readOnly = false;
      if (data === 'conflict' || data === 'unavailable') {
        feedback.textContent = 'ข้อมูลชุดนี้เปลี่ยนไปแล้ว กรุณาปิดหน้าต่างแล้วเลือกชุดอีกครั้ง';
        save.disabled = true;
        await showSets();
      } else feedback.textContent = 'บันทึกไม่สำเร็จ กรุณาตรวจสอบลิงก์แล้วลองอีกครั้ง';
    };
    adminPopup('จัดการเอกสาร', [form]);
    input.focus();
  }

  async function showSets() {
    if (user?.role !== 'admin') return;
    const owner = user;
    const version = ++listVersion;
    const list = byId('exam-list');
    clearVisibility();
    matches.textContent = '';
    const result = await db.rpc(mathSet() ? 'admin_math_sets' : 'admin_exam_sets_with_duration');
    if (owner !== user || version !== listVersion) return;
    list.replaceChildren();
    if (result.error) {
      message.textContent = 'โหลดชุดข้อสอบไม่สำเร็จ';
      return;
    }
    const sets = result.data.filter(exam => exam.title.startsWith(sevenPrefix) === (collection === 'seven'));
    if (collection === 'seven') {
      let schedules;
      try { schedules = await seven.rpc('list'); }
      catch (e) { message.textContent = e.message; return; }
      if (owner !== user || version !== listVersion) return;
      message.textContent = sets.length ? '' : 'ยังไม่มีชุดข้อสอบ';
      if(!verbal) visibility=scheduleNotice(visibilityNote,schedules);
      const children = new Set(schedules.map(test=>test.second));
      const available = sets.filter(e=>e.question_count==22 && !children.has(e.id) && !schedules.some(t=>t.id===e.id));
      for (const exam of sets) {
        if (children.has(exam.id)) continue;
        const container = add(list, 'li');
        const schedule = schedules.find(test => test.id === exam.id);
        renderRow(container, exam, false, schedule);
        const second = sets.find(e=>e.id===schedule?.second);
        if (second) {
          const branch = add(container,'ul');
          branch.className = 'exam-practice-branch';
          renderRow(add(branch,'li'),second,true,schedule);
        }
        seven.controls(container,exam,schedule,showSets,available,second,visibility?.updateHint);
      }
      filterSets();
      return;
    }
    const links = await Promise.all(sets.map(exam => db.rpc('admin_exam_practice_link', { p_source: exam.id })));
    if (owner !== user) return;
    if (version !== listVersion) return;
    const byExamId = new Map(sets.map(exam => [exam.id, exam]));
    const targets = new Map();
    links.forEach(({ data }, i) => {
      if (byExamId.has(data?.practice_id)) targets.set(sets[i].id, byExamId.get(data.practice_id));
    });
    const children = new Set(Array.from(targets.values(), exam => exam.id));
    list.replaceChildren();
    message.textContent = links.some(link => link.error) ? 'โหลดการผูกชุดฝึกบางชุดไม่สำเร็จ'
      : sets.length ? '' : 'ยังไม่มีชุดข้อสอบ';
    for (const exam of sets) {
      if (children.has(exam.id) && !targets.has(exam.id)) continue;
      const group = add(list, 'li');
      renderRow(group, exam, false);
      if (targets.has(exam.id)) {
        const branch = add(group, 'ul');
        branch.className = 'exam-practice-branch';
        renderRow(add(branch, 'li'), targets.get(exam.id), true);
      }
    }

    filterSets();

    function renderRow(parent, exam, linked, schedule) {
      const row = add(parent, 'div');
      row.className = 'exam-set-row';
      const isSeven = collection === 'seven';
      exam.isPractice = linked || exam.practice_only;
      const role = isSeven ? (schedule ? (linked ? 'Module 2' : 'Module 1') : 'ยังไม่ผูกชุด')
        : exam.isPractice ? 'แบบฝึกหัดเสริม' : 'ต้นฉบับ';
      const symbol = add(row, 'span');
      symbol.className = 'admin-set-icon';
      symbol.setAttribute('aria-hidden', 'true');
      if (schedule) symbol.textContent = linked ? 'M2' : 'M1';
      else symbol.append(adminIcon(linked ? 'link' : 'paper'));
      const info = add(row, 'div');
      info.className = 'admin-set-info';
      const title = add(info, 'strong', isSeven ? exam.title.slice(sevenPrefix.length) : exam.title);
      title.className = 'admin-set-title';
      add(info, 'span', role).className = 'admin-set-role';
      const minutes = exam.duration_minutes ? (mathSet() && !exam.isPractice ? 'เวลาแนะนำ ' : '') + exam.duration_minutes + t(' นาที ') : 'ยังไม่ได้กำหนดเวลา';
      const meta = add(info, 'small', exam.question_count + ' ข้อ · ' + minutes);
      meta.prepend(adminIcon('time'));
      if (mathSet() && !exam.isPractice) meta.append(exam.math_handout ? ' · ✓ มีเอกสาร' : ' · ⚠ ยังไม่มีเอกสาร');
      if (schedule) {
        const state = schedule.status==='closed'?'ปิดสอบแล้ว':schedule.status==='locked'?'กำหนดสอบ':'เปิดสอบ';
        meta.append(' · '+state+' '+sevenWindow(schedule, verbal));
      }
      for (const [label, isCopy] of [['ดูโจทย์', false], ['ทำสำเนา', true]]) {
        if (linked && isCopy) continue;
        const button = add(row, 'button', label);
        button.type = 'button';
        button.className = 'secondary';
        button.setAttribute('aria-label', label + ' ' + displayTitle(exam.title));
        if (!isCopy) button.prepend(adminIcon('eye'));
        button.addEventListener('click', () => loadSet(exam, isCopy, button));
      }
      if (schedule) return;
      if (mathSet() && !exam.isPractice && targets.has(exam.id)) {
        const manage = add(row, 'button', 'จัดการเอกสาร');
        manage.type = 'button';
        manage.prepend(adminIcon('paper'));
        manage.setAttribute('aria-label', 'จัดการเอกสาร ' + displayTitle(exam.title));
        manage.onclick = () => manageDocument(exam);
      }
      if (collection !== 'seven' && !exam.isPractice) {
        const label = targets.has(exam.id) ? 'แก้ไขการผูกชุดฝึก' : 'ผูกชุดแบบฝึกหัดเสริม';
        const practice = add(row, 'button', label);
        practice.type = 'button';
        practice.className = 'secondary';
        practice.setAttribute('aria-label', label + ' ' + displayTitle(exam.title));
        practice.addEventListener('click', () => linkPractice(exam, sets, practice));
      }
      const remove = add(row, 'button', 'ลบชุดข้อสอบ');
      remove.type = 'button';
      remove.className = 'secondary exam-remove';
      remove.setAttribute('aria-label', 'ลบชุดข้อสอบ ' + displayTitle(exam.title));
      remove.addEventListener('click', async () => {
        if (saveButton.disabled || !window.confirm('ลบชุด “' + displayTitle(exam.title) + '” หรือไม่? ทุกคนที่กำลังทำชุดนี้จะส่งคำตอบต่อไม่ได้')) return;
        remove.disabled = true;
        const { data, error } = await db.rpc('admin_remove_exam_set', { p_exam_id: exam.id });
        if (owner !== user) return;
        if (error || data !== 'removed') {
          remove.disabled = false;
          message.textContent = 'ลบชุดข้อสอบไม่สำเร็จ';
          return;
        }
        loadVersion++;
        if (selectedExam?.id === exam.id) resetDraft();
        await showSets();
        if (owner === user) message.textContent = 'ลบชุดข้อสอบแล้ว';
      });
    }
  }

  function hasUnsavedChanges() {
    const minutes = author.elements.exam_minutes.value;
    if (selectedExam) return annotationsChanged() || minutes !== String(selectedExam.duration_minutes ?? '');
    return Boolean(draft.length > 1 || minutes || author.elements.title.value.trim() || draft.some(q =>
      q.prompt.value.trim() || q.tags.read().length || q.solution.value.trim() || q.grid.value.trim() || q.kind.value === 'grid' || q.choices.some(c => c.value.trim()) || q.correct.value !== ''));
  }

  async function loadSet(exam, isCopy, button) {
    if (saveButton.disabled || (hasUnsavedChanges() && !window.confirm('ละทิ้งการแก้ไขที่ยังไม่ได้บันทึกหรือไม่?'))) return;
    const version = ++loadVersion;
    const owner = user;
    button.disabled = true;
    const { data, error } = await db.rpc('admin_exam_copy_source', { p_exam_id: exam.id });
    button.disabled = false;
    if (version !== loadVersion || owner !== user) return;
    if (error || !data) {
      message.textContent = 'โหลดชุดข้อสอบไม่สำเร็จ';
      return;
    }
    questions.replaceChildren();
    draft = [];
    for (const question of data) {
      addQuestion();
      const entry = draft.at(-1);
      entry.kind.value = question.kind === 'grid' ? 'grid' : 'choice';
      entry.kind.disabled = !isCopy;
      entry.tags.load(question.tags || []);
      entry.solution.value = question.solution || '';
      entry.grid.value = question.kind === 'grid' ? String(question.correct) : '';
      entry.grid.readOnly = !isCopy;
      entry.prompt.value = question.prompt;
      entry.prompt.readOnly = !isCopy;
      entry.choices.forEach((choice, index) => {
        choice.value = question.choices?.[index] ?? '';
        choice.readOnly = !isCopy;
      });
      entry.correct.value = String(question.correct);
      entry.correct.disabled = !isCopy;
      entry.remove.hidden = !isCopy;
      entry.refresh();
    }

    loadedQuestions = data;
    sevenFields(!isCopy);
    selectedExam = isCopy ? null : exam;
    const title = author.elements.title;
    byId('seven-title-hint').hidden = collection !== 'seven' || !isCopy;
    const rawTitle = collection === 'seven' ? exam.title.slice(sevenPrefix.length) : exam.title;
    title.value = isCopy ? ('สำเนา ' + rawTitle).slice(0, title.maxLength) : displayTitle(exam.title);
    title.readOnly = !isCopy;
    author.elements.exam_minutes.value = exam.duration_minutes ?? '';
    mode.textContent = isCopy ? 'สร้างสำเนาชุดข้อสอบ' : 'ดูชุดข้อสอบ';
    showAuthorQuestion(0);
    saveButton.textContent = isCopy ? 'บันทึกชุดข้อสอบ' : 'บันทึกเวลา แท็ก และวิธีทำ';
    openAuthor();
    if (isCopy) title.select();
  }

  function openAuthor() {
    message.textContent = '';
    content.before(message);
    workspace.showModal();
    content.scrollTop = 0;
    author.elements.title.focus({preventScroll:true});
  }
  function finishAuthor() {
    workspace.close();
    byId('exam-sets-title').parentElement.after(message);
    message.textContent = '';
    resetDraft();
  }
  function requestClose() {
    if (saveButton.disabled) return;
    if (hasUnsavedChanges() && !window.confirm('ยังไม่ได้บันทึกการเปลี่ยนแปลง ต้องการปิดและทิ้งการแก้ไขหรือไม่?')) return;
    finishAuthor();
  }
  byId('admin-new-set').onclick = () => {
    if (saveButton.disabled || workspace.open) return;
    resetDraft();
    openAuthor();
  };
  byId('exam-author-close').onclick = requestClose;
  workspace.oncancel = event => {
    event.preventDefault();
    requestClose();
  };
  window.addEventListener('beforeunload', event => {
    if (!workspace.open || !hasUnsavedChanges()) return;
    event.preventDefault();
    event.returnValue = true;
  });

  previousQuestion.addEventListener('click', () => showAuthorQuestion(authorIndex - 1));
  nextQuestion.addEventListener('click', () => {
    if (authorIndex === draft.length - 1) {
      if (selectedExam || draft.length >= (collection === 'seven' ? 22 : 50)) return;
      addQuestion();
    }
    showAuthorQuestion(authorIndex + 1);
    draft[authorIndex].prompt.focus({ preventScroll: true });
  });
  author.addEventListener('submit', async event => {
    event.preventDefault();
    if (user?.role !== 'admin') return;
    if (saveButton.disabled || !workspace.open) return;
    message.textContent = '';
    const owner = user;
    const button = saveButton;
    const minutes = author.elements.exam_minutes;
    if (!minutes.reportValidity()) return;
    const value = collection === 'seven' ? 35 : minutes.value === '' ? null : minutes.valueAsNumber;
    if (collection === 'seven') {
      const bad = draft.findIndex(entry => {
        const tags = entry.tags.read();
        return tags.length !== 2 || !(verbal ? verbalTags : sevenTags).get(tags[0])?.includes(tags[1]);
      });
      if (bad >= 0) {
        showAuthorQuestion(bad);
        message.textContent = 'กรุณาเลือก Domain และ Skill · ' + draftLabel(bad);
        draft[bad].row.querySelector('.question-tags select').focus();
        return;
      }
      if (!selectedExam && draft.length !== 22) {
        message.textContent = 'กรุณาสร้างให้ครบ 22 ข้อ ขณะนี้มี ' + draft.length + ' ข้อ';
        message.scrollIntoView({block:'center'});
        return;
      }
    }
    if (selectedExam) {
      const exam = selectedExam;
      button.disabled = content.inert = true;
      try {
        const changes = annotationsChanged() ? annotations() : null;
        const params = { p_exam_id: exam.id, p_minutes: value };
        const { data, error } = mathSet()
          ? await db.rpc('admin_math_set_save', { ...params, p_title:null, p_questions:changes ? loadedQuestions : null,
              p_notes:changes, p_doc:null, p_practice:false })
          : changes
          ? await db.rpc('admin_save_exam_notes', { ...params, p_original: loadedQuestions, p_notes: changes })
          : await db.rpc('admin_set_exam_set_duration', params);
        if (owner !== user) return;
        if (error || data !== 'saved') {
          message.textContent = data === 'conflict'
            ? 'ชุดนี้มีการแก้ไขแล้ว กรุณาเปิดชุดข้อสอบใหม่'
            : 'บันทึกไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อและการติดตั้ง SQL วิธีทำ';
          return;
        }
        if (changes) loadedQuestions = loadedQuestions.map((q, i) => ({ ...q, ...changes[i] }));
        exam.duration_minutes = value;
        finishAuthor();
        await showSets();
        if (owner === user && !message.textContent) message.textContent = 'บันทึกข้อมูลชุดข้อสอบแล้ว';
      } finally {
        button.disabled = content.inert = false;
      }
      return;
    }
    let title = author.elements.title.value.trim().replace(/^7Days11Tests Pro Max · /, '7Days11Tests · ');
    if (collection === 'seven') {
      if (title && !title.startsWith(sevenPrefix)) title = sevenPrefix + title;
    } else if (title.startsWith(sevenPrefix)) {
      message.textContent = 'กรุณาสร้างชุดนี้ในแท็บชุดข้อสอบ ' + displayTitle(sevenPrefix.slice(0,-3));
      author.elements.title.focus();
      return;
    }
    const values = draft.map(readQuestion);
    if (!title) {
      message.textContent = 'กรุณากรอกชื่อชุดข้อสอบ';
      author.elements.title.focus();
      return;
    }
    for (const [index, q] of values.entries()) {
      const entry = draft[index];
      const invalid = !q.prompt ? entry.prompt
        : q.kind === 'grid' ? (!validGridAnswer(q.correct) ? entry.grid : null)
        : entry.choices.find(choice => !choice.value.trim()) || (!entry.correct.value ? entry.correct : null);
      if (!invalid) continue;
      showAuthorQuestion(index);
      invalid.focus();
      message.textContent = invalid === entry.grid ? 'กรุณากรอกเฉลย Grid-in เป็นจำนวนเต็ม ทศนิยม หรือเศษส่วน'
        : 'กรุณากรอกโจทย์ ตัวเลือก และเฉลยให้ครบ';
      return;
    }
    button.disabled = content.inert = true;
    try {
      if (collection === 'seven') {
        try {
          await seven.rpc('create', {title, questions: values});
          if (owner !== user) return;
          if (owner !== user) return;
          finishAuthor();
          await showSets();
          message.textContent = 'บันทึกแล้ว · ผูกชุด Module 2 และตั้งรหัสผ่านทั้งสองชุดเพื่อเผยแพร่';
        } catch (e) { message.textContent = e.message; }
        message.scrollIntoView({block:'center'});
        return;
      }
      const { error } = await db.rpc(mathSet() ? 'admin_math_set_save' : 'admin_create_rich_exam', {
        ...(mathSet() ? {p_exam_id:null, p_notes:null, p_doc:null, p_practice:false} : {}),
        p_title: title, p_questions: values, p_minutes: value,
      });
      if (owner !== user) return;
      if (error) {
        message.textContent = 'บันทึกชุดข้อสอบไม่สำเร็จ';
        return;
      }
      finishAuthor();
      await showSets();
      if (owner === user && !message.textContent) message.textContent = 'บันทึกชุดข้อสอบแล้ว';
    } finally {
      button.disabled = content.inert = false;
    }
  });
  resetDraft();

  function formatTime(ms) {
    if (ms == null) return t('ไม่มีข้อมูลเวลา');
    const seconds = Math.floor(ms / 1000);
    return Math.floor(seconds / 60) + t(' นาที ') + String(seconds % 60).padStart(2, '0') + t(' วินาที');
  }

  function answerLabel(answer, question) {
    if (answer == null) return '—';
    return question.kind === 'grid' ? String(answer) : labels[Number(answer)] || '—';
  }

  function addTimingSummary(panel, solve, review, other) {
    const sum = times => times.reduce((a,b)=>a+b,0);
    add(panel,'p', 'Total '+formatTime(sum(solve)+sum(review)+other)+' · Solving '+formatTime(sum(solve))+
      ' · Review '+formatTime(sum(review))+' · Other '+formatTime(other));
  }
  function showExamReview(panel, { review, own_ms, average_ms, review_ms, other_ms }) {
    panel.replaceChildren();
    panel.classList.add('exam-review');
    const score = review.filter(item => item.is_correct).length;
    const title = add(panel, 'h3', t('ตอบถูก') + ' ' + score + ' / ' + review.length + t(' ข้อ'));
    title.setAttribute('role', 'status');
    if (review_ms) addTimingSummary(panel, own_ms, review_ms, other_ms);
    if (!average_ms) add(panel, 'p', t('ค่าเฉลี่ยจะแสดงเมื่อรอบนี้ปิดรับคำตอบ'));
    const detailed = review.some(item => item.prompt != null);
    const overview = detailed ? add(panel, 'details') : panel;
    if (detailed) add(overview, 'summary', t('ผลตรวจรายข้อ') + ' · ' + t('สรุปเวลาทำข้อสอบ'));
    const scroller = add(overview, 'div');
    scroller.className = 'review-scroll';
    const table = add(scroller, 'table');
    table.setAttribute('aria-label', t('ผลตรวจรายข้อ'));
    const header = add(add(table, 'thead'), 'tr');
    for (const text of ['ข้อ', 'คำตอบของคุณ', 'คำตอบที่ถูก', 'ผลตรวจ', ...(review_ms ? ['Solving','Review','Avg. solving (correct)'] : ['เวลาที่คุณใช้','เฉลี่ยของคนที่ตอบถูก'])]) {
      add(header, 'th', t(text)).scope = 'col';
    }
    const rows = add(table, 'tbody');
    review.forEach((item, i) => {
      const row = add(rows, 'tr');
      add(row, 'th', String(i + 1)).scope = 'row';
      add(row, 'td', answerLabel(item.answer, item));
      add(row, 'td', answerLabel(item.key, item));
      const result = add(row, 'td');
      add(result, 'span', item.answer == null ? 'Blank' : t(item.is_correct ? 'ตอบถูก' : 'ตอบผิด')).className =
        item.is_correct ? 'review-right' : 'review-wrong';
      add(row, 'td', formatTime(own_ms?.[i]));
      if (review_ms) add(row,'td',formatTime(review_ms[i]));
      add(row, 'td', average_ms ? formatTime(average_ms[i]) : '—');
    });
    if (!detailed) return;
    add(panel, 'h3', document.documentElement.lang === 'en' ? 'Questions and answers' : 'โจทย์และเฉลย');
    review.forEach((item, i) => {
      const card = add(panel, 'details');
      card.className = 'math-review-item';
      card.open = true;
      const heading = add(card, 'summary', t('ข้อ') + ' ' + (i + 1) + ' · ');
      add(heading, 'span', item.answer == null ? 'Blank' : t(item.is_correct ? 'ตอบถูก' : 'ตอบผิด')).className =
        item.is_correct ? 'review-right' : 'review-wrong';
      renderSolution(card, item, true);
    });
  }

  async function showTiming(slot, request, admin = false) {
    const summary = add(body, 'section');
    summary.className = 'exam-timing';
    add(summary, 'h3', t('สรุปเวลาทำข้อสอบ'));
    const note = add(summary, 'p', t('กำลังโหลด…'));
    const { data, error } = await db.rpc(admin ? 'slot_exam_timing' : 'math_checkpoint_results', { p_slot_id: slot.id });
    if (request !== dialogRequest) return;
    if (error || !data) {
      note.textContent = t('โหลดสถิติเวลาไม่สำเร็จ');
      return;
    }
    if (!admin && data.review?.length) {
      if (data.resources?.mode === 'online') {
        body.querySelector('.class-resources')?.remove();
        showClassResources(slot, { resources: data.resources, status: 'submitted' });
      }
      return showExamReview(summary, data);
    }
    note.textContent = data.average_ms ? '' : t('ค่าเฉลี่ยจะแสดงเมื่อรอบนี้ปิดรับคำตอบ');
    if (!note.textContent) note.remove();
    const table = add(summary, 'table');
    const header = add(add(table, 'thead'), 'tr');
    const columns = [t('ข้อ')];
    if (!admin) columns.push(t('เวลาที่คุณใช้'));
    columns.push(t('เฉลี่ยของคนที่ตอบถูก'));
    for (const column of columns) add(header, 'th', column).scope = 'col';
    const rows = add(table, 'tbody');
    for (let i = 0; i < data.count; i++) {
      const row = add(rows, 'tr');
      add(row, 'th', String(i + 1)).scope = 'row';
      if (!admin) add(row, 'td', formatTime(data.own_ms?.[i]));
      add(row, 'td', data.average_ms ? formatTime(data.average_ms[i]) : t('รอปิดรับคำตอบ'));
    }
  }

  function showClassResources(slot, data) {
    const info = data.resources;
    if (!info || data.status === 'early' || data.status === 'denied') return;
    const panel = add(body, 'section');
    panel.className = 'class-resources';
    if (data.status === 'submitted' && (info.mode === 'online' || info.mode === 'onsite')) body.prepend(panel);
    const mode = { online: 'Online', onsite: 'Onsite' }[info.mode];
    add(panel, 'strong', t('ข้อมูลเข้าเรียน') + (mode ? ' · ' + mode : ''));
    add(panel, 'div', slot.lesson_title + ' · ' + thaiTime().formatRange(
      new Date(slot.starts_at), new Date(slot.ends_at)) + t(' เวลาไทย'));
    const actions = add(panel, 'div');
    actions.className = 'actions';
    function resourceLink(value, title) {
      if (!value) return false;
      let url;
      try { url = new URL(value); } catch { return false; }
      if (!['https:', 'http:'].includes(url.protocol)) return false;
      const link = add(actions, 'a', title + ' ↗');
      link.href = url.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      return true;
    }
    if (info.mode === 'onsite') {
      add(actions, 'span', info.onsite_location
        ? t('สถานที่เรียน') + ' · ' + info.onsite_location : t('ยังไม่ได้ระบุสถานที่เรียน'));
    }
    if (info.mode === 'online' || info.mode === 'onsite') {
      if (info.unlocked === true) {
        mathRoom(db, info.mode === 'online' ? actions : add(panel, 'div'), slot.id, info);
      } else {
        const en = document.documentElement.lang === 'en';
        if (info.required === 0) {
          add(panel, 'div', en ? 'No exam has been assigned. Please contact the instructor.' : 'รอบนี้ยังไม่ได้ผูกข้อสอบ กรุณาติดต่อผู้สอน');
          return;
        }
        if (info.required > 0) add(panel, 'strong',
          (en ? 'Submitted ' : 'ส่งแล้ว ') + info.submitted + '/' + info.required +
          (en ? (info.required === 1 ? ' set' : ' sets') : ' ชุด'));
        if (!body.querySelector('.math-online-notice')) addMathDeadline(panel, info.required);
      }
      return;
    }
    showDocuments(info, resourceLink, data.status === 'open' ? 'Open Handout' : t('เปิดเอกสารแจก'));
    if (data.status === 'ready') add(panel, 'small', t('เปิดลิงก์ได้โดยยังไม่เริ่มจับเวลา'));
  }

  // The Onsite results RPC contains timing only. Re-read the seat after a
  // submission instead of keeping the resource panel from the start of the exam.
  async function refreshOnsiteResources(slot, request) {
    if (slot.attendance_mode !== 'onsite') return;
    body.querySelector('.class-resources')?.remove();
    const { data, error } = await db.rpc('slot_exam', { p_slot_id: slot.id });
    if (request !== dialogRequest || error || data?.status !== 'submitted') return;
    showClassResources(slot, data);
  }

  async function reloadMathSet(slot, request, panel) {
    const { data, error } = await db.rpc('slot_exam', { p_slot_id: slot.id });
    if (request !== dialogRequest || !panel.isConnected) return;
    if (error || !data) throw error;
    stopAttempt();
    body.replaceChildren();
    status.textContent = '';
    showStudent(slot, data, request);
  }

  function showDecision(slot, data, request, storedKey) {
    const en = document.documentElement.lang === 'en';
    const { target, start, closes } = examWindow(data, false);
    const extra = (target - start) / 2;
    const cutoff = Date.parse(data.closes_at);
    const offset = Date.parse(data.server_now) - Date.now();
    const now = () => Date.now() + offset;
    body.replaceChildren();
    dialog.scrollTop = 0;
    status.textContent = '';
    const panel = add(body, 'section');
    panel.className = 'cp-decision';
    const prefix = slot.setNumber ? (en ? 'Set ' : 'ชุดที่ ') + slot.setNumber + ' ' : '';
    add(panel, 'b', prefix + displayTitle(data.title || 'Checkpoint Math'));
    const title = add(panel, 'h3', en ? 'Time limit reached' : 'ครบเวลาที่กำหนดแล้ว');
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
    const countdown = add(panel, 'div');
    countdown.setAttribute('role', 'timer');
    countdown.setAttribute('aria-label', en ? 'Time left to choose' : 'เวลาที่เหลือในการเลือก');
    add(countdown, 'span', en ? 'Time to choose' : 'เหลือเวลาเลือก');
    const counter = add(countdown, 'strong');
    add(countdown, 'span', en ? 'seconds' : 'วินาที');
    const actions = add(panel, 'div');
    actions.className = 'cp-decision-actions';
    const send = add(actions, 'button', en ? 'Submit now' : 'ส่งทันที');
    send.className = 'secondary';
    const extend = add(actions, 'button');
    const note = add(panel, 'p');
    note.setAttribute('role', 'alert');
    let busy = false;
    function update() {
      const current = now();
      const remaining = closes - current;
      if (remaining <= 0) {
        stopAttempt();
        showTimeUp(slot, request, storedKey);
        return;
      }
      const seconds = Math.ceil(remaining / 1000);
      counter.textContent = String(seconds);
      const allowed = current + extra > cutoff
        ? (en ? 'Continue until 4:00 PM (Thailand)' : 'ทำต่อถึง 16:00 น. (เวลาไทย)')
        : (en ? 'Get ' + extra / 60000 + ' more min' : 'ขอเวลาเพิ่ม ' + extra / 60000 + ' นาที');
      if (extend.textContent !== allowed) extend.textContent = allowed;
    }
    async function choose(choice) {
      if (busy || !panel.isConnected) return;
      if (now() >= closes) return update();
      busy = send.disabled = extend.disabled = true;
      note.textContent = en ? 'Saving your choice…' : 'กำลังบันทึกการเลือก…';
      try {
        const { data: result, error } = await db.rpc('checkpoint_math_choice', { p_slot_id: slot.id, p_choice: choice });
        if (request !== dialogRequest || !panel.isConnected) return;
        if (error || !result) throw error;
        if (result.status === 'submitted') {
          stopAttempt();
          return showTimeUp(slot, request, storedKey, result.chosen);
        }
        if (!['extended','removed','early'].includes(result.status)) throw new Error(result.status);
        await reloadMathSet(slot, request, panel);
      } catch {
        if (request !== dialogRequest || !panel.isConnected) return;
        busy = send.disabled = extend.disabled = false;
        note.textContent = en ? 'Could not confirm your choice. Please try again.' : 'ยังยืนยันการเลือกไม่ได้ กรุณาลองอีกครั้ง';
        update();
      }
    }
    send.onclick = () => choose('submit');
    extend.onclick = () => choose('extend');
    const timer = window.setInterval(update, 250);
    document.addEventListener('visibilitychange', update);
    stopAttempt = () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
      stopAttempt = () => {};
    };
    update();
  }

  // Keep the short receipt separate from the detailed review and classroom.
  function showMathReceipt(slot, request, automatic = false) {
    const en = document.documentElement.lang === 'en';
    const ids = slot.mathUnitIds || [slot.id];
    stopAttempt();
    status.textContent = '';
    body.replaceChildren();
    const panel = add(body, 'section');
    panel.className = 'math-receipt';
    add(panel, 'div', '✓').setAttribute('aria-hidden', 'true');
    const count = ids.length + '/' + ids.length + (en ? (ids.length === 1 ? ' set' : ' sets') : ' ชุด');
    const title = add(panel, 'h2', (en ? 'All exams submitted' : 'ส่งข้อสอบครบแล้ว') + ' (' + count + ')');
    title.setAttribute('role', 'status');
    if (automatic) add(panel, 'p', en ? 'Your saved answers were submitted automatically.' : 'ระบบส่งคำตอบที่บันทึกไว้ให้อัตโนมัติแล้ว');
    const scores = add(panel, 'div');
    scores.className = 'math-receipt-scores';
    ids.forEach(async (id, i) => {
      const card = add(scores, 'div');
      add(card, 'strong', (en ? 'Set ' : 'ชุดที่ ') + (i + 1));
      const score = add(card, 'b', t('กำลังโหลด…'));
      let data;
      try { ({ data } = await db.rpc('math_checkpoint_results', { p_slot_id:id })); } catch { /* Receipt stays available offline. */ }
      if (dialogRequest !== request || !card.isConnected) return;
      if (!data?.review?.length) {
        score.textContent = t('ส่งคำตอบแล้ว');
        return;
      }
      const correct = data.review.filter(q => q.is_correct).length;
      score.textContent = correct + ' / ' + data.review.length + (en ? ' points' : ' คะแนน');
      if (data.own_ms) {
        const time = [...data.own_ms, ...(data.review_ms || []), data.other_ms].reduce((sum, ms) => sum + (Number(ms) || 0), 0);
        add(card, 'span', (en ? 'Time ' : 'เวลา ') + formatTime(time));
      }
      add(card, 'span', 'Blank ' + data.review.filter(q => q.answer == null || q.answer === '').length);
    });
    const back = add(panel, 'button', en ? 'Back to home' : 'กลับหน้าหลัก');
    back.type = 'button';
    back.onclick = () => {
      dialog.close();
      onMathHome?.();
    };
    dialog.scrollTop = 0;
    back.focus({preventScroll:true});
  }

  function nextSetLabel(slot) {
    const en = document.documentElement.lang === 'en';
    return slot.setNumber === 1 ? (en ? 'Go to Set 2' : 'ไปชุดที่ 2') : (en ? 'View results' : 'ดูผลสอบ');
  }

  function showTimeUp(slot, request, storedKey, chosen = false) {
    const en = document.documentElement.lang === 'en';
    body.replaceChildren();
    dialog.scrollTop = 0;
    status.textContent = '';
    const panel = add(body, 'section');
    panel.className = 'cp-time-up';
    const title = add(panel, 'h3', chosen ? (en ? 'Answers submitted' : 'ส่งคำตอบแล้ว') : (en ? 'Time is up' : 'หมดเวลาทำข้อสอบแล้ว'));
    title.setAttribute('role', 'alert');
    const message = add(panel, 'p');
    message.setAttribute('role', 'status');
    const close = add(panel, 'button', en ? 'Close exam' : 'ปิดข้อสอบ');
    close.onclick = () => dialog.close();
    close.focus();
    const retry = add(panel, 'button', en ? 'Check again' : 'ตรวจสอบอีกครั้ง');
    retry.className = 'secondary';
    let next;
    stopAttempt = () => { clearTimeout(next); stopAttempt = () => {}; };
    async function verify() {
      if (request !== dialogRequest || !panel.isConnected) return;
      retry.hidden = true;
      message.textContent = en ? 'Checking automatic submission…' : 'กำลังตรวจสอบการส่งคำตอบอัตโนมัติ…';
      let outcome;
      try {
        outcome = chosen ? 'submitted' : await finishMathTimer(db, slot.id);
        if (outcome === 'extended' || outcome === 'decision') {
          await reloadMathSet(slot, request, panel);
          return;
        }
      } catch { /* Retry below. */ }
      if (request !== dialogRequest || !panel.isConnected) return;
      if (outcome === 'open') {
        next = setTimeout(verify, 1000);
      } else if (outcome === 'submitted') {
        try { localStorage.removeItem(storedKey); } catch {}
        message.textContent = chosen ? (en ? 'Unanswered questions count as Blank.' : 'ข้อที่ไม่ได้ตอบจะนับเป็น Blank')
          : en ? 'Your saved answers were submitted automatically. Unanswered questions count as Blank.'
          : 'ระบบส่งคำตอบที่บันทึกไว้ให้อัตโนมัติแล้ว ข้อที่ไม่ได้ตอบจะนับเป็น Blank';
        if (slot.setNumber !== 1) return showMathReceipt(slot, request, !chosen);
        void refreshOnsiteResources(slot, request);
        const view = add(panel, 'button', nextSetLabel(slot));
        view.className = 'secondary';
        view.onclick = slot.chooseAgain || (() => {
          view.remove();
          void showTiming(slot, request);
        });
      } else {
        message.textContent = en ? 'Submission has not been confirmed yet. Check your connection and try again.'
          : 'ยังยืนยันการส่งไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง';
        retry.hidden = false;
      }
    }
    retry.onclick = verify;
    void verify();
  }

  function showStudent(slot, data, request) {
    if (data.resources?.mode === 'onsite') slot = { ...slot, attendance_mode: 'onsite' };
    if (data.status === 'open' && data.math_timer?.started_at) {
      const { decisionAt } = examWindow(data, false);
      if (decisionAt && Date.parse(data.server_now) >= decisionAt) {
        return showDecision(slot, data, request, 'checkpoint-exam:' + user.id + ':' + slot.id);
      }
    }
    if (data.math_timer?.started_at && data.math_timer.revision != null && ['expired','closed'].includes(data.status)) {
      showTimeUp(slot, request, 'checkpoint-exam:' + user.id + ':' + slot.id);
      return;
    }
    const messages = {
      early: t('ข้อสอบจะเปิดตามเวลาที่แสดงด้านบน'),
      none: t('รอบนี้ยังไม่มีชุดข้อสอบ'),
      closed: t('ปิดรับคำตอบแล้ว'),
      expired: t('หมดเวลาทำข้อสอบแล้ว'),
      removed: t('ข้อสอบสิ้นสุดแล้ว เนื่องจากแอดมินลบชุดข้อสอบ'),
      submitted: data.math_timer?.automatic
        ? (document.documentElement.lang === 'en' ? 'Time is up. Your saved answers were submitted automatically.' : 'หมดเวลา ระบบส่งคำตอบที่บันทึกไว้ให้อัตโนมัติแล้ว')
        : t('ส่งคำตอบแล้ว'),
      denied: t('บัญชีนี้ไม่มีสิทธิ์เปิดข้อสอบของรอบนี้'),
    };
    if (data.status === 'locked') {
      status.textContent = firstRequired();
      if (slot.pickSet) add(body, 'button', document.documentElement.lang === 'en' ? 'Go to Set 1' : 'ไปชุดที่ 1').onclick = () => slot.pickSet(0);
      return;
    }
    const untimed = data.status === 'open' && !data.duration_minutes && !data.deadline;
    const intro = data.status === 'ready' || untimed;
    if (intro || data.status !== 'open') mathSetTabs(body, slot, data, add);
    if (!intro && data.status !== 'open') {
      if (data.title && !slot.mathSets) add(body, 'h3', displayTitle(data.title));
      if (data.opens_at) add(body, 'p', t('เปิด ') + thaiTime().format(new Date(data.opens_at)) +
        t(' · ปิด ') + thaiTime().format(new Date(data.closes_at)) + t(' เวลาไทย'));
    }
    if (!intro) showClassResources(slot, data);
    if (intro) {
      status.textContent = '';
      const updateInstructions = instructions(body, data, slot.setNumber, add);
      const onlineNotice = body.querySelector('.math-online-notice');
      const limit = Date.parse(data.closes_at);
      const offset = Date.parse(data.server_now) - Date.now();
      const notice = add(body, 'strong');
      notice.className = 'math-cutoff';
      function updateLimit() {
        const left = limit - (Date.now() + offset);
        updateInstructions(left);
        if (left <= 0) {
          stopAttempt();
          start.disabled = true;
          status.textContent = t('ปิดรับคำตอบแล้ว');
          notice.textContent = '';
          if (onlineNotice) onlineNotice.hidden = true;
          return;
        }
        if (onlineNotice) return;
        const en = document.documentElement.lang === 'en';
        const limited = data.math_timer && left < data.duration_minutes * 90000 + 30000;
        notice.textContent = limited ? (en ? 'Deadline ' : 'ปิดรับคำตอบ ') +
          thaiTime().format(new Date(limit)) + t(' เวลาไทย') :
          !data.math_timer && left < data.duration_minutes * 60000
            ? t('เหลือเวลาน้อยกว่าเวลาประจำชุด กรุณาส่งก่อน ') + thaiTime().format(new Date(limit)) + t(' เวลาไทย') : '';
      }
      const start = add(body, 'button', document.documentElement.lang === 'en' ? 'Start Exam' : 'เริ่มทำข้อสอบ');
      start.type = 'button';
      add(start, 'span', ' →').setAttribute('aria-hidden', 'true');
      if (onlineNotice) start.setAttribute('aria-describedby', onlineNotice.id);
      if (data.resources) {
        showClassResources(slot, data);
        const panel = body.querySelector('.class-resources');
        if (panel) {
          const details = add(body, 'details');
          details.className = 'math-class-info';
          add(details, 'summary', t('ข้อมูลเข้าเรียน'));
          details.append(panel);
        }
      }
      const readyTimer = window.setInterval(updateLimit, 1000);
      stopAttempt = () => {
        window.clearInterval(readyTimer);
        stopAttempt = () => {};
      };
      updateLimit();
      start.addEventListener('click', async () => {
        start.disabled = true;
        const result = await db.rpc(untimed ? 'slot_exam' : 'start_slot_exam', { p_slot_id: slot.id });
        if (request !== dialogRequest) return;
        if (result.error || !result.data || result.data.status === 'ready') {
          status.textContent = t('เริ่มทำข้อสอบไม่สำเร็จ กรุณาลองใหม่');
          start.disabled = false;
          return;
        }
        stopAttempt();
        body.replaceChildren();
        status.textContent = '';
        dialog.scrollTop = 0;
        if (untimed && result.data.status === 'open') {
          showExamMode(slot, result.data, request, messages.removed);
        } else showStudent(slot, result.data, request);
      });
      return;
    }
    if (data.status !== 'open') {
      status.textContent = messages[data.status] || t('เปิดข้อสอบไม่สำเร็จ');
      if (data.status === 'submitted') void showTiming(slot, request);
      return;
    }

    showExamMode(slot, data, request, messages.removed);
  }

  function showExamMode(slot, data, request, removedMessage) {
    const full = slot?.sevenId;
    const practice = !slot;
    const reviewing = practice && Boolean(data.submitted_at);
    const count = data.questions.length;
    const storageKey = practice ? null : 'checkpoint-exam:' + user.id + ':' + slot.id;
    const windowInfo = practice ? { limit: 86400000 } : examWindow(data, full);
    const { limit } = windowInfo;
    const closes = windowInfo.decisionAt ?? windowInfo.closes;
    const timedMath = windowInfo.start != null;
    const serverTime = Date.parse(data.server_now);
    const timeOffset = Number.isFinite(serverTime) ? serverTime - Date.now() : 0;
    const examNow = () => Date.now() + timeOffset;
    let saved;
    try { if (storageKey) saved = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Storage is optional. */ }
    if (timedMath) {
      const { draft, revision } = data.math_timer;
      if (saved?.startedAt !== windowInfo.start) saved = null;
      // On the first resume after a choice, start from the server's frozen
      // answers even if the only local edit arrived after the answer lock.
      if ((windowInfo.extended && saved?.extendedAt !== data.math_timer.extended_at) ||
          (draft && (!saved || saved.revision < revision))) {
        saved = { ...saved, answers: draft?.answers, elapsed: draft?.solve, review: draft?.review, other: 0 };
      }
    }
    const sumMs = values => values.reduce((a,b)=>a+b,0);
    const validTimes = values => Array.isArray(values) && values.length===count &&
      values.every(v=>Number.isInteger(v) && v>=0);
    const localTime = validTimes(saved?.elapsed) && validTimes(saved?.review)
      ? sumMs(saved.elapsed)+sumMs(saved.review) : -1;
    const oldAttempt = !full && saved?.elapsed && !saved.review;
    if (full && (localTime > limit || localTime <= sumMs(data.elapsed)+sumMs(data.review))) {
      saved = { ...saved, answers: data.answers, elapsed: data.elapsed, review: data.review };
    }
    const answers = data.questions.map((question, i) => {
      if (reviewing) return question.answer;
      const answer = saved?.answers?.[i];
      if (question.kind === 'grid') return typeof answer === 'string' ? answer.slice(0, 32) : null;
      return Number.isInteger(answer) && answer >= 0 && answer < 4 ? answer : null;
    });
    const elapsed = data.questions.map((_, i) =>
      Number.isInteger(saved?.elapsed?.[i]) && saved.elapsed[i] >= 0 && saved.elapsed[i] <= limit ? saved.elapsed[i] : 0);
    let index = Number.isInteger(saved?.index) && saved.index >= 0 && saved.index < count ? saved.index : 0;
    const reviewMs = validTimes(saved?.review) ? saved.review : Array(count).fill(0);
    const split = practice ? null : createExamClock(elapsed,reviewMs,answers,limit,
      !full && Number.isInteger(saved?.other) && saved.other>=0 ? saved.other : 0);
    split?.visit(document.hidden ? null : index);
    let lastTick = Math.round(performance.now());
    let pending = false;
    const form = add(body, 'form');
    form.className = 'exam-attempt cp-mode';
    if (full || data.sevenReview) form.dataset.seven = 'true';
    const flags = answers.map((_, i) => saved?.flags?.[i] === true);
    const cuts = answers.map((a, i) => labels.map((_, j) => a !== j && saved?.cuts?.[i]?.[j] === true));
    function action(parent, label, handler, cls = 'secondary') {
      const button = add(parent, 'button', label);
      button.type = 'button';
      button.className = cls;
      button.addEventListener('click', handler);
      return button;
    }
    const toolbar = add(form, 'div');
    toolbar.className = 'cp-head';
    const brand = add(toolbar, 'strong', 'Checkpoint');
    add(brand, 'small', 'EXAM MODE');
    const clock = add(toolbar, 'div');
    let updateRemaining;
    if (practice) {
      clock.className = 'cp-practice-title';
      clock.textContent = reviewing ? 'Review' : 'Practice';
    } else {
      const remaining = add(clock, 'strong');
      const hide = action(clock, 'Hide', () => {
        remaining.hidden = !remaining.hidden;
        hide.textContent = remaining.hidden ? 'Show Time' : 'Hide';
      });
      updateRemaining = () => {
        const reading = timerReading(examNow(), windowInfo);
        remaining.textContent = reading.text;
        remaining.classList.toggle('urgent', reading.urgent);
      };
    }
    const tools = add(toolbar, 'div');
    const sizes = add(tools, 'div');
    sizes.className = 'cp-sizes';
    sizes.setAttribute('role', 'group');
    sizes.setAttribute('aria-label', 'Question size');
    const sizeKey = (full && !verbal ? 'seven:exam-size:' : 'checkpoint:exam-size:') + user.id;
    function applySize(size) {
      form.dataset.size = size;
      for (const button of sizes.children) {
        button.setAttribute('aria-pressed', String(button.dataset.size === size));
      }
    }
    for (const [size, label] of [['Small', 'A−'], ['Standard', 'A'], ['Large', 'A+']]) {
      const button = action(sizes, label, () => {
        applySize(size);
        try { localStorage.setItem(sizeKey, size); } catch { /* Storage is optional. */ }
      });
      button.dataset.size = size;
      button.title = size + ' question size';
      button.setAttribute('aria-label', label + ' · ' + button.title);
    }
    let preference;
    try { preference = localStorage.getItem(sizeKey); } catch { /* Storage is optional. */ }
    applySize(['Small', 'Large'].includes(preference) ? preference : 'Standard');
    const calc = action(tools, 'Desmos', () => calculator(panel.hidden));
    action(tools, 'Close', () => dialog.close());
    if (slot?.mathSets) mathSetTabs(form, slot, data, add, true);
    const desk = add(form, 'div');
    desk.className = 'cp-desk';
    const checkpointMath = !practice && !verbal;
    if (checkpointMath) form.classList.add('cp-math');
    const showTools = checkpointMath ? mathTools({desk, tools, calc, add, action, calculator}) : null;
    const sheet = add(desk, 'div');
    sheet.className = 'cp-sheet';
    const resources = body.querySelector('.class-resources');
    if (resources) {
      const info = add(sheet, 'details');
      add(info, 'summary', 'Class Resources');
      info.append(resources);
    }
    const overview = add(sheet, 'div');
    overview.className = 'cp-overview';
    add(overview, 'strong', displayTitle(data.practice_title || data.title) || 'Math');
    const progressLabel = add(overview, 'small');
    const meter = add(sheet, 'div');
    meter.className = 'cp-meter';
    const segments = answers.map(() => add(meter, 'span'));
    const page = add(sheet, 'div');
    page.className = 'exam-active-question';
    const panel = add(desk, 'aside');
    panel.hidden = true;
    const panelHead = add(panel, 'div');
    const external = add(panelHead, 'a', 'Open Desmos ↗');
    external.href = 'https://www.desmos.com/calculator?lang=en';
    external.target = '_blank';
    external.rel = 'noopener noreferrer';
    action(panelHead, 'Close', () => calculator(false));
    const frame = add(panel, 'iframe');
    frame.title = 'Desmos Graphing Calculator';
    frame.referrerPolicy = 'no-referrer';
    function calculator(on) {
      if (on) showTools?.closeReference();
      panel.hidden = !on;
      calc.setAttribute('aria-pressed', String(on));
      if (on && !frame.src) frame.src = external.href;
      if (!on) calc.focus();
    }
    const footer = add(form, 'div');
    footer.className = 'cp-foot';
    const review = add(form, 'dialog');
    review.className = 'cp-review';
    review.setAttribute('aria-label', 'Review answers');
    let confirmed = false;

    function accountTime() {
      const now = Math.round(performance.now());
      if (!pending) split.tick(now-lastTick-Math.max(0,examNow()-closes));
      lastTick = now;
    }

    function persist() {
      if (practice) return;
      try { localStorage.setItem(storageKey, JSON.stringify({ index, answers, elapsed, review:oldAttempt ? undefined : reviewMs,
        other:split.other, flags, cuts, startedAt:windowInfo.start, extendedAt:data.math_timer?.extended_at, revision:progress?.revision })); } catch { /* Storage is optional. */ }
    }

    function go(next) {
      if (!practice) accountTime();
      index = next;
      split?.visit(document.hidden ? null : index);
      persist();
      render();
      status.textContent = '';
      dialog.scrollTop = 0;
      page.querySelector('legend, .cp-result-title').focus({ preventScroll: true });
    }

    function updateNav() {
      const completed = answers.filter(a => a !== null).length;
      progressLabel.textContent = reviewing ? 'Score · ' + data.score + ' / ' + count : completed + ' / ' + count + ' answered';
      segments.forEach((segment, i) => {
        segment.className = index === i ? 'current' : answers[i] !== null ? 'done' : '';
      });
    }

    function switchTiming() {
      if (!split) return;
      updateRemaining();
      accountTime();
      split.visit(document.hidden || review.open ? null : index);
      persist();
      if (timedMath && !pending) {
        if (examNow() >= closes) timeUp();
        else if (document.hidden) void progress.save();
      }
    }
    review.addEventListener('cancel', event => {
      event.preventDefault();
      closeReview();
    });
    function closeReview() {
      if (!review.open) return;
      review.close();
      switchTiming();
    }
    function openReview() {
      if (pending) return;
      review.replaceChildren();
      add(review, 'h3', reviewing ? 'Review questions' : 'Review answers');
      const nav = add(review, 'nav');
      nav.setAttribute('aria-label', 'Questions');
      answers.forEach((answer, i) => {
        const button = action(nav, String(i + 1), () => { review.close(); go(i); });
        button.setAttribute('aria-label', 'Question ' + (i + 1) + (answer === null ? ', unanswered' : ', answered') + (flags[i] ? ', flagged' : ''));
        if (flags[i]) add(button, 'span', '⚑');
        if (i === index) button.setAttribute('aria-current', 'step');
        if (reviewing) {
          const correct = data.questions[i].is_correct;
          button.classList.add(correct ? 'cp-right' : 'cp-wrong');
          button.setAttribute('aria-label', 'Question ' + (i + 1) + (correct ? ', correct' : ', incorrect'));
        } else if (answer !== null) button.classList.add('done');
      });
      if (reviewing) {
        action(review, 'Back', () => closeReview());
        review.showModal();
        return;
      }
      const numbers = test => answers.flatMap((a, i) => test(a, i) ? [i + 1] : []).join(', ') || '—';
      add(review, 'p', 'Unanswered · ' + numbers(a => a === null));
      add(review, 'p', 'Mark for Review · ' + numbers((_, i) => flags[i]));
      const controls = add(review, 'div');
      controls.className = 'actions';
      action(controls, 'Back', () => closeReview());
      action(controls, 'Submit', () => {
        if (!full && answers.includes(null)) {
          closeReview();
          go(answers.indexOf(null));
          status.textContent = 'Answer all questions before submitting.';
          return;
        }
        review.replaceChildren();
        add(review, 'h3', 'Submit answers?');
        add(review, 'p', full && data.part === 1 ? 'You cannot change your answers after submission. You can then view your Module 1 score or start Module 2 with its password.' : 'You cannot change your answers after submission.');
        const buttons = add(review, 'div');
        buttons.className = 'actions';
        action(buttons, 'Back', openReview);
        action(buttons, 'Confirm Submission', () => {
          closeReview();
          confirmed = true;
          form.requestSubmit();
        }, 'primary');
      }, 'primary');
      if (!review.open) {
        review.showModal();
        switchTiming();
      }
    }

    function render() {
      showTools?.setQuestion(data.questions[index]);
      page.replaceChildren();
      const bar = add(page, 'div');
      bar.className = 'cp-bar';
      add(bar, 'strong', String(index + 1));
      if (practice) {
        add(page, 'small', data.sevenReview ? sevenLabel(index) : 'Original question ' + data.source_numbers[index]).className = 'cp-source';
      }
      if (reviewing) {
        const result = data.questions[index];
        const title = add(bar, 'b', result.is_correct ? '✓ Correct' : '✕ Incorrect');
        title.className = 'cp-result-title ' + (result.is_correct ? 'cp-right' : 'cp-wrong');
        title.tabIndex = -1;
        renderSolution(page, result);
      } else {
        renderInputs(bar);
      }
      updateNav();
      footer.replaceChildren();
      action(footer, 'Question ' + (index + 1) + ' of ' + count + ' ▴', openReview);
      action(footer, 'Back', () => go(index - 1)).disabled = index === 0;
      if (index < count - 1) action(footer, 'Next', () => go(index + 1), 'primary');
      else if (reviewing) action(footer, 'Done', () => dialog.close(), 'primary');
      else action(footer, 'Review', openReview, 'primary');
    }

    function renderInputs(bar) {
      const flag = action(bar, '⚑ Mark for Review', () => {
        flags[index] = !flags[index];
        flag.setAttribute('aria-pressed', String(flags[index]));
        persist();
      });
      flag.setAttribute('aria-pressed', String(flags[index]));
      const question = data.questions[index];
      const change = answer => {
        if (timedMath && examNow() >= closes) return timeUp();
        if (split) {
          accountTime();
          split.change(answer);
        } else answers[index] = answer;
        if (full) {
          clearTimeout(saveDelay);
          saveDelay = setTimeout(autosave, 120);
        }
        if (progress) void progress.save();
        persist();
        updateNav();
      };
      showQuestion(page, question, index, count, answers[index], change);
      if (question.kind !== 'grid') {
        const mode = action(bar, 'Eliminate', () => {
          mode.setAttribute('aria-pressed', String(page.classList.toggle('eliminating')));
        });
        page.classList.remove('eliminating');
        mode.setAttribute('aria-pressed', 'false');
        page.querySelectorAll('input[type=radio]').forEach((radio, j) => {
          const label = radio.parentElement;
          const content = label.querySelector('.exam-choice-content');
          const badge = document.createElement('b');
          badge.textContent = labels[j];
          label.insertBefore(badge, content);
          const row = document.createElement('div');
          row.className = 'cp-option';
          label.before(row);
          row.append(label);
          const strike = action(row, '', () => {
            cuts[index][j] = !cuts[index][j];
            if (radio.checked) {
              radio.checked = false;
              change(null);
            }
            paint();
            persist();
          });
          function paint() {
            const out = cuts[index][j];
            row.classList.toggle('crossed', out);
            strike.textContent = out ? 'Undo' : labels[j] + '̶';
            strike.setAttribute('aria-label', (out ? 'Restore ' : 'Eliminate ') + labels[j]);
          }
          radio.addEventListener('change', () => {
            cuts[index][j] = false;
            paint();
            persist();
          });
          paint();
        });
      }
    }

    function checkpoint() {
      accountTime();
      persist();
    }

    function endRemoved() {
      stopAttempt();
      try { localStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
      form.remove();
      status.textContent = removedMessage;
    }

    let saveDelay, saving = false, queued = false, retryAt = 0;
    const offlineNote = document.documentElement.lang === 'en'
      ? 'Offline. Retrying save…' : 'ยังบันทึกคำตอบไม่ได้ กำลังลองอีกครั้ง…';
    const progress = timedMath ? mathProgress(db, slot.id, data.math_timer.revision,
      () => ({ answers: answers.slice(), solve: elapsed.slice(), review: reviewMs.slice() }),
      outcome => {
        if (pending || request !== dialogRequest || !form.isConnected) return;
        if (outcome === 'submitted' || outcome === 'decision') return timeUp(outcome);
        if (outcome === 'removed') return endRemoved();
        if (outcome === 'offline') status.textContent = offlineNote;
        else if (outcome === 'saved') {
          if (status.textContent === offlineNote) status.textContent = '';
        } else {
          stopAttempt();
          form.remove();
          status.textContent = document.documentElement.lang === 'en'
            ? 'Reopen this set to load the latest saved answers.'
            : 'กรุณาเปิดข้อสอบชุดนี้อีกครั้งเพื่อโหลดคำตอบล่าสุด';
        }
      }) : null;
    function timeUp(outcome) {
      if (pending || request !== dialogRequest || !form.isConnected) return;
      stopAttempt();
      form.remove();
      if (outcome !== 'submitted' && windowInfo.decisionAt && examNow() < windowInfo.closes) {
        const server_now = new Date(Math.max(examNow(), windowInfo.decisionAt)).toISOString();
        return showDecision(slot, { ...data, server_now }, request, storageKey);
      }
      showTimeUp(slot, request, storageKey);
    }
    function flushDraft() {
      if (!progress || pending || !form.isConnected || examNow() >= closes) return;
      checkpoint();
      void progress.save();
    }
    function snapshot() {
      return { id: full, part: data.part, answers: answers.slice(), elapsed: elapsed.slice(), review: reviewMs.slice() };
    }
    async function autosave() {
      if (saving) { queued = true; return; }
      if (!full || pending || request !== dialogRequest || !form.isConnected) return;
      saving = true;
      try {
        const result = await seven.rpc('save', snapshot());
        if (pending || request !== dialogRequest || !form.isConnected) return;
        if (result.done || result.waiting || result.part) await transition(result);
        else if (status.textContent.startsWith('Offline')) status.textContent = '';
      } catch {
        if (request === dialogRequest) status.textContent = 'Offline · Retrying save…';
      } finally {
        saving = false;
        if (queued) { queued = false; void autosave(); }
      }
    }
    async function transition(result) {
      stopAttempt();
      try { localStorage.removeItem(storageKey); } catch {}
      form.remove();
      if (result.done || result.waiting) dialog.close();
      await seven.advance(full,result,onStudentFinish);
    }
    let checkingRemoval = false;
    async function checkRemoval() {
      if (document.hidden || pending || checkingRemoval || request !== dialogRequest || !form.isConnected) return;
      checkingRemoval = true;
      try {
        const result = await db.rpc('slot_exam_was_removed', { p_slot_id: slot.id });
        if (!result.error && result.data === true && request === dialogRequest && form.isConnected && !pending) endRemoved();
      } catch {
        // A failed status check is retried on the next interval.
      } finally {
        checkingRemoval = false;
      }
    }

    render();
    if (practice) {
      stopAttempt = () => {
        review.close();
        stopAttempt = () => {};
      };
      if (reviewing) return;
    } else {
      updateRemaining();
      const draftTimer = timedMath ? window.setInterval(() => {
        if (!document.hidden) flushDraft();
      }, 15000) : null;
      const lastDraft = timedMath ? window.setTimeout(flushDraft, Math.max(0, closes - examNow() - 1500)) : null;
      const expiryTimer = timedMath ? window.setTimeout(timeUp, Math.max(0, closes - examNow())) : null;
      if (timedMath) window.addEventListener('online', flushDraft);
      const removalTimer = window.setInterval(full ? autosave : checkRemoval, full ? 6000 : 3000);
      if (!full) document.addEventListener('visibilitychange', checkRemoval);
      const timer = window.setInterval(() => {
        updateRemaining();
        checkpoint();
        if (full && closes - examNow() < 7000 && examNow() < closes) void autosave();
        if (examNow() >= closes && !pending) {
          if (timedMath) return timeUp();
          if (full) {
            if (Date.now() < retryAt) return;
            retryAt = Date.now() + 4000;
            closeReview();
            confirmed = true;
            form.requestSubmit();
            return;
          }
          stopAttempt();
          form.remove();
          status.textContent = t('หมดเวลาส่งคำตอบแล้ว');
        }
      }, 1000);
      document.addEventListener('visibilitychange', switchTiming);
      window.addEventListener('pagehide', checkpoint);
      stopAttempt = () => {
        window.clearInterval(draftTimer);
        window.clearTimeout(lastDraft);
        window.clearTimeout(expiryTimer);
        window.removeEventListener('online', flushDraft);
        review.close();
        if (resources && form.isConnected) body.prepend(resources);
        window.clearInterval(timer);
        window.clearInterval(removalTimer);
        clearTimeout(saveDelay);
        document.removeEventListener('visibilitychange', checkRemoval);
        document.removeEventListener('visibilitychange', switchTiming);
        window.removeEventListener('pagehide', checkpoint);
        checkpoint();
        if (progress && !pending && examNow() < closes) void progress.save();
        stopAttempt = () => {};
      };
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (pending) return;
      if (timedMath && examNow() >= closes) return timeUp();
      if (!confirmed) return openReview();
      confirmed = false;
      const missing = answers.indexOf(null);
      if (!full && missing !== -1) {
        go(missing);
        status.textContent = t('กรุณาตอบให้ครบทุกข้อก่อนส่ง');
        return;
      }
      const invalid = data.questions.findIndex((q, i) => q.kind === 'grid' && (!full || answers[i] !== null) && !validGridEntry(answers[i]));
      if (invalid !== -1 && !(full && examNow() >= closes)) {
        go(invalid);
        status.textContent = t('ตรวจคำตอบ Grid-in ให้เป็นจำนวนเต็ม ทศนิยม หรือเศษส่วน ใช้ไม่เกิน 5 อักขระ หรือ 6 ถ้ามีเครื่องหมายลบ');
        return;
      }
      if (!practice) checkpoint();
      pending = true;
      for (const field of form.querySelectorAll('button, input')) field.disabled = true;
      let result;
      try {
        if (full) {
          const next = await seven.rpc('submit', snapshot());
          if (request === dialogRequest) {
            try { await transition(next); }
            catch (err) { if (next.done) window.alert(err.message); else throw err; }
          }
          return;
        }
        result = practice ? await db.rpc('submit_exam_practice', {
          p_slot: data.slot_id, p_answers: answers,
        }) : await db.rpc('submit_timed_slot_exam', {
          p_slot_id: slot.id, p_answers: answers, p_elapsed_ms: oldAttempt ? elapsed : {solve:elapsed,review:reviewMs,other:split.other},
        });
      } catch (error) {
        result = { error };
      }
      const { data: outcome, error } = result;
      if (request !== dialogRequest) return;
      if (outcome === 'removed') {
        endRemoved();
        return;
      }
      if (error || outcome !== 'submitted') {
        if (!practice) lastTick = Math.round(performance.now());
        pending = false;
        if (timedMath && (outcome === 'closed' || examNow() >= closes)) return timeUp();
        dialog.scrollTop = 0;
        for (const button of form.querySelectorAll('button')) button.disabled = false;
        render();
        status.textContent = outcome === 'closed' ? t('หมดเวลาส่งคำตอบแล้ว') : t('ส่งคำตอบไม่สำเร็จ กรุณาลองใหม่');
        return;
      }
      stopAttempt();
      if (practice) {
        form.remove();
        status.textContent = 'Submitted · Loading answers…';
        const tasks = await showPractice();
        if (request !== dialogRequest) return;
        const savedTask = tasks?.find(item => item.slot_id === data.slot_id && item.submitted_at);
        if (Array.isArray(savedTask?.questions)) {
          openPractice(savedTask);
          onStudentFinish?.('jump', body.querySelector('.cp-overview'));
        } else {
          status.textContent = 'Submitted. Reopen Extra Practice to view answers.';
          onStudentFinish?.('jump', status);
        }
        return;
      }
      try { localStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
      form.remove();
      dialog.scrollTop = 0;
      status.textContent = t('ส่งคำตอบแล้ว');
      if (slot.setNumber === 1) add(body, 'button', nextSetLabel(slot)).onclick = slot.chooseAgain;
      else return showMathReceipt(slot, request);
      void refreshOnsiteResources(slot, request);
      void showTiming(slot, request);
    });
  }

  function showSubmissions(container, data) {
    container.replaceChildren();
    if (!data.submissions.length) {
      add(container, 'p', 'ยังไม่มีผู้ส่งคำตอบ');
      return;
    }
    const search = add(add(container, 'label', 'ค้นหาชื่อนักเรียน'), 'input');
    search.type = 'search';
    search.placeholder = 'ชื่อนักเรียน';
    const noMatch = add(container, 'p', 'ไม่พบชื่อนักเรียนในรอบนี้');
    noMatch.hidden = true;
    const records = [];
    search.addEventListener('input', () => {
      const term = search.value.trim().toLowerCase();
      for (const [name, row] of records) row.hidden = !name.includes(term);
      noMatch.hidden = !records.some(([,row]) => !row.hidden);
    });
    for (const record of data.submissions) {
      const detail = add(container, 'details');
      detail.className = 'exam-submission';
      records.push([String(record.name).toLowerCase(), detail]);
      add(detail, 'summary', record.name + ' · ' + record.score + '/' + data.questions.length + t(' คะแนน'));
      if (record.review_ms) addTimingSummary(detail,record.elapsed_ms,record.review_ms,record.other_ms);
      if (record.submitted_at) add(detail, 'p', 'ส่ง ' + thaiTime().format(new Date(record.submitted_at)) + t(' เวลาไทย'));
      const wrapper = add(detail, 'div');
      wrapper.className = 'exam-timing';
      const table = add(wrapper, 'table');
      const header = add(add(table, 'thead'), 'tr');
      for (const label of [t('ข้อ'), 'คำตอบที่ส่ง', 'เฉลย', 'ผลตรวจ', ...(record.review_ms ? ['Solving','Review'] : ['เวลาที่ใช้'])]) {
        add(header, 'th', label).scope = 'col';
      }
      const rows = add(table, 'tbody');
      data.questions.forEach((question, i) => {
        const row = add(rows, 'tr');
        add(row, 'th', String(i + 1)).scope = 'row';
        add(row, 'td', answerLabel(record.answers[i], question));
        add(row, 'td', answerLabel(question.correct, question));
        add(row, 'td', record.answers[i] == null ? 'Blank' : record.correct_by_question?.[i] == null ? '—'
          : record.correct_by_question[i] ? 'ถูก' : 'ผิด');
        add(row, 'td', formatTime(record.elapsed_ms?.[i]));
        if (record.review_ms) add(row,'td',formatTime(record.review_ms[i]));
      });
    }
  }

  function reportRoundLabel(round) {
    return thaiTime().format(new Date(round.starts_at)) + ' · ' + round.lesson_title;
  }

  function renderReports() {
    const rows = reportRounds.filter(round =>
      (!reportRound.value || reportRound.value === (round.parent_id || round.slot_id))
      && (!reportExam.value || reportExam.value === round.exam_id));
    reportRows.replaceChildren();
    const submitted = rows.reduce((total, round) => total + round.submission_count, 0);
    reportSummary.textContent = new Set(rows.map(r => r.parent_id || r.slot_id)).size + ' รอบ · ส่งข้อสอบแล้ว ' + submitted + ' รายการ';
    reportMessage.textContent = rows.length ? '' : 'ไม่พบรอบที่ตรงกับตัวกรอง';
    for (const round of rows) {
      const row = add(reportRows, 'tr');
      add(row, 'th', reportRoundLabel(round)).scope = 'row';
      add(row, 'td', round.exam_title + (round.archived ? ' (ลบแล้ว)' : ''));
      add(row, 'td', String(round.submission_count));
      const view = add(add(row, 'td'), 'button', 'ดูผลสอบ');
      view.type = 'button';
      view.className = 'secondary';
      view.setAttribute('aria-label', 'ดูผลสอบ ' + reportRoundLabel(round) + ' · ' + round.exam_title);
      view.addEventListener('click', () => void openReport(round));
    }
  }

  async function showReports() {
    if (user?.role !== 'admin') return;
    const owner = user;
    const version = ++reportVersion;
    refreshDashboard.disabled = true;
    reportMessage.textContent = 'กำลังโหลดผลสอบ…';
    const { data, error } = await db.rpc('admin_exam_report_rounds');
    if (owner !== user || version !== reportVersion) return;
    refreshDashboard.disabled = false;
    if (error || !Array.isArray(data)) {
      reportMessage.textContent = 'โหลดผลสอบรวมไม่สำเร็จ กรุณาลองใหม่';
      return;
    }
    reportRounds = data;
    const selectedRound = reportRound.value;
    const selectedExam = reportExam.value;
    reportRound.replaceChildren();
    reportExam.replaceChildren();
    selectOption(reportRound, 'ทุกรอบ', '');
    selectOption(reportExam, 'ทุกชุดข้อสอบ', '');
    const sets = new Map();
    const parents = new Set();
    for (const round of reportRounds) {
      const parent = round.parent_id || round.slot_id;
      if (!parents.has(parent)) selectOption(reportRound, reportRoundLabel(round), parent);
      parents.add(parent);
      sets.set(round.exam_id, round.exam_title + (round.archived ? ' (ลบแล้ว)' : ''));
    }
    for (const [id, title] of sets) selectOption(reportExam, title, id);
    reportRound.value = parents.has(selectedRound) ? selectedRound : '';
    reportExam.value = sets.has(selectedExam) ? selectedExam : '';
    renderReports();
  }

  async function openReport(round) {
    if (user?.role !== 'admin') return;
    const request = ++dialogRequest;
    body.replaceChildren();
    byId('exam-dialog-title').textContent = 'ผลสอบรายรอบ';
    status.textContent = t('กำลังโหลด…');
    dialog.showModal();
    const { data, error } = await db.rpc('slot_exam', { p_slot_id: round.slot_id });
    if (request !== dialogRequest) return;
    if (error || data?.status !== 'admin') {
      status.textContent = 'โหลดผลสอบไม่สำเร็จ กรุณาลองใหม่';
      return;
    }
    status.textContent = '';
    add(body, 'h3', reportRoundLabel(round));
    add(body, 'p', data.exam_title || round.exam_title);
    showReportPanel(round.slot_id, data, request);
  }

  reportRound.addEventListener('change', renderReports);
  reportExam.addEventListener('change', renderReports);
  refreshDashboard.addEventListener('click', () => void showReports());

  function showAdmin(slot, data, sets, request, active, reopen) {
    add(body, 'p', 'ข้อสอบเปิด ' + thaiTime().format(new Date(data.opens_at)) +
      (data.closes_at ? ' · ปิด ' + thaiTime().format(new Date(data.closes_at)) : '') + t(' เวลาไทย'));
    const form = add(body, 'form');
    const selection = examFields(form, sets);
    const button = add(form, 'button', 'บันทึกการผูกชุดข้อสอบ');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      const current = () => request === dialogRequest && dialog.open;
      try {
        const selected = selection();
        const action = verbal ? 'open' : await confirmMathDocuments(db, slot.id, selected, current);
        if (!current() || action === 'cancel') return;
        const {data:result,error} = await db.rpc('admin_save_round_exams', {
          p_slot:slot.id, p_values:action === 'draft' ? {save_as_draft:true} : null, ...selected
        });
        if (!current()) return;
        if (!error && result === 'saved') {
          if (!verbal) onRoundChange?.();
          return reopen(0, true);
        }
        status.textContent = roundError(error) || 'บันทึกไม่สำเร็จ';
      } catch (err) {
        if (current()) status.textContent = err.message || 'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง';
      } finally {
        button.disabled = false;
      }
    });
    if (sets.selected?.length === 2) {
      add(body, 'h3', 'ผลสอบแยกตามชุด');
      sets.selected.forEach((id, i) => {
        const button = add(body, 'button', 'ชุดที่ ' + (i+1) + ' · ' + (sets.sets.find(s=>s.id===id)?.title || 'ข้อสอบเดิม'));
        button.type = 'button';
        button.className = (active.id === slot.id) === (i === 0) ? 'primary' : 'secondary';
        button.onclick = () => reopen(i);
      });
    }
    if (data.exam_id) void showTiming(active, request, true);
    showReportPanel(active.id, data, request);
  }

  function showReportPanel(slotId, data, request) {
    add(body, 'h3', 'ผลสอบรายคน');
    const refreshResults = add(body, 'button', 'อัปเดตรายการคำตอบ');
    refreshResults.type = 'button';
    refreshResults.className = 'secondary';
    const results = add(body, 'div');
    showSubmissions(results, data);
    refreshResults.addEventListener('click', async () => {
      refreshResults.disabled = true;
      const { data: report, error } = await db.rpc('slot_exam', { p_slot_id: slotId });
      if (request !== dialogRequest) return;
      refreshResults.disabled = false;
      if (error || report?.status !== 'admin') {
        status.textContent = 'โหลดผลสอบไม่สำเร็จ กรุณาลองใหม่';
        return;
      }
      showSubmissions(results, report);
      status.textContent = 'อัปเดตรายการคำตอบแล้ว';
    });
  }

  let practiceVersion = 0;
  const history = mathHistory(db, add, showPractice);

  function setPracticeCount(count) {
    onPracticeCount?.(Number(count) || 0);
    const badge = byId('booking-badge');
    badge.hidden = !(count > 0);
    badge.textContent = count > 0 ? String(count) : '';
    badge.setAttribute('aria-label', count + t(' งานที่ยังไม่ได้ส่ง'));
  }

  async function showPractice() {
    if (user?.role !== 'student' || !user.practice) return;
    const request = ++practiceVersion;
    const list = byId('practice-list');
    const notice = byId('practice-status');
    list.replaceChildren();
    notice.textContent = t('กำลังโหลดแบบฝึก…');
    const [{ data, error }, reports] = await Promise.all([
      user.papers ? db.rpc('my_exam_practice') : {data: []}, db.rpc('my_math_reports'),
    ]);
    if (request !== practiceVersion) return;
    notice.textContent = error ? t('โหลดแบบฝึกไม่สำเร็จ กรุณาเปิดแท็บอีกครั้ง')
      : reports.error ? (document.documentElement.lang === 'en' ? 'Unable to load scores.' : 'โหลดคะแนนไม่สำเร็จ')
      : data.length || reports.data?.length ? '' : t('ยังไม่มีแบบฝึกที่ได้รับมอบหมาย');
    if (!error) setPracticeCount(data.filter(task => !task.submitted_at).length);
    history.render(list, reports.data || [], data || [], (parent,task) => {
      const card = add(parent, 'article');
      card.className = 'operation-round';
      add(card, 'h3', task.practice_title);
      add(card, 'p', t('ข้อเดิมที่ฝึกแก้ · ') + task.source_numbers.join(', '));
      if (task.submitted_at) {
        add(card, 'p', t('ส่งแล้ว · ') + task.score + '/' + task.source_numbers.length + t(' คะแนน'));
        if (Array.isArray(task.questions)) {
          const review = add(card, 'button', 'View Answers');
          review.type = 'button';
          review.addEventListener('click', () => openPractice(task));
        }
      } else {
        const start = add(card, 'button', 'Start Practice');
        start.type = 'button';
        start.addEventListener('click', () => openPractice(task));
      }
    });
    return data;
  }

  function openPractice(task) {
    const request = ++dialogRequest;
    stopAttempt();
    byId('exam-dialog-title').textContent = task.submitted_at ? 'Practice Review' : 'Extra Practice';
    status.textContent = '';
    body.replaceChildren();
    showExamMode(null, task, request);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }

  function renderSolution(page, question, checkpoint = false) {
    const thai = checkpoint && document.documentElement.lang === 'th';
    const prompt = add(page, 'div');
    prompt.className = 'exam-question-text';
    renderExamContent(prompt, question.prompt, db);
    if (question.kind !== 'grid') {
      question.choices.forEach((choice, i) => {
        const line = add(page, 'div');
        line.className = 'cp-result-option';
        add(line, 'b', labels[i]);
        const content = add(line, 'span');
        content.className = 'exam-choice-content';
        renderExamContent(content, choice, db);
        if (i === Number(question.key)) {
          line.classList.add('cp-right');
          add(line, 'strong', thai ? '✓ ตอบถูก' : '✓ Correct');
        } else if (question.answer != null && i === Number(question.answer)) {
          line.classList.add('cp-wrong');
          add(line, 'strong', thai ? '✕ ตอบผิด' : '✕ Incorrect');
        }
      });
    }
    const summary = add(page, 'div');
    summary.className = 'cp-answer-summary';
    add(summary, 'strong', (thai ? 'คำตอบของคุณ · ' : 'Your Answer · ') + answerLabel(question.answer, question)).className =
      question.is_correct ? 'cp-right' : 'cp-wrong';
    add(summary, 'strong', (thai ? 'คำตอบที่ถูก · ' : 'Correct Answer · ') + answerLabel(question.key, question)).className = 'cp-right';
    if (question.solution?.trim()) {
      const steps = add(page, 'details');
      steps.className = 'practice-steps';
      const show = thai ? 'ดูวิธีทำ' : 'Show Solution';
      const hide = thai ? 'ซ่อนวิธีทำ' : 'Hide Solution';
      const toggle = add(steps, 'summary', show);
      steps.addEventListener('toggle', () => {
        toggle.textContent = steps.open ? hide : show;
      });
      renderExamContent(add(steps, 'div'), question.solution, db);
    }
  }

  dialog.addEventListener('close', () => {
    const wasSeven = dialog.querySelector('[data-seven]');
    stopAttempt();
    dialogRequest++;
    if (wasSeven && user?.studentSeven && !byId('student-seven').hidden) void seven.show();
    byId('exam-dialog-title').textContent = t('ข้อสอบ');
    body.replaceChildren();
  });

  return {
    selectCollection,
    monitor: seven.monitor,
    showSeven() { seven.setUser(user); return seven.show(); },
    refreshSeven() { return seven.show(); },
    revokeSeven() {
      seven.setUser(null);
      if (dialog.querySelector('[data-seven]')) dialog.close();
    },
    showSets,
    showReports,
    showPractice,
    async startPractice(slotId) {
      const version = dialogRequest;
      const tasks = await showPractice();
      const task = tasks?.find(row => row.slot_id === slotId);
      if (task && version === dialogRequest && !dialog.open && !task.submitted_at && !byId('exam-practice').hidden) {
        openPractice(task);
      }
    },
    setPracticeCount,
    setUser(profile) {
      history.close();
      user = profile;
      verbal = profile?.subject === 'verbal';
      sevenPrefix = verbal ? 'Marathon · ' : '7Days11Tests · ';
      seven.setUser(profile);
      clearVisibility();
      listVersion++;
      if (!profile) {
        if (workspace.open) finishAuthor();
        toggleSearch(false, false);
        collection = 'exams';
        byId('exam-list').replaceChildren();
        message.textContent = '';
      }
      practiceVersion++;
      setPracticeCount(0);
      byId('practice-list').replaceChildren();
      byId('practice-status').textContent = '';
      if (dialog.open) dialog.close();
      if (!profile) {
        resetDraft();
        reportVersion++;
        reportRounds = [];
        reportRows.replaceChildren();
        reportRound.replaceChildren();
        reportExam.replaceChildren();
        reportSummary.textContent = '';
        reportMessage.textContent = '';
      }
    },
    open: async function openRound(slot, index = null, saved = false) {
      if (!user?.booking) return;
      stopAttempt();
      const request = ++dialogRequest;
      const admin = user.role === 'admin';
      body.replaceChildren();
      status.textContent = t('กำลังโหลด…');
      byId('exam-dialog-title').textContent = admin ? 'ผูกชุดข้อสอบกับรอบ' : t('ข้อสอบ');
      if (!dialog.open) dialog.showModal();
      const [exam, sets] = await Promise.all([
        db.rpc('slot_exam', { p_slot_id: slot.id }),
        admin ? db.rpc('admin_round_choices', {p_slot:slot.id}) : Promise.resolve({ data: [] }),
      ]);
      if (request !== dialogRequest) return;
      if (exam.error || sets.error) {
        status.textContent = t('โหลดข้อสอบไม่สำเร็จ กรุณาลองใหม่');
        return;
      }
      const reopen = (i, success) => openRound(slot, i, success);
      const second = exam.data?.second_slot_id;
      let data = exam.data;
      let active = slot;
      if (second && (!admin || index === 1)) {
        const next = await db.rpc('slot_exam', {p_slot_id:second});
        if (request !== dialogRequest) return;
        if (next.error || !next.data || next.data.status === 'denied') {
          status.textContent = t('โหลดข้อสอบไม่สำเร็จ กรุณาลองใหม่');
          return;
        }
        if (!admin) {
          // Never infer completion from a deadline, a local draft or the button clicked.
          const unlocked = data.status === 'submitted' && next.data.status !== 'locked';
          index = unlocked && index !== 0 ? 1 : 0;
          active = {...slot, mathUnitIds:[slot.id, second], setNumber:index + 1, pickSet:reopen, chooseAgain:() => openRound(slot, 1),
            mathSets:[data, next.data].map(({ status, title, duration_minutes, deadline }) =>
              ({ status, title:displayTitle(title), duration_minutes, deadline }))};
        }
        if (index === 1) {
          active = {...active,id:second};
          data = next.data;
        }
      }
      status.textContent = saved ? 'บันทึกแล้ว' : '';
      if (admin && data.status === 'admin') showAdmin(slot, data, sets.data, request, active, reopen);
      else if (!admin && slot.receipt && data.status === 'submitted' &&
        (!second || active.mathSets.every(set => set.status === 'submitted'))) {
        showMathReceipt(active, request, data.math_timer?.automatic);
      } else showStudent(active, data, request);
    },
  };
}
