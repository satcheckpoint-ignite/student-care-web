import { resolvePortrait } from './avatar-art.js?v=3';

const node = (parent, tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  parent.append(el);
  return el;
};

function display(person) {
  const pet = resolvePortrait(String(person.fallback || 0), person.avatar);
  const name = typeof person.name === 'string' && !/[@＠﹫]/.test(person.name)
    ? person.name.trim().slice(0,100) : '';
  return { name: name || 'Student', pet };
}

// The channel contains only an invalidation marker. Each roster read rechecks the
// student's booking and submission gate, or the staff member's Math scope.
export function watchPeople(db, slot, staff, render) {
  let tab, channel, timer, queued, expired, running = false, stopped = true, closed = false;
  let generation = 0, previous;
  function show(rows) {
    const key = JSON.stringify(rows);
    if (key !== previous) {
      previous = key;
      render(rows);
    }
  }
  function leave(id) {
    if (!id) return;
    void Promise.resolve(db.rpc('live_math_people',{p_slot:slot,p_tab:id,p_leave:true})).catch(()=>{});
  }
  async function refresh() {
    if (stopped) return;
    if (running) { queued = true; return; }
    clearTimeout(timer);
    running = true;
    const turn = generation, id = tab;
    let delay = 20000;
    try {
      const {data,error} = await db.rpc('live_math_people',{p_slot:slot,p_tab:id});
      if (turn !== generation) { leave(id); return; }
      if (error || !Array.isArray(data)) throw Error();
      show(data);
      clearTimeout(expired);
      expired = setTimeout(()=>show(null),75000);
    } catch {
      if (turn === generation) { show(null); delay = 6000; }
    } finally {
      if (turn === generation) {
        running = false;
        timer = setTimeout(refresh,queued ? 150 : delay);
        queued = false;
      }
    }
  }
  function changed() {
    if (stopped) return;
    clearTimeout(timer);
    timer = setTimeout(refresh,160);
  }
  function start() {
    if (!stopped || closed) return;
    stopped = false;
    tab = staff ? null : crypto.randomUUID();
    const turn = ++generation;
    channel = db.channel('math-roster-'+slot+'-'+crypto.randomUUID());
    channel.on('postgres_changes',{event:'*',schema:'public',table:'math_room_signals',
      filter:'slot_id=eq.'+slot},()=>{if(turn===generation) changed()})
      .subscribe(status=>{ if (turn===generation && status==='SUBSCRIBED') changed(); });
    void refresh();
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    generation++;
    clearTimeout(timer);
    clearTimeout(expired);
    running = queued = false;
    if (channel) void db.removeChannel(channel);
    channel = null;
    leave(tab);
    show(null);
  }
  function visible() { if (!document.hidden) changed(); }
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',start);
  window.addEventListener('online',changed);
  document.addEventListener('visibilitychange',visible);
  start();
  return () => {
    closed = true;
    window.removeEventListener('pagehide',stop);
    window.removeEventListener('pageshow',start);
    window.removeEventListener('online',changed);
    document.removeEventListener('visibilitychange',visible);
    stop();
  };
}

export function studentPeople(db, slot, box, t) {
  const title = node(box,'div','lc-people-heading');
  node(title,'h3','',t('ในห้องตอนนี้','In the classroom'));
  const count = node(title,'span','lc-count');
  count.setAttribute('aria-live','polite');
  const list = node(box,'div','lc-faces');
  const hint = node(box,'p','lc-hint',t('เพื่อนในห้องนี้เห็นชื่อโปรไฟล์และ Avatar ของคุณ','Your classmates can see your display name and avatar.'));
  const zoom = node(box,'dialog','lc-pet-detail');
  const close = node(zoom,'button','','×');
  close.type='button';
  close.ariaLabel=t('ปิด','Close');
  close.onclick=()=>zoom.close();
  const art = node(zoom,'img');
  art.alt='';
  const who = node(zoom,'strong');
  const breed = node(zoom,'span');
  box.hidden = false;
  count.textContent='…';
  const stop = watchPeople(db,slot,false,rows=>{
    if (zoom.open) zoom.close();
    list.replaceChildren();
    hint.hidden = !rows;
    count.textContent = rows ? rows.length + t(' คน', rows.length === 1 ? ' person':' people') : '—';
    if (!rows) {
      node(list,'span','lc-hint',t('กำลังเชื่อมต่อรายชื่ออีกครั้ง…','Reconnecting to the roster…'));
      return;
    }
    for (const person of rows) {
      const {name,pet}=display(person);
      const label = name + (person.self ? t(' (คุณ)',' (you)') : '');
      const b = node(list,'button',person.self?'lc-self':'');
      b.type='button';
      b.setAttribute('aria-haspopup','dialog');
      b.title=label;
      const img=node(b,'img');
      img.src=pet.src;
      img.alt='';
      node(b,'span','',label);
      b.onclick=()=>{
        art.src=pet.src;
        who.textContent=label;
        breed.textContent=t(pet.name,pet.en)+' · '+pet.breed;
        zoom.ariaLabel=label;
        zoom.showModal();
      };
    }
  });
  return () => { stop(); box.hidden=true; box.replaceChildren(); };
}

// Filter existing operations rows without rebuilding attendance or scoring controls.
export function staffPeople(db, round, host, entries, cancelledRows) {
  host.className='lc-staff';
  const bar = node(host,'div','lc-staff-bar');
  const label = node(bar,'strong','','Live Classroom');
  const count = node(bar,'span','lc-count','…');
  count.setAttribute('aria-live','polite');
  const meter = node(bar,'progress');
  meter.setAttribute('aria-label','สัดส่วนผู้ที่เปิดหน้าห้องเรียน');
  meter.hidden=true;
  const filters = node(bar,'div','lc-filters');
  filters.setAttribute('role','group');
  filters.setAttribute('aria-label','กรองรายชื่อ');
  node(host,'p','lc-hint','นับคนที่เปิดหน้าห้องเรียนบนเว็บ แยกจากการเช็กชื่อและการเข้า Zoom หรือ Google Meet');
  let filter = 'all', current;
  const buttons = ['ทั้งหมด','อยู่ในห้อง','อยู่นอกห้อง'].map((name,i)=>{
    const b = node(filters,'button','secondary',name);
    b.type='button';
    b.onclick=()=>{filter=['all','in','out'][i]; apply()};
    return b;
  });
  function apply() {
    for(const row of cancelledRows) row.hidden=filter!=='all';
    buttons.forEach((b,i)=>{
      b.setAttribute('aria-pressed',String(filter===['all','in','out'][i]));
      b.disabled = !current && i>0;
    });
    for(const [id,{row}] of entries) {
      const member = current?.get(id);
      row.hidden=filter!=='all' && (!member || !!member.inside!==(filter==='in'));
    }
  }
  function update(rows) {
    current = rows && new Map(rows.map(m=>[m.id,m]));
    if(!current) filter='all';
    const present = rows?.filter(m=>m.inside).length || 0;
    meter.max=rows?.length || 1;
    meter.value=present;
    meter.hidden=!rows?.length;
    count.textContent = rows ? present+' / '+rows.length+' คน' : '—';
    label.textContent=rows?'Live Classroom':'กำลังเชื่อมต่อรายชื่อ…';
    for(const [id,{cell}] of entries) {
      const member = current?.get(id);
      if(!member) {
        cell.querySelector('.lc-presence')?.remove();
        continue;
      }
      const {name,pet} = display(member);
      delete cell.dataset.initial;
      cell.replaceChildren();
      const card=node(cell,'span','lc-staff-person');
      const img=node(card,'img');
      img.src=pet.src;
      img.alt=pet.name;
      img.title=pet.name+' · '+pet.breed;
      const copy=node(card,'span');
      node(copy,'strong','',name);
      node(copy,'small','lc-breed',pet.name);
      node(copy,'small','lc-presence'+(member.inside?' here':''),member.inside?'อยู่ในห้อง':'อยู่นอกห้อง');
    }
    apply();
  }
  apply();
  return watchPeople(db,round.parent_id || round.id,true,update);
}
