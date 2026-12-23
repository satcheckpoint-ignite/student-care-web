import { displayTitle } from './seven-name.js?v=1';
const get = id => document.getElementById(id);
const panel = get('staff-panel'), open = get('manage-staff'), output = get('staff-output');
let revision = 0;
const labels = {
  calendar_slots:'รอบเรียน', calendar_cancelled_rounds:'รอบที่ยกเลิก', appointments:'นัดหมาย',
  seat_bookings:'การจอง', slot_owners:'ผู้ดูแลรอบ', exam_sets:'ชุดข้อสอบ', slot_exams:'ข้อสอบของรอบ',
  exam_acknowledgments:'การรับทราบผลสอบ', exam_image_titles:'ชื่อรูปข้อสอบ',
  exam_practice_links:'การผูกแบบฝึกหัด', exam_practice_assignments:'แบบฝึกหัดเสริม',
  seven_tests:'7Days11Tests Pro Max',past_paper_links:'ข้อสอบเก่า',staff:'ผู้ดูแล'
};
const actions = {scopes:'แก้ไขวิชาที่ดูแล',INSERT:'เพิ่ม',UPDATE:'แก้ไข',DELETE:'ลบ',present:'เช็กชื่อเข้าเรียน',absent:'ยกเลิกเช็กชื่อ',
  cancel:'ยกเลิก',hide:'ซ่อน',add:'เพิ่มสิทธิ์',suspend:'ระงับสิทธิ์',restore:'คืนสิทธิ์',bootstrap:'ตั้ง Super Admin'};
const date = new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Bangkok'});
function append(node,tag,text){
  const child = document.createElement(tag);
  child.textContent = text;
  node.append(child);
  return child;
}
function clearPanel(){
  revision++;
  output.replaceChildren();
  get('staff-form').reset();
  get('staff-message').textContent='';
}
export function resetStaff(){
  open.hidden = true;
  open.onclick = null;
  document.body.classList.remove('super-admin');
  panel.close();
  clearPanel();
}
panel.onclose=clearPanel;
get('staff-close').onclick=()=>panel.close();
export function mountStaff(db){
  document.body.classList.add('super-admin');
  open.hidden=false;
  const message=get('staff-message'),form=get('staff-form'),team=get('staff-team'),log=get('staff-log');
  const link=new URL('staff.html',location.href).href;
  get('staff-link').value=link;
  get('staff-copy').onclick=async()=>{
    try {await navigator.clipboard.writeText(link); message.textContent='คัดลอกลิงก์สมัครแล้ว'}
    catch {get('staff-link').select();message.textContent='เลือกลิงก์แล้ว กรุณาคัดลอกด้วยตนเอง'}
  };
  let busy=false;
  async function change(action,name,email,id=null,box=form){
    const math=!!box.querySelector('[name=math]')?.checked, verbal=!!box.querySelector('[name=verbal]')?.checked;
    const editing=action==='add'||action==='scopes';
    if(editing&&!math&&!verbal){message.textContent='เลือกอย่างน้อยหนึ่งวิชา';return}
    const detail=editing?' · '+[math&&'Math',verbal&&'R&W'].filter(Boolean).join(' + '):'';
    if(busy||!confirm(actions[action]+' Admin ให้ '+name+' ('+email+')'+detail+' ใช่ไหม?'))return;
    const version=revision;
    busy=true;
    message.textContent='กำลังบันทึก…';
    try{
      const {data,error}=await db.rpc('cp_staff_change',{p_action:action,p_name:name,p_email:email,p_id:id,p_math:math,p_verbal:verbal});
      if(version!==revision)return;
      if(error||data!==true)throw error;
      form.reset();
      await load(false,null,'บันทึกสิทธิ์แล้ว');
    }catch(e){
      if(version===revision)message.textContent=({
        profile_exists:'บัญชีนี้มีโปรไฟล์อยู่แล้ว กรุณาใช้บัญชีเจ้าหน้าที่แยกต่างหาก',
        verified_staff_required:'ไม่พบบัญชีเจ้าหน้าที่ที่ยืนยันอีเมลแล้ว กรุณาตรวจอีเมลและลิงก์สมัคร',
        invalid_target:'สถานะเปลี่ยนแล้ว กรุณาโหลดรายชื่อใหม่'
      })[e?.message]||'บันทึกไม่สำเร็จ กรุณาตรวจสอบสิทธิ์และโหลดรายชื่ออีกครั้ง';
    }finally{busy=false}
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const values=new FormData(form);
    const name=values.get('display_name').trim();
    if(!name){message.textContent='กรุณากรอกชื่อผู้ดูแล';return}
    void change('add',name,values.get('email').trim());
  };
  function staff(row){
    const item=append(output,'article',''),info=append(item,'div','');
    append(info,'strong',row.name+' · '+(row.owner?'Super Admin':'Admin'));
    append(info,'small',row.email+' · '+(row.active?'ใช้งานอยู่':'ระงับแล้ว'));
    if(row.owner)append(info,'small','Math + R&W');
    else {
      const box=append(info,'div','');
      box.className='scope-options';
      for(const key of ['math','verbal']){
        const label=append(box,'label','');
        const check=append(label,'input','');
        check.type='checkbox';check.name=key;check.checked=row[key];
        label.append(key==='math'?' Math':' R&W');
      }
      append(box,'button','บันทึกวิชา').onclick=()=>change('scopes',row.name,row.email,row.id,box);
    }
    if(!row.owner)append(item,'button',row.active?'ระงับสิทธิ์':'คืนสิทธิ์').onclick=()=>
      change(row.active?'suspend':'restore',row.name,row.email,row.id);
  }
  function event(row){
    const item=append(output,'article',''),info=append(item,'div','');
    const subject={math:'Math',verbal:'R&W',system:'ระบบ'}[row.subject];
    append(info,'strong',subject+' · '+row.actor_name+' · '+(actions[row.operation]||row.operation)+' '+(row.subject==='verbal'&&row.kind==='seven_tests'?'Marathon':labels[row.kind]||row.kind));
    if(row.label)append(info,'div',displayTitle(row.label));
    append(info,'small',date.format(new Date(row.happened))+' น. (ไทย)');
    const details=append(info,'details','');
    append(details,'summary','รหัสอ้างอิง');
    append(details,'small','ผู้ดำเนินการ '+row.actor+' • รายการ '+(row.target||'–'));
  }
  async function load(history,before=null,status=''){
    const version=++revision;
    get('staff-add').hidden=history;
    get('staff-filter').hidden=!history;
    team.setAttribute('aria-pressed',String(!history));
    log.setAttribute('aria-pressed',String(history));
    if(!before)output.replaceChildren();
    message.textContent='กำลังโหลด…';
    try{
      const {data,error}=history?await db.rpc('cp_activity',{p_before:before,p_subject:get('staff-filter').value||null}):await db.rpc('cp_staff_list');
      if(version!==revision)return;
      if(error||!Array.isArray(data))throw error;
      output.querySelector('.more')?.remove();
      data.slice(0,history?50:data.length).forEach(history?event:staff);
      if(history&&data.length>50){
        const more=append(output,'button','ดูรายการก่อนหน้า');
        more.className='more';more.onclick=()=>load(true,data[49].seq);
      }
      message.textContent=data.length?status:'ยังไม่มีรายการ';
    }catch{
      if(version===revision)message.textContent='โหลดไม่สำเร็จ กรุณาเปิดเมนูอีกครั้ง';
    }
  }
  team.onclick=()=>load(false);
  get('staff-filter').onchange=()=>load(true);
  log.onclick=()=>load(true);
  open.onclick=()=>{panel.showModal();load(false)};
}
