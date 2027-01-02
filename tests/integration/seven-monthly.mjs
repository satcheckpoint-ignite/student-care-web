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
  `);
  await db.exec(load('20261217000400_seven_tests').split('-- Grade only')[0]+'commit;');
  await db.exec(load('20261217000600_seven_pairs').replace(/create extension[^;]+;/,'').split('create or replace function')[0]+'commit;');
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
  const snapshot=()=>scalar('(select jsonb_agg(to_jsonb(a) order by exam_id) from student_care_private.seven_attempts a)');
  const before=await snapshot();
  const list=async()=> (await exam('list')).map(t=>t.id);
  await access('2026-12');
  assert.deepEqual(await list(),ids.slice(0,7));
  await access('2027-01','2026-12');
  assert.deepEqual(await list(),[ids[7],...ids.slice(9,15)]);
  assert.equal((await exam('report',ids[7])).items.length,44);
  assert.equal((await exam('answers',ids[7])).length,44);
  assert.equal(await scalar("student_care_private.seven_image('asset_8.png')"),true);
  assert.equal(await scalar("student_care_private.seven_image('asset_1.png')"),false);
  for (const id of [ids[0],ids[8],ids[15],ids[16]]) {
    for (const op of ['report','answers','start','save','submit']) await assert.rejects(exam(op,id),/denied/);
  }
  await access('2027-02');
  assert.deepEqual(await list(),ids.slice(16));
  await access('2027-03');
  assert.deepEqual(await list(),[]);
  await access();
  assert.deepEqual(await list(),[]);
  await db.exec(`set qa.rights='{"seven_days":false,"course_items":null}'`);
  await assert.rejects(exam('list'),/denied/);
  await db.exec("set qa.admin='yes'");
  assert.equal((await list()).length,17);
  assert.equal((await exam('report',ids[0],learner)).items.length,44);
  assert.deepEqual(await snapshot(),before);
  console.log('PASS monthly renewal, Bangkok boundaries, cap, archives, report, answers, image, expiry, admin, retention');
} finally { await db.close(); }
