// Isolated PostgreSQL integration test. Run with @electric-sql/pglite installed.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { PGlite } = createRequire(import.meta.url)('@electric-sql/pglite');
const db = new PGlite();
const load = name => readFileSync(new URL('../../'+name+'.sql', import.meta.url),'utf8');
const scalar = async (q,args=[]) => (await db.query('select '+q+' as v',args)).rows[0].v;
const exam = (op,id,student) => scalar('public.seven_exam($1,$2::jsonb)',[op,JSON.stringify({id,student})]);
const access = (...months) => scalar("set_config('qa.rights',$1,false)",[JSON.stringify({seven_days:true,course_items:months.map(seven_month=>({seven_month}))})]);
const ids=Array.from({length:18},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const learner='aaaaaaaa-0000-4000-8000-000000000001';
try {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema student_care_private;
    create function auth.uid() returns uuid language sql as $$ select '${learner}'::uuid $$;
    create function student_care_private.is_admin() returns boolean language sql as $$ select current_setting('qa.admin',true)='yes' $$;
    create function public.checkpoint_permissions() returns jsonb language sql as $$ select current_setting('qa.rights')::jsonb $$;
    create table public.profiles(id uuid primary key,display_name text);
    insert into public.profiles values(auth.uid(),'Test');
    create table student_care_private.exam_sets(id uuid primary key, title text,questions jsonb,archived_at timestamptz);
    create function student_care_private.exam_answer_correct(jsonb,jsonb) returns boolean language sql as $$select $2='1'::jsonb$$;
  `);
  await db.exec(load('20261217000400_seven_tests').split('-- Grade only')[0]+'commit;');
  await db.exec(load('20261217000600_seven_pairs').replace(/create extension[^;]+;/,'').split('create or replace function student_care_private.seven_expire')[0]+'commit;');
  await db.exec(load('20261218000100_seven_exam_window'));
  await db.exec(load('20261218000200_seven_module_one_score'));
  await db.exec(load('20261228000300_seven_close_2000'));
  const migration=load('20270102000100_seven_monthly_round');
  await db.exec(migration);
  await db.exec(migration);
  await db.exec(`
    insert into student_care_private.exam_sets
    select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'Test '||i,
      to_jsonb(array_fill(jsonb_build_object('prompt','asset_'||i||'.png','correct',1),array[22])),null
    from generate_series(1,36) i;
    insert into student_care_private.seven_tests(exam_id,second_id,opens_at,released,hash1,hash2)
    select id,('00000000-0000-4000-8000-'||lpad((i+18)::text,12,'0'))::uuid,
       (case when i<=7 then '2026-12-01'::date+i
             when i<=16 then '2027-01-01'::date+(i-8)
             else '2027-02-01'::date+(i-17) end)::timestamp at time zone 'Asia/Bangkok',true,'',''
    from (select id,(row_number() over(order by id))::int i from student_care_private.exam_sets) s where i<=18;
    update student_care_private.exam_sets set archived_at=now() where title='Test 27';
    insert into student_care_private.seven_attempts(exam_id,student_id,started_at,first_end,second_at,submitted_at,marks)
    select exam_id,auth.uid(),opens_at,opens_at,opens_at,opens_at,array_fill(true,array[44]) from student_care_private.seven_tests;
  `);
  const calendar=load('20270102000200_seven_open_calendar');
  await db.exec(calendar);
  await db.exec(calendar);
  const snapshot=()=>scalar('(select jsonb_agg(to_jsonb(a) order by exam_id) from student_care_private.seven_attempts a)');
  const before=await snapshot();
  const list=async()=> (await exam('list')).map(t=>t.id);
  const published=[...ids.slice(0,8),...ids.slice(9,15),...ids.slice(16)];
  await access('2026-12');
  assert.deepEqual(await list(),published);
  await access('2027-03','2026-12');
  assert.deepEqual(await list(),published);
  await access();
  assert.deepEqual(await list(),published);
  for(const id of [ids[0],ids[7],ids[16]]){
    assert.equal((await exam('report',id)).items.length,44);
    assert.equal((await exam('answers',id)).length,44);
  }
  assert.equal(await scalar("student_care_private.seven_image('asset_8.png')"),true);
  assert.equal(await scalar("student_care_private.seven_image('asset_1.png')"),true);
  for(const id of [ids[8],ids[15]]){
    for(const op of ['report','answers','start','save','submit'])await assert.rejects(exam(op,id),/denied/);
  }
  await db.exec(`set qa.rights='{"seven_days":false,"course_items":null}'`);
  for(const op of ['list','report','answers','start','save','submit'])await assert.rejects(exam(op,ids[0]),/denied/);
  assert.equal(await scalar("student_care_private.seven_image('asset_1.png')"),false);
  await db.exec("set qa.admin='yes'");
  assert.equal((await list()).length,17);
  assert.equal((await exam('report',ids[0],learner)).items.length,44);
  assert.deepEqual(await snapshot(),before);

  // In-memory fixture for the RPC state machine. PGlite has no pgcrypto.
  await db.exec(`
    set qa.admin='no';
    create schema extensions;
    create function extensions.crypt(text,text) returns text language sql as $$ select $1 $$;
    create or replace function student_care_private.seven_close_at(opening timestamptz) returns timestamptz language sql as $$select opening+interval '3 hours'$$;
    delete from student_care_private.seven_attempts where exam_id='${ids[0]}';
    update student_care_private.seven_tests set opens_at=now()+interval '10 minutes',hash1='first-test',hash2='second-test' where exam_id='${ids[0]}';
  `);
  await access();
  const run=(op,part,password)=>scalar('public.seven_exam($1,$2::jsonb)',[op,JSON.stringify({
    id:ids[0],part,password,review:Array(22).fill(0),elapsed:Array(22).fill(2000),answers:Array(22).fill(1)
  })]);
  const openAt=delta=>db.exec(`update student_care_private.seven_tests set opens_at=now()+interval '${delta}' where exam_id='${ids[0]}'`);
  await assert.rejects(run('start',1,'first-test'),/not_open/);
  await openAt('-4 hours');
  assert.equal((await run('start',1,'first-test')).closed,true);
  await openAt('-1 minute');
  assert.equal((await run('start',1,'second-test')).error,'wrong_code');
  const first=await run('start',1,'first-test');
  assert.equal(first.questions.length,22);
  assert.equal((await run('start',1)).deadline,first.deadline);
  assert.equal((await run('submit',1)).waiting,true);
  assert.equal((await run('start',2,'first-test')).error,'wrong_code');
  assert.equal((await run('start',2,'second-test')).questions.length,22);
  assert.equal((await run('submit',2)).done,true);
  assert.deepEqual(await run('start',1,'first-test'),{done:true});
  assert.equal((await exam('report',ids[0])).items.length,44);
  // Use the database clock and Thailand month boundaries, independent of the
  // machine's current date. Test the exact midnight cutoff and a prior report.
  await db.exec(`
    set time zone 'America/Los_Angeles';
    with base as (select date_trunc('month',now() at time zone 'Asia/Bangkok') as d)
    update student_care_private.seven_tests s set opens_at=(
      d + case
        when exam_id='${ids[0]}' then interval '-2 days'
        when exam_id='${ids[1]}' then interval '-1 day'
        when exam_id='${ids[2]}' then interval '0'
        when exam_id='${ids[3]}' then interval '1 month'
        when exam_id='${ids[4]}' then interval '3 months -1 second'
        when exam_id='${ids[5]}' then interval '3 months'
        when exam_id='${ids[6]}' then interval '4 months'
        else interval '1 month 1 day' end
    ) at time zone 'Asia/Bangkok' from base;
    delete from student_care_private.seven_attempts where exam_id<>'${ids[0]}';
  `);
  const kept=await snapshot();
  const visibility=load('20270102000300_seven_schedule_visibility');
  await db.exec(visibility);
  await db.exec(visibility);
  const expected=[ids[0],ids[2],ids[3],ids[7],...ids.slice(9,14),ids[4]];
  assert.deepEqual((await list()).sort(),expected.slice().sort());
  assert.equal((await exam('report',ids[0])).items.length,44);
  assert.equal(await scalar("student_care_private.seven_image('asset_1.png')"),true);
  for(const id of [ids[1],ids[5],ids[6],ids[14]]){
    for(const op of ['report','answers','start','save','submit'])await assert.rejects(exam(op,id),/denied/);
  }
  await db.exec(`set qa.rights='{"seven_days":false}'`);
  await assert.rejects(exam('list'),/denied/);
  await db.exec("set qa.admin='yes'");
  assert.equal((await list()).length,17);
  assert.deepEqual(await snapshot(),kept);
  console.log('PASS three Bangkok months, previous report, future restriction, admin sees all');
  console.log('PASS multi-month, cap, archived pairs, images, retention, access, timing, separate codes, one attempt');
} finally { await db.close(); }
