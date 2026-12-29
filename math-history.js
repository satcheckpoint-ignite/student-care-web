const tr=(th,en)=>document.documentElement.lang==='en'?en:th;
const day=iso=>new Date(iso+'T00:00:00Z').toLocaleDateString(tr('th-TH-u-ca-gregory','en-GB'),
  {day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});

export function mathHistory(db,add,reload){
  let viewer, timer;
  function close(){
    clearTimeout(timer);
    viewer?.close();
    viewer?.remove();
    viewer=null;
  }
  async function open(round,button,message){
    close();
    const dialog=viewer=add(document.body,'dialog');
    dialog.className='math-viewer';
    dialog.setAttribute('aria-label','Checkpoint Math report');
    dialog.oncancel=event=>{event.preventDefault();close()};
    button.disabled=true;
    message.textContent=tr('กำลังเปิดรายงาน…','Opening report…');
    function expire(){
      if(viewer!==dialog) return;
      close();
      reload();
    }
    async function refresh(){
      const start=Date.now();
      const {data,error}=await db.rpc('my_math_reports',{p_round:round});
      if(dialog!==viewer) return;
      if(error) throw error;
      const sets=data.filter(r=>r.available&&r.questions?.length);
      const end=start+Math.min(...sets.map(s=>s.remaining_ms));
      if(!sets.length||end<=Date.now()){expire();return}
      function check(){
        if(viewer!==dialog) return;
        clearTimeout(timer);
        if(Date.now()>=end) expire();
        else timer=setTimeout(check,Math.min(86400000,end-Date.now()));
      }
      check();
      return sets;
    }
    try{
      const data=await refresh();
      if(!data) return;
      const frame=document.createElement('iframe');
      frame.title='Checkpoint Math report';
      frame.src='./math-report.html?v=1';
      await new Promise((resolve,reject)=>{
        frame.onload=resolve;
        frame.onerror=reject;
        dialog.append(frame);
      });
      if(viewer!==dialog) return;
      dialog.showModal();
      frame.contentWindow.initReport(data,close,refresh);
      message.textContent='';
    }catch{
      if(viewer===dialog){
        close();
        message.textContent=tr('เปิดรายงานไม่สำเร็จ กรุณาลองอีกครั้ง','Could not open the report. Please try again.');
      }
    }finally{button.disabled=false}
  }

  function render(list,reports,tasks,practice){
    const rounds=new Map();
    for(const row of reports){
      if(!rounds.has(row.parent_id)) rounds.set(row.parent_id,[]);
      rounds.get(row.parent_id).push(row);
    }
    const pending=new Map(tasks.map(t=>[t.slot_id,t]));
    for(const [id,sets] of rounds){
      const first=sets[0], available=sets.find(s=>s.available);
      const card=add(list,'article');
      card.className='math-record';
      const heading=add(card,'header');
      add(heading,'h3',first.title||'Checkpoint Math');
      add(heading,'time',day(first.day)).dateTime=first.day;
      const panel=add(card,'div');
      panel.className='math-summary'+(available?'':' past');
      const scores=add(panel,'div');
      add(scores,'strong',tr('คะแนนทำข้อสอบ Checkpoint','Checkpoint scores'));
      for(const row of sets){
        const line=add(scores,'div');
        if(sets.length>1||row.ordinal>1) add(line,'span',tr('ชุดที่ ','Set ')+row.ordinal+'  ');
        add(line,'b',String(row.score));
        add(line,'span',' / '+row.total);
        if(row.practice_score!=null) add(scores,'div',tr('แบบฝึกหัดเสริม ','Extra practice ')+row.practice_score+' / '+row.practice_total);
      }
      const action=add(panel,'div');
      action.className='math-action';
      if(available){
        const button=add(action,'button',tr('ดูรายงาน','View Report'));
        button.type='button';
        add(action,'small',tr('ดูและดาวน์โหลดได้ถึง ','View and download until ')+day(available.detail_until)+tr(' เวลา 23:59 น.',' at 23:59 (Bangkok)'));
        const message=add(action,'small');
        message.setAttribute('role','status');
        button.onclick=()=>open(id,button,message);
      }else{
        add(action,'small',tr('เหลือเฉพาะคะแนนถึง ','Scores only until ')+day(first.course_end));
      }
      for(const row of sets){
        if(pending.has(row.slot_id)){
          practice(card,pending.get(row.slot_id));
          pending.delete(row.slot_id);
        }
      }
    }
    for(const task of pending.values()) practice(list,task);
  }
  return {render,close};
}
