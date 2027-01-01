import { studyPose } from './avatar-art.js?v=2';
// All positions are in the 620 x 440 illustration. Keep the desktop surface at y=338.
const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const group=(t,art,cls='')=>'<g transform="'+t+'" class="'+cls+'">'+art+'</g>';
const at=(x,y,art,s=1,r=0)=>group('translate('+x+' '+y+') rotate('+r+') scale('+s+')',art);
const ani=(cl,art,style='')=>'<g class="'+cl+'" style="'+style+'">'+art+'</g>';
const P=(d,f,s='none',w=2)=>'<path d="'+d+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'"/>';
const L=(d,s,w=2)=>P(d,'none',s,w);
const E=(x,y,a,b,f,s='none',w=2)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'"/>';
const C=(x,y,a,f,s,w)=>E(x,y,a,a,f,s,w);
const R=(x,y,a,b,f,r=0,s='none',w=2)=>'<rect x="'+x+'" y="'+y+'" width="'+a+'" height="'+b+'" fill="'+f+'" rx="'+r+'" stroke="'+s+'" stroke-width="'+w+'"/>';
const flash=(x,y,s=1,f='#fff9c0')=>at(x,y,P('M0-17Q2-2 12 0Q2 2 0 17Q-2 2-12 0Q-2-2 0-17Z',f),s);
const repeat=(xs,f)=>xs.map(f).join('');
const ink='#543132',cream='#fff3d1',maroon='#8a2638';
export const rooms = ['avatar', 'math', 'papers', 'seven', 'verbal'];
let sequence = 0;
export function sceneSVG(room, item, wide = false) {
const k = rooms.indexOf(room);
if (k < 0) throw new Error('Unknown avatar room');
const pet = studyPose(item);
const id = 'study' + (++sequence);

const ref=n=>'url(#'+id+'-'+n+')';
const grad=(n,a,b)=>'<linearGradient id="'+id+'-'+n+'" x2="0" y2="1"><stop stop-color="'+a+'"/><stop offset="1" stop-color="'+b+'"/></linearGradient>';
const glow=(n,a)=>'<radialGradient id="'+id+'-'+n+'"><stop stop-color="'+a+'"/><stop offset="1" stop-color="'+a+'" stop-opacity="0"/></radialGradient>';
const night=k===3;
const defs=grad('sky',night?'#3d457e':'#70cbd9',night?'#f89e88':'#ffefbd')+grad('wall',['#ffd392','#fff7da','#8d4332','#444276','#ffebca'][k],['#ffebc0','#f9c67f','#c88245','#b9777b','#e3af77'][k])+grad('wood',['#f5b16e','#edaa64','#c17947','#b16a55','#f1b56c'][k],['#ffdb90','#ffcd86','#edaa65','#e48f59','#ffe09a'][k])+grad('page','#fffdf1','#ffe1a5')+grad('lamp','#76be97','#236961')+glow('glow','#ffed91')+glow('sun','#fffddb')+glow('warm','#ffc771');
const sun=ref('sun'),warm=ref('warm'),shine=ref('glow');
function leaf(x,y,r,s,f) {
return at(x,y,P('M0 0C-26-15-17-50 0-58C18-51 24-17 0 0',f)+L('M0 0Q-4-25 0-43','#fff7c06b',2),s,r);
}
function flower(x,y,s,f='#fff8dd'){
return at(x,y,rep(6,i=>at(0,0,E(0,-8,5.1,7,f),1,60*i))+C(0,0,5,'#ffb422'),s)
}
function vine(x,y,h,s=1){
return at(x,y,ani('sway',L('M0-20Q-15 '+h*.5+' 4 '+h,'#55865e',3)+rep(Math.floor(h/19),i=>leaf(i>2?-6:-4,4+19*i,i%2?127:-123,Math.max(.28,.79-i*.052),['#4d8c58','#699941','#7ca94e','#3b825e'][i%4]))),s);
}
function plant(x,y,s,pot='#e87748',blossom=false){
const leaves=repeat([[-3,-45,-52,1.28],[-10,-64,-24,1.3],[10,-59,31,1.52],[9,-52,62,1.3],[0,-44,-11,1.3],[3,-47,20,1.05],[-1,-45,-77,.92]],([u,v,r,z],j)=>leaf(u,v,r,z,['#569963','#3d7856','#6d9952','#3a8364','#8fb445','#6ea348','#afd064'][j]));
return at(x,y,E(0,1,59,8,'#823a252f')+ani('plant',L('M-14-48L-29-87M13-45L23-96','#3b824c',4)+leaves+(blossom?flower(-29,-94,.94)+flower(8,-116,1.15)+flower(36,-88,.87):''))+P('M-39-55H39L30-8Q28 2 0 2T-30-8Z',pot)+P('M11-55H39L30-8Q27 3-3 2Q13-6 11-55','#7b2a253b')+R(-43,-62,86,14,'#fff4bd',4)+L('M-32-26q9 10 17 0t16 0t16 0t16 0','#fff1c5ad',3.5),s);
}
function cloud(x,y,s) {
return at(x,y,P('M-78 1Q-73-12-52-10Q-43-24-26-21C-16-57 31-51 35-20Q62-23 61-8Q84-7 84 2Z',night?'#ffd1e438':'#fff9e2e6'),s)
}
function sky(){
const town=rep(13,i=>{
 const h=44+i*23%49;
 return at(-5+i*51,283-h,R(0,0,56,h,['#fcb67e','#ffecbb','#fae1ad'][i%3])+P('M-4 0L9-14H46L60 0Z',i%2?'#af5842':'#da855d')+rep(3,j=>R(8+j*16,9,8,15,'#b27b61',1)+R(9+16*j,31,7,11,'#b18070',1)))
});
return R(0,0,620,288,ref('sky'))+C(160,94,126,sun)+C(160,94,38,'#fffdea')+ani('clouds',cloud(22,142,.8)+cloud(240,111,.64)+cloud(401,87,.87)+cloud(565,129,.92))+P('M0 198Q84 123 252 187T456 158T620 174V297H0Z','#82b2a1')+P('M0 203Q117 140 198 200T393 188T620 196V296H0Z','#72a378')+town+rep(27,i=>at(i*25,274,C(0,0,18+7*i%14,['#8faf63','#9cb954','#d4ce58','#609b5d'][i%4])+C(-6,-12,10,'#ffef8680')))+L('M57 106q6-6 13 1q5-8 12-5m8-10q5-6 10 0q4-7 10-5','#689ba4',2.6)
}
function lamp(x,y,s,f){
return at(x,y,L('M0-200V-5','#604039',4)+R(-9,-13,18,20,'#ad603a',4)+C(0,36,72,shine)+C(0,38,16,'#fff9bd')+P('M-48 38Q-41 2-9 1H9Q41 2 48 38Z',f)+P('M-25 33Q-23 8-9 4Q-35 7-42 34Z','#ffffff55')+R(-51,32,102,9,'#ffbd62',4)+R(-42,41,84,3,'#fff4a6',2),s)
}
function books(x,y,s){
return at(x,y,E(0,3,86,11,'#803a3340')+['#914250','#59928a','#de8445','#9c5244'].map((f,i)=>at(-i*4-(i%2)*9,-22*(i+1),R(-70,0,144-i*5,23,f,6)+R(-61,4,136-i*5,15,'#ffe5ac',3)+R(42-i*5,4,16,15,f,1)+L('M-45 9h72m-61 5h70','#dbad73',1.3),1,i%2?1:-2)).join(''),s);
}
function clock(x,y,s,dark=false){
 const frame=dark?'#7d414e':'#bc6345';
 return at(x,y,C(0,4,45,'#54292635')+C(0,0,44,frame)+C(0,0,38,cream,'#efa85a',2)+rep(12,i=>at(0,0,L('M0-29v-4',frame,3),1,i*30))+L('M-14-14L0 0L14-22','#413549',4)+ani('tick',L('M0 7V-28','#d85040',1.9))+C(0,0,4,'#f1874d'),s);
}
function coffee(x,y,s,blue=false){
 return at(x,y,E(2,0,69,9,'#853d2b4d')+E(0,-4,58,8,'#ffecb9')+L('M28-47Q67-62 55-32Q49-20 28-19',cream,10)+P('M-40-54H40L35-18Q31-4 0-4T-35-18Z',blue?'#739cb3':'#fff1c9')+P('M16-54H40L35-18Q31-4 0-4Q26-14 16-54','#70313631')+E(0,-54,40,8,'#fffce8')+E(0,-54,34,5,'#945338')+L('M-20-55q18-5 31 1t9-1','#ffd3a4',2)+P('M-3-19C-36-35-10-47-3-35C7-48 26-34-3-19Z',blue?'#fff9e1':'#d66047')+rep(3,i=>ani('steam',L('M'+(-17+16*i)+'-65q-13-12 1-25t-1-23','#fffae8',4),'animation-delay:-'+i*.9+'s')),s)
}
function pencils(x,y,s){
return at(x,y,E(0,2,50,6,'#7d452d38')+rep(4,i=>at(7*i-12,-24,R(-5,-109,10,109,['#ed8d41','#8e324a','#2b7575','#de5847'][i])+P('M-5-109L0-124L5-109','#ffe5aa')+P('M-2-119L0-125L2-119',ink),1,-18+i*12))+P('M-36-72H36L28-4Q0 5-28-4Z','#5e9e8e')+R(-38,-76,76,10,'#c2dfa0',4)+L('M-30-29Q0-23 30-29M-30-21Q0-15 30-21','#a7dbc1',3)+flash(1,-48,.73),s);
}
function glass(x,y,w,h){
return R(x-12,y-12,w+24,h+24,'#cf8c53',5)+R(x-8,y-8,w+16,h+16,cream,4)+'<svg x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" viewBox="'+x+' '+y+' '+w+' '+h+'">'+sky()+'</svg>'+R(x,y+h*.45,w,9,'#fff7df')+R(x+w*.32,y,9,h,'#fff7df')+R(x+w*.7,y,9,h,'#fff7df')+R(x-20,y+h+6,w+40,14,'#fff1bd',5)
}
function shelves(x,w){
const colors=['#bc5b4d','#30867b','#de9157','#f5bc73','#83505b','#779489','#56647c'];
return at(x,0,R(0,0,w,350,'#6d382f')+rep(4,j=>at(0,j*91-18,rep(Math.ceil((w-22)/21),i=>{
 const n=i*7+j*13, h=51+n%26,f=colors[(i+j*4)%7];
 return at(11+i*21,86-h,R(0,0,19,h,f,3)+R(2,1,3,h-3,'#fff3be24',2)+R(2,8,15,3,'#ffdf95',1)+R(2,h-10,15,2,'#f8cf91')+(n%3===0?flash(9,25,.4):R(5,16,10,14,'#fddca66b',1)),1,i%6===2?-6:0)
} )+R(0,86,w,12,'#914631')+R(0,84,w,5,'#e69554')+R(0,95,w,7,'#552a2550')))+R(0,0,11,339,'#a14c31')+R(w-8,0,9,339,'#cc743e'))
}
function couch(){
return R(-16,202,652,143,'#db794e',60)+R(-16,195,652,122,'#f4a069',60)+rep(3,i=>R(3+208*i,206,198,123,'#ffb980',35)+R(6+208*i,213,193,124,'#faaa71',32))+at(85,275,R(-53,-47,106,101,'#fdf0b8',20,'#ffe8b4',6)+flower(0,0,2.1,'#fffdf1'),1,-12)+at(518,282,R(-66,-60,132,116,'#73b3a0',22,'#a2caa3',5)+rep(5,i=>L('M-56 '+(-38+i*18)+'h112M'+(-42+i*21)+'-53v104','#f5ffc33d',6)),1,13)
}
let back=R(0,0,620,440,ref('wall')), front='';
if(k===0){
 back+=rep(16,i=>R(3+i*42,0,16,210,'#ffe9c156'))+glass(114,-22,395,235)+P('M109-6H202Q196 84 144 155L180 229H50Q106 109 83-9Z','#e6964e')+P('M112-6H171Q172 89 133 153L140 214H83Q128 100 112-6Z','#ffc063')+R(84,144,72,12,'#fff0be',6)+R(531,63,67,84,'#c67843',5)+R(536,68,57,74,'#fff1c8',3)+flower(564,104,1.5,'#e77e65')+vine(523,-12,135)+vine(559,-8,64,.85)+plant(27,269,1.24)+couch()+ani('shine',P('M150 0H207L370 338H210ZM245 0H268L515 338H443Z','#fff6ab3a'));
 front+=plant(59,378,.75,'#6aad99',true)+coffee(546,379,.81);
}
if(k===1){
 back+=glass(-11,-15,355,292)+R(359,37,294,224,'#a56b43',8)+R(365,42,283,213,'#efae68',6)+R(375,52,276,191,'#34786e',2)+R(381,54,246,185,'#398275')+R(351,248,285,13,'#ffd787',4)+R(501,236,32,6,'#fff3cb',3)+clock(394,63,.76);
 // Keep the equation below the pause control, including on narrow tablets.
 back+=L('M478 132V211H575ZM478 198h13v13M487 181Q504 185 510 210','#f3ffdecc',3)+P('M458 83v-11m-6 5h12M583 157l14-20m-17 2l20 16','#ffde8a','#ffde8a',3)
   +'<text x="526" y="117" text-anchor="middle" textLength="130" lengthAdjust="spacingAndGlyphs" fill="#e1efc9" font-size="24" font-family="Georgia" font-style="italic">a² + b² = c²</text>'
   +L('M496 224l55-2 10-1m-68 8h45','#fff7d0aa',2)+vine(19,0,114)+plant(71,281,.75)+ani('shine',P('M85 0H123L348 333H203ZM198 0H221L463 333H403Z','#ffffbb44'));
 front+=books(80,385,.98)+pencils(548,380,.95);
}
if(k===2){
 back+=shelves(-8,198)+shelves(429,198)+R(187,-10,244,322,'#77402e',12)+P('M202 300V151A108 108 0 0 1 418 151V300Z','#ffca72','#c5743c',9)+C(310,171,143,sun)+R(304,43,12,251,'#a25631')+R(200,145,221,10,'#ab5c32')+L('M310 150l-72-77M310 150l77-77','#b15b34',6)+lamp(175,46,.96,'#407565')+lamp(443,46,.96,'#407565')+vine(599,0,153)+vine(14,-7,96)+C(310,255,260,warm);
 front+=books(549,376,1.01)+books(553,294,.79)+E(79,374,70,10,'#7a332d4d')+R(70,256,12,109,'#9a4c34',5)+R(75,253,5,111,'#ffca6b',2)+E(76,365,52,11,'#ba6331')+E(76,361,42,7,'#f6b951')+C(79,285,101,shine)+L('M119 269v55','#59312a',1.8)+C(119,326,5,'#771e2a')+P('M9 267Q9 206 76 209Q146 209 146 267Z',ref('lamp'),'#655135',4)+R(6,263,143,11,'#ffc566',5)+R(25,273,103,6,'#fff7c5',3)+L('M28 246Q39 226 73 224','#c5f3ad',4);
}

if(k===3){
 back+=R(0,0,620,286,ref('sky'))+rep(42,i=>C(i*233%613,i*17%156,.9+i%2,'#ffffd5bc'))+C(471,89,115,shine)+P('M494 107A34 34 0 1 1 458 57A31 31 0 0 0 494 107','#fff4c7')+rep(6,i=>ani('twinkle',flash(44+i*88,52+31*i%83,.4+(i%2)/4),'animation-delay:-'+i*.65+'s'))+ani('clouds',cloud(90,153,.91)+cloud(488,161,.63))+P('M0 206Q85 147 222 205T381 192T620 184V291H0Z','#8d6280');
 back+=rep(19,i=>at(i*35-12,186+i*37%63,R(0,0,39,111,i%2?'#554767':'#58487f')+rep(14,j=>R(6+16*(j%2),9+13*(j>>1),7,7,(i*17+j)%3?'#fad480':'#423965',1))));
 back+=R(0,88,640,139,'#59468525')+R(0,260,620,20,'#4b385e')+R(0,278,620,10,'#ffb282')+R(0,288,620,56,'#705076')+L('M193 0V262M418 0V262M603 0V262M12 0V262M0 146H620','#513958',11)+L('M199 0V252M412 0V256M610 0V257M19 0V262','#eda093',2)+vine(620,0,135)+vine(577,-25,100,.7)+plant(550,279,.75,'#bc6972');
 front+=E(65,378,63,8,'#49314960')+L('M68 359L23 275L91 183','#514063',17)+L('M73 357L29 275L96 183','#da5473',6)+C(23,274,16,'#832d51')+C(23,274,7,'#f6aa7d')+R(9,354,116,24,'#833657',12)+R(18,352,92,12,'#de6070',7)+P('M80 220L82 403H273L161 174Z','#ffc56545')+C(120,255,142,warm)+at(103,192,C(0,24,17,'#fff2b2')+P('M-49 23Q-43-22 0-24Q45-24 49 23Z','#ce424e')+R(-53,17,106,12,'#f36c52',4)+R(-45,29,90,5,'#fff8bb',2)+L('M17-12Q30-7 34 1','#ff9f73',5),1.03,-26)+at(547,316,E(0,55,68,9,'#6734455a')+L('M-21 27L-39 54M21 27L39 54','#562d40',9)+P('M-59-22Q-60-64-18-54ZM59-22Q60-64 18-54Z','#f74e46','#732435',3)+R(-7,-60,14,21,'#ffb92b',4)+clock(0,0,1.08,true),1.04,5);
}
if(k===4){
 back+=glass(179,4,361,252)+R(0,36,162,192,'#905338')+R(7,48,148,172,'#397669')+R(12,56,137,159,'#347268')+'<text x="80" y="120" text-anchor="middle" font-weight="bold" fill="#fff2ce" font-size="24" font-family="Georgia" font-style="italic">Café</text>'+L('M29 134q47-8 108-1m-87 6h61M38 163h66m18 0h8m-92 12h46m33 0h13m-92 15h58m24 0h10','#ffefcd',2)+plant(93,322,1.25,'#cf8053',true)+vine(534,0,178)+vine(601,0,122)+vine(24,-4,150,.83)+lamp(445,70,.88,'#da7c4b')+rep(12,i=>R(-23+56*i,-48,56,108,i%2?'#409588':'#fff3cd',24)+R(-23+56*i,-19,56,51,i%2?'#72bb97':'#fffde4'))+ani('shine',P('M354 60H429L230 340H116ZM457 60H472L287 340H258Z','#fffea743'));
 front+=coffee(86,387,1.19,true)+plant(561,373,.98,'#c96645',true)+flower(489,394,1)+flower(468,402,.55,'#ffe392');
}
let light=rep(8,i=>ani('mote',C((i%2?478:46)+(i*41)%109,165+37*i%144,2+i%3,'#fffae3ce'),'animation-delay:-'+i*.63+'s'));
const edge='#4a3030',fur=pet.fur,sleeve=pet.sleeve;
// The head and collar share a pivot. Leave extra room beside the raised paw.
const longEars = ['spaniel', 'poodle', 'dachshund'].includes(item.coat);
const center = k === 0 ? (longEars ? 284 : 294) : 310;
const torso = at(center - 145,51,pet.top,1.45);
const head = at(center - 145,51,ani('head',pet.face.replaceAll('furXX',id+'fur')),1.45);
const desk=R(0,337,620,111,ref('wood'))+R(0,337,620,5,'#ffeab7')+rep(7,i=>R((137*i+15)%562,348+(i*23)%92,74+i*9,2.5,i%2?'#ffeaaf69':'#b76a383d',2))+E(310,362,158,18,'#893b2430');
const paw=(x,y,s=1,r=0)=>at(x,y,P('M-28 4C-29-31 28-32 29 3C30 22 15 20 12 18Q0 23-11 18C-20 21-28 16-28 4Z',fur,edge,3.8)+L('M-11 18q-3-7 1-11M12 18q2-8-1-11',edge,2.5)+P('M-18-9Q-9-21 6-16Q-9-14-18-9','#fff7de85'),s,r);
// Low, bent sleeves sit behind the face. Only the paws and forearms reach over the desk.
const shade='#61232930';
const cuff=(x,y,r)=>at(x,y,R(-23,-6,46,14,sleeve,6,edge,3.7)+L('M-14 1H14','#ffe5a4',3),1,r);
const restSleeve=P('M-43 0C-50-19-56-52-79-49C-103-46-110-18-101 2Z',sleeve,edge,4)
  +P('M-101-2Q-91-21-55-15L-47 1Z',shade);
const restingPaw=(x,y)=>E(x,y+16,33,6,'#83372a38')+cuff(x-2,y-22,-5)+paw(x,y,.94,-3);
let sleeves='', action='';
if(k===0){
 sleeves=at(center,340,restSleeve+P('M49 0Q51-40 69-48Q92-58 117-26L125 0Z',sleeve,edge,4));
 const palm=P('M-16 16C-31 10-32-9-22-13Q-20-25-11-22Q-4-35 6-25Q19-30 20-16C35-13 30 9 16 16Z',fur,edge,3.8)
   +E(-16,-5,4.5,6,'#ed827d')+E(-6,-14,4.5,6,'#ed827d')+E(7,-14,4.5,6,'#ed827d')+E(17,-4,4.5,6,'#ed827d')
   +P('M-11 6Q-14 2-6-4Q0-12 7-4Q19 7 9 8Q4 7 0 7Q-7 10-11 6','#ed7779');
 const raised=P('M-29-2Q-20-24 5-34L40-16Q38 9 21 21C-7 40-39 20-29-2Z',sleeve,edge,4)
   +P('M-28 7Q-11 27 14 15Q27 9 37-6Q29 18 15 23Q-19 35-28 7',shade);
 const wave=ani('wave',palm+cuff(0,15,0)+ani('wiggle',L('M31-22q8 3 11 12m-6-25q13 4 19 18','#fff9db',4)));
 const elbowY = longEars ? 332 : 324;
 action+=restingPaw(center-72,342)+E(409,elbowY+27,36,6,'#83372a38')
   +at(407,elbowY,ani('greeting',raised+at(32,-42,wave,1,30)));
 action+=ani('twinkle',flash(163,166,1.12)+flash(486,235,.72))+ani('twinkle',flash(146,191,.57)+flash(457,159,1.06),'animation-delay:-1.1s')+at(120,395,R(-28,-25,92,49,'#fff6dd',3)+R(-24,-21,84,37,'#ffb49b',1)+flower(18,-2,.99)+R(-2,-31,42,12,'#f8de6ca8',1),.8,-9);
}
if(k===1||k===2){
 const lib=k===2,hue=lib?'#206365':maroon;
 const sleeveSide=P('M-66 7C-71-59-106-56-120-27Q-126-14-123 7Z',sleeve,edge,4);
 sleeves=at(center,338,sleeveSide+group('scale(-1 1)',sleeveSide));
 action+=E(310,399,147,15,'#7e342f4a');
 const book=P('M-128-17Q-75-42 0-6Q76-42 128-17L117 75H-117Z',ref('page'),'#ad663e',2.8)+L('M-119-15Q-70-32 0-1Q69-32 120-15','#edba7f',2);
 const cover=P('M-7 10L-129-17Q-136-18-136-11L-121 85L-10 99H10L121 85L136-10Q137-17 129-17L8 10Z',hue,'#4e2931',4)+P('M7 11L132-15L118 83L10 96Z','#fff8bf15')+R(-11,8,22,92,lib?'#2b4f50':'#65162d',4)+L('M-9 18H9M-9 87H9M-120-4L-21 17M22 17L121-4M-105 75L-21 86M22 86L104 75','#ffc762',3)+P('M61 89L58 110L71 100L81 105L84 86Z','#ffb42e')+(lib?E(68,42,24,26,'none','#ffde99',2)+flash(68,42,1.12,'#ffd96d')+flash(-64,43,1.1,'#ffd96d'):at(-68,40,R(-20,-17,40,34,'#ffbd29',9)+L('M-10-1l7 7 13-14',ink,5),1,9));
 const turning=lib?ani('flip',P('M0-3Q60-67 123-43L111 50Q49 41 0 76Z',ref('page'),'#c57b47',2)+L('M18-8Q52-36 102-33M18 1Q52-25 100-23','#e9b67b',3)):'';
 action+=at(310,304,ani('volume',book+turning+cover+paw(-125,19,.84,-73)+paw(125,19,.84,73)),lib?1.04:.98);
 action+=ani('twinkle',flash(478,171,.82)+flash(163,198,.6));
}
if(k===3||k===4){
 const cafe=k===4;
 const sheet=P('M186 340L433 340L475 416L146 416Z','#782b3345')+P('M183 336H436L468 409L456 414H160L149 409Z',cafe?'#b5534e':'#75434d',ink,2)+P('M187 331Q275 321 309 337Q346 320 433 331L462 400Q357 392 309 407Q257 393 157 400Z',ref('page'),'#c47751',2)+L('M309 337V404','#dca76f',3);
 const rules=cafe?rep(7,i=>L('M'+(198-4*i)+' '+(339+8*i)+'q72-4 '+(99+4*i)+' 4M320 '+(343+8*i)+'q18-7 '+(92+4*i)+'-4','#e4b997',1.6)+E(308,340+i*9,5,2,'#8c4345'))+L('M236 353q6 3 14-3t11 2q7-2 20 0M232 363l47-3M221 370l64-1M216 379l41-2M329 351q7-7 30-4','#806a66',2.6)+P('M213 332L201 352L219 345L229 351L235 331Z','#e98f71'):L('M225 382L272 347L279 381ZM270 381v-6h8M242 362h-13M235 356v13M245 388h15M252 386l4 8M329 346h35m-33 6h26','#7b6780',2.2)+C(251,366,27,'none','#d67270',2.1);
 const pen=at(0,0,P('M-7-22L0 0L7-22Z','#f6c67a',edge,2)+P('M-3-8L0 0L3-8Z',edge)+R(-7,-118,14,97,cafe?'#56ac97':'#ffbe27',2,edge,2.6)+R(-6,-127,12,13,'#f28871',4,edge,2.8)+R(-8,-118,16,8,cream,1,edge,2)+L('M-3-109v80','#fffabc',2.6),.85,44);
 sleeves=at(center,340,restSleeve+P('M48 1Q52-44 81-49C107-52 118-23 107 3Z',sleeve,edge,4));
 const hand=at(344,366,ani('write',P('M39-49Q57-71 76-59Q93-48 76-32Q69-24 45-23Z',sleeve,edge,4)
   +cuff(51,-41,58)+pen+paw(31,-30,.92,-31)));
 action+=sheet+rules+ani('scrawl',L('M326 368l8-6q-2 8 6 3l5-5q-1 7 6 3l6-5q-1 9 5 5l10-3',cafe?'#856464':'#69537c',2.7))+restingPaw(238,344)+hand+at(119,412,R(-22,-9,48,19,'#d76457',5)+R(-26,-10,31,20,'#ffede3',5),.91,7);
}
// Extend only the scenery on wide dashboard banners so the animal keeps its proportions.
let wings = '';
if (wide) {
  wings = R(-900,0,2420,440,ref('wall')) + R(-900,337,2420,105,ref('wood')) + R(-900,337,2420,5,'#ffeab7');
  if (k===2) {
    wings += '<defs><g id="'+id+'-shelves">'+shelves(0,221)+'</g></defs>'
      + rep(4,i=>'<use href="#'+id+'-shelves" x="'+(-220*(i+1))+'"/><use href="#'+id+'-shelves" x="'+(620+220*i)+'"/>');
    wings += vine(-75,-12,163) + lamp(766,44,1,'#90724b') + plant(796,390,1.3,'#578665');
  } else if (night) {
    wings += R(-900,0,2420,286,ref('sky')) + rep(30,i=>C(i*257%2140-730,i*17%154,2,'#fff6d0'))
      + rep(36,i=>at(i*36-305,186+i*37%63,R(0,0,39,111,i%2?'#554767':'#58487f')+rep(10,j=>R(6+16*(j%2),9+13*(j>>1),7,7,(i*17+j)%3?'#fad480':'#423965',1)))) + R(-900,260,2420,22,'#4b385e') + vine(725,0,148) + books(723,383,1.1);
  } else {
    wings += vine(767,0,139) + lamp(723,65,.9,'#e18755')
      + plant(783,370,1.4,'#61a78a') + books(-136,374,1.25);
    if (k===4) wings += rep(6,i=>R(649+56*i,-48,56,108,i%2?'#409588':'#fff3cd',24));
  }
}

return '<svg aria-hidden="true" viewBox="0 0 620 440" class="world world'+k+'" stroke-linejoin="round" stroke-linecap="round"><defs>'+defs+'</defs>'+wings+back+light+torso+sleeves+head+desk+front+action+'</svg>';
}
