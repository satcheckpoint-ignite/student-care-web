// Keep the notice and SQL version in sync. Retain past texts in Git.
const version = '2027-01-01.1';
const el = id => document.getElementById('privacy-' + id);
const dialog = el('dialog');
const verificationEmail = 'satcheckpoint@gmail.com';
const contactEmail = 'satmathcheckpoint@gmail.com';
const copy = {
  th: {
    title: 'ประกาศความเป็นส่วนตัว',
    summary: 'SAT Checkpoint ใช้ข้อมูลของคุณเพื่อตรวจสิทธิ์ จัดการเรียน และแสดงผลสอบ หากคุณเป็นผู้เยาว์ โปรดอ่านประกาศนี้ร่วมกับผู้ปกครอง',
    changes: 'ฉบับนี้อธิบายว่าใครเห็นชื่อและ Avatar ในห้องเรียน วิธีส่งข้อสอบอัตโนมัติ และอีเมลที่เราใช้ติดต่อคุณ',
    label: 'ฉันได้อ่านและรับทราบประกาศความเป็นส่วนตัวแล้ว',
    accept: 'รับทราบและเข้าใช้งาน', back: 'ปิด', logout: 'ออกจากระบบ', retry: 'ลองอีกครั้ง',
    error: 'ตรวจสอบหรือบันทึกไม่สำเร็จ กรุณาลองอีกครั้ง',
    sections: [
      ['บัญชีและสิทธิ์เรียน',
        'เราใช้ชื่อหรือชื่อเล่น รหัสนักเรียน อีเมล และรหัสผ่านเพื่อเปิดบัญชีและยืนยันตัวตน เราตรวจรหัสและอีเมลกับทะเบียนเรียนใน Google Sheets เพื่อแสดงคอร์ส วันหมดอายุ และสิทธิ์จองนัดหรือดูข้อสอบเก่า หากข้อมูลจำเป็นไม่ครบ เราอาจเปิดบัญชีหรือตรวจสิทธิ์ให้ไม่ได้'],
      ['อีเมลจาก SAT Checkpoint',
        verificationEmail + ' ส่งอีเมลยืนยันการสมัครและยืนยันตัวตน',
        contactEmail + ' แจ้งเตือนหรือแจ้งยกเลิกนัด แจ้งเปิดข้อสอบ ส่งลิงก์เข้าเรียน และรับคำขอเกี่ยวกับข้อมูลส่วนบุคคล'],
      ['ใครเห็นคุณใน Live Classroom',
        'เมื่อคุณเปิดหน้าห้องเรียน Checkpoint Math เพื่อนที่อยู่ในห้องเดียวกันจะเห็นชื่อโปรไฟล์และ Avatar ของคุณ เพื่อให้รู้ว่าใครอยู่ในห้อง รายชื่อนี้ไม่แสดงอีเมล รหัสนักเรียน หรือคะแนนให้เพื่อนเห็น คุณใช้ชื่อเล่นและเลือก Avatar ได้ หากไม่ได้เลือก ระบบจะแสดงรูปเริ่มต้น',
        'ผู้สอนและผู้ดูแลที่มีสิทธิ์เห็นรายชื่อผู้จอง Avatar และสถานะการเปิดหน้าห้องเพื่อจัดการเรียน สถานะนี้แยกจากการเช็กชื่อและการเข้าประชุมวิดีโอ'],
      ['สถานะในห้องแบบเรียลไทม์',
        'ระบบใช้รหัสบัญชี รหัสรอบเรียน รหัสแท็บชั่วคราว และเวลาที่เชื่อมต่อล่าสุด เมื่อออกจากห้อง ระบบจะลบสถานะของแท็บนั้น หากขาดการเชื่อมต่อ สถานะจะหมดอายุหลัง 75 วินาที ระบบตรวจล้างข้อมูลที่หมดอายุทุกนาที'],
      ['Zoom และ Google Meet',
        'เมื่อคุณเปิดลิงก์ไปยังบริการเหล่านี้ ผู้ให้บริการอาจใช้ชื่อที่แสดงในที่ประชุม ข้อมูลอุปกรณ์และการเชื่อมต่อ รวมถึงภาพหรือเสียงเมื่อคุณเปิดกล้องหรือไมโครโฟน ตามการตั้งค่าและนโยบายของแต่ละบริการ'],
      ['นัดหมายและผลการเรียน',
        'เราใช้ข้อมูลการจอง รูปแบบเรียน การยืนยัน การยกเลิก และการเช็กชื่อเพื่อจัดรอบและแจ้งเตือน เราเก็บคำตอบ คะแนน เวลาทำและทบทวนรายข้อ รวมถึงแบบฝึกหัดเสริม เพื่อจัดทำรายงาน ติดตามพัฒนาการ และช่วยผู้สอนวางแผนการสอน'],
      ['การจับเวลาและส่งข้อสอบ Checkpoint Math',
        'ระบบบันทึกคำตอบระหว่างทำ เวลาเริ่ม การขอเวลาเพิ่ม และเวลาส่ง เมื่อครบเวลาที่กำหนด คุณมีเวลาไม่เกิน 30 วินาทีเพื่อส่งหรือขอเวลาเพิ่มหนึ่งครั้งต่อชุด รายงานรวมเวลาที่ใช้ทำเพิ่มและไม่นับช่วงตัดสินใจ',
        'หากไม่เลือกทันเวลา หมดเวลาเพิ่ม หรือถึง 16:00 น. ของวันเรียนตามเวลาไทย ระบบจะส่งคำตอบที่บันทึกไว้ของชุดที่เริ่มแล้วโดยอัตโนมัติ แม้ปิดหน้าเว็บ ข้อที่ไม่ตอบนับเป็นข้อเว้นว่าง เราใช้สถานะการส่งครบทุกชุดเพื่อตรวจสิทธิ์เข้าติวและรับเอกสาร'],
      ['เหตุผลและผู้ที่เข้าถึงข้อมูล',
        'เราใช้ข้อมูลที่จำเป็นเพื่อให้บริการตามสัญญาที่คุณเป็นคู่สัญญา และอาศัยประโยชน์โดยชอบด้วยกฎหมายในการบริหารชั้นเรียนและรักษาความปลอดภัย โดยคำนึงถึงสิทธิของคุณ ผู้สอน ผู้ดูแล และผู้ให้บริการระบบ เช่น Supabase และ Google เข้าถึงข้อมูลตามหน้าที่ อาจมีการประมวลผลในต่างประเทศ'],
      ['ระยะเวลาที่เราเก็บข้อมูล',
        'Checkpoint Math เก็บรายละเอียดรายข้อถึง 30 วันหลังวันเรียนหรือจนสิทธิ์คอร์สสิ้นสุด แล้วแต่วันใดถึงก่อน เก็บคะแนนรวมจนถึงวันสิ้นสุดสิทธิ์ที่บันทึกไว้',
        'หลังคอร์สล่าสุดหมดอายุ เราเก็บประวัติการจอง การสอบ 7Days11Tests และการเรียน R&W อีก 1 ปี เก็บบัญชีเว็บและคลังประวัติการซื้ออีก 5 ปี หากซื้อคอร์สเพิ่มก่อนครบกำหนด เรานับใหม่ตามวันหมดอายุล่าสุด ข้อมูลที่ลบแล้วจะไม่กลับมา'],
      ['ทะเบียนใน Google Sheets',
        'ชีต “บัญชีนักเรียน” จะลบรหัสนักเรียน อีเมล และชื่ออัตโนมัติเมื่อพ้น 5 ปีหลังคอร์สล่าสุดหมดอายุ ผู้ดูแลอาจลบก่อนกำหนดได้',
        'ชีต “รหัสน้องนักเรียน” เป็นทะเบียนการซื้อคอร์สต้นทางที่แยกจากคลังประวัติ ยังไม่มีกำหนดลบอัตโนมัติ เกณฑ์ทบทวนคือความจำเป็นในการตรวจสิทธิ์ ตรวจสอบการซื้อย้อนหลัง และการเก็บตามกฎหมาย เมื่อหมดความจำเป็นให้ลบหรือทำให้ระบุตัวบุคคลไม่ได้'],
      ['การรับทราบประกาศ',
        'เราบันทึกรหัสบัญชี เวอร์ชันประกาศ ภาษา วันเวลา และช่องทางที่รับทราบไว้กับบัญชีเพื่อเป็นหลักฐาน คุณรับทราบเพียงครั้งเดียวต่อฉบับ การรับทราบนี้ไม่ใช่การยินยอมให้ส่งโฆษณา'],
      ['สิทธิของคุณและช่องทางติดต่อ',
        'คุณหรือผู้ปกครองติดต่อ ' + contactEmail + ' เพื่อขอเข้าถึง สำเนา แก้ไข ลบ โอน จำกัดการใช้ หรือคัดค้านการใช้ข้อมูล และถอนความยินยอมในกรณีที่ใช้ความยินยอมได้ตามเงื่อนไขของกฎหมาย คุณร้องเรียนต่อสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคลได้',
        'ผู้ควบคุมข้อมูลส่วนบุคคลคือ บริษัท อิกไนท์ เอ สตาร์ จำกัด ติดต่อได้ที่ MBK Tower ชั้น 15 ถนนพญาไท แขวงวังใหม่ เขตปทุมวัน กรุงเทพมหานคร 10330'],
    ],
  },
  en: {
    title: 'Privacy Notice',
    summary: 'SAT Checkpoint uses your data to verify access, organise classes and show results. If you are a minor, please read this notice with your parent or guardian.',
    changes: 'This update explains who sees your name and avatar in class, how automatic submission works and which email addresses we use.',
    label: 'I have read and acknowledge the Privacy Notice.',
    accept: 'Acknowledge and continue', back: 'Close', logout: 'Sign out', retry: 'Try again',
    error: 'We could not check or save your acknowledgement. Please try again.',
    sections: [
      ['Your account and course access',
        'We use your name or nickname, student ID, email and password to create your account and verify your identity. We check your ID and email against enrolment records in Google Sheets to show courses, expiry dates, booking and past paper access. Without the required details we may be unable to create your account or verify access.'],
      ['Emails from SAT Checkpoint',
        verificationEmail + ' Sends registration and identity verification emails.',
        contactEmail + ' Sends appointment reminders, cancellation and exam opening notices, and class links. It also receives privacy requests.'],
      ['Who sees you in Live Classroom',
        'When you open the Checkpoint Math classroom page, classmates in the same room see your display name and avatar so they know who is present. The roster does not show them your email, student ID or scores. You can use a nickname and choose an avatar. Otherwise we show a default avatar.',
        'Authorised teachers and administrators see the booking roster, avatars and who has the room page open to manage the class. This status is separate from attendance check-in and joining a video call.'],
      ['Real-time room status',
        'We use your account ID, class session ID, a temporary browser tab ID and the last connection time. We remove the tab’s status when you leave. If the connection drops, the status expires after 75 seconds. The system clears expired entries every minute.'],
      ['Zoom and Google Meet',
        'If you follow a meeting link, the provider may process your meeting display name, device and connection data, and video or audio if you turn on your camera or microphone. The provider’s settings and privacy policy apply.'],
      ['Bookings and learning records',
        'We use bookings, attendance mode, confirmations, cancellations and check-ins to organise classes and send reminders. We record answers, scores, time spent answering and reviewing each question, and extra practice to prepare reports, track progress and help teachers plan lessons.'],
      ['Checkpoint Math timing and automatic submission',
        'We save answers as you work and record start times, extra time requests and submission times. When time is up, you have up to 30 seconds to submit or request extra time once per set. Reports include extra working time and exclude the decision period.',
        'If you do not choose in time, extra time runs out or it reaches 4 PM on the class day in Thailand, we automatically submit the saved answers for a set you started, even if you closed the page. Unanswered questions count as blanks. We check whether all sets were submitted to determine eligibility for the class and materials.'],
      ['Why we use data and who has access',
        'We use data as necessary to perform a contract with you and rely on legitimate interests to manage classes and keep accounts secure, taking your rights into account. Teachers, administrators and providers such as Supabase and Google have access as needed for their roles. Processing may take place abroad.'],
      ['How long we keep your data',
        'We keep Checkpoint Math question details until 30 days after class or course access expires, whichever comes first. We retain total scores until the recorded expiry date.',
        'After your latest course expires, we keep bookings, 7Days11Tests and R&W records for one year, and your website account and archived purchases for five years. If you buy another course before the deadline, the retention period starts from the latest expiry date. Deleted records cannot be restored.'],
      ['Google Sheets records',
        'We automatically clear your student ID, email and name from the student account register (บัญชีนักเรียน) five years after your latest course expires. Administrators may clear them earlier.',
        'The original purchase register (รหัสน้องนักเรียน) is separate from the archive and has no automatic deletion schedule. Retention is reviewed based on the need to verify access, check past purchases and meet legal obligations. Records should be deleted or anonymised when no longer needed.'],
      ['Acknowledging this notice',
        'We keep your account ID, notice version, language, date, time and acknowledgement method with your account as evidence. You acknowledge each version once. This does not give consent to marketing.'],
      ['Your rights and contact details',
        'You or your guardian can contact ' + contactEmail + ' to request access, a copy, correction, erasure, portability or restriction, to object to processing or to withdraw consent where applicable, subject to law. You can complain to Thailand’s Office of the Personal Data Protection Committee.',
        'The data controller is บริษัท อิกไนท์ เอ สตาร์ จำกัด. You can reach us at MBK Tower, 15th floor, Phaya Thai Road, Wang Mai, Pathum Wan, Bangkok 10330, Thailand.'],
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
    return node;
  }
  add('small', 'SAT Checkpoint · v' + version);
  add('p', c.summary);
  add('p', c.changes).className = 'notice-changes';
  for (const [title, ...paragraphs] of c.sections) {
    add('h3', title);
    for (const text of paragraphs) {
      const p = add('p', '');
      const email = [verificationEmail, contactEmail].find(address => text.includes(address));
      if (!email) {
        p.textContent = text;
        continue;
      }
      const [before, after] = text.split(email);
      const address = document.createElement(before ? 'a' : 'strong');
      address.textContent = email;
      if (before) address.href = 'mailto:' + email;
      p.append(before, address, after);
    }
    if (title === 'Zoom และ Google Meet' || title === 'Zoom and Google Meet') {
      const policies = add('p', lang === 'th' ? 'นโยบายความเป็นส่วนตัวของ ' : 'Privacy policies for ');
      for (const [name, href] of [
        ['Zoom', 'https://www.zoom.com/en/trust/privacy/privacy-statement/'],
        ['Google', 'https://policies.google.com/privacy?hl=' + lang],
      ]) {
        const link = document.createElement('a');
        link.textContent = name;
        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        if (policies.childElementCount) policies.append(' · ');
        policies.append(link);
      }
    }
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
