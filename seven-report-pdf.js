import {a4Report,saveReport} from './math-report-pdf.js?v=2';
import {skills,domain,domains,tips} from './seven-skills.js?v=2';
import {summarizePace} from './seven-pace.js?v=1';

const wine='#801c2a', ink='#302528', muted='#665957', green='#16644f', gold='#ffcc53';
const clock=seconds=>Number.isFinite(seconds)
  ? [Math.floor(Math.round(seconds)/60),Math.round(seconds)%60].map(n=>String(n).padStart(2,'0')).join(':'):'—';
const count=rows=>rows.filter(q=>q.ok).length;
const ref=i=>'M'+(i<22?1:2)+' Q'+(i%22+1);

function draw(canvas, title, page, {items,scores,name,title:test,moduleMs,examDay}){
  const c=canvas.getContext('2d');
  c.setTransform(3,0,0,3,0,0);
  function rect(x,y,w,h,color,r=0){
    c.fillStyle=color; c.beginPath(); c.roundRect(x,y,w,h,r); c.fill();
  }
  function text(x,y,value,size=10,color=ink,weight=500,max=535,align='left'){
    c.font=weight+' '+size+'px Student, sans-serif';
    c.textAlign=align; c.fillStyle=color; c.fillText(value,x,y,max);
  }
  const heading=(y,label)=>text(30,y,label,14,wine,720);
  const note=(y,label)=>text(30,y,label,9.8,muted);
  function cards(pairs){
    pairs.forEach(([label,value],i)=>{
      const x=30+136*i;
      rect(x,136,127,55,'#faf3e9',6);
      text(x+10,154,label,9.5,muted,560,110);
      text(x+10,179,value,16,wine,700,110);
    });
  }
  rect(0,0,596,843,'white');
  rect(30,24,20,20,gold,6);
  text(33,39,'✓',14,ink,750);
  text(58,39,'SAT Checkpoint',14,ink,740);
  text(565,38,'7Days11Tests Pro Max    /    SAT MATH',10,wine,680,260,'right');
  rect(30,56,535,65,wine,8);
  rect(45,70,3,37,gold);
  text(59,84,title,19,'white',720);
  text(59,105,[name,test,examDay].filter(Boolean).join('    /    '),10.5,'white',540,484);
  rect(30,800,535,1,'#e8d9cc');
  note(818,'SAT Checkpoint    /    7Days11Tests Pro Max');
  text(565,818,'0'+page+'   /   03',10,wine,660,80,'right');
  const score=count(items), n=scores.length;
  if(page===1){
    cards([['Raw score',score+' / 44'],['Accuracy',(score*100/44).toFixed(1)+'%'],
      ['Module 1',count(items.slice(0,22))+' / 22'],['Module 2',count(items.slice(22))+' / 22']]);
    heading(222,'Results by skill');
    const blanks=items.filter(q=>q.blank).length;
    note(242,(44-score-blanks)+' incorrect    /    '+blanks+' blank     ·     The last column lists questions to revisit.');
    let y=254;
    domains.forEach((area,d)=>{
      const rows=items.filter(q=>domain(skills.indexOf(q.skill))===d);
      rect(30,y,535,23,'#f2e8e4',3);
      text(40,y+16,area,10.7,wine,720);
      text(291,y+16,count(rows)+' / '+rows.length,10.4,wine,720);
      text(354,y+16,'Review',10.4,wine,720);
      y+=23;
      skills.forEach((skill,k)=>{
        if(domain(k)!==d)return;
        const qs=items.filter(q=>q.skill===skill);
        const misses=items.flatMap((q,i)=>q.skill===skill&&!q.ok?[ref(i)]:[]);
        text(40,y+15,skill,10,qs.length?ink:muted,520,237);
        text(291,y+15,qs.length?count(qs)+' / '+qs.length:'—',10,misses.length?wine:green,680);
        text(354,y+15,misses.length>6?misses.length+' questions (see page 3)':misses.join(', '),9.6,wine,560,204);
        y+=21;
      });
      y+=5;
    });
  } else if(page===2){
    const mean=scores.reduce((a,b)=>a+b,0)/n;
    const median=(scores[Math.floor((n-1)/2)]+scores[Math.floor(n/2)])/2;
    const pct=Math.round(100*scores.filter(x=>x<=score).length/n);
    cards([['Students',n],['Class mean',mean.toFixed(1)+' / 44'],['Class median',median+' / 44'],['Your percentile',pct+'%']]);
    heading(222,'Class score distribution');
    note(241,'Your score is highlighted in gold. Each bar shows the number of students at that score.');
    const freq=Array(45).fill(0);
    for(const v of scores)freq[v]++;
    const peak=Math.max(...freq);
    rect(30,371,535,1,'#ddcdc0');
    freq.forEach((f,i)=>{
      const x=35+i*11.9, h=103*f/peak;
      if(f){
        rect(x-4,371-h,8,h,i===score?'#eba424':wine,2);
        text(x,365-h,f,8,muted,600,11,'center');
      }
      if(i%2===0||i===score)text(x,384,i,8,i===score?wine:muted,650,11,'center');
    });
    heading(418,'Incorrect or blank answers by question');
    note(438,'Each cell shows the number of students who missed that question. Darker cells indicate a larger share.');
    for(let m=0;m<2;m++){
      const y=462+m*76;
      text(30,y,'Module '+(m+1),11,wine,700);
      items.slice(m*22,m*22+22).forEach(({miss},i)=>{
        const x=30+24.4*i;
        text(x+11,y+15,i+1,9,muted,550,22,'center');
        rect(x,y+20,22,24,['#f7eee3','#ffd691','#cb7461',wine][Math.min(3,Math.floor(miss/n*8))],3);
        text(x+11,y+36,miss,10,miss/n>=.25?'white':ink,700,20,'center');
      });
    }
    heading(630,'Questions to revisit as a class');
    items.map((q,i)=>({...q,i})).filter(q=>q.miss).sort((a,b)=>b.miss-a.miss).slice(0,3).forEach((q,i)=>{
      text(30,655+i*48,ref(q.i)+'    /    '+q.miss+' of '+n+' missed    /    '+q.skill,10.7,wine,670);
      note(673+i*48,tips[skills.indexOf(q.skill)]||'');
    });
    if(items.every(q=>!q.miss))note(655,'All students answered all questions correctly.');
  } else {
    const pace=summarizePace(items);
    const used=moduleMs.map((ms,i)=>Math.max(ms,items.slice(i*22,i*22+22).reduce((sum,q)=>sum+q.ms+q.reviewMs,0)));
    cards([['Module 1',clock(used[0]/1000)],['Module 2',clock(used[1]/1000)],
      ['Review',clock(items.reduce((s,q)=>s+q.reviewMs,0)/1000)],['Possible guesses',pace.guesses.length+' / 44']]);
    heading(222,'Time per question');
    note(241,'Times in mm:ss    /    Median of correct answers when available    /    * Possible guess (3 seconds or less)');
    for(let m=0;m<2;m++){
      const x=30+274*m;
      text(x,265,'Module '+(m+1),11,wine,720);
      rect(x,274,261,22,'#f2e8e4',4);
      const cols=[8,33,103,157,210];
      ['Q','Result','Solve','Review','Median'].forEach((s,j)=>text(x+cols[j],289,s,9.5,wine,720));
      items.slice(m*22,m*22+22).forEach((q,i)=>{
        const y=296+i*22;
        if(i%2===0)rect(x,y,261,22,'#faf6f1');
        const result=(q.blank?'Blank':q.ok?'Correct':'Incorrect')+(pace.guesses.includes(i+22*m)?' *':'');
        [i+1,result,clock(q.ms/1000),clock(q.reviewMs/1000),clock(q.timing?.box?.[2])].forEach((v,j)=>
          text(x+cols[j],y+15,v,10,j===1?(q.ok?green:wine):ink,560));
      });
    }
  }
}

export async function downloadSeven(data){
  await document.fonts.load('500 11px Student',data.name+' '+data.title);
  const titles=['Full-test score report','Class performance report','Time management report'];
  const pdf=await a4Report(titles,(canvas,title,page)=>draw(canvas,title,page,data));
  const test=data.title.replace(/[^\p{L}\p{N}\p{M}.-]+/gu,'-').slice(0,80);
  saveReport(pdf,['7Days11Tests',data.examDay,test].filter(Boolean).join('-')+'.pdf');
}
