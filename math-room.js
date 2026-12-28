// Only the server may release the Zoom URL. Timers here merely refresh the display.
export function mathRoom(db, host, slot, initial) {
  const en = document.documentElement.lang === 'en';
  function render(info) {
    host.replaceChildren();
    if (!info?.unlocked) return;
    const starts = Date.parse(info.opens_at);
    const ends = Date.parse(info.ends_at);
    const clock = new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'}).format(starts);
    function link(href,label) {
      if (!/^https?:\/\/\S+$/i.test(href || '')) return;
      const a = document.createElement('a');
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = label + ' ↗';
      host.append(a);
    }
    if (info.online_url) link(info.online_url,en?'Join Online':'เข้าห้องเรียน Online');
    if (info.handout_url) link(info.handout_url,en?'Download handout':'ดาวน์โหลดเอกสารประกอบการสอน');
    else host.append(en?'Handout not posted yet':'ยังไม่ได้ระบุลิงก์เอกสารประกอบการสอน');
    if (Date.now() >= ends) return;
    if (!info.online_url) {
      const note = document.createElement('span');
      note.textContent = Date.now()<starts
        ? (en?'The class link opens at '+clock+' (Thailand time). We will also notify you by email.'
          :'ลิงก์เข้าเรียนจะเปิดเวลา '+clock+' น. และระบบจะแจ้งเตือนผ่านอีเมลอีกครั้ง')
        : (en?'Waiting for the instructor to post the link':'รอผู้สอนบันทึกลิงก์เข้าเรียน');
      host.append(note);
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
