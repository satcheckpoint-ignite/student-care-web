export function examFields(host, data) {
  const { sets, selected = [] } = data;
  const pick = (label, placeholder, index) => {
    const wrap = document.createElement('label');
    wrap.textContent = label;
    const select = document.createElement('select');
    select.required = index === 0;
    select.add(new Option(placeholder, ''));
    for (const s of sets) select.add(new Option(s.title + ' · ' + s.question_count + ' ข้อ', s.id));
    const id = selected?.[index];
    if (id && !sets.some(s => s.id === id)) {
      const missing = new Option('ชุดเดิมไม่พร้อมใช้งาน กรุณาเลือกใหม่', '');
      select.add(missing, 0);
    }
    select.value = id && sets.some(s => s.id === id) ? id : '';
    wrap.append(select);
    host.append(wrap);
    return select;
  };
  const first = pick('ข้อสอบชุดที่ 1 (จำเป็น)', 'เลือกชุดข้อสอบ', 0);
  const second = pick('ข้อสอบชุดที่ 2 (ถ้ามี)', 'ใช้ชุดเดียว', 1);
  const note = document.createElement('small');
  host.append(note);
  function update() {
    if (first.value === second.value) second.value = '';
    for (const o of second.options) o.disabled = !!o.value && o.value === first.value;
    const chosen = [first,second].map(p => sets.find(s => s.id === p.value)).filter(Boolean);
    note.textContent = !sets.length ? 'ยังไม่มีชุดข้อสอบที่ใช้ได้ กรุณาสร้างชุดข้อสอบก่อน'
      : !first.value ? 'เลือกข้อสอบอย่างน้อย 1 ชุดก่อนบันทึก'
      : (chosen.length === 2 ? 'จับเวลาและเก็บคะแนนแยกกัน · ' : '') +
        chosen.map((s,i) => 'ชุดที่ ' + (i+1) + ' ' + (s.duration_minutes ? s.duration_minutes + ' นาที' : 'ทำได้จนปิดรับคำตอบ') +
          ('math_handout' in s ? (s.math_handout ? ' ✓ มีเอกสาร' : ' ⚠ ยังไม่ได้ใส่เอกสารที่ชุดข้อสอบ') : '')).join(' · ');
  }
  first.onchange = second.onchange = update;
  update();
  return () => ({p_first:first.value, p_second:second.value || null});
}
export function roundError(error) {
  return ({handout_required:'เอกสารยังไม่ครบ กรุณาตรวจสอบชุดข้อสอบแล้วบันทึกอีกครั้ง',locked:'ข้อสอบเปิดแล้ว จึงเปลี่ยนชุดไม่ได้',closed:'รอบนี้ปิดรับคำตอบแล้ว',
    choose_exam:'กรุณาเลือกชุดข้อสอบที่ใช้งานได้และไม่ซ้ำกัน'})[error?.message];
}

// Return the publication decision without closing the underlying calendar or exam form.
export async function confirmMathDocuments(db, slot, selection, stillActive) {
  const {data,error} = await db.rpc('admin_round_choices', {p_slot:slot});
  if (!stillActive()) return 'cancel';
  if (error || !data) throw new Error('ตรวจสอบเอกสารไม่ได้ กรุณาลองอีกครั้ง');
  if (selection && slot && data.is_open === false) return 'unchanged';
  const ids = selection ? [selection.p_first,selection.p_second].filter(Boolean) : data.selected;
  const sets = ids?.map(id => data.sets.find(s => s.id === id));
  if (!sets?.length || sets.some(s=>!s)) throw new Error('กรุณาผูกชุดข้อสอบที่ใช้งานได้ก่อนเปิดจอง');
  const missing = sets.filter(s => !s.math_handout);
  if (!missing.length) return 'open';

  const dialog = document.createElement('dialog');
  dialog.className = 'math-publish';
  dialog.setAttribute('aria-labelledby','math-publish-title');
  function el(parent,tag,text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  }
  el(dialog,'h2','ยังไม่สามารถเปิดรับจองได้').id = 'math-publish-title';
  el(dialog,'p','กรุณาเพิ่มเอกสารประกอบการเรียนให้ครบทุกชุดต้นฉบับก่อนเปิดรับจอง');
  const form = el(dialog,'form');
  const fields = [];
  for (const set of sets) {
    const row = el(form,'div');
    row.className = 'publish-set';
    const state = el(row,'strong');
    const update = () => {
      state.textContent = (set.math_handout ? '✓ มีเอกสาร · ' : '⚠ ขาดเอกสาร · ') + set.title;
      state.className = set.math_handout ? 'ready' : '';
    };
    update();
    if (set.math_handout) continue;
    const label = el(row,'label','ลิงก์เอกสารประกอบการเรียน');
    const input = el(label,'input');
    input.type = 'url';
    input.maxLength = 2048;
    input.placeholder = 'https://';
    input.required = true;
    input.oninput = () => input.setCustomValidity('');
    label.hidden = input.disabled = true;
    fields.push({label,input,set,update});
  }
  const hint = el(form,'small','ร่างจะไม่รับจองใหม่ และไม่ยกเลิกนัดที่จองไว้แล้ว');
  const feedback = el(form,'p');
  feedback.setAttribute('role','status');
  const actions = el(form,'div');
  actions.className = 'actions';
  const manage = el(actions,'button','จัดการเอกสาร');
  manage.type = 'button';
  const publish = el(actions,'button',selection && slot ? 'บันทึกเอกสารและผูกชุด' : 'บันทึกเอกสารและเปิดจอง');
  publish.type = 'submit';
  publish.hidden = true;
  const draft = el(actions,'button','บันทึกเป็นร่าง');
  const cancel = el(actions,'button','กลับไปแก้ไข');
  cancel.type = draft.type = 'button';
  cancel.className = draft.className = 'secondary';
  cancel.onclick = () => dialog.close('cancel');
  draft.onclick = () => dialog.close('draft');
  manage.onclick = () => {
    manage.hidden = true;
    publish.hidden = false;
    hint.textContent = 'ลิงก์ที่บันทึกจะใช้กับทุกรอบของชุดนั้น หากเลือกบันทึกเป็นร่าง ลิงก์ที่เพิ่งกรอกจะยังไม่ถูกบันทึก';
    for (const {label,input} of fields) label.hidden = input.disabled = false;
    fields[0].input.focus();
  };
  dialog.oncancel = e => { if (publish.disabled) e.preventDefault(); };
  form.onsubmit = async e => {
    e.preventDefault();
    if (publish.disabled || publish.hidden || !stillActive()) return;
    for (const {input} of fields) {
      if (!/^https?:\/\/[^/\s]+\S*$/i.test(input.value.trim())) {
        input.setCustomValidity('กรุณาใส่ลิงก์ที่ขึ้นต้นด้วย https:// หรือ http://');
        input.reportValidity();
        return;
      }
    }
    publish.disabled = draft.disabled = cancel.disabled = true;
    feedback.textContent = 'กำลังบันทึกเอกสาร…';
    try {
      for (const {input,set,update} of fields) {
        if (set.math_handout) continue;
        if (!stillActive()) return dialog.close('cancel');
        const url = input.value.trim();
        input.readOnly = true;
        const {data,error} = await db.rpc('admin_math_handout',{p_exam_id:set.id,p_url:url,p_previous:''});
        if (error || data !== 'saved') {
          feedback.textContent = data === 'conflict' || data === 'unavailable'
            ? 'ชุดข้อสอบมีการเปลี่ยนแปลง กรุณากลับไปแก้ไขแล้วลองอีกครั้ง'
            : 'บันทึกเอกสารไม่สำเร็จ กรุณาตรวจสอบลิงก์แล้วลองอีกครั้ง';
          return;
        }
        set.math_handout = url;
        update();
      }
      dialog.close('open');
    } catch {
      feedback.textContent = 'บันทึกเอกสารไม่ได้ กรุณาตรวจสอบการเชื่อมต่อ';
    } finally {
      publish.disabled = draft.disabled = cancel.disabled = false;
      for (const {set,input} of fields) input.readOnly = !!set.math_handout;
    }
  };
  document.body.append(dialog);
  return new Promise(resolve => {
    dialog.onclose = () => {
      dialog.remove();
      resolve(dialog.returnValue || 'cancel');
    };
    dialog.showModal();
  });
}
