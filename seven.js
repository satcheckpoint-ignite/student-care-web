import { displayTitle } from './seven-name.js?v=1';
import { sevenMonth, roundTests, adjacentMonth, monthBounds, reportUntil } from './seven-round.js?v=2';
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
  let session,version=0,refresh,frame,active,sessionVersion=0;
  let selectedMonth, resultsOnly=false, published=[];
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
    frame.src='./seven-report.html?v=21';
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
    const en=document.documentElement.lang==='en';
    const entry=field.closest('.seven-entry');
    const dialog=node(card,'dialog','','seven-next');
    dialog.setAttribute('aria-labelledby','seven-next-title');
    const mark=node(dialog,'span','✓','seven-next-check');
    mark.setAttribute('aria-hidden','true');
    const heading=node(dialog,'h2',en?'Module 1 submitted':'ส่ง Module 1 สำเร็จ');
    heading.id='seven-next-title';
    heading.tabIndex=-1;
    heading.autofocus=true;
    node(dialog,'p',en?'Return to the schedule or start Module 2.'
      : 'กลับไปดูตารางสอบหรือเริ่ม Module 2 ได้เลย');
    const step=node(dialog,'div','','seven-next-step');
    node(step,'strong','Module 2 · '+test.secondTitle.replace(/^7Days11Tests(?: Pro Max)? · /,''));
    node(step,'p',en
      ? (shortTime?'Less than 35 minutes remain. Answers will be submitted at ':'You have up to 35 minutes. The test closes at ')+closeTime.format(closeAt(test))+' Bangkok time.'
      : shortTime
      ? 'เหลือเวลาน้อยกว่า 35 นาที ระบบจะส่งคำตอบอัตโนมัติเมื่อถึง '+closeTime.format(closeAt(test))+' น.'
      : 'รหัสถูกต้องจึงเริ่มจับเวลา สอบได้สูงสุด 35 นาที ปิดสอบ '+closeTime.format(closeAt(test))+' น.','muted');
    const label=field.parentElement;
    const intro=entry.querySelector('.math-intro');
    step.append(intro,label);
    const actions=node(dialog,'div','','seven-next-actions');
    button(actions,en?'Back to schedule':'กลับไปตารางสอบ',()=>{if(!start.disabled)dialog.close()});
    actions.append(start);
    dialog.oncancel=e=>{if(start.disabled)e.preventDefault()};
    dialog.onclose=()=>{
      field.value='';
      if(!card.isConnected)return;
      entry.append(intro,label,start);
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
    const en=document.documentElement.lang==='en';
    const lang=en?'en-GB':'th-TH-u-ca-gregory';
    const calendar=new Intl.DateTimeFormat(lang,{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric'});
    const status=node(target,'p',en?'Loading tests…':'กำลังโหลดชุดข้อสอบ…','seven-info');
    status.setAttribute('role','status');
    try {
      const all=await rpc('list');
      if(version!==token)return;
      published=all;
      const received=performance.now();
      const reference=all[0]?.serverNow?Date.parse(all[0].serverNow):Date.now();
      const now=()=>reference+performance.now()-received;
      const current=all[0]?.serverNow?sevenMonth(reference):session.today?.slice(0,7)||sevenMonth(reference);
      const [first,last]=monthBounds(all,current,session.seven_end);
      const started=all.find(t=>t.id===afterFirstId);
      if(started){
        selectedMonth=sevenMonth(started.opens);
        resultsOnly=false;
      }
      if(!selectedMonth||selectedMonth<first||selectedMonth>last)selectedMonth=current;
      const tests=roundTests(all,selectedMonth);
      const reports=tests.filter(t=>t.status==='done');
      const label=new Intl.DateTimeFormat(lang,{month:'long',year:'numeric',timeZone:'Asia/Bangkok'})
        .format(new Date(selectedMonth+'-01T00:00:00+07:00'));
      const head=node(target,'div','','seven-list-head');
      const nav=node(head,'div','','seven-month');
      function arrow(step,text,hint,disabled){
        const b=button(nav,text,()=>{
          selectedMonth=adjacentMonth(selectedMonth,step);
          return show();
        });
        b.setAttribute('aria-label',hint);
        b.disabled=disabled;
      }
      arrow(-1,'‹',en?'Previous month':'เดือนก่อน',selectedMonth===first);
      node(nav,'h2',label).setAttribute('aria-live','polite');
      arrow(1,'›',en?'Next month':'เดือนถัดไป',selectedMonth===last);
      if(session.seven_end)node(head,'span',(en?'Access through ':'ใช้ได้ถึง ')+calendar.format(new Date(session.seven_end+'T00:00:00+07:00')),'seven-valid');
      button(head,en?'Refresh':'อัปเดต',show,'secondary seven-refresh');
      const tabs=node(target,'div','','seven-views');
      for(const [isResults,name] of [[false,en?'Test schedule':'ตารางสอบ'],[true,en?'My results':'ผลสอบของฉัน']]){
        const b=button(tabs,name,()=>{
          if(isResults===resultsOnly)return;
          resultsOnly=isResults;
          return show();
        },'seven-view');
        b.setAttribute('aria-pressed',String(isResults===resultsOnly));
        if(isResults)node(b,'span',reports.length);
      }
      target.append(status);
      status.textContent=resultsOnly
        ? reports.length?'':(en?'No completed tests this month.':'ยังไม่มีผลสอบในเดือนนี้')
        : tests.length
          ? tests.length+(tests.length===1?' Full Test':' Full Tests')+' · '+(en?'One attempt per test · Each module has its own password.':'สอบได้ชุดละ 1 ครั้ง · ใช้รหัสผ่านแยกแต่ละ Module')
          : (en?'No tests published this month.':'ยังไม่มีตารางสอบในเดือนนี้');
      let nextRefresh=Infinity;
      // Put actionable tests first. Keep the server's schedule order within each group.
      const available=test=>['open','resume','next'].includes(test.status);
      const ordered=resultsOnly?reports:[...tests].sort((a,b)=>Number(available(b))-Number(available(a)));
      for(const test of ordered){
        const done=test.status==='done', resume=test.status==='resume';
        const end=closeAt(test);
        const closed=!done&&(test.status==='closed'||now()>=end);
        const locked=!done&&!closed&&test.status==='locked';
        const card=node(target,'article','','seven-card');
        card.dataset.state=closed?'closed':test.status;
        const top=node(card,'div','','seven-summary');
        const dateRow=node(top,'h3','','seven-date');
        const when=node(dateRow,'time',calendar.format(new Date(test.opens)));
        when.dateTime=test.opens;
        node(dateRow,'span',closeTime.format(new Date(test.opens))+'–'+closeTime.format(end)+(en?'':' น.'));
        const label=done?(en?'Submitted':'ส่งครบแล้ว')
          :closed?(en?'Closed':'ปิดสอบแล้ว')
          :locked?(en?'Upcoming':'ยังไม่เปิดสอบ')
          :resume?(en?'In progress':'กำลังทำข้อสอบ')
          :(en?'Open now':'เปิดสอบแล้ว');
        node(top,'span',label,'seven-state');
        const modules=node(top,'div','','seven-modules');
        for(const [i,title] of [test.title,test.secondTitle].entries()){
          const entry=node(modules,'div','');
          node(entry,'span','Module '+(i+1));
          node(entry,'strong',title.replace(/^7Days11Tests(?: Pro Max)? · /,''));
        }
        if(test.part===2&&Number.isInteger(test.module1)){
          const score=node(card,'div','','seven-first-score');
          node(score,'span',en?'Module 1 score':'คะแนน Module 1');
          node(score,'strong',test.module1+' / 22');
        }
        if(closed){
          if(test.part===2)node(card,'p',en?'Module 1 was saved. Module 2 was not submitted.':'บันทึก Module 1 แล้ว แต่ยังไม่ได้ส่ง Module 2','seven-note');
          continue;
        }
        if(!done)nextRefresh=Math.min(nextRefresh,locked?Date.parse(test.opens):end);
        if(locked)continue;
        if(done){
          const expiry=reportUntil(end,session.seven_end);
          const expires=calendar.format(expiry)+' '+closeTime.format(expiry);
          const notice=node(card,'div','','seven-note');
          node(notice,'strong',test.released?(en?'Answer key available':'เปิดเฉลยแล้ว'):(en?'Answer key pending':'รอ Admin เปิดเฉลย'));
          node(notice,'p',en
            ? 'Save via View Report → Download PDF before '+expires+' Bangkok time.'
            : 'บันทึกผลสอบผ่าน View Report → Download PDF ก่อน '+expires+' น. ตามเวลาไทย');
        }else if(test.part===2){
          node(card,'p',en?'Module 1 saved. Your report will be available after Module 2.':'บันทึก Module 1 แล้ว ดูรายงานได้เมื่อส่ง Module 2','seven-note');
        }
        const shortTime=end-now()<(test.part===1?70:35)*60000;
        if(!done&&!resume&&shortTime){
          node(card,'p',en
            ? 'There is less than the full time left. Saved answers will be submitted automatically at '+closeTime.format(end)+' Bangkok time.'
            : 'เวลาเหลือไม่พอสำหรับเวลาสอบเต็ม '+(test.part===1?'ทั้งสองชุด':'ชุดนี้')+' ระบบจะส่งคำตอบที่บันทึกไว้เมื่อถึง '+closeTime.format(end)+' น.','seven-warning');
        }
        const entry=node(card,'div','','seven-entry');
        const field=(!done&&!resume)?password(entry,test.part,closeTime.format(end)):null;
        const btn=button(entry,done?'View Report':(resume?(en?'Resume':'ทำต่อ'):(en?'Start':'เริ่มทำ'))+' Module '+test.part,async()=>{
          if(done)return report(test.id,undefined,()=>token===version&&!target.hidden);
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
    }catch(e){
      if(version!==token)return;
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
    published=[];
    selectedMonth=undefined;
    resultsOnly=false;
    session=profile;
    sessionVersion++;
    version++;
    clearTimeout(refresh);
    if(reportDialog.open)reportDialog.close();
    clearReport();
    target.replaceChildren();
  }};
}
