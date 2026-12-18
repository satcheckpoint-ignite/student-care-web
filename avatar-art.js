// Checkpoint illustrations. Each portrait is drawn on a 100 by 100 canvas.
export const portraits=[];
const ink='#412933',wh='#fffaf0',rose='#ff9a88',gold='#ffbe36',cream='#ffedcf';
const mirror=s=>s+'<g transform="translate(100 0) scale(-1 1)">'+s+'</g>';
const path=(d,c,extra='')=>`<path d="${d}" fill="${c}" ${extra}/>`;
const line=(d,c=ink,w=2.4)=>path(d,'none',`stroke="${c}" stroke-width="${w}"`);
const oval=(x,y,rx,ry,c)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
const circ=(x,y,r,c)=>oval(x,y,r,r,c);
const rect=(x,y,w,h,r,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
const star=(x,y,r,c)=>`<g transform="translate(${x} ${y}) scale(${r/10})">${path('M0-10Q1-1 9 0Q1 1 0 10Q-1 1-9 0Q-1-1 0-10',c)}</g>`;
const head=(c)=>path('M10 58C10 37 25 22 50 22S90 37 90 58Q92 88 50 89Q8 88 10 58Z',c);
const ears=(c,a,r=14,y=29,x=23)=>mirror(circ(x,y,r,c)+circ(x,y,r*.61,a));
const points=(c,a)=>mirror(path('M13 50Q6 4 17 10Q32 15 40 34Z',c)+path('M18 39Q14 14 20 20L32 32Z',a));
const bib=(c=wh)=>path('M12 58Q33 52 50 68Q66 52 88 58Q90 87 50 87Q12 86 12 58',c);
const tuft=(c)=>path('M36 27Q34 16 47 13L45 21Q50 13 61 15L55 25Z',c);
const dotEye=(x=33,y=56,c=ink,r=4.2)=>mirror(oval(x,y,r,r*1.26,c)+circ(x-1,y-2,r*.32,'white'));
const joy=(x=33,y=56,c=ink)=>mirror(line(`M${x-4} ${y+1}q4-7 8 0`,c,3));
const smile=line('M44 69q6 7 12 0',ink,2.7);
const grin=path('M42 68Q50 66 58 68C57 81 43 81 42 68',ink)+path('M45 74Q50 70 55 74Q50 80 45 74',rose);
const nose=path('M44.5 64Q44 61 50 61T55.5 64Q50 72 44.5 64',ink)+line('M50 66v3q-4 6-9 1m9-1q4 6 9 1',ink,2.1);
const muzzle=(c=wh)=>oval(50,69,16,12,c)+nose;
const cheek=(c=rose,x=25,y=66)=>mirror(oval(x,y,6,3.4,c));
const brow=(c=cream)=>mirror(oval(32,43,5,2.5,c));
const bird=path('M41 64Q43 58 50 58T59 64L51 71Q50 72 49 71Z','#fb9728');
const black='#3b3b4a', rust='#ae553d', pink='#ffb7b4', lilac='#bda1ed';
const palettes=['#ffe9d6','#fbe3ed','#fff1c6','#f8e6d8','#dcf1e6','#ffe7dd','#f0e9fc','#d9ecfc','#ffebcf','#e3ecff','#f9e5eb','#ffebce','#dff3f1','#fff1cf','#d8f1ed','#ffe6e4'];
function portrait(id,name,en,color,base,opts={}){
 const {x=33,y=56,eye=ink,r=4.2,mouth=nose,blush=cheek(),front='',bg=palettes[portraits.length%16]}=opts;
 const face=base+blush+`<g class="avatar-eyes">${dotEye(x,y,eye,r)}</g><g class="avatar-joy">${joy(x,y,eye)}</g>`+mouth+front;
 portraits.push({id,name,en,color,face,bg});
}
const fox='#f88036';
portrait('fox','จิ้งจอก','Fox',fox,mirror(path('M12 46Q7 21 13 7Q15 3 20 6Q38 16 42 32Z',fox)+path('M16 36Q13 23 17 14Q28 18 34 35Z','#873637')+path('M17 29L23 34L22 26L30 33L26 40Z',wh))+path('M13 47Q21 23 46 23L41 17Q53 16 59 24Q82 27 88 49L96 45L92 56L99 55Q91 84 50 90Q9 84 1 55L8 56L4 45Z',fox)+path('M3 58Q29 48 50 67Q71 48 97 58Q83 87 50 90Q17 87 3 58',wh)+brow(),{blush:cheek('#ffa685',23,66),mouth:path('M43 64Q42 61 50 61T57 64Q54 70 50 70T43 64',ink)+line('M50 69q-4 7-10 2m10-2q4 7 10 2',ink,2.3)});
portrait('rabbit','กระต่าย','Rabbit','#fff8f3',mirror(oval(31,30,11,29,'#fffbf5')+oval(31,27,5.8,20,pink))+path('M10 61Q10 34 50 34T90 61Q91 91 50 91T10 61','#fffbf5'),{y:60,mouth:oval(50,66,4,3,'#cf706d')+line('M50 69q-3 7-8 3m8-3q3 7 8 3'),blush:cheek(rose,24,70),bg:'#f5d6e4'});
const whisk=mirror(line('M18 63L5 59M19 69L6 72','#743a30',2));
portrait('cat','แมวส้ม','Ginger cat','#ffb142',points('#ffb142','#fc8573')+head('#ffb142')+mirror(path('M13 49L24 53L12 56M34 25L40 38L41 23','#d9712a'))+path('M45 22L50 36L55 22','#d9712a')+bib(cream),{front:whisk});
portrait('bear','หมีน้ำผึ้ง','Honey bear','#b77552',ears('#b77552','#804331')+head('#b77552'),{mouth:muzzle(cream),blush:cheek('#f49c83')});
portrait('panda','แพนด้า','Panda',black,ears(black,black,15)+head(wh)+mirror(oval(32,56,12,14,black)),{eye:'#241c2b',r:5,blush:cheek(pink,20,67)});
portrait('deer','กวาง','Deer','#db915c',mirror(line('M32 32L24 18L26 6M24 17L14 12L12 6','#744638',6)+path('M25 49Q1 45 1 23Q22 22 31 34','#db915c')+path('M21 42Q10 38 8 30Q19 30 26 36',pink))+head('#db915c')+mirror(circ(37,37,3,wh)+circ(28,42,2.5,wh))+circ(50,32,3,wh),{mouth:muzzle()});
const birdEyes=(c=wh)=>mirror(circ(33,52,16,c));
portrait('owl','นกฮูก','Owl','#93624b',mirror(path('M12 49L11 12L42 29','#93624b'))+head('#93624b')+oval(50,72,22,15,'#d79d68')+birdEyes(cream),{y:52,r:6,mouth:bird});
const pbody=(c)=>path('M12 58Q12 13 50 13T88 58Q93 91 50 91T12 58',c)+path('M18 60Q20 29 37 33Q47 34 50 44Q53 34 63 33Q80 29 82 60Q85 86 50 86T18 60',wh);
portrait('penguin','เพนกวิน','Penguin','#38476c',pbody('#38476c'),{mouth:bird});
portrait('dog','ชิบะ','Shiba','#e79a4f',points('#e79a4f','#ae593c')+head('#e79a4f')+bib()+brow(),{mouth:muzzle()});
portrait('husky','ฮัสกี','Husky','#7584a3',points('#7584a3','#e9aba8')+head('#7584a3')+path('M12 60Q16 33 30 37Q41 38 47 54L50 39L53 54Q59 38 70 37Q84 33 88 60Q86 87 50 87T12 60',wh),{eye:'#375d7d'});
portrait('hamster','แฮมสเตอร์','Hamster','#ecb574',ears('#ecb574',pink,12,27,22)+head('#ecb574')+oval(50,65,17,22,wh)+mirror(circ(28,69,19,wh)),{mouth:rect(46,70,8,9,2,'#ebd6b5')+nose});
portrait('puppy','เจ้าตูบ','Puppy','#fae3b9',head('#fae3b9')+mirror(path('M31 25Q17 14 8 33Q-3 61 11 64Q20 65 23 47Z','#8b4f3d'))+oval(34,53,12,13,'#cb824f'),{mouth:rect(45,67,10,13,5,'#eb766d')+nose});
portrait('tux','แมวทักซิโด','Tuxedo cat',black,points(black,pink)+head(black)+path('M14 66Q45 67 50 40Q55 67 86 66Q72 89 50 89T14 66',wh)+mirror(oval(32,54,10,12,'#ffe6a1')),{y:54,x:32,front:whisk});
portrait('chick','ลูกเจี๊ยบ','Chick','#ffce45',tuft('#ffb72f')+head('#ffce45')+oval(50,76,22,12,'#ffe390'),{mouth:bird});
portrait('frog','กบน้อย','Frog','#79bd70',head('#79bd70')+mirror(circ(30,33,18,'#79bd70')+circ(30,34,12,wh))+oval(50,76,33,12,'#ceeb9e'),{x:30,y:35,mouth:line('M34 58Q50 69 66 58'),blush:cheek('#fda5a0',21,56)});
portrait('duck','เป็ดน้อย','Duck','#fff9ef',head(wh)+tuft(wh)+path('M27 27Q27 13 50 12T74 27Z','#528fbd')+rect(22,24,57,7,3,'#34679d')+star(50,20,6,gold),{mouth:oval(50,65,15,8,'#ff9f38')+line('M39 65Q50 68 61 65','#df7226',1.7)});

const mane=Array.from({length:12},(_,i)=>circ(50+32*Math.cos(i*Math.PI/6),52+32*Math.sin(i*Math.PI/6),15,'#c06435')).join('');
portrait('lion','สิงโต','Lion','#ffc34d',mane+ears('#ffca5c','#dd8653',9,30,27)+circ(50,55,32,'#ffc34d'),{mouth:muzzle(cream)});
portrait('tiger','เสือโคร่ง','Tiger','#ff9d32',ears('#ff9d32',ink,12,26,22)+head('#ff9d32')+bib()+mirror(path('M15 40L28 47L12 46M10 52L23 57L10 58M32 26L41 39L40 23Z',ink))+path('M44 22L50 39L56 22',ink),{mouth:muzzle(),front:whisk});
portrait('koala','โคอาลา','Koala','#99aabc',ears('#99aabc','#ffd1c4',19,34,21)+head('#99aabc')+tuft('#99aabc'),{mouth:oval(50,61,8,11,ink)+line('M45 75Q50 79 55 75')});
portrait('elephant','ช้าง','Elephant','#9da1d7',ears('#969acb','#f1b5ce',22,47,22)+head('#aaaee1'),{mouth:mirror(path('M38 68L29 80Q38 84 46 71Z',wh))+line('M50 60Q47 98 65 83','#888ec2',15)+line('M46 65h8m-8 7h7','#646da4',2)});
portrait('monkey','ลิงน้อย','Monkey','#a26442',ears('#a26442','#f8bc85',14,55,16)+head('#a26442')+tuft('#a26442')+path('M17 59Q16 26 50 43Q84 26 83 59Q82 84 50 84T17 59','#ffdaa8'),{mouth:grin});
portrait('giraffe','ยีราฟ','Giraffe','#ffc454',mirror(line('M33 31L29 10','#edaa3e',6)+circ(29,10,7,'#995938')+path('M30 43Q6 45 5 26Q19 21 32 34','#ffc454'))+head('#ffc454')+mirror(oval(18,47,5,7,'#a76036')+circ(39,33,6,'#a76036')),{mouth:oval(50,71,24,15,'#ffd5b3')+mirror(circ(42,66,2.6,ink))+line('M45 76q5 5 10 0')});
portrait('zebra','ม้าลาย','Zebra','#fbf6ee',points(black,pink)+tuft(black)+head(wh)+mirror(path('M16 39L31 46L12 46M11 51L23 57H10M29 27L39 41L36 24',black))+path('M43 22L50 39L57 22',black),{mouth:oval(50,72,22,15,black)+mirror(circ(43,68,2.5,'#b6bdcc'))+line('M45 76q5 5 10 0',wh)});
portrait('hippo','ฮิปโป','Hippo','#bfa6d7',ears('#bfa6d7','#ec9dab',10,26)+head('#bfa6d7')+mirror(rect(33,76,10,15,4,wh)),{y:46,mouth:oval(50,68,35,17,'#e3c2e2')+mirror(circ(37,63,4,'#875c90'))+smile,blush:cheek(pink,19,53)});
portrait('redpanda','แพนด้าแดง','Red panda',rust,points(wh,ink)+head('#c65b38')+mirror(path('M12 55Q24 46 38 74L29 81Q15 76 12 55',wh)+oval(32,41,8,4,wh)+oval(34,60,8,11,'#7d3a2b')),{mouth:muzzle(),eye:'#231c2a'});
portrait('raccoon','แรคคูน','Raccoon','#9197a0',points('#9197a0',black)+head('#9197a0')+bib()+mirror(path('M11 58Q26 32 46 52Q43 72 27 69Q16 65 11 58',black))+path('M44 33L50 57L56 33',wh),{eye:'#20182a',blush:cheek(pink,21,68),mouth:muzzle()});
portrait('squirrel','กระรอก','Squirrel','#ca7b41',points('#ca7b41','#78432e')+head('#ca7b41')+path('M42 23L46 51L50 31L54 51L58 23',cream)+mirror(circ(26,66,17,'#ffdbab')),{mouth:oval(50,68,14,10,'#ffdbab')+rect(45,70,10,9,2,wh)+nose});
portrait('bat','ค้างคาว','Bat','#78669e',mirror(path('M26 58L1 36L3 71Q9 65 16 77L23 72Z','#584c78'))+points('#736596',pink)+head('#78669e'),{mouth:grin+mirror(path('M43 68L48 69L46 74Z',wh)),eye:'#251f37'});
portrait('hedgehog','เม่น','Hedgehog','#a16c46',path('M6 76L10 63L1 57L12 48L5 34L22 32L21 15L37 21L43 6L56 18L68 7L73 24L89 20L87 38L99 44L91 57L98 69Q89 91 50 92Q23 92 6 76','#935635')+path('M14 62Q15 24 50 43Q86 24 86 62Q86 88 50 88T14 62','#ffdeb6'),{mouth:nose});
portrait('sloth','สลอธ','Sloth','#aa8060',head('#aa8060')+oval(50,58,35,26,cream)+mirror(path('M15 62Q26 38 38 47Q51 61 23 74Q14 69 15 62','#a06e4e')),{mouth:nose});
portrait('rhino','แรด','Rhino','#98a9b4',points('#98a9b4','#e6b4a8')+head('#98a9b4')+oval(50,71,27,15,'#bcccd0')+path('M40 65L51 36Q53 50 60 65Q51 71 40 65',wh),{mouth:mirror(circ(37,69,3,'#6d7c90'))+line('M44 76q6 4 12 0')});
portrait('croc','จระเข้','Crocodile','#77b88a',mirror(circ(33,36,14,'#77b88a'))+rect(18,29,64,53,22,'#77b88a')+rect(10,53,80,35,15,'#a6d677')+mirror(circ(40,61,2.5,'#4a8851')),{y:40,mouth:line('M17 70Q50 76 83 70','#33624c')+mirror(path('M25 72h9l-4 10Z',wh)),blush:cheek(pink,20,64)});
const sea='#66b5dd',coral='#ff8162';
const fins=(c)=>mirror(path('M16 56Q-6 63 4 74L20 68Z',c));
portrait('whale','วาฬ','Whale',sea,line('M50 33Q50 14 33 12M50 29Q52 14 64 14M50 28V8',sea,5)+fins(sea)+head(sea)+oval(50,76,30,12,'#ddf6ff'),{mouth:smile});
portrait('shark','ฉลาม','Shark','#6994c6',path('M31 35L55 4L63 31Z','#577bab')+fins('#577bab')+head('#6994c6')+bib(),{mouth:path('M36 66Q50 63 64 66Q50 89 36 66',ink)+path('M38 66L43 71L47 66L51 72L55 66L59 71L62 66',wh)});
portrait('orca','ออร์กา','Orca',black,path('M28 28Q35 5 57 6L56 28Z',black)+fins(black)+head(black)+bib()+mirror(oval(25,45,9,6,wh)),{eye:'#181222',mouth:smile});
const legs=(c)=>mirror(line('M27 62L8 58M28 67L10 70M31 71L16 81',c,5));
portrait('crab','ปูแดง','Crab',coral,legs('#ea6048')+mirror(path('M22 56C-4 49-6 20 10 13L15 28L22 14Q40 33 19 40L30 53','#f65a47')+circ(36,33,11,coral)+circ(36,34,8,wh))+oval(50,60,34,24,coral),{x:36,y:35,mouth:line('M43 56Q50 65 57 56'),blush:cheek(pink,29,59)});
portrait('octopus','หมึกน้อย','Octopus','#ee7a94',mirror(line('M45 65Q22 92 11 72M48 71L38 87','#ee7a94',12))+oval(50,49,35,32,'#ee7a94')+mirror(circ(30,34,3,'#ffb9bd')),{y:48,mouth:circ(50,60,7,'#bf4265')+circ(50,60,3.4,ink)});
portrait('squid','หมึกกล้วย','Squid','#f5ab9e',mirror(line('M29 61L21 83M43 65L40 88','#de8c8e',9))+path('M13 47Q36 12 50 8Q64 12 87 47L76 52L79 73Q50 80 21 73L24 52Z','#ffc0a8')+mirror(oval(34,49,10,12,wh)),{x:34,y:49,mouth:line('M45 61q5 6 10 0')});
portrait('jelly','แมงกะพรุน','Jellyfish',lilac,mirror(line('M27 58Q17 72 27 86M43 55Q32 79 44 92','#ad84db',6))+path('M9 60Q10 15 50 15T91 60Q90 77 72 68Q61 79 50 69Q39 79 26 68Q9 77 9 60',lilac)+oval(34,30,8,4,'#e3d3ff'),{y:44,blush:cheek(pink,24,54),mouth:line('M44 55q6 7 12 0')});
portrait('starfish','ดาวทะเล','Starfish','#ff946a',path('M40 26Q50-10 60 26L64 37L87 37Q107 38 88 53L73 64L78 82Q82 101 64 88L50 78L34 90Q16 101 22 81L27 64L9 50Q-5 36 15 37H36Z','#ff946a')+circ(50,29,3,cream)+mirror(circ(17,45,2.5,cream)),{x:37,r:3.7,mouth:smile,blush:cheek(pink,32,64)});
portrait('clownfish','ปลาการ์ตูน','Clownfish','#ff893c',mirror(path('M20 49Q-5 32 4 64L20 72',ink)+oval(11,57,7,11,coral))+head(ink)+oval(50,56,37,30,'#ff8538')+mirror(path('M23 35Q13 55 23 77L28 81Q21 54 30 31',wh))+path('M40 27Q43 42 50 46Q57 42 60 27',wh),{mouth:grin});
portrait('tang','ปลาบลูแทง','Blue tang',sea,fins(gold)+path('M27 34Q42 6 74 14L70 34',gold)+head('#488cdc')+path('M14 44Q50 6 86 44Q50 25 14 44',black)+mirror(oval(33,55,9,11,wh)),{mouth:smile});
const spines=Array.from({length:16},(_,i)=>`<g transform="rotate(${i*22.5} 50 54)">${path('M44 21L50 10L56 21','#dc9031')}</g>`).join('');
portrait('puffer','ปลาปักเป้า','Pufferfish','#f4b739',spines+circ(50,54,37,'#f4b739')+oval(50,70,28,18,cream)+mirror(circ(35,34,3,'#d78831')+circ(43,40,2,'#d78831')),{mouth:oval(50,66,7,6,'#e7783b')+circ(50,66,3,ink)});
portrait('seal','แมวน้ำ','Seal',wh,fins('#c5ddea')+head(wh)+mirror(circ(25,68,1.5,'#798698')+circ(30,72,1.5,'#798698')),{front:whisk,blush:cheek('#ffb5b8'),bg:'#dce8ff'});
portrait('otter','นาก','Otter','#966043',ears('#87533e',ink,8,40,16)+head('#ad7252')+bib('#f9d2a3'),{mouth:muzzle(wh),front:whisk});
portrait('turtle','เต่าทะเล','Turtle','#62bda9',fins('#40a394')+head('#65bba5')+mirror(circ(30,41,4,'#3d9b87')+circ(40,35,3,'#3d9b87'))+oval(50,75,28,12,'#b8e7ba'),{mouth:smile});
portrait('axolotl','แอกโซลอเติล','Axolotl','#ffadc3',mirror(line('M27 49L9 27M28 55L5 50M26 61L9 72','#ed749c',9))+oval(50,54,33,29,'#ffc5d6'),{mouth:line('M43 61q7 8 14 0'),blush:cheek('#ff91a6',28,65)});
portrait('pearl','ไข่มุก','Pearl','#fffafa',mirror(circ(28,43,20,'#eb85b7'))+circ(50,33,25,'#f99ac2')+mirror(line('M44 69L28 32M48 62L42 18','#ffcca6',4))+oval(50,78,39,13,'#dd7ca9')+circ(50,58,26,wh)+star(78,31,10,gold),{x:39,y:56,r:3.4,blush:cheek(pink,34,64),mouth:smile});

portrait('unicorn','ยูนิคอร์น','Unicorn','#fff6fb',points(wh,pink)+head(wh)+path('M13 49Q4 17 52 19Q83 15 86 42L53 31Q39 48 13 49',lilac)+path('M16 43Q21 15 58 22Q39 42 16 43',pink)+path('M42 32L50 3L58 32Q50 36 42 32',gold)+line('M45 23l11 4m-9-12l6 2','#ed8c1b',2)+star(82,30,8,gold),{mouth:oval(50,72,19,11,'#ffd1e8')+mirror(circ(43,69,2,'#bf6d8e'))+smile});
portrait('dragon','มังกร','Dragon','#68b8ab',mirror(path('M26 54L1 29L6 61L24 72','#49978e')+path('M23 36Q11 22 20 6L34 28',gold))+path('M39 32L50 8L61 32',gold)+head('#68b8ab')+mirror(oval(31,44,7,3,'#338f7f')),{mouth:oval(50,72,23,14,'#b1e1b1')+mirror(circ(40,66,2,ink))+line('M38 73Q50 79 62 73')+mirror(path('M38 74l5 6 3-5',wh))});
portrait('dino','ไดโนเสาร์','Dinosaur','#88c65d',path('M20 40L13 19L35 23L49 5L64 23L87 19L79 40',coral)+head('#86c865')+oval(50,75,28,13,'#e0efae')+mirror(circ(25,43,3,'#59a855')+circ(35,35,4,'#59a855')),{mouth:grin+path('M44 68l3 5 3-5',wh)});
portrait('alien','เอเลียน','Alien','#a0ce57',mirror(line('M35 29L24 9','#8ab462',4)+circ(24,9,6,lilac))+fins('#8ab462')+head('#a7de7d')+mirror(oval(33,54,12,15,wh)),{r:7,y:54,mouth:smile});
portrait('robot','โรบอต','Robot','#7294c0',line('M50 26V11','#667797',5)+circ(50,11,8,coral)+rect(3,41,94,25,7,gold)+rect(11,22,78,64,17,'#7087a4')+rect(12,21,76,59,16,'#cee5f5')+rect(18,36,64,36,12,'#2f3853'),{eye:'#61ebdf',mouth:line('M44 59q6 6 12 0','#75e3ef'),y:52,blush:''});
portrait('astronaut','นักบินอวกาศ','Astronaut','#d3dff6',rect(3,40,94,23,6,coral)+circ(50,51,40,'#c6d6ee')+circ(50,49,38,wh)+oval(50,51,32,28,'#3a4264')+star(28,38,6,wh)+line('M40 30Q51 25 64 31','#8494be',3),{y:51,eye:wh,mouth:line('M44 61q6 6 12 0',wh),blush:cheek(rose,26,59)});
portrait('ghost','ผีน้อย','Ghost',wh,path('M15 85V48Q15 14 50 14T85 48V85Q85 94 75 86L66 80L55 87Q50 91 45 87L32 80L23 87Q15 93 15 85',wh)+star(80,24,9,gold),{mouth:grin,bg:'#e9defc'});
portrait('monster','มอนสเตอร์','Monster',lilac,mirror(path('M29 38Q9 33 12 11L36 27',gold))+tuft(lilac)+head(lilac)+mirror(circ(34,49,12,wh)),{y:49,x:34,mouth:grin+mirror(path('M42 68h6l-3 6Z',wh))});
const rays=Array.from({length:12},(_,i)=>`<g transform="rotate(${i*30} 50 51)">${line('M50 7V15','#ffa521',6)}</g>`).join('');
portrait('sun','พระอาทิตย์','Sun','#ffbd29',rays+circ(50,51,31,'#ffcf3e'),{y:50,x:37,blush:cheek(rose,29,60),mouth:path('M42 60Q50 62 58 60C57 72 43 72 42 60',ink)});
portrait('rainbow','ปุยเมฆ','Cloud',wh,['#f58073','#ffca45','#59beaf','#a081cf'].map((c,i)=>line(`M${15+i*7} 50a${35-i*7} ${35-i*7} 0 1 1 ${70-i*14} 0`,c,8)).join('')+circ(50,57,24,wh)+rect(5,46,90,38,19,wh),{y:60,mouth:smile,blush:cheek(pink,24,69),bg:'#dcecfb'});
portrait('moon','พระจันทร์','Moon','#ffe08d',path('M65 12C38 31 62 54 88 42C101 96 15 105 12 54Q12 8 65 12','#ffda70')+star(75,23,13,'#ff9c2c')+star(88,9,6,'#ff9c2c')+circ(31,36,6,'#fabc58'),{x:36,y:57,mouth:smile,bg:'#dedffd'});
portrait('saturn','ดาวเสาร์','Saturn',lilac,circ(50,52,34,lilac)+path('M21 34Q50 49 81 37L77 27Q49 37 29 26Z','#d6c4fa')+path('M18 43C-19 59 82 98 89 64Q92 54 83 51C132 91-33 83 18 43',gold)+star(82,22,9,gold),{x:36,y:51,mouth:line('M44 60q6 7 12 0'),blush:cheek(pink,30,60)});
portrait('mushroom','เห็ดแดง','Mushroom',cream,rect(22,36,56,53,22,cream)+path('M6 41Q14 10 50 10T94 41Q99 53 82 53H18Q1 53 6 41','#ed6858')+mirror(circ(25,36,8,wh))+circ(50,25,10,wh),{y:64,x:38,r:3.4,mouth:line('M45 72q5 5 10 0'),blush:cheek(pink,32,72)});
portrait('sprout','ต้นกล้า','Sprout','#99c97d',path('M50 34Q18 34 21 8Q48 6 50 27Q51 4 81 7Q80 32 50 34','#57ab68')+line('M50 39V26','#377950',4)+oval(50,59,37,30,'#abe58a'),{mouth:smile});
portrait('berry','สตรอว์เบอร์รี','Strawberry','#fc6c79',path('M13 52C6 10 94 10 87 52Q78 86 50 91Q22 86 13 52','#f36470')+mirror(oval(28,42,2,3,cream)+oval(36,76,2,3,cream))+path('M12 26Q17 13 42 17L50 5L57 16Q81 10 89 25L64 28L70 39L50 32L32 39L36 27','#66aa5d'),{mouth:smile,blush:cheek(pink)});
portrait('pudding','พุดดิ้ง','Pudding','#ffcf58',oval(50,78,45,13,'#d39555')+path('M10 73L22 32Q50 21 78 32L90 73Q85 85 50 85T10 73','#ffcf58')+path('M18 43L22 30Q50 17 78 30L82 44Q69 40 65 47T52 42L35 41Q30 52 26 43Z','#b7613f')+line('M53 22Q54 9 65 5','#4e8958',3)+circ(50,20,10,'#ed5362')+circ(47,17,2.8,wh),{mouth:smile,y:59,blush:cheek(rose,25,68)});

const glints = [[58,46,19],[271,52,15],[29,105,14],[292,93,23],[111,21,11],[210,23,15],[245,84,8],[70,78,9],[20,148,10],[289,149,11]].map(([x,y,r],i)=>`<g style="--wait:${100+i*25}ms">${star(x,y,r,i%3?'#f29a00':'#ffbc10')+star(x,y,r*.55,'#fff9d5')}</g>`).join('');
const reader = `<svg viewBox="0 0 320 250" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round" class="avatar-illustration">
<ellipse cx="160" cy="225" rx="144" ry="12" fill="#c97a38" opacity=".22"/>
<g class="avatar-pop">
<path d="M91 192Q95 120 160 120T229 192" fill="var(--fur)"/>
<path d="M118 183Q126 129 160 149Q194 129 202 183" fill="#fff8e5"/>
<g class="avatar-head"><svg class="avatar-faceArt" x="77" y="15" width="166" height="166" viewBox="0 0 100 100"></svg></g>
</g>
<g class="avatar-armL"><path d="M65 156Q72 191 110 202" fill="none" stroke="var(--fur)" stroke-width="25"/></g>
<g class="avatar-armR"><path d="M255 156Q254 196 209 201" fill="none" stroke="var(--fur)" stroke-width="25"/></g>
<g class="avatar-book">
<path d="M43 149L35 210L145 225Q160 236 175 225L285 210L277 149L160 173Z" fill="#74212c" stroke="#74212c" stroke-width="5"/>
<path d="M48 143L44 199Q100 204 160 219Q219 204 276 199L272 143Q212 134 160 163Q107 134 48 143Z" fill="#ffebbd" stroke="#c8853f" stroke-width="2"/>
<path d="M55 137Q80 128 104 137L127 143Q146 149 160 164Q174 149 193 143L216 137Q240 128 265 137L264 190Q215 189 160 219Q105 189 56 190Z" fill="#fffdf4" stroke="#df9b4d" stroke-width="2"/>
<path d="M48 152L160 173L272 152L280 206L160 225L40 206Z" fill="#a4323d"/>
<path d="M48 152L160 173L160 225L40 206Z" fill="#862235"/>
<path d="M44 154L160 176L276 154M43 209L145 224M277 209L175 224" stroke="#651623" stroke-width="4"/>
<path d="M149 175V223M171 175V223" stroke="#721727" stroke-width="3"/>
<path d="M155 185h10m-10 28h10" stroke="#fac25e" stroke-width="3"/>
<g transform="translate(104 185) rotate(10)"><rect x="-13" y="-12" width="25" height="25" rx="7" fill="#ffc13c"/><path d="M-6 0L-2 4L6-4" stroke="#761628" stroke-width="3.5"/></g>
<path d="M201 209L205 232L214 225L224 230L220 205" fill="#ffb522"/>
</g>
<g class="avatar-pawL"><g class="avatar-leftFoot"></g></g><g class="avatar-pawR"><g class="avatar-rightFoot"></g></g>
<g class="avatar-fxStars"></g>
<g class="avatar-actionLines" stroke="#ae582c" stroke-width="3"><path d="M62 94l-12-6M68 82L57 70M78 72L72 59"/><path d="M261 99l12-4M259 87l10-9"/></g>
</svg>`;

// Only static paths from this module enter the SVG markup. Profile text stays in text nodes.
export function drawPortrait(host, avatar, initial) {
  host.style.backgroundColor = avatar?.bg || '#f0e6d5';
  if (!avatar) {
    host.textContent = initial;
    return;
  }
  host.innerHTML = `<svg viewBox="0 0 100 100" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${avatar.face}</svg>`;
}

export function drawReader(host, avatar, initial) {
  const color = avatar?.color || '#f9ce88';
  const foot = `<ellipse cx="65" cy="156" rx="19" ry="15" fill="${color}" stroke="#642e22" stroke-opacity=".1" stroke-width="2"/>${line('M59 162v6M69 162v6','#49212244',2.3)}`;
  host.innerHTML = reader;
  host.style.setProperty('--fur', color);
  const face = host.querySelector('.avatar-faceArt');
  if (avatar) face.innerHTML = avatar.face;
  else {
    face.innerHTML = '<circle cx="50" cy="54" r="39" fill="#ffedcc"/><text x="50" y="73" text-anchor="middle" font-size="54" font-weight="800" fill="#801b28"></text>';
    face.querySelector('text').textContent = initial;
  }
  host.querySelector('.avatar-leftFoot').innerHTML = foot;
  host.querySelector('.avatar-rightFoot').innerHTML = '<g transform="translate(320 0) scale(-1 1)">'+foot+'</g>';
  host.querySelector('.avatar-fxStars').innerHTML = glints;
}
