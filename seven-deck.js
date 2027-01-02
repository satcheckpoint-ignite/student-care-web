import { openingPage, roundTests, reportUntil } from './seven-round.js?v=4';

const icons = {
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M7 14h2m3 0h1m3 0h1M7 17h1m4 0h1"/>',
  watch: '<circle cx="12" cy="14" r="8.3"/><path d="M10 2h4m-2 0v3.5m0 8.5 3.6-3.8m3.3-2.8 1.5-1.6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6.3V12l3.7 2.3"/>',
  arrow: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 4v3"/>',
  graph: '<path d="M3 3v18h18M8 16v-5m5 5V5m5 11V8"/>',
  paper: '<path d="M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h4"/>',
  chev: '<path d="m10 6 6 6-6 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.2"/>'
};
function calendarArt(a){
 const dots=Array.from({length:10},(_,j)=>`<rect x="${44+11*(j%5)}" y="${64+9*Math.floor(j/5)}" width="6.5" height="5.3" rx="1.1" fill="${[a.accent,a.accent+5].includes(j)?a.tone:'#e2cfb5'}"/>`).join('');
 return `<svg class="calart" aria-hidden="true" viewBox="0 0 148 110" fill="none">
 <defs><linearGradient id="seven-art-${a.id}" x2="0.9" y2="1"><stop stop-color="${a.swatch}"/><stop offset="1" stop-color="${a.tone}"/></linearGradient></defs>
 <ellipse cx="73" cy="93" rx="48" ry="5" fill="#b27e34" opacity=".13"/>
 <circle cx="73" cy="55" r="47" fill="${a.pale}"/>
 <ellipse cx="74" cy="56" rx="68" ry="25" transform="rotate(-25 74 56)" stroke="#daa055" stroke-dasharray="4 5" opacity=".68"/>
 <g transform="rotate(-7 73 57)">
 <path d="M34 29L100 24Q107 25 108 32L119 89H36Z" fill="${a.tone}" stroke="${a.tone}" stroke-width="2" stroke-linejoin="round"/>
 <path d="M111 51L118 88H100Z" fill="#392627" opacity=".21"/>
 <rect x="33" y="26" width="74" height="66" rx="7" fill="#cf9143"/>
 <rect x="32" y="22" width="75" height="66" rx="7" fill="#fffdf6" stroke="#dcaf6f" stroke-width="1.4"/>
 <path d="M32 38V28Q32 21 39 21H100Q107 21 107 28V38Z" fill="url(#seven-art-${a.id})"/>
 <path d="M32 38H107" stroke="#f5bd44" stroke-width="2"/>
 <g stroke-linecap="round"><path d="M46 20v10M93 20v10" stroke="#3e231a" stroke-width="7"/><path d="M46 16v12M93 16v12" stroke="#ffca5c" stroke-width="5"/></g>
 <text x="70" y="57" font-family="Student,sans-serif" font-weight="810" fill="${a.tone}" font-size="15" letter-spacing="2" text-anchor="middle">${a.abbr}</text>${dots}
 </g>
 <path d="M120 21q0 10 9 10-9 0-9 10 0-10-9-10 9 0 9-10M21 49q0 8 7 8-7 0-7 8 0-8-7-8 7 0 7-8" fill="#e59819"/>
 <circle cx="21" cy="81" r="2.7" fill="${a.swatch}"/><circle cx="126" cy="58" r="2.5" fill="#eaa532"/></svg>`;
}

const icon=name=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
const pad=n=>String(n).padStart(2,'0');
const tones=[
  {tone:'#337361',pale:'#e7f4ec',swatch:'#529681'},
  {tone:'#831a23',pale:'#ffefd2',swatch:'#b14336'},
  {tone:'#485e89',pale:'#edf0f8',swatch:'#798fba'}
];
const isLive=t=>['resume','next','open'].includes(t?.status);
const isDone=t=>t?.status==='done';
const choose=(root,query)=>root.querySelector(query);
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit'});
const abbreviation=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',month:'short'});

// Only formatted dates, ordinal numbers and local labels go into the templates.
// Module names from the schedule are rendered as plain text in the entry dialog.
export function renderDeck(target,view,{all,en,current,months,previous,end,closeAt,now,refresh,act}){
  const txt=(th,english)=>en?english:th;
  const format=opts=>new Intl.DateTimeFormat(txt('th-TH-u-ca-gregory','en-GB'),{timeZone:'Asia/Bangkok',...opts});
  const monthName=format({month:'long',year:'numeric'});
  const dayName=format({weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const shortDay=format({day:'numeric',month:'short'});
  const fullDate=format({day:'numeric',month:'short',year:'numeric'});
  const localDate=d=>new Date(d+'T00:00:00+07:00');
  const monthDate=key=>localDate(key+'-01');
  const title=key=>monthName.format(monthDate(key));
  const root=document.createElement('div');
  root.className='sevenDesk reveal';
  target.replaceChildren(root);
  const find=s=>choose(root,s);
  const busy=()=>root.querySelector('[aria-busy=true]');

  function bindAction(button,test,number){
    button.onclick=async()=>{
      if(busy()||button.closest('[inert]'))return;
      button.disabled=true;
      button.setAttribute('aria-busy','true');
      try{await act(test,number)}
      catch(error){if(button.isConnected)alert(error.message)}
      finally{button.removeAttribute('aria-busy');button.disabled=false}
    };
  }

  // A report remains downloadable after its schedule has rolled off.
  function olderReports(){
    if(!previous.length)return;
    const details=document.createElement('details');
    details.className='previousReports';
    const label=document.createElement('summary');
    label.textContent=txt('ผลสอบย้อนหลัง','Previous results')+' ('+previous.length+')';
    details.append(label);
    for(const test of previous){
      const row=document.createElement('button');
      row.type='button';
      const date=document.createElement('strong');
      date.textContent=fullDate.format(new Date(test.opens));
      const limit=reportUntil(closeAt(test),end);
      const info=document.createElement('span');
      info.textContent=txt('บันทึก PDF ก่อน ','Save PDF before ')+shortDay.format(limit)+' '+clock.format(limit);
      row.append(date,info,txt('ดูผลสอบ','View Report'));
      bindAction(row,test);
      details.append(row);
    }
    root.append(details);
  }

  function card(key){
    const dates=roundTests(all,key);
    const open=dates.some(isLive);
    const waiting=dates.some(t=>t.status==='locked');
    const count=dates.filter(isDone).length;
    const tone=tones[key===current?1:key<current?0:2];
    const date=monthDate(key);
    const tag=open?txt('เปิดสอบแล้ว','Open now')
      :count?txt('ผลสอบ '+count+' ชุด',count+(count===1?' result':' results'))
      :waiting?txt('เร็ว ๆ นี้','Upcoming')
      :dates.length?txt('ปิดสอบแล้ว','Closed'):txt('รอประกาศ','To be announced');
    const sub=dates.length?shortDay.formatRange(new Date(dates[0].opens),new Date(dates.at(-1).opens)):'';
    const art=calendarArt({...tone,id:date.getTime(),accent:tones.indexOf(tone)+1,abbr:abbreviation.format(date).toUpperCase().slice(0,3)});
    return `<button type="button" class="monthCard ${key===current?'current':''}" data-month="${key}" style="--tone:${tone.tone};--pale:${tone.pale}">
      ${art}
      <span class="summary"><span class="details"><strong>${title(key)}</strong>
        ${key===current?'<span class="badge todayTag">'+txt('เดือนนี้','This month')+'</span>':''}</span>
        <span class="sub">7 Full Tests ${sub?'<em></em>'+sub:''}</span></span>
      <span class="badge ${open?'open':''}">${open?'':icon(count?'graph':'clock')}${tag}</span>
      <span class="go">${icon('arrow')}</span></button>`;
  }

  function home(focusMonth){
    view.month=null;
    const access=end?icon('calendar')+txt('ใช้ได้ถึง ','Access through ')+fullDate.format(localDate(end)):'';
    root.innerHTML=`<div class="deckHeading">
      <h2>${txt('เลือกเดือนสอบ','Choose a month')}</h2>
      <span class="info">${access}</span>
      <button class="reload" type="button" aria-label="${txt('อัปเดตตารางสอบ','Refresh schedule')}" title="${txt('อัปเดต','Refresh')}">
        <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10a8 8 0 1 0-1.1 6M20 4v6h-6"/></svg>
      </button></div>
      <div class="months">${months.map(card).join('')}</div>`;
    olderReports();
    find('.reload').onclick=()=>refresh();
    for(const btn of root.querySelectorAll('[data-month]')){
      btn.onclick=()=>{if(!busy())enter(btn.dataset.month,true)};
      if(btn.dataset.month===focusMonth)btn.focus({preventScroll:true});
    }
  }

  function sheet(test,number){
    const done=isDone(test),live=isLive(test),resume=test?.status==='resume';
    const closed=test?.status==='closed';
    const state=test?.status||'pending';
    const status=done?txt('ส่งครบแล้ว','Submitted'):closed?txt('ปิดสอบแล้ว','Closed')
      :resume?txt('กำลังทำข้อสอบ','In progress'):live?txt('เปิดสอบแล้ว','Open now')
      :test?txt('ยังไม่เปิดสอบ','Upcoming'):txt('รอประกาศ','Pending');
    const part='Module '+test?.part;
    const start=test&&new Date(test.opens);
    const finish=test&&closeAt(test);
    const dateLine=test?dayName.format(start):txt('รอประกาศกำหนดสอบ','Schedule to be announced');
    const timeLine=test?clock.format(start)+'–'+clock.format(finish)+txt(' น.',''):'';
    const button=done?txt('ดูผลสอบ','View Report'):live?(resume?txt('ทำต่อ ','Resume '):txt('เริ่ม ','Start '))+part
      :closed?status:txt('รอเปิดสอบ','Not open');
    let heading=live?part:'2 Modules';
    let detail=txt('22 ข้อ · สูงสุด 35 นาทีต่อ Module','22 questions · Up to 35 minutes each');
    let symbol=live?'watch':'clock';
    if(done){
      symbol='graph';
      heading=txt('ผลสอบของฉัน','My results');
      const until=reportUntil(finish,end);
      detail=txt('บันทึก PDF ก่อน ','Save PDF before ')+shortDay.format(until)+' '+clock.format(until)+txt(' น.','');
      if(until<=now())detail=txt('พ้นกำหนดเก็บผลสอบแล้ว','Report retention period ended');
      if(test.released)heading+=txt(' · เปิดเฉลยแล้ว',' · Answers available');
    }else if(closed){
      symbol='paper';
      heading=txt('ไม่มีผลสอบ','No report');
      detail=test.part===2?txt('บันทึก Module 1 แล้ว แต่ยังไม่ได้ส่ง Module 2','Module 1 saved. Module 2 not submitted.')
        :txt('ไม่ได้ส่งข้อสอบชุดนี้','This test was not submitted.');
    }
    if(test?.part===2&&Number.isInteger(test.module1)&&!done){
      detail=txt('คะแนน Module 1','Module 1 score')+' · '+test.module1+'/22'+(closed?' · '+txt('ไม่ได้ส่ง Module 2','Module 2 not submitted'):'');
    }
    const page=document.createElement('article');
    page.className='paper';
    page.dataset.state=state;
    page.innerHTML=`<div class="sheetHead"><div class="seal">${icon('paper')} SAT MATH</div>
      <span class="badge ${live?'open':''}">${done?icon('check'):''}${status}</span></div>
      <div class="sheetBody"><h3>Full Test <span>${pad(number)}</span></h3>
        <div class="dateLine">${icon('calendar')}${dateLine}</div>
        ${test?'<div class="dateLine">'+icon('clock')+timeLine+'</div>':''}
        <img src="launch-papers.svg" alt="" class="sketch" draggable="false"></div>
      <div class="foot"><div class="stat">${icon(symbol)}<div>${heading}<small>${detail}</small></div></div>
      <button type="button" class="modalBtn" ${live||done?'':'disabled'}>${button}${icon(live||done?'arrow':'lock')}</button></div>`;
    const cta=choose(page,'button');
    if(live||done)bindAction(cta,test,number);
    return page;
  }

  function enter(key,focus=false){
    if(!months.includes(key))return home();
    view.month=key;
    const tests=roundTests(all,key);
    const pages=Array.from({length:7},(_,index)=>tests[index]);
    const tab=(test,i)=>{
      const number=pad(i+1);
      const label='Full Test '+number+' · '+(test?shortDay.format(new Date(test.opens)):txt('รอประกาศ','Pending'));
      return `<button type="button" data-number="${number}" class="${isDone(test)?'complete':''}"
        aria-label="${label}${isDone(test)?txt(' ส่งแล้ว',' Submitted'):''}">${isDone(test)?icon('check'):''}${number}</button>`;
    };
    root.innerHTML=`<div class="deckbar">
      <button type="button" class="prev">${icon('chev')}${txt('เลือกเดือน','Months')}</button>
      <h2>${title(key)}</h2><span class="pagecount" aria-live="polite"></span></div>
      <div class="studio reveal">
        <div class="deck"><div class="sheets" role="group" aria-label="${txt('เลือกชุดข้อสอบ','Select test')}">${pages.map(tab).join('')}</div>
          <div class="pile">${[6,5,4,3,2,1].map(i=>`<span class="leaf" aria-hidden="true" style="--i:${i}"></span>`).join('')}</div></div>
        <div class="sheetArrows">
          <button type="button" class="left" aria-label="${txt('ชุดก่อนหน้า','Previous test')}">${icon('chev')}</button>
          <button type="button" class="right" aria-label="${txt('ชุดถัดไป','Next test')}">${icon('chev')}</button>
        </div>
      </div>
      <p class="tip">${icon('info')}${txt('ปัดซ้าย–ขวา หรือแตะเลขชุดเพื่อเปลี่ยนหน้า','Swipe or select a test number')}</p>`;
    const pile=find('.pile');
    const tabs=[...root.querySelectorAll('.sheets button')];
    const left=find('.left'),right=find('.right');
    let index=-1;
    const back=()=>{if(!busy())home(key)};
    function turn(i){
      if(i<0||i>=pages.length||index===i||busy())return;
      const old=choose(pile,'.paper:not(.old)');
      const page=sheet(pages[i],i+1);
      const animate=old&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
      pile.style.setProperty('--dir',i>index?1:-1);
      index=i;
      view.pages.set(key,pages[i]?.id);
      find('.pagecount').textContent=txt('ชุดที่ ','Test ')+(i+1)+' / 7';
      left.disabled=i===0;
      right.disabled=i===pages.length-1;
      tabs.forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
      choose(pile,'.old')?.remove();
      pile.classList.toggle('turn',Boolean(animate));
      if(animate){
        old.classList.add('old');
        old.inert=true;
        old.setAttribute('aria-hidden','true');
        old.before(page);
        old.addEventListener('animationend',()=>old.remove(),{once:true});
        setTimeout(()=>old.remove(),450);
      }else{
        old?.remove();
        pile.append(page);
      }
    }
    find('.prev').onclick=back;
    left.onclick=()=>turn(index-1);
    right.onclick=()=>turn(index+1);
    tabs.forEach((btn,i)=>btn.onclick=()=>turn(i));
    root.onkeydown=e=>{
      if(!view.month||e.altKey||e.metaKey||e.ctrlKey)return;
      if(e.key==='Escape')back();
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault();
        turn(index+(e.key==='ArrowLeft'?-1:1));
        tabs[index].focus({preventScroll:true});
      }
    };
    let pointer;
    pile.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||e.target.closest('button'))return;
      pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
      pile.setPointerCapture(e.pointerId);
    };
    pile.onpointerup=e=>{
      if(e.pointerId!==pointer?.id)return;
      const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
      if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.2)turn(index+(dx>0?-1:1));
      pointer=null;
    };
    pile.onpointercancel=()=>pointer=null;
    turn(openingPage(tests,view.pages.get(key)));
    if(focus)tabs[index].focus({preventScroll:true});
  }

  if(view.month)enter(view.month);
  else home();
}
