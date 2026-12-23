import { enhanceExamField, renderExamContent } from './exam-content.js?v=21';
import { verbalTags } from './verbal-skills.js';
const defaults=['Form, Structure, and Sense','Boundaries','Transitions','Rhetorical Synthesis','Words in Context','Central Ideas and Details','Cross-Text Connections','Command of Evidence','Command of Evidence','Text Structure and Purpose','Inferences','Central Ideas and Details'];
const originalUnits=['Grammar','Punctuation','Transition','Bullet Points','Words in Context','Central Ideas and Details','Paired Texts','Support & Weaken','Infographics','Text Structure and Purpose','Inference','Fiction & Poetry'];
const levels=['Easy','Medium','Hard'], letters='ABCD';
const time=ms=>[Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':');
// Update only UI text, keeping the active question, timer and rich content intact.
const translations=new WeakMap();
const english=()=>document.documentElement.lang==='en';
function label(th,en){
  const node=document.createTextNode(english()?en:th);
  translations.set(node,{th,en});
  return node;
}
function add(parent,tag,text='',cls=''){
  const el=document.createElement(tag);
  if(text instanceof Text)el.append(text);
  else el.textContent=text;
  if(cls) el.className=cls;
  parent.append(el);
  return el;
}
export function createPracticeBank(db,admin,historyOnly=false){
  const root=document.getElementById(historyOnly?'verbal-history':'verbal-practice');
  let disposed=false, busy=false, run=null, tick=0, timer, data, status, filter=1, query='';
  let units=originalUnits;
  const title=k=>'Unit '+(1+Math.floor(k/3))+' · '+(units[Math.floor(k/3)]||'Practice')+' · '+levels[k%3];
  const images=new Map();
  function rich(parent,text){
    renderExamContent(parent,text,db,images,'verbal-exam-images',alt=>
      label('โหลดรูปไม่สำเร็จ · '+alt,'Could not load image · '+alt));
    if (!/\[\[[uib]\]\]/.test(text)) return;
    // Apply only the three supported marks to text, leaving images and KaTeX intact.
    const walker=document.createTreeWalker(parent,NodeFilter.SHOW_TEXT);
    const nodes=[];
    while(walker.nextNode()){
      if(!walker.currentNode.parentElement.closest('.katex'))nodes.push(walker.currentNode);
    }
    const depth={u:0,i:0,b:0};
    for(const node of nodes){
      const fragment=document.createDocumentFragment();
      for(const part of node.data.split(/(\[\[\/?[uib]\]\])/)){
        if(!part)continue;
        if(/^\[\[\/?[uib]\]\]$/.test(part)){
          const tag=part.at(-3);
          depth[tag]=Math.max(0,depth[tag]+(part[2]==='/'?-1:1));
          continue;
        }
        let target=fragment;
        if(depth.u)target=add(target,'u');
        if(depth.i)target=add(target,'i');
        if(depth.b)target=add(target,'b');
        target.append(part);
      }
      node.replaceWith(fragment);
    }
  }
  const row=p=>add(p,'div','','vp-row');
  function button(parent,text,fn,cls='secondary'){
    const b=add(parent,'button',text,cls);
    b.type='button';
    b.onclick=()=>perform(fn);
    return b;
  }
  async function perform(fn){
    if(disposed||busy)return;
    busy=true;
    root.setAttribute('aria-busy','true');
    root.inert=true;
    try{await fn()}catch(error){
      if(!disposed){
        const msg=error.message||'';
        if(/practice_denied|practice_stale|no rows/.test(msg)){
          clear();add(root,'p',msg.includes('denied')?label('ไม่พบสิทธิ์ Checkpoint R&W ที่ใช้งานได้','You don’t have active access to Checkpoint R&W.'):label('ชุดหรือความคืบหน้าเปลี่ยนไป กรุณาเปิดใหม่','This set or your progress has changed. Please reopen it.'));
          button(root,label('โหลดใหม่','Reload'),historyOnly?loadHistory:()=>list());
        } else {
          root.querySelector('.vp-error')?.remove();
          const warn=add(root,'p',label('ทำรายการไม่สำเร็จ กรุณาตรวจข้อมูลและลองอีกครั้ง','Something went wrong. Please check your details and try again.'),'vp-error');
          warn.role='alert'; button(warn,label('ลองอีกครั้ง','Try again'),fn);warn.scrollIntoView({block:'nearest'});
        }
      }
    }finally{busy=false;if(!disposed){root.inert=false;root.removeAttribute('aria-busy')}}
  }
  async function rpc(op,payload={}){
    const {data,error}=await db.rpc('verbal_practice',{op,payload});
    if(disposed)throw Error('closed');
    if(error)throw error;
    if(op==='list'){
      units=originalUnits.slice();
      for(const [index,name] of Object.entries(data.topics||{}))units[Number(index)]=name;
    }
    root.querySelector('.vp-error')?.remove();
    return data;
  }
  function clear(){
    images.clear();clearInterval(timer);run=null;tick=0;root.replaceChildren();
  }
  function heading(text,back){
    clear();const bar=row(root);
    if(back)button(bar,label('← กลับ','← Back'),back);
    add(bar,'h2',text);
  }
  function note(p,show){
    if(show)add(p,'p',label('คะแนนอิงเฉลยร่าง · รอครูตรวจสอบ','This score uses a draft answer key and is awaiting teacher review.'),'vp-note');
  }
  async function list(selected){
    data=await rpc('list');catalog(selected);
  }
  function catalog(selected){
    heading(admin?'ชุดข้อสอบ Checkpoint':'Checkpoint Practice by Question Type');
    const sets=data.sets||[],history=data.history||[];
    const bar=row(root);
    if(Number.isInteger(selected))button(bar,label('ทุก Unit','All units'),()=>catalog());
    if(admin)button(bar,'＋ สร้างชุดข้อสอบ',()=>{
      const empty=sets.filter(v=>!v.n);
      heading('สร้างชุดข้อสอบ',()=>catalog());
      const form=add(root,'form','','vp-create');
      add(form,'h3','สร้างหัวข้อใหม่');
      const name=add(add(form,'label','ชื่อหัวข้อใหม่'),'input');
      name.placeholder='เช่น Main Idea';name.required=true;name.maxLength=100;
      add(form,'p','ระบบจะสร้างฉบับร่าง Easy, Medium และ Hard รวม 3 ชุด เปิดฝึกแยกกันได้เมื่อครบชุดละ 15 ข้อ','vp-muted');
      const start=add(add(form,'label','เริ่มเพิ่มโจทย์ที่ระดับ'),'select');
      levels.forEach(l=>add(start,'option',l));
      const warning=add(form,'p','','vp-error');warning.role='alert';
      add(form,'button','สร้างหัวข้อและเพิ่มโจทย์').type='submit';
      form.onsubmit=e=>{
        e.preventDefault();
        const label=name.value.trim().replace(/\s+/g,' ');
        if(!label){warning.textContent='กรุณาระบุชื่อหัวข้อ';return}
        const offset=start.selectedIndex;
        perform(async()=>{
          let created;
          try{created=await rpc('create_topic',{name:label})}
          catch(error){
            warning.textContent=/duplicate_topic/.test(error.message)?'มีหัวข้อนี้แล้ว กรุณาเลือกหัวข้อเดิมหรือใช้ชื่อใหม่':
              /invalid_topic/.test(error.message)?'กรุณาใช้ชื่อหัวข้อ 1–100 ตัวอักษร':'สร้างหัวข้อไม่สำเร็จ กรุณากลับไปตรวจรายการแล้วลองใหม่';
            return;
          }
          filter=0;query=created.name;
          const open=async()=>{
            data=await rpc('list');
            editor(await rpc('edit',{k:created.k+offset}),0);
            root.scrollIntoView({block:'start'});
          };
          heading('สร้างหัวข้อ '+created.name+' แล้ว',()=>list());
          button(root,'เปิดชุดข้อสอบ',open);
          try{await open()}catch(error){if(!disposed)add(root,'p','โหลดชุดไม่สำเร็จ กรุณากดเปิดชุดข้อสอบอีกครั้ง')}
        });
      };
      if(empty.length){
        add(root,'h3','เพิ่มโจทย์ในหัวข้อเดิม');
        const pick=add(add(root,'label','เลือกชุดที่ยังว่าง'),'select');
        empty.forEach(v=>add(pick,'option',title(v.k)).value=v.k);
        button(row(root),'เพิ่มโจทย์',async()=>editor(await rpc('edit',{k:Number(pick.value)}),0),'');
      }
    },'');
    if(!admin)button(bar,label('ประวัติการฝึก','Practice history'),()=>reports(history));
    add(root,'p',admin?(sets.length/3)+' Units · '+sets.reduce((n,v)=>n+v.n,0)+' / '+sets.length*15+' ข้อ · เปิดฝึก '+sets.filter(v=>v.published).length+' ชุด':label('ชุดละ 15 ข้อ · จับเวลารายข้อ · พักแล้วกลับมาทำต่อได้','15 questions per set · Time tracked per question · Pause and resume anytime'),'vp-muted');
    if(admin){
      const state=add(bar,'select');
      state.setAttribute('aria-label','สถานะชุดข้อสอบ');
      ['ทุกชุด','มีโจทย์แล้ว','ยังว่าง'].forEach(t=>add(state,'option',t));
      state.selectedIndex=filter;
      state.onchange=()=>{filter=state.selectedIndex;refresh()};
      const library=add(root,'div','','admin-library');
      const search=add(library,'div','','admin-search');
      const input=add(add(search,'label','ค้นหาชุดข้อสอบ'),'input');
      input.type='search';
      input.placeholder='ชื่อชุดข้อสอบ เช่น Grammar';
      input.value=query;
      const count=add(search,'span','','vp-muted');
      count.setAttribute('role','status');
      const list=add(library,'ul','','vp-list');
      function refresh(){
        query=input.value;
        const words=query.trim().toLowerCase().split(/\s+/);
        const matches=sets.filter(v=>(!filter||Boolean(v.n)===(filter===1))&&
          words.every(word=>title(v.k).toLowerCase().includes(word)));
        count.textContent=matches.length?'พบ '+matches.length+' ชุด':'ไม่พบชุดข้อสอบ';
        list.replaceChildren();
        for(const v of matches){
          const li=add(list,'li','','exam-set-row');
          const info=add(li,'div','','admin-set-info');
          add(info,'strong',title(v.k));
          add(info,'small',v.n+'/15 ข้อ · '+(v.published?'เปิดฝึก':v.n?'ฉบับร่าง':'ว่าง')+
            (v.n&&v.draft?' · คะแนนอิงเฉลยร่าง':''));
          button(li,v.n?'ตรวจ / แก้ไข':'เพิ่มโจทย์',async()=>{
            editor(await rpc('edit',{k:v.k}),0);
            root.scrollIntoView({block:'start'});
          });
        }
      }
      input.oninput=refresh;
      return refresh();
    }
    const grid=add(root,'div','','vp-grid');
    units.forEach((name,i)=>{
      if(Number.isInteger(selected)&&selected!==i)return;
      const items=sets.filter(v=>Math.floor(v.k/3)===i);
      if(i>=originalUnits.length&&!items.length)return;
      if(!Number.isInteger(selected)){
        const b=button(grid,'',()=>catalog(i),'secondary vp-unit');
        add(b,'small','UNIT '+String(i+1).padStart(2,'0'));add(b,'strong',name);
        const inProgress=items.some(v=>v.open);
        add(b,'span',items.length?label(
          'เปิดฝึก '+items.length+' ชุด'+(inProgress?' · ทำค้างไว้':''),
          items.length+(items.length===1?' set':' sets')+' available'+(inProgress?' · In progress':'')
        ):label('ยังไม่เปิดฝึก','Not yet available'));
        b.disabled=!items.length;
      }else{
        for(const v of items){
          const card=add(grid,'div','','vp-unit');
          add(card,'small','UNIT '+(i+1)+' · '+name);
          add(card,'strong',levels[v.k%3]);
          const prev=history.find(r=>r.k===v.k);
          add(card,'span',prev?label('ล่าสุด '+prev.score+'/15','Last score: '+prev.score+'/15'):label('15 ข้อ','15 questions'));
          note(card,v.n&&v.draft);
          button(card,v.open?label('ทำต่อ','Resume'):prev?label('ฝึกอีกครั้ง','Practice again'):label('เริ่มฝึก','Start practice'),async()=>{
            quiz(await rpc('start',{k:v.k}));
            root.scrollIntoView({block:'start'});
          },'');
        }
      }
    });
    if(!grid.children.length)add(root,'p',label('ยังไม่มีชุดในหมวดนี้','No sets available in this unit yet.'));
  }
  function editor(set,i){
    const q=set.q[i]||{p:'',o:['','','',''],a:0,h:''};
    let dirty=false;
    function uploading(){
      if(!root.querySelector('.rich-tools[aria-busy=true]'))return false;
      alert('กรุณารอให้อัปโหลดรูปเสร็จก่อน');
      return true;
    }
    function leave(fn){if(uploading())return;if(!dirty||confirm('ออกโดยไม่บันทึกการแก้ไขข้อนี้?'))return fn()}
    heading(title(set.id),()=>leave(()=>list()));
    add(root,'p',set.q.length+'/15 ข้อ · '+(set.published?'เปิดฝึกแล้ว':'ฉบับร่าง')+' · บันทึกข้อจะพักการเผยแพร่และเริ่มงานค้างของชุดนี้ใหม่');
    const nav=row(root);
    for(let j=0;j<15;j++)button(nav,j+1,()=>leave(()=>editor(set,j)),j===i?'':'secondary').disabled=j>set.q.length;
    const form=add(root,'form');form.oninput=()=>dirty=true;
    function field(label,value,kind='textarea',parent=form){
      const el=add(add(parent,'label',label),kind);
      el.required=true;el.value=value;return el;
    }
    const tags=add(form,'div','','vp-tags');
    function tag(label,values,selected){
      const sel=add(add(tags,'label',label),'select'); sel.setAttribute('aria-label',label);
      values.forEach(v=>add(sel,'option',v));
      sel.value=selected;
      sel.required=true;
      return sel;
    }
    const type=q.questionType||defaults[Math.floor(set.id/3)]||'';
    const domain=tag('Domain',[...verbalTags.keys()],q.domain||[...verbalTags.keys()].find(d=>verbalTags.get(d).includes(type)));
    const questionType=tag('Question Type',verbalTags.get(domain.value)||[],type);
    if(!type){domain.prepend(new Option('เลือก Domain','',false,true));questionType.add(new Option('เลือก Question Type',''))}
    domain.onchange=()=>{
      questionType.replaceChildren();
      if(!type)questionType.add(new Option('เลือก Question Type',''));
      (verbalTags.get(domain.value)||[]).forEach(v=>add(questionType,'option',v));
    };
    const level=tag('Level',levels,q.level||levels[set.id%3]);
    const prompt=field('ข้อ '+(i+1)+' · บทอ่านและโจทย์',q.p);
    prompt.rows=5;
    const opts=add(form,'div','','vp-options');
    const choices=q.o.map((o,j)=>field(letters[j],o,'textarea',add(opts,'div')));
    const correct=add(add(form,'label','เฉลย'),'select');
    for(const l of letters)add(correct,'option',l);
    correct.selectedIndex=q.a;
    const hint=field('เฉลย/Explanation',q.h);
    for(const el of [prompt,...choices,hint]){
      el.maxLength=8000;
      enhanceExamField(el,db,false,{ emphasis:true });
    }
    const pdf=field('ลิงก์ PDF เฉลยของชุด (ถ้ามี)',set.pdf,'input');pdf.type='url';pdf.required=false;pdf.pattern='https://.+';
    const draft=field('สถานะเฉลย','', 'select');
    add(draft,'option','เฉลยร่าง');add(draft,'option','ครูตรวจแล้ว');draft.selectedIndex=set.provisional?0:1;
    const actions=row(form);
    const save=async live=>{
      if(uploading()||!form.reportValidity())return;
      const item={domain:domain.value,questionType:questionType.value,level:level.value,p:prompt.value.trim(),o:choices.map(el=>el.value.trim()),a:correct.selectedIndex,h:hint.value.trim()};
      if(!item.p||!item.h||item.o.includes('')||new Set(item.o).size!==4)return alert('กรอกข้อมูลให้ครบและใช้ตัวเลือกที่ไม่ซ้ำกัน');
      const items=set.q.slice();items[i]=item;
      if(live&&!confirm('เปิดฝึก '+title(set.id)+' สำหรับนักเรียน Checkpoint R&W?'))return;
      if(set.published&&!live&&!confirm('พักการเผยแพร่และบันทึกเป็นร่าง? นักเรียนที่ทำค้างจะเริ่มชุดนี้ใหม่'))return;
      const saved=await rpc('save',{k:set.id,q:items,rev:set.rev,pdf:pdf.value.trim(),provisional:draft.selectedIndex===0,published:live});
      if(live)return list();
      editor(saved,Math.min(i+1,14));
    };
    form.onsubmit=e=>{e.preventDefault();perform(()=>save(false))};
    button(actions,'บันทึกร่างและไปต่อ',()=>save(false));
    button(actions,'บันทึกและเปิดฝึก',()=>save(true),'').disabled=set.q.length<14||i<14&&set.q.length<15;
    if(set.published)button(actions,'พักการเผยแพร่',async()=>{
      if(confirm('พักการเผยแพร่และเริ่มงานค้างของชุดนี้ใหม่?')){
        await rpc('save',{...set,k:set.id,published:false});await list();
      }
    });
    const preview=add(form,'details','','vp-preview');
    add(preview,'summary','Preview · ดูตัวอย่างโจทย์ ตัวเลือก และเฉลย');
    function refreshPreview(){
      if(!preview.open)return;
      const body=add(preview,'div');
      rich(add(body,'p'),prompt.value);
      choices.forEach((choice,j)=>rich(add(body,'div',letters[j]+'. '),choice.value));
      add(body,'strong','เฉลย/Explanation · '+letters[correct.selectedIndex]);
      rich(add(body,'p'),hint.value);
      preview.replaceChildren(preview.firstElementChild,body);
    }
    preview.ontoggle=refreshPreview;
    form.addEventListener('input',refreshPreview);
    preview.open=true;
  }
  function countTime(){
    if(!run)return;
    const now=performance.now();
    if(tick)run.times[run.pos]+=Math.round(now-tick);
    tick=!document.hidden&&!root.hidden?now:0;
    updateClock();
  }
  function updateClock(){
    if(status)status.textContent=(english()?'Time on this question: ':'เวลาข้อนี้ ')+time(run.times[run.pos]);
  }
  function quiz(r){
    clear();run=r;
    if(!r.answers.length){r.answers=Array(15).fill(null);r.times=Array(15).fill(0)}
    timer=setInterval(countTime,500);
    draw();
    async function persist(op='progress'){
      countTime();
      const {k,id,pos,seq,answers,times}=r;
      const saved=await rpc(op,{k,id,pos,seq,answers,times});
      if(saved.done){clear();button(root,label('เปิดผลคะแนน','View results'),()=>report(id));await report(id);return false}
      r.seq=saved.seq;return true;
    }
    async function move(j){
      countTime();r.pos=j;draw();root.scrollIntoView({block:'start'});await persist();
    }
    function draw(){
      root.replaceChildren();
      const bar=row(root);
      button(bar,label('← พักและบันทึก','← Pause and save'),async()=>{if(await persist())await list()});
      add(bar,'h3',title(r.k));status=add(bar,'strong');countTime();
      note(root,r.provisional);
      const nav=row(root);
      r.answers.forEach((a,j)=>button(nav,j+1,()=>move(j),r.pos===j?'':a===null?'secondary':'secondary vp-picked'));
      const i=r.pos,q=r.q[i],body=add(root,'div','','vp-options');
      const left=add(body,'div');
      let cut=q.p.indexOf(' Which choice ');
      if(cut>=0 && ['u','i','b'].some(tag=>{
        const before=q.p.slice(0,cut);
        return before.lastIndexOf('[['+tag+']]')>before.lastIndexOf('[[/'+tag+']]');
      }))cut=-1;
      add(left,'strong',label('ข้อ '+(i+1)+' / 15','Question '+(i+1)+' / 15'));
      rich(add(left,'div','','vp-text'),cut<0?q.p:q.p.slice(0,cut));
      const right=add(body,'div');
      if(cut>=0)rich(add(right,'h3'),q.p.slice(cut));
      q.o.forEach((o,j)=>{
        const b=button(right,letters[j]+'. ',async()=>{
          r.answers[i]=r.answers[i]===j?null:j;
          draw();await persist();
        },'secondary vp-choice');
        rich(add(b,'span'),o);
        b.setAttribute('aria-pressed',String(r.answers[i]===j));
      });
      const actions=row(root);
      button(actions,label('← ก่อนหน้า','← Previous'),()=>move(i-1)).disabled=!i;
      const answered=r.answers.filter(v=>v!==null).length;
      add(actions,'span',label('ตอบแล้ว '+answered+'/15',answered+'/15 answered'));
      if(i<14)button(actions,label('ถัดไป →','Next →'),()=>move(i+1),'');
      else button(actions,label('ส่งคำตอบ','Submit answers'),async()=>{
        countTime();tick=0;
        const blank=15-answered;
        const message=english()
          ? (blank?blank+(blank===1?' unanswered question. ':' unanswered questions. '):'')+'Submit your answers?'
          : 'เว้นว่าง '+blank+' ข้อ ยืนยันส่งคำตอบ?';
        if(confirm(message))await persist('submit');
      },'');
    }
  }
  let selectedSet='';
  const submittedAt=h=>new Date(h.finished).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'});
  async function loadHistory(){
    data=await rpc('list');
    historyView();
  }
  function historyView(){
    heading('ประวัติการฝึกของนักเรียน');
    const rows=data.history||[];
    const filters=row(root);
    const search=add(add(filters,'label','ค้นหานักเรียน'),'input');
    search.type='search';search.placeholder='ชื่อนักเรียน';search.value=query;
    const sets=add(add(filters,'label','ชุดข้อสอบ'),'select');
    add(sets,'option','ทุกชุดข้อสอบ').value='';
    for(const k of [...new Set(rows.map(h=>h.k))].sort((a,b)=>a-b)){
      add(sets,'option',title(k)).value=k;
    }
    sets.value=selectedSet;
    if(sets.selectedIndex<0)selectedSet=sets.value='';
    button(filters,'อัปเดตผลการฝึก',loadHistory);
    const status=add(root,'p','','vp-muted');
    status.role='status';
    const table=add(add(root,'div','','vp-scroll'),'table');
    const head=add(add(table,'thead'),'tr');
    for(const label of ['นักเรียน','ชุดข้อสอบ','เวลาส่ง (ไทย)','คะแนน','ผลรายข้อ'])add(head,'th',label);
    const body=add(table,'tbody');
    function draw(){
      query=search.value;selectedSet=sets.value;
      const matches=rows.filter(h=>(!selectedSet||String(h.k)===selectedSet)&&
        (h.name||'').toLowerCase().includes(query.trim().toLowerCase()));
      status.textContent=matches.length?'แสดง '+matches.length+' จาก '+rows.length+' ครั้ง · สูงสุด 100 ครั้งล่าสุด':
        rows.length?'ไม่พบประวัติที่ตรงกับตัวกรอง':'ยังไม่มีนักเรียนส่งแบบฝึกหัด';
      body.replaceChildren();table.hidden=!matches.length;
      for(const h of matches){
        const tr=add(body,'tr');
        add(tr,'td',h.name||'ไม่ระบุชื่อ');
        add(tr,'td',title(h.k));
        add(tr,'td',submittedAt(h));
        add(tr,'td',h.score+'/15'+(h.provisional?' · เฉลยร่าง':''));
        button(add(tr,'td'),'ดูผล',()=>report(h.id,h));
      }
    }
    search.oninput=sets.onchange=draw;
    draw();
  }
  function reports(rows){
    heading(label('ประวัติการฝึก','Practice history'),()=>list());
    add(root,'p',rows.length?label('แสดงสูงสุด 100 ครั้งล่าสุด','Showing up to 100 recent attempts'):label('ยังไม่มีผลการฝึก','No practice results yet.'));
    for(const h of rows){
      const line=row(root);
      add(line,'strong',[h.name,title(h.k)].filter(Boolean).join(' · '));
      add(line,'span',label(submittedAt(h),new Date(h.finished).toLocaleString('en-GB',{timeZone:'Asia/Bangkok'})));
      button(line,label(h.score+'/15'+(h.provisional?' · เฉลยร่าง':'')+' →',h.score+'/15'+(h.provisional?' · Draft key':'')+' →'),()=>report(h.id));
    }
  }
  async function report(id,attempt){
    const r=await rpc('report',{id});
    heading(title(r.k),historyOnly?historyView:()=>list());
    if(attempt)add(root,'strong',(attempt.name||'ไม่ระบุชื่อ')+' · '+submittedAt(attempt));
    note(root,r.provisional);
    const bar=row(root);
    add(bar,'h2',r.score+'/15');
    const elapsed=time(r.times.reduce((a,b)=>a+b,0));
    add(bar,'b',label('เวลารวม '+elapsed,'Total time: '+elapsed));
    button(bar,label('พิมพ์ / บันทึก PDF','Print / Save as PDF'),()=>window.print());
    if(r.pdf?.startsWith('https://')){
      const link=add(bar,'a',label('PDF เฉลยจากครู ↗','Teacher’s answer key (PDF) ↗'));link.href=r.pdf;link.target='_blank';link.rel='noopener noreferrer';
    }
    const table=add(add(root,'div','','vp-scroll'),'table'),head=add(table,'tr');
    for(const h of [label('ข้อ','Question'),label('เฉลย','Answer key'),label('คำตอบ','Your answer'),label('เวลา','Time')])add(head,'th',h);
    r.solution.forEach((q,i)=>{
      const tr=add(table,'tr'),a=r.answers[i],correct=a===q.a;
      add(tr,'td',i+1);add(tr,'td',letters[q.a]);
      add(tr,'td',a===null?label('เว้นว่าง','Unanswered'):label(letters[a]+(correct?' ✓ ถูก':' ✗ ผิด'),letters[a]+(correct?' ✓ Correct':' ✗ Incorrect')),correct?'vp-good':'vp-error');add(tr,'td',time(r.times[i]));
    });
    add(root,'h3',label('เฉลยรายข้อ','Explanations by question'));
    r.solution.forEach((q,i)=>{
      const block=add(root,'article','','vp-solution');
      rich(add(block,'div',(i+1)+'. '),q.p);
      rich(add(block,'strong',letters[q.a]+'. '),q.o[q.a]);rich(add(block,'div'),q.h);
    });
  }
  document.addEventListener('visibilitychange',countTime);
  return {
    localize(){
      if(disposed||admin)return;
      const lang=english()?'en':'th';
      const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
      while(walker.nextNode()){
        const pair=translations.get(walker.currentNode);
        if(pair)walker.currentNode.data=pair[lang];
      }
      if(run)updateClock();
    },
    show(on){
      if(disposed)return;
      root.hidden=!on;countTime();
      if(historyOnly){
        if(on&&!busy){
          clear();add(root,'p','กำลังโหลดประวัติการฝึก…');
          perform(loadHistory);
        }
        return;
      }
      if(on&&!root.children.length){add(root,'p',label('กำลังโหลด Practice…','Loading practice…'));perform(()=>list())}
      if(on&&!run&&data&&!root.querySelector('form,table')&&!busy)perform(()=>list());
    },
    destroy(){
      disposed=true;clear();document.removeEventListener('visibilitychange',countTime);
      root.hidden=true;root.inert=false;root.removeAttribute('aria-busy');
    }
  };
}
