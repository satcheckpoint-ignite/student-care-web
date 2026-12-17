import {domains, skills, domain} from './seven-skills.js?v=1';
export const sevenTags = new Map(domains.map((name,d)=>[name,skills.filter((_,i)=>domain(i)===d)]));
const date = new Intl.DateTimeFormat('th-TH-u-ca-gregory',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'});
function node(parent, tag, text, cls=''){
  const el=document.createElement(tag);
  el.textContent=text;
  el.className=cls;
  parent.append(el);
  return el;
}
function button(parent,label,handler,cls='secondary'){
  const btn=node(parent,'button',label,cls);
  btn.type='button';
  btn.onclick=async()=>{
    btn.disabled=true;
    btn.setAttribute('aria-busy','true');
    try { await handler(); }
    catch(e){ window.alert(e.message); }
    finally { btn.removeAttribute('aria-busy'); btn.disabled=false; }
  };
  return btn;
}
export function createSeven(db, openExam){
  const target=document.getElementById('student-seven');
  let session,version=0,refresh,frame,active;
  async function rpc(op,args={}){
    const owner=session;
    const {data,error}=await db.rpc('seven_exam',{op,args});
    if(!owner||owner!==session) throw Error('Session changed');
    if(error?.code==='PGRST202')throw Error(session.role==='admin'
      ? 'รอติดตั้ง SQL สำหรับ 7Days11Tests ใน Supabase ก่อนเปิดสอบ'
      : 'ระบบกำลังเตรียมชุดข้อสอบ กรุณากด Refresh อีกครั้งภายหลัง');
    if(error)throw Error(({
      not_open:'ยังไม่ถึงเวลาเปิดสอบ', already_started:'มีผู้เริ่มสอบแล้ว จึงเปลี่ยนวันไม่ได้',
      check_44_skills:'ต้องมี 44 ข้อ พร้อม Domain และ Skill ที่ตรงกันทุกข้อ',
      locked:'Admin ยังไม่เปิดเฉลย',denied:'ไม่มีสิทธิ์เข้าถึงชุดนี้',not_submitted:'ยังไม่ได้ส่งครบทั้งสอง Module'
    })[error.message]||'โหลดหรือบันทึกข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง');
    return data;
  }
  const reportDialog=node(document.body,'dialog','','seven-report');
  reportDialog.setAttribute('aria-label','7Days11Tests Report');
  function clearReport(){
    frame=null;
    active=null;
    reportDialog.replaceChildren();
  }
  reportDialog.onclose=clearReport;
  window.addEventListener('message',async e=>{
    if(!frame||e.source!==frame.contentWindow||e.origin!==location.origin)return;
    if(e.data?.action==='ready') frame.contentWindow.postMessage(active.data,location.origin);
    if(e.data?.action==='close')reportDialog.close();
    if(e.data?.action==='answers'&&active.data.released){
      const current=active;
      try {
        const questions=await rpc('answers',current.args);
        if(current!==active)return;
        reportDialog.close();
        openExam(null,{questions,sevenReview:true,submitted_at:true,
          practice_title:current.data.title,score:current.data.items.filter(q=>q.ok).length});
      } catch(err){alert(err.message)}
    }
  });
  async function report(id,student){
    const args={id,student}, data=await rpc('report',args);
    active={args,data};
    frame=document.createElement('iframe');
    frame.title='Full-test score report';
    frame.src='./seven-report.html?v=1';
    reportDialog.replaceChildren(frame);
    reportDialog.showModal();
  }
  async function advance(id,data){
    if(data.done){
      await show();
      return report(id);
    }
    openExam({id:id+'-m'+data.part,sevenId:id},data);
  }
  async function show(){
    clearTimeout(refresh);
    const token=++version;
    target.replaceChildren();
    if(!session?.studentSeven)return;
    const head=node(target,'div','','actions');
    node(head,'h2','7Days11Tests');
    button(head,'Refresh',show);
    const status=node(target,'p','กำลังโหลด…','muted');
    try {
      const tests=await rpc('list');
      if(version!==token)return;
      status.textContent=tests.length?'เวลาไทย · 2 Modules ชุดละ 22 ข้อ 35 นาที · สอบได้ครั้งเดียว':'ยังไม่มีชุดข้อสอบ';
      for(const test of tests){
        const card=node(target,'article','','seven-card');
        const title=test.title.replace(/^7Days11Tests · /,'');
        node(card,'h3',title);
        node(card,'p','เปิด '+date.format(new Date(test.opens))+' น.');
        const done=test.status==='done';
        if(done)node(card,'p',test.released?'ส่งแล้ว · เปิดเฉลยแล้ว':'ส่งแล้ว · รอ Admin เปิดเฉลย','muted');
        const btn=button(card,({locked:'Not yet available',open:'Start Test',resume:'Resume Test',done:'View Report'})[test.status],async()=>{
          if(done)return report(test.id);
          if(test.status==='open'&&!confirm(title+'\nเริ่มจับเวลาทันที แม้ปิดหน้าสอบ เวลายังคงเดินต่อ เมื่อส่งหรือหมดเวลา Module 1 จะเริ่ม Module 2 ทันที ทำได้ครั้งเดียว เริ่มสอบเลยไหม?'))return;
          const data=await rpc('start',{id:test.id});
          if(token===version&&!target.hidden)await advance(test.id,data);
        },'primary');
        btn.disabled=test.status==='locked';
      }
      if(tests.some(t=>t.status==='locked')){
        const refreshList=()=>{
          if(token!==version||target.hidden)return;
          if(document.querySelector('dialog[open]')||target.querySelector('[aria-busy]')){
            refresh=setTimeout(refreshList,5000);
          }else void show();
        };
        refresh=setTimeout(refreshList,30000);
      }
    }catch(e){if(version===token)status.textContent=e.message}
  }
  function controls(parent,exam,schedule,reload){
    const id=exam.id;
    const box=node(parent,'div','','seven-manage');
    const label=node(box,'label','วันเปิดสอบ · 17:00 น. เวลาไทย');
    const field=node(label,'input','');
    field.type='date';
    field.required=true;
    if(schedule)field.value=new Date(Date.parse(schedule.opens)+7*3600000).toISOString().slice(0,10);
    button(box,schedule?'เปลี่ยนวันเปิดสอบ':'เผยแพร่ชุดนี้',async()=>{
      if(!field.reportValidity())return;
      await rpc('schedule',{id,date:field.value});
      await reload();
    });
    if(!schedule)return;
    button(box,schedule.released?'ปิดเฉลย':'เปิดเฉลย',async()=>{
      if(!confirm((schedule.released?'ปิด':'เปิด')+'เฉลยสำหรับผู้ส่งข้อสอบชุดนี้แล้วทุกคน?'))return;
      await rpc('release',{id,released:!schedule.released});
      await reload();
    });
    const roster=node(parent,'div','','seven-roster');
    button(box,'ผลสอบรายคน',async()=>{
      const students=await rpc('roster',{id});
      roster.replaceChildren();
      if(!students.length)node(roster,'p','ยังไม่มีผู้เริ่มสอบ');
      for(const s of students){
        const row=node(roster,'div','','actions');
        node(row,'strong',s.name);
        node(row,'span',s.submitted?s.score+'/44 · '+date.format(new Date(s.submitted)):'กำลังสอบ');
        if(s.submitted)button(row,'View Report',()=>report(id,s.student));
      }
    });
  }
  return {rpc,controls,advance,show,setUser(profile){
    session=profile;
    version++;
    clearTimeout(refresh);
    if(reportDialog.open)reportDialog.close();
    clearReport();
    target.replaceChildren();
  }};
}
