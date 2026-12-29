import { displayTitle } from './seven-name.js?v=1';
import { createMonitor } from './seven-monitor.js?v=3';
import {domains, skills, domain} from './seven-skills.js?v=2';
export const sevenTags = new Map(domains.map((name,d)=>[name,skills.filter((_,i)=>domain(i)===d)]));
const date = new Intl.DateTimeFormat('th-TH-u-ca-gregory',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'});
const closeTime = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit'});
const closeAt = (test, verbal=false) => test.closes ? Date.parse(test.closes) : Date.parse(test.opens) + (verbal ? 5 : 3)*3600000;
export const sevenWindow = (test, verbal=false) => date.format(new Date(test.opens))+'–'+closeTime.format(closeAt(test, verbal))+' น.';
function startPrompt(part,remainingMs){
  const seconds=Math.floor(remainingMs/1000);
  if(document.documentElement.lang==='en'){
    const duration=seconds>=2100?'35 minutes':seconds>=60?Math.floor(seconds/60)+' min '+seconds%60+' sec':seconds>0?seconds+' sec':'less than 1 second';
    return 'Module '+part+' · You have '+duration+'. The timer starts once your password is accepted. Start now?';
  }
  const duration=seconds>=35*60?'มีเวลา 35 นาที':
    seconds>=60?'เหลือเวลา '+Math.floor(seconds/60)+' นาที '+seconds%60+' วินาที':
    seconds>0?'เหลือเวลา '+seconds+' วินาที':'เหลือเวลาไม่ถึง 1 วินาที';
  return 'Module '+part+' · เริ่มจับเวลาเมื่อรหัสถูกต้อง '+duration+' เริ่มเลยไหม?';
}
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
    if(data?.error==='wrong_code')throw Error('รหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบรหัสของ Module นี้');
    if(data?.error==='retry_later')throw Error('กรอกรหัสผิดหลายครั้ง กรุณาลองใหม่ในอีก 5 นาที');
    if(error?.code==='PGRST202')throw Error(session.role==='admin'
      ? 'รอติดตั้ง SQL สำหรับ 7Days11Tests Pro Max ใน Supabase ก่อนเปิดสอบ'
      : 'ระบบกำลังเตรียมชุดข้อสอบ กรุณากด Refresh อีกครั้งภายหลัง');
    if(error)throw Error(({
      not_open:'ยังไม่ถึงเวลาเปิดสอบ', already_started:'มีผู้เริ่มสอบแล้ว จึงเปลี่ยนวันไม่ได้',
      invalid_codes:'ใช้รหัสผ่านต่างกัน 2 รหัส อย่างน้อย 6 ตัวอักษร สูงสุด 72 ไบต์',
      already_paired:'ชุดนี้ผูกกับชุดอื่นแล้ว',check_22_skills:'ต้องมี 22 ข้อ พร้อม Domain และ Skill ที่ตรงกันทุกข้อ',
      locked:'Admin ยังไม่เปิดเฉลย',denied:'ไม่มีสิทธิ์เข้าถึงชุดนี้',not_submitted:'ยังไม่ได้ส่งครบทั้งสอง Module'
    })[error.message]||'โหลดหรือบันทึกข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง');
    return data;
  }
  const reportDialog=node(document.body,'dialog','','seven-report');
  reportDialog.setAttribute('aria-label','7Days11Tests Pro Max Report');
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
  async function report(id,student,stillOpen=()=>true){
    const args={id,student}, data=await rpc('report',args);
    if(!stillOpen())return;
    data.verbal=session.subject==='verbal';
    if (!data.verbal) data.title=displayTitle(data.title);
    reportDialog.setAttribute('aria-label',data.verbal?'Marathon Report':'7Days11Tests Pro Max Report');
    active={args,data};
    frame=document.createElement('iframe');
    frame.title='Full-test score report';
    frame.src='./seven-report.html?v=19';
    reportDialog.replaceChildren(frame);
    reportDialog.showModal();
  }
  async function advance(id,data,onStudentFinish){
    if(data.waiting)return show(id);
    if(data.done){
      const owner=session;
      await show();
      if(owner!==session)return;
      await report(id);
      if(owner===session && reportDialog.open)onStudentFinish?.('party',reportDialog);
      return;
    }
    openExam({id:id+'-m'+data.part,sevenId:id},data);
  }
  function offerModuleTwo(card,test,field,start,shortTime){
    // Use the same password field and start handler as the list, including its checks.
    const dialog=node(card,'dialog','','seven-next');
    dialog.setAttribute('aria-labelledby','seven-next-title');
    const mark=node(dialog,'span','✓','seven-next-check');
    mark.setAttribute('aria-hidden','true');
    const heading=node(dialog,'h2','ส่ง Module 1 สำเร็จ');
    heading.id='seven-next-title';
    heading.tabIndex=-1;
    heading.autofocus=true;
    node(dialog,'p',Number.isInteger(test.module1)
      ? 'กลับไปดูคะแนน Module 1 ที่หน้า 7Days11Tests Pro Max หรือเริ่ม Module 2 ได้เลย'
      : 'กลับไปที่หน้า 7Days11Tests Pro Max หรือเริ่ม Module 2 ได้เลย');
    const step=node(dialog,'div','','seven-next-step');
    node(step,'strong','Module 2 · '+test.secondTitle.replace(/^7Days11Tests(?: Pro Max)? · /,''));
    node(step,'p',shortTime
      ? 'เหลือเวลาน้อยกว่า 35 นาที ระบบจะส่งคำตอบอัตโนมัติเมื่อถึง '+closeTime.format(closeAt(test))+' น.'
      : 'รหัสถูกต้องจึงเริ่มจับเวลา สอบได้สูงสุด 35 นาที ปิดสอบ '+closeTime.format(closeAt(test))+' น.','muted');
    const label=field.parentElement;
    const intro=card.querySelector('.math-intro');
    step.append(intro,label);
    const actions=node(dialog,'div','','seven-next-actions');
    button(actions,'Back to 7Days11Tests Pro Max',()=>{if(!start.disabled)dialog.close()});
    actions.append(start);
    dialog.oncancel=e=>{if(start.disabled)e.preventDefault()};
    dialog.onclose=()=>{
      field.value='';
      if(!card.isConnected)return;
      card.append(intro,label,start);
      dialog.remove();
      if(dialog.returnValue!=='started'){
        card.tabIndex=-1;
        card.focus({preventScroll:true});
        card.scrollIntoView({block:'center'});
      }
    };
    dialog.showModal();
  }
  async function show(afterFirstId){
    clearTimeout(refresh);
    const token=++version;
    target.replaceChildren();
    if(!session?.studentSeven)return;
    const head=node(target,'div','','actions');
    node(head,'h2','7Days11Tests Pro Max');
    button(head,'Refresh',show);
    const status=node(target,'p','กำลังโหลด…','muted');
    try {
      const tests=await rpc('list');
      if(version!==token)return;
      status.textContent=tests.length?'เวลาไทย · สอบได้ครั้งเดียว · 2 Modules ชุดละ 22 ข้อ สูงสุด 35 นาทีต่อชุด · ปิดสอบทั้งสองชุดเวลา 20:00 น.':'ยังไม่มีชุดข้อสอบ';
      const received=performance.now();
      const reference=tests[0]?.serverNow?Date.parse(tests[0].serverNow):Date.now();
      const now=()=>reference+performance.now()-received;
      let nextRefresh=Infinity;
      for(const test of tests){
        const card=node(target,'article','','seven-card');
        const title=test.title.replace(/^7Days11Tests(?: Pro Max)? · /,'');
        node(card,'h3','Module 1 · '+title);
        node(card,'p','Module 2 · '+test.secondTitle.replace(/^7Days11Tests(?: Pro Max)? · /,''));
        node(card,'p','เวลาสอบ · '+sevenWindow(test));
        const done=test.status==='done', resume=test.status==='resume';
        const end=closeAt(test);
        const closed=!done&&(test.status==='closed'||now()>=end);
        const locked=!done&&!closed&&test.status==='locked';
        if(test.part===2&&Number.isInteger(test.module1)){
          const score=node(card,'div','','seven-first-score');
          node(score,'span','คะแนน Module 1');
          node(score,'strong',test.module1+' / 22');
        }
        if(done)node(card,'p','ระบบจะลบผลสอบหลังปิดรอบครบ 30 วัน กรุณาเปิด View Report แล้วเลือก Print / PDF → บันทึกเป็น PDF ก่อน '+date.format(end+30*86400000)+' น. (เวลาไทย)');
        if(closed){
          node(card,'p',test.part===2?'ปิดสอบแล้ว · บันทึก Module 1 แล้ว แต่ส่งไม่ครบทั้งสองชุด':'ปิดสอบแล้ว','muted');
          continue;
        }
        if(!done)nextRefresh=Math.min(nextRefresh,locked?Date.parse(test.opens):end);
        if(done)node(card,'p',test.released?'ส่งครบแล้ว · เปิดเฉลยแล้ว':'ส่งครบแล้ว · รอ Admin เปิดเฉลย','muted');
        else if(test.part===2)node(card,'p','✓ บันทึก Module 1 แล้ว · Report จะเปิดเมื่อส่ง Module 2');
        const shortTime=end-now()<(test.part===1?70:35)*60000;
        if(!done&&!locked&&!resume&&shortTime){
          node(card,'p','เวลาเหลือไม่พอสำหรับเวลาสอบเต็ม '+(test.part===1?'ทั้งสองชุด':'ชุดนี้')+' ระบบจะส่งคำตอบที่บันทึกไว้เมื่อถึง '+closeTime.format(closeAt(test))+' น.');
        }
        const field=(!done&&!locked&&!resume)?password(card,test.part,closeTime.format(end)):null;
        const btn=button(card,done?'View Report':locked?'Not yet available':(resume?'Resume':'Start')+' Module '+test.part,async()=>{
          if(done)return report(test.id);
          if(field&&!field.reportValidity())return;
          const remaining=end-now();
          if(remaining<=0)return show();
          if(field&&!confirm(startPrompt(test.part,remaining)))return;
          if(now()>=end)return show();
          const request={id:test.id,part:test.part,password:field?.value.trim()};
          if(field)field.value='';
          const data=await rpc('start',request);
          if(token===version&&!target.hidden){
            btn.closest('.seven-next')?.close('started');
            await advance(test.id,data);
          }
        },'primary');
        btn.disabled=locked;
        field?.addEventListener('keydown',e=>{if(e.key==='Enter')btn.click()});
        if(test.id===afterFirstId&&test.status==='next'&&field&&!target.hidden){
          offerModuleTwo(card,test,field,btn,shortTime);
        }
      }
      if(Number.isFinite(nextRefresh)){
        const refreshList=()=>{
          if(token!==version||target.hidden)return;
          if(document.querySelector('dialog[open]:not(.seven-next)')||target.querySelector('[aria-busy]')){
            refresh=setTimeout(refreshList,5000);
          }else void show();
        };
        refresh=setTimeout(refreshList,Math.max(500,Math.min(nextRefresh-now()+100,2147483647)));
      }
    }catch(e){if(version===token)status.textContent=e.message}
  }
  function password(parent,part,cutoff){
    const en=document.documentElement.lang==='en';
    const intro=node(parent,'section','','math-intro');
    node(intro,'h3','Module '+part+(en?' · Before you begin':' · คำแนะนำก่อนเริ่มสอบ'));
    const stats=node(intro,'div','');
    node(stats,'b',en?'22 questions':'22 ข้อ');
    node(stats,'b',en?'Up to 35 minutes':'สูงสุด 35 นาที');
    const closing=cutoff ?? (session.subject==='verbal'?'22:00':'20:00');
    const list=node(intro,'ul','');
    node(list,'li',en?'Prepare blank scratch paper and a pencil.':'เตรียมกระดาษเปล่าและดินสอสำหรับทดเลข');
    node(list,'li',en?'Use Reference for formulas and Desmos for calculations. Grid-in questions include answer examples.':'กด Reference เพื่อดูสูตร และ Desmos เพื่อคำนวณ ข้อ Grid-in มีตัวอย่างวิธีกรอกคำตอบให้ดู');
    node(list,'li',en?'The timer starts when your password is accepted and keeps running if you leave.':'เริ่มจับเวลาเมื่อรหัสถูกต้อง เวลาเดินต่อแม้ออกจากหน้าสอบ');
    node(list,'li',en?'Check your answers before submitting. Answers are submitted automatically when time runs out or at '+closing+' Bangkok time, whichever comes first.':'ตรวจคำตอบก่อนกดส่ง ระบบจะส่งอัตโนมัติเมื่อหมดเวลาหรือถึง '+closing+' น. ตามเวลาไทย แล้วแต่ว่าเวลาใดถึงก่อน');
    const label=node(parent,'label',en?'Module '+part+' password':'รหัสผ่าน Module '+part);
    const field=node(label,'input','');
    field.type='password';
    field.autocomplete='new-password';
    field.required=true;
    field.minLength=6;
    field.maxLength=72;
    return field;
  }
  function controls(parent,exam,schedule,reload,available,current){
    const id=exam.id;
    const panel=node(parent,'details','');
    node(panel,'summary',schedule?'แก้ไขการผูกชุดและตั้งรหัสใหม่ · '+sevenWindow(schedule):'ผูกชุด Module 2 และตั้งรหัสผ่าน');
    const choices=available.filter(e=>e.id!==id);
    if(current)choices.unshift(current);
    if(!choices.length){
      node(panel,'p','สร้างอีกชุดให้ครบ 22 ข้อก่อนผูกชุด');
      return;
    }
    node(panel,'p','ชุดด้านบนเป็น Module 1 · ตั้งรหัสต่างกันอย่างน้อย 6 ตัวอักษรต่อชุด เก็บรหัสไว้แจ้งนักเรียน แก้ไขได้ก่อนมีผู้เริ่มสอบเท่านั้น');
    const config=node(panel,'div','','seven-manage');
    const select=node(node(config,'label','Module 2'),'select','');
    select.required=true;
    node(select,'option','เลือกชุดที่สอง').value='';
    for(const choice of choices)node(select,'option',displayTitle(choice.title)).value=choice.id;
    if(current)select.value=current.id;
    const field=node(node(config,'label','วันสอบ · 17:00–'+(session.subject==='verbal'?'22:00':'20:00')+' น. เวลาไทย'),'input','');
    field.type='date';
    field.required=true;
    if(schedule)field.value=new Date(Date.parse(schedule.opens)+7*3600000).toISOString().slice(0,10);
    const one=password(config,1),two=password(config,2);
    button(config,schedule?'บันทึกและเปลี่ยนรหัสทั้งคู่':'ผูกชุดและเผยแพร่',async()=>{
      if(![select,field,one,two].every(f=>f.reportValidity()))return;
      if(one.value.trim()===two.value.trim())throw Error('กรุณาตั้งรหัสให้ต่างกัน');
      await rpc('schedule',{id,second:select.value,date:field.value,pass1:one.value.trim(),pass2:two.value.trim()});
      one.value=two.value='';
      await reload();
    },'primary');
    if(!schedule)return;
    const box=node(parent,'div','','seven-manage');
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
        node(row,'span',s.submitted?s.score+'/44 · '+date.format(new Date(s.submitted)):s.closed?'ปิดสอบแล้ว · ส่งเฉพาะ Module 1 · '+s.module1+'/22':s.second?'กำลังสอบ Module 2':s.first?'ส่ง Module 1 แล้ว · '+s.score+'/22':'กำลังสอบ Module 1');
        if(s.submitted)button(row,'View Report',()=>report(id,s.student));
      }
    });
  }
  const monitor=createMonitor(rpc,report);
  return {rpc,controls,advance,show,monitor:enabled=>monitor(enabled&&session?.role==='admin'),setUser(profile){
    monitor(false);
    session=profile;
    version++;
    clearTimeout(refresh);
    if(reportDialog.open)reportDialog.close();
    clearReport();
    target.replaceChildren();
  }};
}
