const labels = ['กำลังสอบ M1', 'ส่ง M1 แล้ว รอ M2', 'กำลังสอบ M2', 'ส่งครบแล้ว'];
const stage = s => s.submitted ? 3 : s.second ? 2 : s.first ? 1 : 0;
const zone = {timeZone:'Asia/Bangkok'};
const clock = new Intl.DateTimeFormat('th-TH',{...zone,timeStyle:'medium'});
const day = new Intl.DateTimeFormat('th-TH-u-ca-gregory',{...zone,day:'2-digit',month:'2-digit',year:'numeric'});
const title = name => name.replace(/^(?:7Days11Tests|Marathon) · /,'');

// A tie occupies all of its places (1, 2, 3, 3, 5). Time never breaks a tie.
export function rankCompleted(students) {
  const completed = students.filter(s => s.submitted && Number.isInteger(s.score));
  completed.sort((a,b) => b.score - a.score || String(a.name).localeCompare(String(b.name), 'th'));
  let rank = 0;
  return completed.map((s,i) => {
    if (!i || s.score !== completed[i-1].score) rank = i+1;
    return {...s, rank};
  });
}

export function createMonitor(rpc, report) {
  const get = key => document.getElementById('watch-'+key);
  const pair=get('pair'), rows=get('rows'), reload=get('reload'), error=get('error');
  const toggle=get('ranking');
  let running=false, generation=0, timer, busy=false, filter=-1, students=[], ranking=false;
  const tiles=labels.map((label,i)=>{
    const button=document.createElement('button');
    button.type='button';
    button.dataset.phase=i;
    button.append(label,document.createElement('strong'));
    button.onclick=()=>{filter=!ranking&&filter===i?-1:i; ranking=false; render()};
    get('counts').append(button);
    return button;
  });
  get('all').onclick=()=>{ filter=-1; render(); };
  toggle.onclick=()=>{
    if(!running || !pair.value)return;
    ranking=!ranking;
    render();
  };
  function render(){
    const counts=[0,0,0,0];
    students.forEach(s=>counts[stage(s)]++);
    const states=students.some(s=>s.closed)?[labels[0],'ส่งเฉพาะ M1',labels[2],labels[3]]:labels;
    tiles.forEach((tile,i)=>{
      tile.firstChild.textContent=states[i];
      tile.lastChild.textContent=counts[i]+' คน';
      tile.setAttribute('aria-pressed',String(!ranking&&i===filter));
    });
    const shown=ranking?rankCompleted(students):students.filter(s=>filter<0||stage(s)===filter);
    toggle.hidden=!running;
    toggle.disabled=!pair.value;
    get('toggle-label').textContent=ranking?'กลับไปดูสถานะ':'View Ranking';
    toggle.classList.toggle('secondary',ranking);
    get('ranking-note').hidden=!ranking;
    get('ranking-columns').hidden=!ranking;
    get('status-columns').hidden=ranking;
    get('scroll').classList.toggle('ranking',ranking);
    get('heading').textContent=(ranking?'อันดับผู้ส่งครบทั้ง 2 Module':filter<0?'ผู้เริ่มสอบทั้งหมด':states[filter])+' · '+shown.length+' คน';
    get('all').hidden=ranking||filter<0;
    get('scroll').hidden=!shown.length;
    get('empty').hidden=!!shown.length;
    get('empty').textContent=!pair.value?'ยังไม่มีคู่ข้อสอบที่เผยแพร่':ranking?'ยังไม่มีผู้ส่งครบทั้ง 2 Module ในรอบนี้':!students.length?'ยังไม่มีผู้เริ่มสอบชุดนี้':'ไม่มีนักเรียนในสถานะนี้';
    const id=pair.value, fragment=document.createDocumentFragment();
    for(const s of shown){
      const row=document.createElement('tr');
      const cell=(text,phase)=>{
        const td=row.insertCell();
        td.textContent=text;
        if(phase!=null)td.dataset.phase=phase;
        return td;
      };
      const stamp=value=>{
        const td=cell(value?clock.format(new Date(value)):'—');
        if(value){const date=document.createElement('small');date.textContent=day.format(new Date(value));td.append(date);}
      };
      if(ranking){
        const badge=document.createElement('strong');
        badge.textContent=s.rank;
        badge.dataset.rank=s.rank;
        cell('').append(badge);
        cell(s.name);
        cell(s.module1+'/22').dataset.label='Module 1';
        cell(s.module2+'/22').dataset.label='Module 2';
        cell(s.score+'/44',3).dataset.label='Total';
        cell((100*s.score/44).toFixed(1)+'%').dataset.label='Accuracy';
      } else {
        cell(s.name);
        cell(s.first?s.module1+'/22':'กำลังสอบ',s.first?undefined:0);
        stamp(s.first);
        cell(s.submitted?s.module2+'/22':s.closed?'ปิดสอบแล้ว':s.second?'กำลังสอบ':s.first?'รอเริ่ม':'—',s.submitted?undefined:s.second?2:s.first?1:undefined);
        stamp(s.submitted);
        cell(s.submitted?s.score+'/44':'—',s.submitted?3:undefined);
      }
      const last=cell(s.submitted?'':'—');
      if(s.submitted){
        const button=document.createElement('button');
        button.type='button';
        button.textContent='ดู Report';
        button.setAttribute('aria-label','ดู Report ของ '+s.name);
        button.onclick=async()=>{
          button.disabled=true;
          try { await report(id,s.student,()=>running && id===pair.value); }
          catch(e){ if(running)window.alert(e.message); }
          finally { button.disabled=false; }
        };
        last.append(button);
      }
      fragment.append(row);
    }
    rows.replaceChildren(fragment);
  }

  async function update(list=false){
    if(!running||document.hidden||busy)return;
    const token=generation;
    busy=true;
    reload.disabled=true;
    try {
      if(list||!pair.value){
        const tests=await rpc('list');
        if(token!==generation)return;
        const selected=pair.value;
        const current=tests.filter(t=>Date.parse(t.opens)<=(t.serverNow?Date.parse(t.serverNow):Date.now())).at(-1)||tests[0];
        pair.replaceChildren(...tests.map(t=>new Option(
          title(t.title)+' / '+title(t.secondTitle)+' · '+day.format(new Date(t.opens)),t.id)));
        if(!tests.length)pair.add(new Option('ยังไม่มีคู่ข้อสอบ',''));
        pair.disabled=!tests.length;
        pair.value=tests.some(t=>t.id===selected)?selected:current?.id||'';
        if(pair.value!==selected){students=[]; filter=-1; render();}
      }
      const result=pair.value?await rpc('roster',{id:pair.value}):[];
      if(token!==generation)return;
      if(JSON.stringify(result)!==JSON.stringify(students)||!students.length){
        students=result;
        render();
      }
      error.hidden=true;
      get('time').textContent='ล่าสุด '+clock.format(new Date());
    }catch(e){
      if(token!==generation)return;
      error.textContent='อัปเดตไม่สำเร็จ · ข้อมูลอาจไม่เป็นปัจจุบัน ระบบจะลองใหม่อัตโนมัติ';
      error.hidden=false;
    }finally{
      if(token===generation){busy=false;reload.disabled=false;}
    }
  }
  pair.onchange=()=>{
    generation++; busy=false; filter=-1; students=[];
    render();
    get('empty').textContent='กำลังโหลดรายชื่อ…';
    get('time').textContent='กำลังโหลด…';
    void update();
  };
  reload.onclick=()=>update(true);
  document.addEventListener('visibilitychange',()=>{if(running&&!document.hidden)void update(true)});
  return enabled=>{
    if(!enabled&&!running)return;
    clearInterval(timer);
    running=enabled;
    generation++;
    busy=false;filter=-1;students=[];ranking=false;
    pair.replaceChildren();
    pair.disabled=true;
    error.hidden=true;
    get('time').textContent='กำลังโหลด…';
    render();
    get('empty').textContent='';
    if(enabled){
      void update(true);
      timer=setInterval(()=>update(),15000);
    }
  };
}
