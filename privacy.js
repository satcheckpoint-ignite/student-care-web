// Keep the notice and SQL version in sync. Retain past texts in Git.
const version = '2026-12-30.1';
const el = id => document.getElementById('privacy-' + id);
const dialog = el('dialog');
const copy = {
  th: {
    title: 'ประกาศความเป็นส่วนตัว',
    summary: 'Checkpoint ใช้ข้อมูลของคุณเพื่อตรวจสิทธิ์ จัดการนัดหมาย และติดตามผลการเรียน หากยังเป็นผู้เยาว์ กรุณาอ่านร่วมกับผู้ปกครอง',
    label: 'ฉันได้อ่านและรับทราบประกาศความเป็นส่วนตัวแล้ว',
    accept: 'รับทราบและเข้าใช้งาน', back: 'ปิด', logout: 'ออกจากระบบ', retry: 'ลองอีกครั้ง',
    error: 'ตรวจสอบหรือบันทึกไม่สำเร็จ กรุณาลองอีกครั้ง',
    sections: [
      ['ผู้ควบคุมข้อมูลส่วนบุคคล', 'บริษัท อิกไนท์ เอ สตาร์ จำกัด ผู้ให้บริการ Checkpoint ติดต่อ satmathcheckpoint@gmail.com'],
      ['ข้อมูลที่ใช้เปิดบัญชี', 'เราขอชื่อหรือชื่อเล่น รหัสนักเรียน อีเมล และรหัสผ่านเพื่อสร้างบัญชีและยืนยันตัวตน หากไม่ให้ข้อมูลที่จำเป็น เราจะเปิดบัญชีหรือตรวจสิทธิ์ให้ไม่ได้ คุณเลือกใช้รูปโปรไฟล์ได้ตามต้องการ'],
      ['ข้อมูลจากการลงทะเบียนเรียน', 'เราตรวจรหัสและอีเมลกับทะเบียนผู้เรียนใน Google Sheets เพื่อแสดงคอร์สที่ซื้อ สิทธิ์จองนัดและดูข้อสอบเก่า รวมถึงวันหมดอายุ'],
      ['การเรียนและการนัดหมาย', 'เราใช้ข้อมูลการจอง รูปแบบเรียน การยืนยัน ยกเลิก และเช็กชื่อ เพื่อจัดรอบและส่งอีเมลเกี่ยวกับนัดหมาย เราเก็บคำตอบ คะแนน เวลาที่ใช้รายข้อ และแบบฝึกหัดเสริม เพื่อแสดงผล วิเคราะห์พัฒนาการ และให้ผู้สอนวางแผนการสอน'],
      ['เหตุผลและผู้ที่เข้าถึงข้อมูล', 'เราใช้ข้อมูลที่จำเป็นเพื่อให้บริการตามสัญญาที่คุณเป็นคู่สัญญา หรือเพื่อประโยชน์โดยชอบด้วยกฎหมายในการจัดการเรียนและรักษาความปลอดภัยโดยคำนึงถึงสิทธิของคุณ ผู้สอน ผู้ดูแล และผู้ให้บริการระบบ เช่น Supabase และ Google เข้าถึงข้อมูลตามหน้าที่ ข้อมูลอาจประมวลผลในต่างประเทศ'],
      ['ระยะเวลาจัดเก็บ', 'เรานับจากวันหมดอายุคอร์สล่าสุด โดยเก็บประวัติการจองนัด การสอบ 7Days11Tests และการเรียน R&W อีก 1 ปี เก็บบัญชีเว็บและคลังประวัติการซื้ออีก 5 ปี หากซื้อคอร์สเพิ่มก่อนครบกำหนด เราจะนับใหม่ตามวันหมดอายุล่าสุด ข้อมูลที่ลบแล้วจะไม่กลับมาเมื่อซื้อคอร์สใหม่'],
      ['ผลสอบและทะเบียน', 'สำหรับ Checkpoint Math เราเก็บรายละเอียดรายข้อถึง 30 วันหลังวันเรียนหรือจนสิทธิ์คอร์สสิ้นสุด แล้วแต่ว่าวันใดถึงก่อน และเก็บคะแนนรวมถึงวันสิ้นสุดสิทธิ์ที่บันทึกไว้'],
      ['ข้อมูลใน Google Sheets', 'เราลบรหัสนักเรียน อีเมล และชื่อในชีตบัญชีนักเรียนโดยอัตโนมัติเมื่อพ้น 5 ปีหลังคอร์สล่าสุดหมดอายุ ผู้ดูแลอาจลบข้อมูลเหล่านี้ก่อนกำหนดได้ ส่วนทะเบียนการซื้อคอร์สต้นทางในชีตรหัสน้องนักเรียนยังไม่มีกำหนดลบอัตโนมัติ'],
      ['การรับทราบ', 'เราบันทึกรหัสบัญชี เวอร์ชันประกาศ ภาษา วันเวลา และช่องทางที่รับทราบไว้เป็นหลักฐาน การรับทราบนี้ไม่ให้สิทธิ์ส่งโฆษณา'],
      ['สิทธิและการติดต่อ', 'คุณหรือผู้ปกครองติดต่อผู้ดูแล Checkpoint ได้ที่ satmathcheckpoint@gmail.com เพื่อขอเข้าถึง สำเนา แก้ไข ลบ โอน จำกัดการใช้ คัดค้าน หรือถอนความยินยอมในกรณีที่ใช้ความยินยอม ตามเงื่อนไขของกฎหมาย คุณร้องเรียนต่อสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคลได้'],
    ],
  },
  en: {
    title: 'Privacy Notice',
    summary: 'Checkpoint uses your information to verify access, manage appointments and track learning progress. If you are a minor, please read this with your parent or guardian.',
    label: 'I have read and acknowledge the Privacy Notice.',
    accept: 'Acknowledge and continue', back: 'Close', logout: 'Sign out', retry: 'Try again',
    error: 'We could not check or save your acknowledgement. Please try again.',
    sections: [
      ['Data controller', 'บริษัท อิกไนท์ เอ สตาร์ จำกัด operates Checkpoint. Contact us at satmathcheckpoint@gmail.com.'],
      ['Your account', 'We need your name or nickname, student ID, email and password to create your account and verify your identity. Without these details we cannot register you or verify access. A profile avatar is optional.'],
      ['Enrolment records', 'We match your student ID and email against enrolment records in Google Sheets to show your purchased courses, booking and past paper access, and expiry dates.'],
      ['Classes and appointments', 'We use bookings, attendance mode, confirmations, cancellations and check-ins to organise classes and email you about appointments. We record answers, scores, time per question and extra practice to show results, track progress and help teachers plan lessons.'],
      ['Why we use data and who has access', 'We use necessary data to perform a contract with you or for legitimate interests in running classes and keeping accounts secure, taking your rights into account. Teachers, administrators and providers such as Supabase and Google have access as needed for their roles. Processing may take place abroad.'],
      ['Retention', 'We keep bookings, 7Days11Tests and R&W records for one year after your latest course expires. We keep your website account and archived purchases for five years after that expiry date. A new course extends the deadlines for records we still hold. Deleted records cannot be restored by purchasing a new course.'],
      ['Results', 'Checkpoint Math question details are kept until 30 days after class or the recorded course expiry, whichever comes first. Total scores are kept until that expiry.'],
      ['Google Sheets records', 'We automatically clear your student ID, email and name from the student account register five years after your latest course expires. Administrators may clear them earlier. The original course purchase roster has no automatic deletion schedule.'],
      ['Acknowledgement', 'We record your account ID, notice version, language, date, time and acknowledgement method as evidence of notice. Acknowledging this notice does not authorise marketing.'],
      ['Your rights and contact', 'You or your guardian can contact the Checkpoint team at satmathcheckpoint@gmail.com to request access, copies, correction, deletion, portability or restriction, to object or to withdraw consent where applicable, subject to law. You can complain to Thailand’s Office of the Personal Data Protection Committee.'],
    ],
  },
};
let lang = 'th';
let gate = null;
let registering = false;
let acknowledged = false;
let reachedEnd = false;
function updateNoticeActions() {
  const body = el('body');
  const review = registering || (gate && !gate.retry);
  if (dialog.open && review && body.clientHeight && body.scrollHeight - body.scrollTop <= body.clientHeight + 2) reachedEnd = true;
  el('end').hidden = !review || reachedEnd;
  el('accept').hidden = (!gate && !registering) || (review && !reachedEnd);
}
function render() {
  const c = copy[lang];
  dialog.lang = lang;
  el('lang').value = lang;
  el('profile').textContent = c.title;
  el('summary').lang = el('label').lang = lang;
  el('summary').textContent = c.summary;
  el('label').textContent = c.label;
  el('title').textContent = c.title;
  const body = el('body');
  body.replaceChildren();
  function add(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    body.append(node);
  }
  add('small', 'Checkpoint · v' + version);
  add('p', c.summary);
  for (const [title, text] of c.sections) {
    add('h3', title);
    add('p', text);
  }
  body.scrollTop = 0;
  el('back').textContent = gate ? c.logout : c.back;
  reachedEnd = false;
  el('end').textContent = lang === 'th' ? 'ไปท้ายประกาศ ↓' : 'Go to end ↓';
  el('accept').textContent = registering ? (lang === 'th' ? '✓ ฉันอ่านแล้ว' : '✓ I have read this') : gate?.retry ? c.retry : c.accept;
  updateNoticeActions();
  el('error').textContent = gate?.error ? c.error : '';
}
function openNotice() {
  render();
  if (!dialog.open) dialog.showModal();
  updateNoticeActions();
}
function busy(value) {
  for (const id of ['accept','back','lang']) el(id).disabled = value;
}
async function check(request, acknowledge) {
  busy(true);
  try {
    const { data, error } = await request.db.rpc('checkpoint_notice', {
      p_user: request.id, p_version: version, p_ack_language: acknowledge ? lang : null,
    });
    if (request !== gate) return;
    if (error || typeof data !== 'boolean' || (acknowledge && !data)) throw new Error();
    if (data) {
      busy(false);
      gate = null;
      dialog.close();
      request.resolve(true);
      return;
    }
    request.error = request.retry = false;
  } catch {
    if (request !== gate) return;
    request.error = true;
    request.retry = !acknowledge;
  }
  busy(false);
  if (dialog.open && request.error) {
    el('error').textContent = copy[lang].error;
    return;
  }
  openNotice();
}
el('body').addEventListener('scroll', updateNoticeActions);
new ResizeObserver(updateNoticeActions).observe(el('body'));
el('end').onclick = () => {
  el('body').scrollTop = el('body').scrollHeight;
  updateNoticeActions();
  if (reachedEnd) el('accept').focus();
};
function reviewSignup() {
  registering = true;
  openNotice();
}
el('read').onclick = reviewSignup;
el('profile').onclick = openNotice;
el('check').onclick = event => {
  if (!el('check').checked) { acknowledged = false; return; }
  event.preventDefault();
  reviewSignup();
};
el('check').form.addEventListener('reset', () => { acknowledged = false; });
dialog.addEventListener('close', () => { registering = false; });
el('lang').onchange = () => {
  lang = el('lang').value;
  acknowledged = false;
  el('check').checked = false;
  render();
};
dialog.oncancel = event => { if (gate) event.preventDefault(); };
el('accept').onclick = () => {
  if (gate?.retry) return check(gate, false);
  if (!reachedEnd) return;
  if (gate) return check(gate, true);
  if (registering) {
    acknowledged = el('check').checked = true;
    dialog.close();
    el('check').focus();
  }
};
el('back').onclick = async () => {
  if (!gate) return dialog.close();
  const request = gate;
  busy(true);
  try { await privacy.onLogout(); } catch { /* The dialog stays open with a retry message. */ }
  finally {
    if (gate === request) {
      busy(false);
      el('error').textContent = lang === 'th' ? 'ออกจากระบบไม่สำเร็จ' : 'Sign out failed.';
    }
  }
};
export const privacy = {
  language(value) { lang = value === 'en' ? 'en' : 'th'; render(); },
  signup() {
    if (!acknowledged || !el('check').checked) throw new Error('Missing acknowledgement');
    return { notice_ack: version, notice_lang: lang };
  },
  reset() {
    registering = acknowledged = false;
    gate?.resolve(false);
    gate = null;
    dialog.close();
    el('check').checked = false;
    busy(false);
  },
  require(db, id) {
    return new Promise(resolve => {
      gate = { db, id, resolve };
      check(gate, false);
    });
  },
};
render();
