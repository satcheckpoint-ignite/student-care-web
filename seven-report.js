import * as math from './seven-skills.js?v=2'
import * as verbal from './verbal-skills.js'
let skills,domains,domain,tips
import {GUESS_LIMIT_MS,summarizePace} from './seven-pace.js?v=1'
const view=document.getElementById('view'), range=n=>Array.from({length:n},(_,i)=>i)
const escapeText=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function screen(html){view.innerHTML=html;scrollTo(0,0)}
let data,N,bank
const labelFor=(english,thai)=>data.verbal?thai:english
function send(action){parent.postMessage({action},location.origin)}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==parent||!e.data?.items||data)return
 data=e.data
 document.documentElement.lang=data.verbal?'th':'en'
 ;({skills,domains,domain,tips}=data.verbal?verbal:math)
 N=data.scores.length
 bank=data.items.map(q=>skills.indexOf(q.skill))
 report(1)
})
send('ready')
const stats=pairs=>pairs.map(([title,num,sub])=>`<div>${title}<strong>${num}</strong>${sub||''}</div>`).join('')
const total=a=>a.reduce((x,y)=>x+Number(y),0)
const clock7=v=>[Math.floor(Math.round(v)/60),Math.round(v)%60].map(n=>String(n).padStart(2,'0')).join(':')
let chartMode='box'
function changeChart(mode){
 chartMode=mode
 const panel=view.querySelector('.tm')
 panel.dataset.mode=mode
 panel.querySelectorAll('.toggleChart button').forEach((btn,k)=>btn.setAttribute('aria-pressed',String(k===(mode==='bar'?0:1))))
}
function guessSummary(items, guesses){
 const n=guesses.length, right=guesses.filter(j=>items[j].ok).length
 const limit=GUESS_LIMIT_MS/1000
 const modules=[0,1].map(m=>{
   const indexes=guesses.filter(j=>Math.floor(j/22)===m)
   if(!indexes.length)return ''
   const tags=indexes.map(j=>{
     const {ok,ms}=items[j]
     const result=ok?labelFor('Correct','ถูก'):labelFor('Incorrect','ผิด')
     return `<span class="guess-item" title="${ref(j)} · ${result} · ${ms/1000}${labelFor(' s',' วินาที')}"><span><span class="q-prefix">Q</span>${j%22+1}</span><b class="${ok?'correct':'wrong'}" aria-label="${result}">${ok?'✓':'×'}</b></span>`
   }).join('')
   return `<div class="guess-module"><strong>Module ${m+1}</strong><div>${tags}</div></div>`
 }).join('')
 return `<section class="guess-summary" aria-labelledby="guess-heading">
   <div class="guess-head"><strong id="guess-heading">Possible Guess</strong>
     <span class="guess-total">${n} / ${items.length}${labelFor(' questions',' ข้อ')} (${(100*n/items.length).toFixed(1)}%)</span>
     ${n?`<span class="guess-results"><b class="correct">${labelFor(`${right} correct`,`ถูก ${right} ข้อ`)}</b> · <b class="wrong">${labelFor(`${n-right} incorrect`,`ผิด ${n-right} ข้อ`)}</b></span>`:''}
   </div>
   ${n?`<div class="guess-modules">${modules}</div>`:''}
   <div class="guess-hint">${n?`${labelFor("Answers given in "+limit+" seconds or less may be guesses. Review your reasoning.","ใช้เวลาทำข้อไม่เกิน "+limit+" วินาทีก่อนปัดเศษ อาจเป็นการเดา ลองทบทวนวิธีคิดอีกครั้ง")}`:`${labelFor(`No answers within ${limit} seconds.`,`ไม่มีข้อที่ตอบภายใน ${limit} วินาที`)}`}</div>
 </section>`
}
function timePage(items,ok,title,bottom){
 const secs=items.map(v=>v.ms/1000), ids=range(44)
 const sum=total(secs), review=total(items.map(q=>q.reviewMs/1000))
 const [a,b]=data.moduleMs.map((ms,m)=>Math.max(ms/1000,total(items.slice(22*m,22*m+22).map(q=>(q.ms+q.reviewMs)/1000))))
 const other=Math.max(0,a+b-sum-review)
 const enough=items.map(v=>!!v.timing)
 const avg=items.map(v=>v.timing?.mean)
 const boxStats=items.map(v=>v.timing?.box)
 const compare=j=>!empty(j)&&enough[j]
 const meanLabel=j=>enough[j]?clock7(avg[j]):'—'
 const empty=j=>items[j].blank
 const pace=summarizePace(items)
 const colors=['#177660','#bb3b46','#8b9098'],color=j=>colors[empty(j)?2:ok[j]?0:1]
 const count=[pace.fastCorrect,pace.slowCorrect,pace.fastWrong,pace.slowWrong,pace.blank,pace.insufficient]
 const step=Math.max(60,Math.ceil(Math.max(...secs,...boxStats.map(v=>v?.[4]||0))/240)*60)
 const chart=m=>{
   const set=ids.slice(m*22,m*22+22),x=k=>67+k*33,y=v=>122-109*v/(4*step)
   return `<div class="cap"><b>Module ${m+1}</b><b>${clock7(m?b:a)} / 35:00</b></div><div class="scroll7">
   <svg viewBox="0 0 785 184" role="img" aria-label="Module ${m+1} ${labelFor('Time per question versus the mean for correct answers','เวลารายข้อเทียบกับค่าเฉลี่ยของผู้ตอบถูก')}" font-size="12" text-anchor="middle" fill="#503c40">
   ${range(5).map(k=>`<path d="M49 ${y(k*step)}H781" stroke="#ebdfe1"/><text x="22" y="${y(k*step)+4}">${clock7(k*step)}</text>`).join('')}
   ${set.map((j,k)=>`<g><title>${ref(j)}${labelFor(' · Review ',' · ทบทวน ')}${clock7(items[j].reviewMs/1000)} · ${empty(j)?labelFor('Blank','ว่าง'):ok[j]?labelFor('Correct','ถูก'):labelFor('Incorrect','ผิด')} · ${clock7(secs[j])}${labelFor(' / Mean ',' / เฉลี่ย ')}${meanLabel(j)} · ${labelFor(`Correct answers ${N-items[j].miss}`,`ผู้ตอบถูก ${N-items[j].miss} คน`)}</title>
   <rect fill="${color(j)}" x="${x(k)-10}" y="${y(secs[j])}" width="20" height="${Math.max(1,122-y(secs[j]))}" rx="2"/>
   <text x="${x(k)}" y="138" font-weight="700">${k+1}${enough[j]?'':'*'}</text>
   <text x="${x(k)}" y="157" font-weight="700" fill="${color(j)}" font-size="11">${clock7(secs[j])}</text>
   <text x="${x(k)}" y="174" fill="#37578b" font-size="11">${meanLabel(j)}</text></g>`).join('')}
   <text x="22" y="138">${labelFor('Q','ข้อ')}</text><text x="22" y="157">${labelFor('You','คุณ')}</text><text x="22" y="174" fill="#37578b">${labelFor('Mean','เฉลี่ย')}</text>
   <path class="meanLine" d="${set.map((j,k)=>!enough[j]?'':(k&&enough[j-1]?'L':'M')+x(k)+','+y(avg[j])).join(' ')}" fill="none" stroke="#253f76" stroke-width="2" stroke-dasharray="5 3"/>
   ${set.map((j,k)=>!enough[j]?'':`<circle cx="${x(k)}" cy="${y(avg[j])}" r="3" stroke="#253f76" stroke-width="1.6" fill="white"/>`).join('')}</svg></div>`
 }
 const missing=ids.filter(j=>!boxStats[j])
 const budget=2100/22
 const boxChart=m=>{
   const set=ids.slice(m*22,m*22+22),x=k=>67+k*33,y=v=>122-111*v/(4*step)
   return `<div class="cap"><b>Module ${m+1}</b><b>${clock7(m?b:a)} / 35:00</b></div><div class="scroll7">
   <svg viewBox="0 0 785 184" role="img" aria-label="Module ${m+1} ${labelFor('Your time and the distribution of correct response times','เวลาของคุณและการกระจายเวลาของทุกคนที่ตอบถูก')}" font-size="12" text-anchor="middle" fill="#503c40">
   ${range(5).map(k=>`<path d="M49 ${y(k*step)}H781" stroke="#ebdfe1"/><text x="22" y="${y(k*step)+4}">${clock7(k*step)}</text>`).join('')}
   <path d="M49 ${y(budget)}H781" stroke="#ab6910" stroke-width="1.7" stroke-dasharray="5 4"/>
   ${set.map((j,k)=>{
     const stats=boxStats[j],n=N-items[j].miss
     const label=`<text x="0" y="139" font-weight="700">${k+1}${stats?'':'*'}</text><text x="0" y="157" font-weight="700" font-size="11" fill="${color(j)}">${clock7(secs[j])}</text>`
     if(!stats)return `<g class="insufficient" transform="translate(${x(k)},0)"><title>${ref(j)}${labelFor(' · Review ',' · ทบทวน ')}${clock7(items[j].reviewMs/1000)} · ${labelFor(`Only ${n} correct answers. No plot.`,`มี${labelFor(`Correct answers ${n}`,`ผู้ตอบถูก ${n} คน`)} ${labelFor('· Insufficient data','จึงเว้นกราฟ')}`)}</title>${label}<text y="174">—</text></g>`
     const [lo,q1,mid,q3,hi]=stats
     return `<g class="distribution" transform="translate(${x(k)},0)">
     <title>${ref(j)}${labelFor(' · Review ',' · ทบทวน ')}${clock7(items[j].reviewMs/1000)} · ${labelFor(`Correct answers ${n}`,`ผู้ตอบถูก ${n} คน`)} · ${ok[j]?labelFor("Your time included","รวมเวลาของคุณ"):labelFor("Your time excluded","ไม่รวมเวลาของคุณ")} · ${labelFor('Min / Q1 / Median / Q3 / Max','ต่ำสุด / Q1 / มัธยฐาน / Q3 / สูงสุด')} · ${stats.map(clock7).join(' / ')}${labelFor(' · You ',' · คุณ ')}${clock7(secs[j])}</title>
     <path d="M0 ${y(lo)}V${y(hi)} M-8 ${y(lo)}h16 M-8 ${y(hi)}h16" fill="none" stroke="#416488" stroke-width="1.4"/>
     <rect x="-9" width="18" y="${y(q3)}" height="${Math.max(1,y(q1)-y(q3))}" stroke="#4b7eaa" fill="#c5e4fa"/>
     <path d="M-9 ${y(mid)}h18" stroke="#153959" stroke-width="2.3"/>
     <circle cx="0" cy="${y(secs[j])}" r="4.7" stroke="white" stroke-width="1.4" fill="${color(j)}"/>
     ${label}<text y="174" fill="#37578b" font-size="11">${clock7(mid)}</text></g>`
   }).join('')}
   <text x="22" y="139">${labelFor('Q','ข้อ')}</text><text x="22" y="157">${labelFor('You','คุณ')}</text><text x="22" y="174" fill="#37578b">Median</text>
   </svg></div>`
 }
 const boxStep=Math.ceil(Math.max(budget,...secs,...boxStats.map(v=>v?.[4]||0),...avg.filter(Number.isFinite))/60)*15
 const horizontalChart=(m,bar)=>{
   const set=ids.slice(m*22,m*22+22)
   // The same time domain and plot width apply to both modules.
   const limit=bar?300:4*boxStep
   const ticks=bar?5:4
   const x=seconds=>36+254*Math.min(seconds,limit)/limit
   const y=k=>33+18*k
   return `<section class="module-box">
   <div class="cap"><b>Module ${m+1}</b><span>${clock7(m?b:a)} / 35:00</span></div>
   <svg viewBox="0 0 404 422" preserveAspectRatio="none" role="img" aria-label="Module ${m+1} ${labelFor('Questions 1–22, solving time versus correct answers, time increases to the right','เวลาทำข้อ 1 ถึง 22 เทียบกับผู้ตอบถูก เรียงเวลาจากซ้ายไปขวา')}" font-size="12" text-anchor="middle" fill="#503c40">
   <rect width="404" height="23" fill="#f4efed"/>
   ${range(11).map(k=>`<rect y="${y(2*k+1)-9}" width="404" height="18" fill="#f4f7fa"/>`).join('')}
   <g font-size="11" font-weight="700"><text x="14" y="16">Q</text><text x="329" y="16">You</text><text x="378" y="16" fill="#37578b">${bar?'Mean':'Median'}</text></g>
   ${range(ticks+1).map(k=>k*limit/ticks).map(t=>`<path d="M${x(t)} 23V420" stroke="#dbe2e9"/><text x="${x(t)}" y="16" font-size="10.5">${clock7(t)}</text>`).join('')}
   ${bar?'':budgetLine(x(budget))}
   ${set.map((j,k)=>{
     const stats=boxStats[j],n=N-items[j].miss
     const comparison=bar?avg[j]:stats?.[2]
     const label=`<text x="14" y="4" font-weight="700">${k+1}${Number.isFinite(comparison)?'':'*'}</text>
       <text x="329" y="4" font-weight="700" fill="${color(j)}">${clock7(secs[j])}</text>
       <text x="378" y="4" fill="#37578b">${Number.isFinite(comparison)?clock7(comparison):'—'}</text>`
     const info=`${ref(j)}${labelFor(' · You ',' · คุณ ')}${clock7(secs[j])} · ${empty(j)?labelFor('Blank','ว่าง'):ok[j]?labelFor('Correct','ถูก'):labelFor('Incorrect','ผิด')}${labelFor(' · Review ',' · ทบทวน ')}${clock7(items[j].reviewMs/1000)} · ${labelFor(`Correct answers ${n}`,`ผู้ตอบถูก ${n} คน`)}`
     if(bar)return `<g class="time-bar" transform="translate(0,${y(k)})">
       <title>${info} · Mean ${meanLabel(j)}</title>
       <rect x="${x(0)}" y="-5" width="${x(secs[j])-x(0)}" height="10" rx="2" fill="${color(j)}"/>
       ${secs[j]>limit?`<path class="bar-overflow" d="M294 -6l9 6-9 6Z" fill="${color(j)}"/>`:''}
       ${comparison>limit?'<path class="mean-overflow" d="M352 -5l7 5-7 5Z" fill="#253f76"/>':''}
       ${Number.isFinite(comparison)?`<path d="M${x(comparison)} -7v14" stroke="white" stroke-width="4"/>
       <path class="mean-mark" d="M${x(comparison)} -7v14" stroke="#253f76" stroke-width="2.5" stroke-dasharray="3 2"/>`:''}
       ${label}</g>`
     if(!stats)return `<g class="insufficient" transform="translate(0,${y(k)})"><title>${info} ${labelFor('· Insufficient data','จึงเว้นกราฟ')}</title>${label}</g>`
     const [lo,q1,mid,q3,hi]=stats.map(x)
     return `<g class="distribution" transform="translate(0,${y(k)})">
       <title>${info} · ${ok[j]?labelFor('Your time included','รวมเวลาของคุณ'):labelFor('Your time excluded','ไม่รวมเวลาของคุณ')} · ${labelFor('Min / Q1 / Median / Q3 / Max','ต่ำสุด / Q1 / มัธยฐาน / Q3 / สูงสุด')} · ${stats.map(clock7).join(' / ')}</title>
       <path d="M${lo} 0H${hi} M${lo} -4v8 M${hi} -4v8" stroke="#416488" stroke-width="1.3"/>
       <rect x="${q1}" y="-5" width="${Math.max(1,q3-q1)}" height="10" stroke="#4b7eaa" fill="#c5e4fa"/>
       <path d="M${mid} -5v10" stroke="#153959" stroke-width="2"/>
       <circle cx="${x(secs[j])}" cy="0" r="4.5" stroke="white" stroke-width="1.3" fill="${color(j)}"/>
       ${label}</g>`
   }).join('')}
   ${bar?budgetLine(x(budget)):''}
   </svg></section>`
 }
 const budgetLine=x=>`<path d="M${x} 23V420" stroke="#ab6910" stroke-width="1.5" stroke-dasharray="4 3"/>`
 const pair=bar=>`<div class="box-scroll" tabindex="0" role="region" aria-label="Compare module times"><div class="box-pair">${horizontalChart(0,bar)}${horizontalChart(1,bar)}</div></div>`
 const longest=ids.filter(j=>compare(j)&&secs[j]>avg[j]).sort((j,k)=>(secs[k]-avg[k])-(secs[j]-avg[j]))
 const picks=longest.concat(ids.filter(j=>compare(j)&&!ok[j]&&!longest.includes(j)).sort((j,k)=>secs[k]-secs[j])).slice(0,3)
 const slowMiss=longest.filter(j=>!ok[j])
 const quickMiss=pace.guesses.find(j=>!ok[j])
 const feedback=slowMiss.length?labelFor('Flag ','ลองปักธง ')+slowMiss.slice(0,2).map(ref).join(labelFor(' and ',' และ '))+labelFor(' and return after easier questions. You spent longer than average and missed the answer.',' แล้วกลับมาทำหลังเก็บข้อที่ถนัด เพราะใช้เวลาเกินค่าเฉลี่ยและยังตอบผิด')
   :quickMiss!==undefined?labelFor('Retry ','ลองทำ ')+ref(quickMiss)+labelFor('. Read the entire question and check your answer.',' อีกครั้งโดยอ่านโจทย์ให้ครบ แล้วตรวจคำตอบก่อนส่ง')
   :pace.fastWrong?labelFor('Check units and conditions on questions you missed despite finishing quickly.','ลองตรวจเงื่อนไขและหน่วยซ้ำก่อนส่ง โดยเริ่มจากข้อที่ตอบผิดแต่ใช้เวลาไม่เกินค่าเฉลี่ย')
   :pace.blank?labelFor('Save time at the end to revisit unanswered questions.','เผื่อเวลาช่วงท้ายไว้ตรวจข้อที่ยังว่างก่อนส่ง')
   :longest.length?labelFor('Look for a shorter solution to ','ลองหาวิธีทำที่สั้นลงใน ')+ref(longest[0])+labelFor(' without sacrificing accuracy.',' โดยยังรักษาความแม่นยำไว้')
   :pace.insufficient?labelFor('Use the skill breakdown on page 1 when timing data is limited.','ข้อที่มีข้อมูลไม่พอให้ทบทวนจากผลรายทักษะในหน้า 1'):labelFor('Keep this pace on your next test.','ทำได้ครบและถูกต้องทุกข้อ ลองรักษาจังหวะนี้ในชุดถัดไป')
 return title(3,'Time Management Report',labelFor('Other Time covers the summary screen and time unassigned to questions.','Other Time รวมหน้าสรุป เวลานอกข้อ และช่วงที่ไม่มีข้อมูลรายข้อ'))+`<div class="inner tm" data-mode="${chartMode}">
 <div class="stats">${stats([['Total Time',clock7(a+b)],['Solving Time',clock7(sum)],['Review Time',clock7(review)],['Other Time',clock7(other)]])}</div>
 <div class="navChart"><h2>Solving time per question</h2><div class="toggleChart screenOnly" role="group" aria-label="${labelFor('Chart type','รูปแบบกราฟ')}"><button aria-pressed="${chartMode==='bar'}" onclick="changeChart('bar')">Bar Chart</button><button aria-pressed="${chartMode==='box'}" onclick="changeChart('box')">Boxplot</button></div></div>
 <div class="flex legend">${[labelFor('Correct','ตอบถูก'),labelFor('Incorrect','ตอบผิด'),labelFor('Blank','เว้นว่าง')].map((v,k)=>'<span><i class="swatch" style="background:'+colors[k]+'"></i>'+v+'</span>').join('')}<span class="barOnly"><i class="dash"></i>${labelFor('Mean for correct answers','เฉลี่ยผู้ตอบถูกทุกคน รวมคุณเมื่อตอบถูก')}</span><span class="${data.verbal?'boxOnly':''}"><i class="dash" style="border-color:#ab6910"></i>${labelFor('01:35 time budget (not the pace cutoff)','เวลาแบ่งเท่ากัน 01:35 ต่อข้อ')}</span><span>${labelFor('mm:ss','นาที:วินาที')}</span></div>
 <div class="barOnly">${data.verbal?chart(0)+chart(1):`<div class="boxHelp"><b>Bar Chart</b> · Bars show your solving time. Blue marks show the mean for correct answers. ▶ indicates a time over 05:00.</div>`+pair(true)}</div>
 <div class="boxOnly">
 <div class="boxHelp"><b>Boxplot</b> · ${labelFor('Dots show your time. For correct answers, boxes span Q1–Q3, center lines show medians and whiskers show the full range.','จุดสีคือเวลาของคุณ คำนวณจากทุกคนที่ตอบถูก รวมคุณเมื่อคุณตอบถูก กล่องฟ้าแสดงช่วง Q1–Q3 เส้นกลางคือมัธยฐาน ปลายเส้นคือ Min–Max')}</div>
 ${data.verbal ? boxChart(0)+boxChart(1) : pair(false)}
 </div>
 ${missing.length?`<div class="boxHelp low"><b>* ${missing.length>6?labelFor(missing.length+' flagged questions','มี '+missing.length+' ข้อที่ติดเครื่องหมาย *'):missing.map(j=>ref(j)+' ('+(N-items[j].miss)+labelFor(' correct)',' คน)')).join(', ')}</b> ${labelFor('Fewer than 5 correct answers. ','ผู้ตอบถูกน้อยกว่า 5 คน จึง')}<span class="barOnly">${labelFor('Only your time is shown.','แสดงเฉพาะแท่งเวลาของคุณ')}</span><span class="boxOnly">${labelFor('No boxplot.','เว้นกราฟไว้')}</span> ${labelFor('Excluded from pace comparisons.','และไม่นำข้อนี้มาเปรียบเทียบความเร็ว')}</div>`:''}
 <div class="rule"><h2>Pace &amp; Accuracy</h2>
 <div class="pace">${[labelFor('Correct, fast','ถูกและเร็ว'),labelFor('Correct, slow','ถูกแต่ช้า'),labelFor('Incorrect, fast','ผิดและเร็ว'),labelFor('Incorrect, slow','ผิดและช้า'),labelFor('Blank','เว้นว่าง'),labelFor('Limited data','ข้อมูลไม่พอ')].map((txt,k)=>`<div style="border-color:${[colors[0],'#dc9a24','#db7237',colors[1],colors[2],'#957395'][k]}">${txt}<br><b>${count[k]}${labelFor('',' ข้อ')}</b></div>`).join('')}</div>
 ${guessSummary(items,pace.guesses)}
 <div class="note">${labelFor('Fast = at or below the mean time for correct answers on that question. Slow = above it. Blank = unanswered. Limited data = missing time or fewer than 5 correct answers. Possible guesses are counted separately.','แยกข้อเว้นว่างและ Possible Guess ก่อน · เร็ว = ใช้เวลาไม่เกินค่าเฉลี่ยผู้ตอบถูก รวมคุณเมื่อตอบถูก · ช้า = ใช้เวลามากกว่า')}</div></div>
 ${picks.length?`<h2>Questions worth reviewing</h2><table><tr><th>${labelFor(['Question','Result','You','Correct mean'],['ข้อ','ผล','คุณ','เฉลี่ยผู้ตอบถูก']).join('</th><th>')}</th><th>Skill</th></tr>
 ${picks.map(j=>`<tr><td><b>${ref(j)}</b></td><td style="color:${color(j)}">${empty(j)?labelFor('Blank','ว่าง'):ok[j]?labelFor('Correct','ถูก'):labelFor('Incorrect','ผิด')}</td><td>${clock7(secs[j])}</td><td>${meanLabel(j)}</td><td>${skills[bank[j]]}</td></tr>`).join('')}</table>`:''}
 <div class="coach">${feedback}</div>
 ${bottom(3)}</div>`
}
const ref=j=>'M'+(j<22?1:2)+' Q'+(j%22+1)
const charts=['#f8ebed','#edc3ca','#db8996','#961931']
function report(page){
const items=data.items,ok=items.map(v=>v.ok),score=total(ok),m1=total(ok.slice(0,22)),m2=score-m1,blank=items.filter(v=>v.blank).length
const groups=arr=>arr.map((name,k)=>{const ids=range(44).filter(j=>(arr===skills?bank[j]:domain(bank[j]))===k),bad=ids.filter(j=>!ok[j]);return {name,k,bad,n:ids.length,right:ids.length-bad.length}})
const ds=groups(domains),sk=groups(skills),strong=ds.filter(g=>g.n).sort((a,b)=>b.right/b.n-a.right/a.n)[0],weak=ds.slice().sort((a,b)=>b.bad.length-a.bad.length)[0],lessons=sk.filter(g=>g.bad.length).sort((a,b)=>b.bad.length-a.bad.length)
const title=(n,name,sub)=>`<div class="hero"><div class="cap">${data.verbal?'SAT R&W / Marathon':'SAT Math / 7Days11Tests Pro Max'} <b>${['Student','Class','Time'][n-1]} Report &nbsp; / &nbsp; 0${n}</b></div><h1>${name}</h1><p>${escapeText(data.name)} &nbsp; / &nbsp; ${escapeText(data.title)} &nbsp; / &nbsp; ${sub}</p></div>`
const bottom=n=>`<div class="bottom cap">Checkpoint · ${data.verbal?'Marathon':'7Days11Tests Pro Max'} <b>0${n} / 03</b></div>`
const line=(g,cls)=>`<div class="${cls}"><span>${g.name}</span><span>${g.n?g.right+'/'+g.n:'—'}</span></div>`
const first=title(1,'Full-test score report','Module 1 + Module 2')+`<div class="inner">
<div class="stats">${stats([['RAW SCORE',score+' / 44'],['Accuracy',(100*score/44).toFixed(1)+'%'],['Module 1',m1+' / 22',22-m1+' missed'],['Module 2',m2+' / 22',22-m2+' missed']])}</div>
<h2>${score?labelFor('Strongest area · ','จุดแข็งของคุณคือ ')+strong.name+' ('+strong.right+'/'+strong.n+')':labelFor('Start with the fundamentals','เริ่มทบทวนจากทักษะพื้นฐาน')}</h2>
<p>${score===44?labelFor('You answered every question correctly.','ตอบถูกครบทุกข้อ'):weak.name+labelFor(' had the most missed questions (',' เป็นบทที่เสียคะแนนมากที่สุด (')+weak.bad.length+labelFor('). Start with ',' ข้อ) แนะนำให้เริ่มจาก ')+lessons[0].name}</p>
<div class="cols ${lessons.length>10?'compact':''}"><div class="rule"><h2>Results across all ${skills.length} skills</h2><div class="note">${labelFor('Correct / total · Review the skills highlighted in pink.','จำนวนข้อที่ถูก / จำนวนข้อที่สอบ · สีชมพูคือทักษะที่ควรทบทวน')}</div>
${ds.map(d=>line(d,'domain')+sk.filter(g=>domain(g.k)===d.k).map(g=>line(g,'skill'+(g.bad.length?' miss':''))).join('')).join('')}</div>
<div class="rule"><h2>Lessons to revisit</h2><div class="note">${labelFor(`${44-score-blank} incorrect · ${blank} blank`,`ตอบผิด ${44-score-blank} ข้อ · เว้นว่าง ${blank} ข้อ`)}</div>
${lessons.map(g=>`<div class="tip"><b>${g.name}</b><span>${g.bad.map(j=>ref(j)+(items[j].blank?labelFor(' (blank)',' (ว่าง)'):'')).join(' · ')}</span>${tips[g.k]}</div>`).join('')||labelFor('No missed questions.','ไม่มีข้อที่ต้องแก้ไข')}</div></div>${bottom(1)}</div>`
const scores=data.scores,below=scores.filter(x=>x<=score).length,miss=items.map(v=>v.miss)
const peak=Math.max(...range(45).map(n=>scores.filter(v=>v===n).length))
const x=v=>32+(v/44)*746,y=v=>155-v*Math.min(12,124/peak)
const plot=range(45).map(n=>{let count=scores.filter(v=>v===n).length;return (n%5===0||n===44?`<text x="${x(n)}" y="181" font-size="12" text-anchor="middle">${n}</text>`:'')+range(count).map(z=>`<circle cx="${x(n)}" cy="${y(z)}" r="${Math.min(4.3,56/peak)}" fill="${n===score&&z===count-1?'#0069c5':'#9d4c59'}"><title>${n}/44 · ${labelFor(`Students at this score · ${count}`,`${count} คน`)}</title></circle>`).join('')}).join('')
const py=y(scores.filter(v=>v===score).length-1),color=v=>charts[v/N<.125?0:v/N<.25?1:v/N<.5?2:3]
const second=title(2,'Class performance report',N+' students · Both modules')+`<div class="inner">
<div class="stats">${stats([['Class mean',(total(scores)/N).toFixed(1)+' / 44'],['Class median',(scores[Math.floor((N-1)/2)]+scores[Math.floor(N/2)])/2+' / 44'],['Score range',scores[0]+'–'+scores[N-1]],[labelFor('Your score',escapeText(data.name)),score+' / 44']])}</div>
<h2>Class score distribution</h2><div class="note">${labelFor('Each dot represents one student. Your score is blue. Maximum score is 44.','1 จุดแทนนักเรียน 1 คน · จุดสีน้ำเงินคือคุณ · คะแนนเต็ม 44')}</div>
<div class="scroll7"><svg viewBox="0 0 810 190" role="img" aria-label="${labelFor(`Your score is ${score} out of 44`,`คะแนนของคุณ ${score}${labelFor(' of ',' จาก ')}44`)}"><path d="M20 165H790" stroke="#c49a9e"/>${plot}<path d="M${x(score)} ${py-6} V22" stroke="#0069c5"/><text y="16" x="${Math.min(730,Math.max(80,x(score)))}" text-anchor="middle" fill="#0069c5" font-size="15" font-weight="700">You are here · ${score}/44</text></svg></div>
<p><b>${labelFor('Percentile','เปอร์เซ็นไทล์ที่')} ${Math.round(below/N*100)}</b> · ${below}${labelFor(' of ',' จาก ')}${N}${labelFor(' students (',' คน (')}${(below/N*100).toFixed(1)}%) ${labelFor(`scored ${score} or less.`,`ได้คะแนนไม่เกิน ${score} คะแนน`)}</p>
<div class="rule" style="margin-top:18px"><h2>Which questions did students miss?</h2><div class="note">${labelFor(`Number of incorrect or blank answers per question among ${N} students.`,`จำนวนคนที่ตอบผิดหรือเว้นว่างในแต่ละข้อ จากผู้ส่ง ${N} คน`)}</div>
<div class="flex legend">${charts.map((c,j)=>'<span><i class="swatch" style="background:'+c+'"></i>'+['<12.5%','12.5–<25%','25–<50%','≥50%'][j]+'</span>').join('')}</div>
${[0,1].map(m=>`<h3>Module ${m+1}</h3><div class="scroll7"><table class="heat"><tr><th>Question</th>${range(22).map(j=>'<th>'+(j+1)+'</th>').join('')}</tr><tr><td>Missed</td>${miss.slice(22*m,22*m+22).map(v=>'<td style="background:'+color(v)+';color:'+(v/N>=.5?'white':'inherit')+'">'+v+'</td>').join('')}</tr></table></div>`).join('')}</div>
<h2>Questions to reteach first</h2><table><tr><th>Question</th><th>Missed</th><th>Lesson focus</th><th>What to model</th></tr>
${range(44).filter(j=>miss[j]>0).sort((a,b)=>miss[b]-miss[a]).slice(0,3).map(j=>`<tr><td><b>${ref(j)}</b></td><td>${miss[j]}/${N}</td><td>${skills[bank[j]]}</td><td>${tips[bank[j]]}</td></tr>`).join('')}</table>${bottom(2)}</div>`
screen(`<div class="nav7"><button onclick="send('close')">← Tests</button><div class="flex"><button class="${page===1?'on':''}" onclick="report(1)">01 Student</button><button class="${page===2?'on':''}" onclick="report(2)">02 Class</button><button class="${page===3?'on':''}" onclick="report(3)">03 Time</button></div><button onclick="print()">Print / PDF</button></div>
<div class="sheet ${page===1?'':'printOnly'}">${first}</div><div class="sheet ${page===2?'':'printOnly'}">${second}</div><div class="sheet ${page===3?'':'printOnly'}">${timePage(items,ok,title,bottom)}</div>
<div class="tools7"><div class="nav7"><button ${data.released?'':'disabled'} onclick="send('answers')">View Answers ${data.released?'':'· Locked'}</button><button class="primary" onclick="report(${page%3+1})">${['Class Report →','Time Report →','Student Report →'][page-1]}</button></div><div class="note">${labelFor(`Based on ${N} students who completed both modules. Reopen the report for updated results.`,`สถิติจากผู้ส่งครบทั้งสอง Module จำนวน ${N} คน · เปิดรายงานใหม่เพื่อดูข้อมูลล่าสุด`)}</div></div>`)
}


Object.assign(window,{report,send,changeChart})
