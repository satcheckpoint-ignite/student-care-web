// One permanent, authenticated entry point per physical Math booking.
import { tryEmbeddedZoom } from './zoom-adapter.js?v=1';
import { studentPeople } from './room-people.js?v=1';
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function classroomLink(slot) {
  if (!uuid.test(slot)) return '';
  const u = new URL('./',location.href);
  u.searchParams.set('classroom',slot);
  u.hash = 'appointments';
  return u.href;
}
export function meetingProvider(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\s\\]/.test(value)) return '';
  if (/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}\/?([?#].*)?$/i.test(value)) return 'meet';
  if (/^https:\/\/([a-z0-9-]+\.)*zoom\.(us|com)\/(j\/[0-9]{9,11}|my\/[a-z0-9._-]+|wc\/(join\/[0-9]{9,11}|[0-9]{9,11}\/join))\/?([?#].*)?$/i.test(value)) return 'zoom';
  return '';
}

let closeActive;
export function closeClassroom() { closeActive?.(); }

export function watchRoom(db,slot,onChange) {
  // Events invalidate the view. Always retrieve content through the authorized RPC.
  const channel=db.channel('live-math-'+slot+'-'+crypto.randomUUID());
  channel.on('postgres_changes',{event:'INSERT',schema:'public',table:'math_live_updates',
    filter:'slot_id=eq.'+slot},onChange).subscribe();
  return ()=>void db.removeChannel(channel);
}

export function openClassroom(db) {
  const url = new URL(location.href);
  const slot = url.searchParams.get('classroom');
  if (!slot || !uuid.test(slot) || closeActive) return;
  const en=document.documentElement.lang==='en';
  const t=(th,english)=>en?english:th;
  const dialog=document.createElement('dialog');
  dialog.className='lc-room';
  dialog.setAttribute('aria-label','Live Classroom');
  dialog.innerHTML=`
    <div class="lc-top"><b><i>✓</i> SAT Checkpoint</b><button type="button" class="lc-back"></button></div>
    <div class="lc-inner">
      <div class="lc-about"><strong>CHECKPOINT MATH</strong><h2>Live Classroom</h2><span></span></div>
      <div class="lc-stage">
        <button type="button" class="lc-expand"></button>
        <div class="lc-media" hidden></div>
        <div class="lc-state" role="status"></div>
        <div class="lc-links"></div>
        <small></small>
      </div>
      <div class="lc-details">
        <section class="lc-people" hidden></section>
        <section class="lc-feed"><h3></h3><div class="lc-log" role="log" aria-live="polite"></div></section>
      </div>
    </div>`;
  const el=s=>dialog.querySelector(s);
  const stage=el('.lc-inner'),log=el('.lc-log'),links=el('.lc-links'),media=el('.lc-media');
  const state=el('.lc-state'), note=el('small'), expand=el('.lc-expand');
  el('.lc-back').textContent=t('กลับไปที่นัดหมาย','Back to appointments');
  el('h3').textContent=t('ข้อความจากทีมงาน','Class announcements');
  const loading=t('กำลังตรวจสอบสิทธิ์…','Checking access…');
  state.textContent=loading;
  let disposed=false,timer,busy=false,pending=false,unsubscribe,lastURL='',lastPosts='',embedded;
  let stopPeople;
  function fullscreen(on){
    stage.classList.toggle('lc-wide',on);
    expand.textContent=on?t('ออกจากเต็มจอ','Exit full screen'):t('⛶ เต็มจอ','⛶ Full screen');
    log.scrollTop=log.scrollHeight;
  }
  function fullscreenChanged(){fullscreen(document.fullscreenElement===stage)}
  fullscreen(false);
  expand.onclick=async()=>{
    if(document.fullscreenElement===stage) return document.exitFullscreen();
    if(stage.classList.contains('lc-wide')) return fullscreen(false);
    fullscreen(true);
    try {await stage.requestFullscreen()} catch { /* Keep CSS full-window mode. */ }
  };
  dialog.oncancel=e=>{if(e.target===dialog && stage.classList.contains('lc-wide')){e.preventDefault();fullscreen(false)}};
  document.addEventListener('fullscreenchange',fullscreenChanged);
  function clearMeeting(){
    embedded?.leave?.();embedded=null;lastURL='';
    links.hidden=false;links.replaceChildren();media.hidden=true;media.replaceChildren();note.textContent='';
  }
  const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit'});
  function render(data){
    if(!data){
      stopPeople?.();stopPeople=null;
      clearMeeting();log.replaceChildren();lastPosts='';
      state.textContent=t('ยังเข้าเรียนไม่ได้ หรือรอบนี้สิ้นสุดแล้ว','Class unavailable or already ended');
      note.textContent=t('ตรวจบัญชีที่จอง โหมด Online และการส่งข้อสอบครบก่อน 16:00 น.','Check the booking account, online mode and submission deadline.');
      return;
    }
    el('h2').textContent=data.title;
    if(!stopPeople) stopPeople=studentPeople(db,slot,el('.lc-people'),t);
    el('.lc-about span').textContent=fmt.format(new Date(data.opens_at))+'–'+fmt.format(new Date(data.ends_at))+' · Online';
    const posts=data.posts||[];
    const ids=posts.map(p=>p.id).join(',')+'#';
    if(lastPosts!==ids){
      lastPosts=ids;
      log.replaceChildren();
      if(!posts.length)log.textContent=t('ยังไม่มีประกาศ','No announcements yet');
      for(const post of posts){
        const row=document.createElement('div'),b=document.createElement('b'),p=document.createElement('p');
        b.textContent='SAT Checkpoint · '+fmt.format(new Date(post.posted_at));
        p.textContent=post.message;
        row.append(b,p);log.append(row);
      }
      log.scrollTop=log.scrollHeight;
    }
    const provider=meetingProvider(data.url);
    if(data.state!=='ready'||!provider||data.provider!==provider){
      clearMeeting();
      state.textContent=data.state==='waiting'
        ?t('ห้องเรียนเปิดเวลา ','Class opens at ')+fmt.format(new Date(data.opens_at))+t(' น.',' (Bangkok)')
        :'Offline';
      return;
    }
    if(lastURL===data.url)return;
    clearMeeting();lastURL=data.url;
    const name=provider==='meet'?'Google Meet':'Zoom';
    state.textContent=t('ห้องเรียนพร้อมแล้ว','Classroom ready');
    const join=document.createElement('a');
    join.href=data.url;join.target='_blank';join.rel='noopener noreferrer';
    join.textContent=t('เข้าเรียนผ่าน ','Join via ')+name+' ↗';
    links.append(join);
    note.textContent=t('เปิดในแท็บใหม่หรือแอป · หากหลุด ให้กลับมาอ่านประกาศที่หน้านี้','Opens in a new tab or app. Return here for updates if disconnected.');
    if(provider==='zoom'){
      tryEmbeddedZoom({slot,db,media,onLeave:()=>{if(lastURL===data.url){media.hidden=true;links.hidden=false}}})
       .then(client=>{
         if(!client)return;
         if(disposed||lastURL!==data.url)return client.leave();
         embedded=client;media.hidden=false;links.hidden=true;
       }).catch(()=>{ /* External join stays available if initialization fails. */ });
    }
  }
  function refresh(){
    if(disposed)return;
    clearTimeout(timer);
    if(busy){pending=true;return}
    busy=true;
    void (async()=>{
      let delay=4000;
      try{
        const {data,error}=await db.rpc('live_math_room',{p_slot:slot});
        if(disposed)return;
        if(error)throw error;
        render(data);
        if(data&&!unsubscribe)unsubscribe=watchRoom(db,slot,refresh);
        if(data){
          const now=Date.parse(data.server_time);
          const boundary=Date.parse(data.state==='waiting'?data.opens_at:data.ends_at);
          delay=Math.max(300,Math.min(10000,boundary-now+80));
        } else {
          unsubscribe?.();unsubscribe=null;delay=30000;
        }
      }catch{
        if(!disposed){
          render(null);
          state.textContent=t('กำลังเชื่อมต่ออีกครั้ง…','Reconnecting…');
          note.textContent='';
        }
      }finally{
        busy=false;
        if(!disposed)timer=setTimeout(refresh,pending?100:delay);
        pending=false;
      }
    })();
  }
  function visibility(){if(!document.hidden)refresh()}
  function cleanup(){
    if(disposed)return;
    disposed=true;clearTimeout(timer);unsubscribe?.();stopPeople?.();clearMeeting();
    document.removeEventListener('fullscreenchange',fullscreenChanged);
    document.removeEventListener('visibilitychange',visibility);
    window.removeEventListener('online',refresh);
    dialog.close();dialog.remove();closeActive=null;
  }
  closeActive=cleanup;
  el('.lc-back').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    if(disposed)return;
    url.searchParams.delete('classroom');
    history.replaceState(history.state,'',url);
    cleanup();
  };
  document.body.append(dialog);dialog.showModal();
  window.addEventListener('online',refresh);
  document.addEventListener('visibilitychange',visibility);
  refresh();
}
