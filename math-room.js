import { classroomLink } from './live-classroom.js?v=1';

export function showDocuments(info, link, label) {
  const seen = new Set();
  for (const item of info.handouts || [{url:info.handout_url}]) {
    if (!/^https?:\/\/\S+$/i.test(item.url || '') || seen.has(item.url)) continue;
    seen.add(item.url);
    link(item.url, item.title ? (label ? label + ' · ' : '') + item.title : label);
  }
  return seen.size;
}

// Only the server may release the Zoom URL. Timers here merely refresh the display.
export function mathRoom(db, host, slot, initial) {
  function render(info) {
    const en = document.documentElement.lang === 'en';
    host.replaceChildren();
    if (info?.unlocked !== true) return;
    const panel = document.createElement('section');
    panel.className = 'math-materials';
    host.append(panel);
    const done = document.createElement('strong');
    const n = info.required;
    const count = n > 0 && n === info.submitted ? ' ('+n+'/'+n+(en ? (n===1?' set':' sets') : ' ชุด')+')' : '';
    done.textContent = '✓ ' + (en ? 'All exams submitted' : 'ส่งข้อสอบครบแล้ว') + count;
    const heading = document.createElement('b');
    heading.textContent = en ? 'Class materials' : 'เอกสารประกอบการเรียน';
    const downloads = document.createElement('div');
    downloads.className = 'math-downloads';
    panel.append(done,heading,downloads);
    function link(href,label,parent=panel) {
      if (!/^https?:\/\/\S+$/i.test(href || '')) return;
      const a = document.createElement('a');
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = label;
      parent.append(a);
    }
    const posted = showDocuments(info, (href,title) => {
      const name = title.replace(/^Checkpoint\s*\d*\s*·\s*/i,'');
      link(href,(en?'Download ':'ดาวน์โหลด ')+(name || (en?'handout':'เอกสาร')),downloads);
    }, '');
    if (!posted) downloads.append(en?'Handouts have not been posted yet.':'ยังไม่มีเอกสารประกอบการเรียน');
    if (info.mode !== 'online') return;
    const starts = Date.parse(info.opens_at);
    const ends = Date.parse(info.ends_at);
    const clock = new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'}).format(starts);
    if (info.online_url) {
      // The backend maps both exam units to the same booking. Never link to a provider here.
      let parent;
      try { parent = new URL(info.online_url).searchParams.get('classroom'); } catch {}
      const href = classroomLink(parent) || classroomLink(slot);
      if (href) {
        link(href,en?'Enter Live Classroom ↗':'เข้าห้องเรียน Live Classroom ↗');
        panel.lastElementChild.className = 'live-entry';
      }
    }
    if (Date.now() >= ends) return;
    if (!info.online_url) {
      const note = document.createElement('span');
      note.textContent = Date.now()<starts
        ? (en?'Live Classroom opens at '+clock+' (Thailand time). We will also notify you by email.'
          :'ห้องเรียน Live Classroom จะเปิดเวลา '+clock+' น. และระบบจะแจ้งเตือนผ่านอีเมลอีกครั้ง')
        : (en?'Checking classroom status…':'กำลังตรวจสอบสถานะห้องเรียน…');
      panel.append(note);
    }
    const delay = starts>Date.now() ? Math.min(60000,starts-Date.now()+250) : 15000;
    setTimeout(refresh,delay);
  }
  async function refresh() {
    if (!host.isConnected) return;
    const {data,error} = await db.rpc('my_math_room',{p_slot:slot});
    if (!host.isConnected) return;
    if (error) { setTimeout(refresh,30000); return; }
    render(data);
  }
  if (initial) render(initial);
  else refresh();
}
