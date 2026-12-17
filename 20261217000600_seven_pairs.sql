begin;
create extension if not exists pgcrypto with schema extensions;
alter table student_care_private.seven_tests
 add column if not exists second_id uuid unique references student_care_private.exam_sets(id),
 add column if not exists hash1 text, add column if not exists hash2 text;
-- Abort if an old 44-question publication would need conversion.
alter table student_care_private.seven_tests alter column second_id set not null,
 alter column hash1 set not null, alter column hash2 set not null;
alter table student_care_private.seven_attempts add column if not exists first_end timestamptz;
create table if not exists student_care_private.seven_failures(
 student_id uuid,exam_id uuid,part int,tries int,since timestamptz,primary key(student_id,exam_id,part));
alter table student_care_private.seven_failures enable row level security;
revoke all on student_care_private.seven_failures from public,anon,authenticated;
create or replace function student_care_private.seven_finish(eid uuid, who_id uuid, finish_time timestamptz)
returns void language sql set search_path='' as $$
 update student_care_private.seven_attempts a set first_end=coalesce(a.first_end,finish_time),
 submitted_at=case when a.second_at is not null then finish_time end,
 marks=array(select coalesce(student_care_private.exam_answer_correct((e.questions||f.questions)->i,a.answers->i),false)
 from generate_series(0,case when a.second_at is null then 21 else 43 end) i order by i)
 from student_care_private.seven_tests s join student_care_private.exam_sets e on e.id=s.exam_id
 join student_care_private.exam_sets f on f.id=s.second_id
 where s.exam_id=eid and a.exam_id=eid and a.student_id=who_id and a.submitted_at is null
 and (a.first_end is null or a.second_at is not null);
$$;
create or replace function student_care_private.seven_expire(target uuid,learner uuid)
returns void language plpgsql set search_path='' as $$
declare rec record;
begin
 for rec in select exam_id,student_id,coalesce(second_at,started_at)+interval '35 min' as stop_at
 from student_care_private.seven_attempts where (target is null or exam_id=target)
 and (learner is null or student_id=learner) and submitted_at is null
 and (first_end is null or second_at is not null)
 and coalesce(second_at,started_at)+interval '35 min'<=clock_timestamp()
 order by exam_id,student_id for update loop
   perform student_care_private.seven_finish(rec.exam_id,rec.student_id,rec.stop_at);
 end loop;
end $$;
revoke all on function student_care_private.seven_expire(uuid,uuid) from public,anon,authenticated;

create or replace function public.seven_exam(op text, args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 second_key uuid; secret text; digest_text text; failed student_care_private.seven_failures%rowtype;
 uid uuid:=auth.uid(); admin_ok boolean:=coalesce(student_care_private.is_admin(),false);
 eid uuid:=(args->>'id')::uuid; who_id uuid:=uid;
 a student_care_private.seven_attempts%rowtype;
 test student_care_private.seven_tests%rowtype;
 questions jsonb; exam_title text; result jsonb; roster jsonb; stats jsonb;
 cur timestamptz:=clock_timestamp(); deadline timestamptz; opening timestamptz;
 span constant interval:=interval '35 minutes';
 part int; i int; idx int; ans jsonb; ms int; revisited int; student_name text;
 allowed_tags constant jsonb:='[["Algebra","Linear equations in one variable"],["Algebra","Linear equations in two variables"],["Algebra","Linear functions"],["Algebra","Systems of two linear equations"],["Algebra","Linear inequalities"],["Advanced Math","Equivalent expressions"],["Advanced Math","Nonlinear equations"],["Advanced Math","Nonlinear functions"],["Problem-Solving and Data Analysis","Ratios, rates and units"],["Problem-Solving and Data Analysis","Percentages"],["Problem-Solving and Data Analysis","One-variable data"],["Problem-Solving and Data Analysis","Two-variable data"],["Problem-Solving and Data Analysis","Probability"],["Problem-Solving and Data Analysis","Inference and margin of error"],["Problem-Solving and Data Analysis","Evaluating statistical claims"],["Geometry and Trigonometry","Area and volume"],["Geometry and Trigonometry","Lines, angles and triangles"],["Geometry and Trigonometry","Right triangles and trigonometry"],["Geometry and Trigonometry","Circles"]]';
begin
 if uid is null or (not admin_ok and (public.checkpoint_permissions()->>'seven_days') is distinct from 'true') then
   raise exception 'denied';
 end if;
 if op in ('create','schedule','release','roster') and not admin_ok then raise exception 'admin_only'; end if;
 if op='create' then
     if left(args->>'title',length('7Days11Tests · ')) is distinct from '7Days11Tests · ' then raise exception 'invalid_title'; end if;
     eid:=public.admin_create_rich_exam(args->>'title',args->'questions',35);
   questions:=args->'questions';
   if jsonb_array_length(questions) is distinct from 22 or exists (
     select from jsonb_array_elements(questions) q where not exists
       (select from jsonb_array_elements(allowed_tags) t where t=q->'tags')
   ) then raise exception 'check_22_skills'; end if;
   return to_jsonb(eid);
 end if;
 if op='schedule' then
   opening:=((args->>'date')::date+time '17:00') at time zone 'Asia/Bangkok';
   if opening is null or not isfinite(opening) then raise exception 'invalid_date'; end if;
   second_key:=(args->>'second')::uuid;
   perform 1 from student_care_private.exam_sets where id in (eid,second_key) order by id for update;
   if (select count(*) from student_care_private.exam_sets e where e.id in (eid,second_key)
    and e.title like '7Days11Tests · %' and e.archived_at is null and jsonb_array_length(e.questions)=22
    and not exists(select from jsonb_array_elements(e.questions) q where not exists
       (select from jsonb_array_elements(allowed_tags) t where t=q->'tags')))<>2 then raise exception 'check_22_skills'; end if;
   if exists(select from student_care_private.seven_tests where exam_id<>eid and
    (exam_id=second_key or second_id in (eid,second_key))) then raise exception 'already_paired'; end if;
   if exists(select from student_care_private.seven_attempts where exam_id=eid) then raise exception 'already_started'; end if;
   if coalesce(length(trim(args->>'pass1')),0)<6 or coalesce(length(trim(args->>'pass2')),0)<6
     or greatest(octet_length(args->>'pass1'),octet_length(args->>'pass2'))>72
     or trim(args->>'pass1')=trim(args->>'pass2') then raise exception 'invalid_codes'; end if;
   insert into student_care_private.seven_tests(exam_id,second_id,hash1,hash2,opens_at) values
   (eid,second_key,extensions.crypt(trim(args->>'pass1'),extensions.gen_salt('bf',10)),
    extensions.crypt(trim(args->>'pass2'),extensions.gen_salt('bf',10)),opening)
   on conflict(exam_id) do update set opens_at=excluded.opens_at,second_id=excluded.second_id,
    hash1=excluded.hash1,hash2=excluded.hash2,released=false;
   return to_jsonb(eid);
 end if;
 if op='list' then
   perform student_care_private.seven_expire(null,uid);
   select jsonb_agg(jsonb_build_object('id',e.id,'second',f.id,'title',e.title,'secondTitle',f.title,'opens',s.opens_at,'released',s.released,
    'part',case when a1.first_end is null then 1 else 2 end,
    'status',case when a1.submitted_at is not null then 'done'
      when a1.first_end is not null and a1.second_at is null then 'next'
      when a1.started_at is not null then 'resume' when s.opens_at>cur then 'locked' else 'open' end)
      order by s.opens_at,e.title) into result
   from student_care_private.seven_tests s join student_care_private.exam_sets e on e.id=s.exam_id
   join student_care_private.exam_sets f on f.id=s.second_id
   left join student_care_private.seven_attempts a1 on a1.exam_id=e.id and a1.student_id=uid
   where e.archived_at is null and f.archived_at is null;
   return coalesce(result,'[]');
 end if;
 select * into test from student_care_private.seven_tests where exam_id=eid for share;
 select e.title||' / '||replace(f.title,'7Days11Tests · ',''),e.questions||f.questions into exam_title,questions
 from student_care_private.exam_sets e join student_care_private.exam_sets f on f.id=test.second_id
 where e.id=eid and e.archived_at is null and f.archived_at is null for share;
 if not found then raise exception 'not_found'; end if;
 if op='release' then
   update student_care_private.seven_tests set released=(args->>'released')::boolean where exam_id=eid;
   return 'true';
 end if;
 if op in ('report','roster','answers') then
   perform student_care_private.seven_expire(eid,null);
   if op='roster' then
     select jsonb_agg(jsonb_build_object('student',p.id,'name',p.display_name,'first',r.first_end,'second',r.second_at,'submitted',r.submitted_at,
      'score',cardinality(array_positions(r.marks,true))) order by r.started_at) into roster
     from student_care_private.seven_attempts r join public.profiles p on r.student_id=p.id where r.exam_id=eid;
     return coalesce(roster,'[]');
   end if;
   if admin_ok then who_id:=(args->>'student')::uuid; end if;
   select * into a from student_care_private.seven_attempts where exam_id=eid and student_id=who_id and submitted_at is not null;
   if not found then raise exception 'not_submitted'; end if;
   if op='answers' then
     if not test.released and not admin_ok then raise exception 'locked'; end if;
     return (select jsonb_agg((questions->k)||jsonb_build_object('answer',a.answers->k,'key',questions->k->'correct','is_correct',a.marks[k+1]) order by k) from generate_series(0,43) k);
   end if;
   select p.display_name into student_name from public.profiles p where p.id=who_id;
   -- Return aggregates only, never classmates' names, answers or individual times.
   with completed as materialized (
     select r.marks,r.elapsed,cardinality(array_positions(r.marks,true)) as points
     from student_care_private.seven_attempts r where r.exam_id=eid and r.submitted_at is not null
   ), per_question as (
     select k,count(*) filter(where not c.marks[k+1]) as missed,
       array_agg((c.elapsed->>k)::float8/1000) filter(where c.marks[k+1]) as vals
     from completed c cross join generate_series(0,43) k group by k
   )
   select jsonb_build_object('name',student_name,'title',exam_title,'released',admin_ok or test.released,
    'moduleMs',jsonb_build_array(
      round(1000*extract(epoch from a.first_end-a.started_at)),
      round(1000*extract(epoch from a.submitted_at-coalesce(a.second_at,a.started_at+span)))),
    'scores',(select jsonb_agg(points order by points) from completed),
    'items',jsonb_agg(jsonb_build_object('skill',questions->k->'tags'->>1,'ok',a.marks[k+1],
     'blank',a.answers->k='null'::jsonb,'ms',a.elapsed->k,'reviewMs',a.review_ms->k,'miss',missed,
     'timing',case when cardinality(vals)>=5 then
       (select jsonb_build_object('mean',avg(v),'box',percentile_cont(array[0,0.25,0.5,0.75,1]::float8[]) within group(order by v))
         from unnest(vals) v) end) order by k)) into result from per_question;
   return result;
 end if;
 if op not in ('start','save','submit') or admin_ok or cur<test.opens_at then raise exception 'not_open'; end if;
 if op is null then raise exception 'invalid'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||eid::text,0));
 perform student_care_private.seven_expire(eid,uid);
 select * into a from student_care_private.seven_attempts where exam_id=eid and student_id=uid for update;
 if a.submitted_at is not null then return '{"done":true}'; end if;
 part:=case when a.first_end is null then 1 else 2 end;
 if a.started_at is null or (part=2 and a.second_at is null) then
   if op<>'start' or (args->>'part')::int is distinct from part then
     if part=2 then return '{"waiting":true}'; end if;
     raise exception 'not_started';
   end if;
   select * into failed from student_care_private.seven_failures z where z.exam_id=eid and z.student_id=uid and z.part=(args->>'part')::int;
   if failed.since>clock_timestamp()-interval '5 minutes' and failed.tries>=5 then return '{"error":"retry_later"}'; end if;
   secret:=trim(args->>'password');
   digest_text:=case when part=1 then test.hash1 else test.hash2 end;
   if secret is null or octet_length(secret)>72 or extensions.crypt(secret,digest_text) is distinct from digest_text then
     insert into student_care_private.seven_failures as z values(uid,eid,part,1,clock_timestamp())
     on conflict on constraint seven_failures_pkey do update set
      tries=case when z.since<=excluded.since-interval '5 minutes' then 1 else z.tries+1 end,
      since=case when z.since<=excluded.since-interval '5 minutes' then excluded.since else z.since end;
     return '{"error":"wrong_code"}';
   end if;
   delete from student_care_private.seven_failures where exam_id=eid and student_id=uid;
   if part=1 then
     insert into student_care_private.seven_attempts(exam_id,student_id) values(eid,uid) returning * into a;
   else
     update student_care_private.seven_attempts set second_at=clock_timestamp() where exam_id=eid and student_id=uid returning * into a;
   end if;
 end if;
 if (args->>'part')::int is distinct from part then return '{"waiting":true}'; end if;
 cur:=clock_timestamp();
 deadline:=coalesce(a.second_at,a.started_at)+span;
 if cur>=deadline then
   perform student_care_private.seven_finish(eid,uid,deadline);
   return jsonb_build_object('done',part=2,'waiting',part=1);
 end if;
 if op<>'start' and (args->>'part')::int=part then
   if jsonb_array_length(args->'review') is distinct from 22 or jsonb_array_length(args->'answers') is distinct from 22 or jsonb_array_length(args->'elapsed') is distinct from 22
     then raise exception 'invalid_length'; end if;
   for i in 0..21 loop
     idx:=i+(part-1)*22;
     ans:=args->'answers'->i;
     if (args->'review'->i)::text !~ '^[0-9]{1,7}$' or (args->'elapsed'->i)::text !~ '^[0-9]{1,7}$'
       then raise exception 'invalid_time'; end if;
     revisited:=(args->'review'->>i)::int;
     a.review_ms:=jsonb_set(a.review_ms,array[idx::text],to_jsonb(revisited));
     ms:=(args->'elapsed'->>i)::int;
     if ms is null or ms not between 0 and 2100000 or
        (ans<>'null'::jsonb and case when questions->idx->>'kind'='grid'
          then jsonb_typeof(ans)<>'string' or length(ans#>>'{}')>6
          else ans not in ('0'::jsonb,'1'::jsonb,'2'::jsonb,'3'::jsonb) end)
       then raise exception 'invalid_entry'; end if;
     a.answers:=jsonb_set(a.answers,array[idx::text],ans);
     a.elapsed:=jsonb_set(a.elapsed,array[idx::text],to_jsonb(ms));
   end loop;
   if (select sum(value::int+(a.review_ms->>(n::int-1))::int) from jsonb_array_elements_text(a.elapsed) with ordinality z(value,n)
       where n between (part-1)*22+1 and part*22)>2100000 then raise exception 'invalid_time'; end if;
   update student_care_private.seven_attempts set answers=a.answers,elapsed=a.elapsed,review_ms=a.review_ms where exam_id=eid and student_id=uid;
   if op='save' then return '{"saved":true}'; end if;
   perform student_care_private.seven_finish(eid,uid,cur);
   return jsonb_build_object('done',part=2,'waiting',part=1);
 end if;
 return (select jsonb_build_object('part',part,'deadline',deadline,'closes_at',deadline,'server_now',clock_timestamp(),
   'title',exam_title||' · Module '||part,
   'answers',jsonb_agg(a.answers->k order by k),'elapsed',jsonb_agg(a.elapsed->k order by k),'review',jsonb_agg(a.review_ms->k order by k),
   'questions',jsonb_agg(jsonb_build_object('prompt',questions->k->'prompt','choices',questions->k->'choices',
    'kind',questions->k->'kind') order by k))
   from generate_series((part-1)*22,part*22-1) k);
end $$;
revoke all on function public.seven_exam(text,jsonb) from public,anon;
grant execute on function public.seven_exam(text,jsonb) to authenticated;

create or replace function student_care_private.seven_image(object_name text)
returns boolean language sql stable security definer set search_path='' as $$
 select (public.checkpoint_permissions()->>'seven_days')='true' and exists (
   select from student_care_private.seven_attempts a
   join student_care_private.seven_tests s on a.exam_id=s.exam_id
   join student_care_private.exam_sets e on e.id=s.exam_id
   join student_care_private.exam_sets f on f.id=s.second_id
   cross join lateral jsonb_array_elements(e.questions||f.questions) with ordinality z(q,n)
   where a.student_id=auth.uid() and e.archived_at is null and f.archived_at is null and
   ((a.submitted_at is not null and s.released and strpos(q::text,object_name)>0) or
    (a.submitted_at is null and (a.first_end is null or a.second_at is not null) and now()<coalesce(a.second_at,a.started_at)+interval '35 minutes'
      and (n<=22)=(a.second_at is null) and strpos((q-'correct'-'solution'-'tags')::text,object_name)>0))
 );
$$;
revoke all on function student_care_private.seven_image(text) from public,anon;
grant execute on function student_care_private.seven_image(text) to authenticated;

create or replace function public.seven_history_page(p_after jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare rows_json jsonb;
begin
 perform student_care_private.seven_expire(null,null);
 with page as materialized (
   select a.*,p.display_name,e.title as first_title,f.title as second_title,
     v.module,v.finished,v.began,v.qs,v.offset_q
   from student_care_private.seven_attempts a join public.profiles p on p.id=a.student_id
   join student_care_private.seven_tests s on a.exam_id=s.exam_id
   join student_care_private.exam_sets e on e.id=s.exam_id
   join student_care_private.exam_sets f on f.id=s.second_id
   cross join lateral (values (1,a.first_end,a.started_at,e.questions,0),
     (2,a.submitted_at,a.second_at,f.questions,22)) v(module,finished,began,qs,offset_q)
   where v.finished is not null and (p_after is null or (v.finished,a.exam_id,a.student_id,v.module)>
    ((p_after->>0)::timestamptz,(p_after->>1)::uuid,(p_after->>2)::uuid,(p_after->>3)::int))
   order by v.finished,a.exam_id,a.student_id,v.module limit 100
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'cursor',jsonb_build_array(finished,exam_id,student_id,module),
   'student',display_name,'first',first_title,'second',second_title,'module',module,
   'total',round(1000*extract(epoch from finished-began)),
   'items',(select jsonb_agg(jsonb_build_array(qs->j->>'kind',answers->k,qs->j->'correct',
     marks[k+1],elapsed->k,review_ms->k) order by j) from generate_series(0,21) j
     cross join lateral (select j+offset_q as k) x)
 ) order by finished,exam_id,student_id,module),'[]') into rows_json from page;
 return rows_json;
end $$;
revoke all on function public.seven_history_page(jsonb) from public,anon,authenticated;
grant execute on function public.seven_history_page(jsonb) to service_role;
notify pgrst,'reload schema';
commit;
