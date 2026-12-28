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
  return ({locked:'ข้อสอบเปิดแล้ว จึงเปลี่ยนชุดไม่ได้',closed:'รอบนี้ปิดรับคำตอบแล้ว',
    choose_exam:'กรุณาเลือกชุดข้อสอบที่ใช้งานได้และไม่ซ้ำกัน'})[error?.message];
}
