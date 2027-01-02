// Render one A4 sheet per set, with continuation pages for unusually long sets.
export function pages(sets) {
  return sets.flatMap(set => Array.from({length: Math.ceil(set.rows.length / 22)}, (_, i) =>
    ({set, rows: set.rows.slice(i * 22, i * 22 + 22)})));
}

function draw(canvas, {set, rows}, page, count, mm) {
  const c = canvas.getContext('2d');
  c.setTransform(3, 0, 0, 3, 0, 0);
  const wine='#811B30', ink='#212334', gold='#FFC72D', muted='#526072', green='#006753', orange='#A84408';
  function box(x,y,w,h,color,r=0) {
    c.fillStyle=color;
    c.beginPath();
    c.roundRect(x,y,w,h,r);
    c.fill();
  }
  function line(x,y,u,v,color='#DBDFE5',width=.65) {
    c.strokeStyle=color;
    c.lineWidth=width;
    c.beginPath();
    c.moveTo(x,y);
    c.lineTo(u,v);
    c.stroke();
  }
  function text(x,y,value,size=10,weight=600,color=ink,align='left',max=538) {
    c.fillStyle=color;
    c.font=weight+' '+size+'px Student, sans-serif';
    c.textAlign=align;
    c.fillText(value,x,y,max);
  }
  const {score,total,sol,rev,rest,time,duration,legacy,label}=set;
  const date=new Date(set.day+'T00:00:00Z').toLocaleDateString('en-GB',{dateStyle:'long',timeZone:'UTC'});
  box(0,0,596,843,'white');
  box(29,23,21,21,gold,6);
  line(34,33,38,37,ink,2.3);
  line(37,37,45,29,ink,2.3);
  text(58,39,'SAT Checkpoint',15,730);
  text(566,38,'MATH     /     STUDENT REPORT',9,700,wine,'right');
  box(29,57,537,77,wine,9);
  box(45,72,3,46,gold,1.5);
  text(60,91,set.title||'Checkpoint Math',22,700,'white','left',350);
  text(60,115,[set.name,date,set.mode==='online'?'Online':'Onsite'].join('    /    '),10,550,'white','left',325);
  text(547,88,'SET  '+String(set.ordinal).padStart(2,'0'),12,700,gold,'right');
  text(547,113,total+(total===1?' question':' questions')+(duration?'   ·   '+duration+' minutes':''),9.6,550,'white','right',150);
  text(29,159,'Score summary',13.5,700,wine);
  text(253,159,'Time used',13.5,700,wine);
  text(29,190,score+' / '+total,23,700,ink,'left',100);
  text(137,190,(100*score/total).toFixed(1)+'%',17,700,green);
  text(29,209,set.counts.map(([k,n])=>n+' '+k.toLowerCase()).join('   ·   '),10,550,muted,'left',194);
  line(230,149,230,211);
  text(253,190,mm(time),23,700,ink,'left',77);
  if(duration) text(336,189,'/ '+mm(duration*60),12,550,muted);
  text(253,209,label+'  '+mm(sol)+'       Review  '+mm(rev)+'       Other  '+mm(rest),10.5,550,muted);
  line(29,226,566,226);
  text(29,251,legacy?'Answers & time':'Answers & solving time',16.5,700);
  text(566,251,'Time in minutes and seconds  (mm:ss)',10,550,muted,'right');
  text(29,271,'»',16,700,orange);
  text(43,270,'Bars stop at 03:00. For longer attempts, the '+label+' column shows the full time.',10.4,400,muted);
  box(29,282,537,30,'#F1EBE9',4);
  for(const [x,title] of [[44,'Q'],[84,'Answer'],[128,'Key'],[176,'Result'],[477,label],[535,'Review']])
    text(x,301,title,10.5,700,ink,'center');
  for(let i=0;i<4;i++) text(228+65*i,301,mm(i*60),9.4,550,muted,'center');
  const h=Math.min(450/rows.length,42);
  rows.forEach(({q,a,k,result,s,r},i)=>{
    const y=312+i*h, mid=y+h/2, ty=mid+4;
    const tone=result==='Correct'?green:result==='Blank'?muted:'#B02B3A';
    box(29,y,537,h,i%2?'#F5F7FA':'white');
    if(result!=='Correct'){
      box(29,y,181,h,result==='Blank'?'#F0F1F5':'#FFF0F0');
      box(29,y,2.2,h,tone);
    }
    text(44,ty,q,12,700,ink,'center');
    text(84,ty,a,12,550,ink,'center',42);
    text(128,ty,k,12,550,ink,'center',40);
    text(176,ty,result,11,600,tone,'center');
    for(let j=0;j<4;j++) line(228+65*j,y,228+65*j,y+h,'#D6DFE8',.58);
    line(228,mid,423,mid,'#D8DFE5',.6);
    if(s>0) box(228,mid-3.9,195*Math.min(s,180)/180,7.8,wine,2);
    if(s>180) text(435,mid+5,'»',18,700,orange,'center');
    text(477,ty,mm(s),12,700,s>180?orange:wine,'center');
    text(535,ty,mm(r),12,550,muted,'center');
  });
  line(29,762,566,762);
  text(29,785,legacy?'Separate solving and review times were not recorded for this set.':'Other includes time spent on the question list or outside individual questions.',10.3,400,muted);
  line(29,801,566,801);
  text(29,817,'SAT Checkpoint Math   /   Personal report',9.2,550,muted);
  text(566,817,page+'   /   '+count,9.5,700,wine,'right');
}

// Keep all student data in memory. JPEG pages preserve Thai names and chart layout.
export async function a4Report(sheets,drawPage) {
  await document.fonts.ready;
  const canvas=document.createElement('canvas');
  canvas.width=1786;
  canvas.height=2526;
  const parts=[], offsets=[0];
  let size=0;
  function write(chunk){
    parts.push(chunk);
    size+=typeof chunk==='string'?chunk.length:chunk.size; // PDF syntax here is ASCII
  }
  function object(id,body) {
    offsets[id]=size;
    write(id+' 0 obj\n'+body+'\n');
  }
  write('%PDF-1.4\n');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>\nendobj');
  object(2,'<< /Type /Pages /Count '+sheets.length+' /Kids ['+sheets.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>\nendobj');
  for(const [i,sheet] of sheets.entries()){
    drawPage(canvas,sheet,i+1,sheets.length);
    const jpg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.95));
    if(!jpg)throw new Error('Unable to render report');
    const id=3+3*i, commands='q 595.276 0 0 841.89 0 0 cm /PageImage Do Q\n';
    object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Resources << /XObject << /PageImage '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>\nendobj');
    object(id+1,'<< /Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.size+' >>\nstream');
    write(jpg);
    write('\nendstream\nendobj\n');
    object(id+2,'<< /Length '+commands.length+' >>\nstream\n'+commands+'endstream\nendobj');
  }
  const start=size;
  write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  for(const x of offsets.slice(1)) write(String(x).padStart(10,'0')+' 00000 n \n');
  write('trailer\n<< /Root 1 0 R /Size '+offsets.length+' >>\nstartxref\n'+start+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
}

export function saveReport(file,filename){
  if(!window.frameElement?.isConnected) return;
  const link=document.createElement('a');
  link.download=filename;
  link.href=URL.createObjectURL(file);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}

export async function download(sets,mm){
  const file=await a4Report(pages(sets),(...args)=>draw(...args,mm));
  saveReport(file,'Checkpoint-Math-'+sets[0].day+'.pdf');
}
