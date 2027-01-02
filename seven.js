import { displayTitle } from './seven-name.js?v=1';
import { renderDeck } from './seven-deck.js?v=2';
import { sevenMonth, adjacentMonth, scheduleMonths, scheduleVisibility, roundTests, reportUntil } from './seven-round.js?v=4';
import { createMonitor } from './seven-monitor.js?v=3';
import {domains, skills, domain} from './seven-skills.js?v=2';
export const sevenTags = new Map(domains.map((name,d)=>[name,skills.filter((_,i)=>domain(i)===d)]));
const date = new Intl.DateTimeFormat('th-TH-u-ca-gregory',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'});
const closeTime = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit'});
const closeAt = (test, verbal=false) => test.closes ? Date.parse(test.closes) : Date.parse(test.opens) + (verbal ? 5 : 3)*3600000;
export const sevenWindow = (test, verbal=false) => date.format(new Date(test.opens))+'–'+closeTime.format(closeAt(test, verbal))+' น.';

const shortMonth=new Intl.DateTimeFormat('th-TH-u-ca-gregory',{timeZone:'Asia/Bangkok',month:'short',year:'numeric'});
const monthTitle=month=>shortMonth.format(new Date(month+'-01T00:00:00+07:00'));
const nextMonthStart=month=>Date.parse(adjacentMonth(month,1)+'-01T00:00:00+07:00');

// Display guidance only. An admin can still schedule tests outside the window.
export function scheduleNotice(parent,schedules){
  const offset=(Date.parse(schedules[0]?.serverNow)||Date.now())-Date.now();
  const byMonth=new Map(), hints=new Map();
  for(const test of schedules){
    const key=sevenMonth(test.opens);
    if(!byMonth.has(key))byMonth.set(key,[]);
    byMonth.get(key).push(test);
  }
  const banner=node(parent,'div','','seven-visibility');
  banner.setAttribute('role','status');
  const description=node(banner,'div','');
  node(description,'strong','ตารางสอบที่นักเรียนเห็น · 3 เดือน');
  node(description,'small','เลื่อนทุกวันที่ 1 เวลา 00:00 น. ตามเวลาไทย · แสดง 7 ชุดแรกตามวันสอบ');
  const cards=node(banner,'div','','seven-visible-months');
  let timer,current;
  function updateHint(hint,id,opens){
    hint.textContent='';
    if(!opens){hints.delete(hint);return}
    hints.set(hint,{id,opens});
    const month=sevenMonth(opens);
    const {state,from}=scheduleVisibility(current,month);
    const others=(byMonth.get(month)||[]).filter(t=>t.id!==id);
    const ranked=roundTests([...others,{id,opens}],month);
    const index=ranked.findIndex(t=>t.id===id);
    hint.dataset.visibility=state;
    if(state==='past')hint.textContent='พ้นช่วงแสดงตารางสอบแล้ว';
    else if(index<0){
      hint.dataset.visibility='limit';
      hint.textContent='ไม่แสดงในตารางนักเรียน · เกิน 7 ชุดแรกของ '+monthTitle(month);
    }else{
      hint.textContent=state==='visible'?'แสดงในตาราง '+monthTitle(month)+' · ชุดที่ '+(index+1)
        :'ยังไม่แสดง · นักเรียนจะเห็นตั้งแต่ 1 '+monthTitle(from);
      const prior=roundTests(others,month);
      if(prior.length===7 && !roundTests(byMonth.get(month),month).some(t=>t.id===id)){
        hint.textContent+=' · รอบวันที่ '+date.format(new Date(prior.at(-1).opens))+' อยู่นอก 7 ชุดแรก';
      }
    }
  }
  // Refresh only the notice and hints. Do not reset an admin's unsaved form.
  function updateCalendar(){
    const now=Date.now()+offset;
    const key=sevenMonth(now);
    if(key!==current){
      current=key;
      cards.replaceChildren();
      for(const month of scheduleMonths(current)){
        const card=node(cards,'div','');
        card.dataset.month=month;
        const dates=roundTests(byMonth.get(month)||[],month);
        node(card,'strong',monthTitle(month));
        node(card,'small',dates.length?'ลงตารางแล้ว '+dates.length+'/7 ชุด':'รอประกาศ');
      }
      for(const [hint,{id,opens}] of hints)updateHint(hint,id,opens);
    }
    timer=setTimeout(updateCalendar,Math.min(nextMonthStart(current)-now+100,2147483647));
  }
  updateCalendar();
  return {updateHint,stop:()=>clearTimeout(timer)};
}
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
  let session,version=0,refresh,frame,active,sessionVersion=0;
  let view, published=[];
  async function rpc(op,args={}){
    const owner=session, requestSession=sessionVersion;
    const {data,error}=await db.rpc('seven_exam',{op,args});
    if(!owner||owner!==session||requestSession!==sessionVersion) throw Error('Session changed');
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
    const test=published.find(t=>t.id===id);
    if(test)data.examDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok'}).format(new Date(test.opens));
    reportDialog.setAttribute('aria-label',data.verbal?'Marathon Report':'7Days11Tests Pro Max Report');
    active={args,data};
    frame=document.createElement('iframe');
    frame.title='Full-test score report';
    frame.src='./seven-report.html?v=23';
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
  // Both entry points use the real, per-module password check. Opening a sheet
  // or the instructions must never start the exam timer.
  function enterModule(test,now,token,number){
    const end=closeAt(test);
    const en=document.documentElement.lang==='en';
    const valid=()=>version===token&&!target.hidden;
    let dialog, field;
    async function start(){
      if(!valid()||field&&!field.reportValidity())return;
      const remaining=end-now();
      if(remaining<=0)return show();
      if(field&&!confirm(startPrompt(test.part,remaining)))return;
      if(now()>=end)return show();
      const request={id:test.id,part:test.part,password:field?.value.trim()};
      if(field)field.value='';
      const data=await rpc('start',request);
      if(!valid())return;
      dialog?.close();
      await advance(test.id,data);
    }
    if(test.status==='resume')return start();
    if(now()>=end)return show();
    const afterFirst=number===undefined;
    dialog=node(target,'dialog','','seven-next');
    dialog.setAttribute('aria-labelledby','seven-next-title');
    if(afterFirst)node(dialog,'span','✓','seven-next-check').setAttribute('aria-hidden','true');
    const heading=node(dialog,'h2',afterFirst?(en?'Module 1 submitted':'ส่ง Module 1 สำเร็จ')
      :'Full Test '+String(number).padStart(2,'0')+' · Module '+test.part);
    heading.id='seven-next-title';
    heading.tabIndex=-1;
    heading.autofocus=true;
    const step=node(dialog,'div','','seven-next-step');
    const title=test.part===2?test.secondTitle:test.title;
    node(step,'strong','Module '+test.part+' · '+title.replace(/^7Days11Tests(?: Pro Max)? · /,''));
    const shortTime=end-now()<(test.part===1?70:35)*60000;
    if(shortTime){
      node(step,'p',en
        ? 'Less than the full time remains. Saved answers will be submitted at '+closeTime.format(end)+' Bangkok time.'
        : 'เวลาเหลือไม่พอสำหรับเวลาสอบเต็ม ระบบจะส่งคำตอบที่บันทึกไว้เมื่อถึง '+closeTime.format(end)+' น.','seven-warning');
    }
    field=password(step,test.part,closeTime.format(end));
    const actions=node(dialog,'div','','seven-next-actions');
    button(actions,en?'Back':'กลับ',()=>{if(!submit.disabled)dialog.close()});
    const submit=button(actions,(en?'Start':'เริ่มทำ')+' Module '+test.part,start,'primary');
    field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit.click()}};
    dialog.oncancel=e=>{if(submit.disabled)e.preventDefault()};
    dialog.onclose=()=>dialog.remove();
    dialog.showModal();
  }

  async function show(afterFirstId){
    clearTimeout(refresh);
    const token=++version;
    target.replaceChildren();
    if(!session?.studentSeven)return;
    const en=document.documentElement.lang==='en';
    const status=node(target,'p',en?'Loading tests…':'กำลังโหลดชุดข้อสอบ…','seven-info');
    status.setAttribute('role','status');
    try {
      const all=await rpc('list');
      if(version!==token)return;
      const received=performance.now();
      const reference=all[0]?.serverNow?Date.parse(all[0].serverNow):Date.now();
      const now=()=>reference+performance.now()-received;
      const current=all[0]?.serverNow?sevenMonth(reference):session.today?.slice(0,7)||sevenMonth(reference);
      const months=scheduleMonths(current);
      const tests=months.flatMap(month=>roundTests(all,month));
      const previous=all.filter(t=>t.status==='done' && sevenMonth(t.opens)<current &&
        reportUntil(closeAt(t),session.seven_end)>now()).sort((a,b)=>Date.parse(b.opens)-Date.parse(a.opens));
      published=[...tests,...previous];
      if(!months.includes(view.month))view.month=null;
      const started=tests.find(t=>t.id===afterFirstId);
      if(started){
        view.month=sevenMonth(started.opens);
        view.pages.set(view.month,started.id);
      }
      const valid=()=>token===version&&!target.hidden;
      renderDeck(target,view,{
        all:tests,en,current,months,previous,end:session.seven_end,closeAt,now,
        refresh:show,
        act:(test,number)=>{
          if(!valid())return;
          if(test.status==='done')return report(test.id,undefined,valid);
          return enterModule(test,now,token,number);
        }
      });
      if(started?.status==='next'&&valid())enterModule(started,now,token);

      // A test may open or close while any month (or the chooser) is visible.
      let boundary=nextMonthStart(current);
      // With no tests the RPC has no timestamp. Wait for the next permissions
      // refresh if its Bangkok date has not yet crossed midnight.
      if(!all.length && boundary<=now())boundary=now()+60000;
      for(const test of previous)boundary=Math.min(boundary,reportUntil(closeAt(test),session.seven_end));
      for(const test of tests){
        if(test.status==='locked')boundary=Math.min(boundary,Date.parse(test.opens));
        else if(['resume','next','open'].includes(test.status))boundary=Math.min(boundary,closeAt(test));
      }
      if(Number.isFinite(boundary)){
        const update=()=>{
          if(!valid())return;
          if(document.querySelector('dialog[open]:not(.seven-next)')||target.querySelector('[aria-busy=true]')){
            refresh=setTimeout(update,5000);
          }else void show();
        };
        refresh=setTimeout(update,Math.max(500,Math.min(boundary-now()+100,2147483647)));
      }
    }catch(e){
      if(version!==token)return;
      target.replaceChildren(status);
      status.textContent=e.message;
      button(target,en?'Retry':'ลองอีกครั้ง',show);
    }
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
  function controls(parent,exam,schedule,reload,available,current,visibility){
    const id=exam.id;
    if(schedule&&visibility)visibility(node(parent,'p','','seven-visibility-hint'),id,schedule.opens);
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
    if(visibility){
      const hint=node(panel,'p','','seven-visibility-hint');
      hint.setAttribute('role','status');
      field.addEventListener('input',()=>visibility(hint,id,field.value?field.value+'T17:00:00+07:00':null));
    }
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
    published=[];
    view={pages:new Map()};
    session=profile;
    sessionVersion++;
    version++;
    clearTimeout(refresh);
    if(reportDialog.open)reportDialog.close();
    clearReport();
    target.replaceChildren();
  }};
}
