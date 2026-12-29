import { download, pages } from './math-report-pdf.js?v=1';

const icons={
 logo:'<path d="m5 12 5 5L20 7"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',user:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M7 14h2M12 14h2M7 17h2"/>',
 video:'<rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-4v12l-6-4"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 score:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 filter:'<path d="M3 6h18M6 12h12M10 18h4"/>',down:'<path d="m6 9 6 6 6-6"/>',
 correct:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 incorrect:'<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m-6 0 6-6"/>',blank:'<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>'
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+icons[k]+'</svg>';
document.querySelectorAll('[data-icon]').forEach(e=>e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon)));
const el=id=>document.getElementById(id);
const mm=s=>s==null?'—':[Math.floor(Math.round(s)/60),Math.round(s)%60].map(n=>String(n).padStart(2,'0')).join(':');
const sum=a=>a.some(n=>n==null)?null:a.reduce((s,n)=>s+n,0);
let sets,tabs=[el('set1'),el('set2')];
const filter=el('filter');
let current=0,questions=[];
function metric(name,symbol,value,max,suffix,parts,timed){
 const track=parts.filter(p=>p[1]).map(([label,n,tone])=>'<span style="--fraction:'+n+';--tone:'+tone+'"></span>').join('');
 const labels=parts.map(([label,n,tone])=>'<div style="--tone:'+tone+'">'+(timed?label+' <b>'+mm(n)+'</b>':'<b>'+n+'</b> '+label)+'</div>').join('');
 return '<section class="stat"><h3 class="stat-title">'+icon(symbol)+name+'</h3><div class="value"><b>'+value+'</b><span class="max">/ '+max+'</span>'+suffix+'</div><div class="track" aria-hidden="true">'+track+'</div><div class="metrics">'+labels+'</div></section>';
}
function seconds(ms){return ms==null?null:ms/1000}
function prepare(set){
 const rows=set.questions.map(({answer,key,correct,kind,solve,review},i)=>{
   const label=x=>x==null||x===''?'—':kind==='grid'?String(x).replace('-','−'):'ABCD'[x]||'—';
   return {q:i+1,a:label(answer),k:label(key),s:seconds(solve),r:seconds(review),
     result:answer==null||answer===''?'Blank':correct?'Correct':'Incorrect'};
 });
 const sol=sum(rows.map(x=>x.s)),rev=sum(rows.map(x=>x.r)),rest=seconds(set.other);
 const counts=['Correct','Incorrect','Blank'].map(label=>[label,rows.filter(q=>q.result===label).length]);
 const legacy=rev==null;
 return {...set,rows,counts,sol,rev,rest,legacy,time:legacy?sol:sum([sol,rev,rest]),label:legacy?'Time':'Solving'};
}
function choose(i){
 current=i;
 tabs.forEach((tab,j)=>{tab.setAttribute('aria-selected',String(i===j));tab.tabIndex=i===j?0:-1});
 el('details').setAttribute('aria-labelledby',tabs[i].id);
 const {rows,counts,sol,rev,rest,duration,time,label,legacy}=sets[i];
 questions=rows;
 const right=counts[0][1],n=rows.length;
 el('solveLabel').textContent=label;
 document.querySelector('h2').textContent=legacy?'Answers & time':'Answers & solving time';
 document.querySelector('.bottom-note span').textContent=legacy?'Separate solving and review times were not recorded for this set.':'Other includes time spent on the question list or outside questions.';
 const vals=counts.map(([label,n],j)=>[label.toLowerCase(),n,['#138267','#ce4355','#9da1ad'][j]]);
 el('stats').innerHTML=metric('Score summary','score',right,n,'<span class="pct">'+(right/n*100).toFixed(1)+'%</span>',vals,false)
 +metric('Time used','clock',mm(time),duration?mm(duration*60):'—','',[[label,sol,'#8a2033'],['Review',rev,'#f5b723'],['Other',rest,'#999fab']],true);
 filter.replaceChildren(new Option('All questions','All'),...counts.filter(c=>c[1]).map(([label,n])=>new Option(label+' ('+n+')',label)));
 render();
}
function render(){
 const rows=questions.filter(q=>filter.value==='All'||q.result===filter.value);
 el('legend').innerHTML='Bar scale 00:00–03:00 &nbsp;·&nbsp; <b class="explain">»</b> Over 3 minutes';
 el('entries').innerHTML=rows.map(({q,k,a,s,r,result})=>{
 const type=result.toLowerCase();
 const escape=x=>x.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
 a=escape(a);k=escape(k);
 return '<div role="listitem" class="grid entry'+(s>180?' over':'')+'" data-status="'+type+'" aria-label="Question '+q+', answer '+a+', key '+k+', '+result+', '+sets[current].label+' '+mm(s)+', review '+mm(r)+'">'+
 '<div class="q">'+q+'</div><div class="answers"><span><small>Answer </small>'+a+'</span><span><small>Key </small>'+k+'</span></div><div class="outcome">'+icon(type)+result+'</div>'+
 '<div class="plot" aria-hidden="true">'+[0,1,2,3].map(i=>'<i class="ruler" style="--offset:'+i*100/3+'%"></i>').join('')+'<i class="rail"></i><div class="bar" style="--width:'+100*Math.min(s,180)/180+'%"></div>'+(s>180?'<span class="over-mark" title="Over 3 minutes">»</span>':'')+'</div>'+
 '<div class="durations"><div class="solve"><small>'+sets[current].label+' </small>'+mm(s)+'</div><div class="review"><small>Review </small>'+mm(r)+'</div></div></div>'
 }).join('');
}
filter.onchange=render;
function bind(){tabs.forEach((tab,i)=>{tab.onclick=()=>{if(i!==current)choose(i)};tab.onkeydown=e=>{if(tabs.length>1&&['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){e.preventDefault();choose(e.key==='Home'?0:e.key==='End'?1:1-i);tabs[current].focus()}}});
}
const date=iso=>new Date(iso+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
window.initReport=(data,close,refresh)=>{
 sets=data.map(prepare);
 const first=sets[0];
 document.querySelector('h1').textContent=first.title||'Checkpoint Math';
 const meta=[first.name,date(first.day),first.mode==='online'?'Online':'Onsite'];
 document.querySelectorAll('.meta span').forEach((span,i)=>span.append(meta[i]||''));
 document.querySelector('.support').append('Available until '+date(first.detail_until)+', 23:59 (Bangkok)');
 const count=pages(sets).length;
 const info=(sets.length===2?'Both sets':'Set '+first.ordinal)+' · '+count+(count===1?' page':' pages');
 document.querySelector('.pdfinfo').textContent=info;
 document.querySelector('.mobileonly').textContent='PDF · '+info;
 tabs=tabs.filter((tab,i)=>{
   if(!sets[i]){tab.remove();return false}
   const hint=document.createElement('span');
   hint.textContent=sets[i].total+(sets[i].total===1?' question':' questions');
   tab.append('Set '+sets[i].ordinal,hint);
   return true;
 });
 bind();
 el('close').onclick=close;
 document.onkeydown=e=>{if(e.key==='Escape')close()};
 el('save').onclick=async()=>{
   el('save').disabled=true;
   el('error').textContent='';
   try{
     const fresh=await refresh();
     if(fresh) await download(fresh.map(prepare),mm);
   }catch{
     el('error').textContent='Unable to download the report. Please try again.';
   }finally{el('save').disabled=false}
 };
 choose(0);
 document.body.hidden=false;
 tabs[0].focus({preventScroll:true});
};
