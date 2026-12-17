begin;
create table if not exists student_care_private.seven_tests (
 exam_id uuid primary key references student_care_private.exam_sets(id),
 opens_at timestamptz not null,
 released boolean not null default false
);
create table if not exists student_care_private.seven_attempts (
 exam_id uuid references student_care_private.seven_tests(exam_id),
 student_id uuid references public.profiles(id),
 started_at timestamptz not null default clock_timestamp(),
 second_at timestamptz,
 submitted_at timestamptz,
 answers jsonb not null default to_jsonb(array_fill(null::int,array[44])),
 elapsed jsonb not null default to_jsonb(array_fill(0,array[44])),
 marks boolean[],
 primary key (exam_id, student_id)
);
alter table student_care_private.seven_attempts add column if not exists review_ms jsonb
 not null default to_jsonb(array_fill(0,array[44]));
alter table student_care_private.seven_tests enable row level security;
alter table student_care_private.seven_attempts enable row level security;
revoke all on student_care_private.seven_tests, student_care_private.seven_attempts from public,anon,authenticated;

-- Grade only stored responses. The same path handles voluntary submission and expiry.
create or replace function student_care_private.seven_finish(eid uuid, who_id uuid, finish_time timestamptz)
returns void language sql set search_path='' as $$
 update student_care_private.seven_attempts a set submitted_at=finish_time,
 marks=array(select coalesce(student_care_private.exam_answer_correct(e.questions->i,a.answers->i),false)
             from generate_series(0,43) i order by i)
 from student_care_private.exam_sets e
 where e.id=eid and a.exam_id=eid and a.student_id=who_id and a.submitted_at is null;
$$;
revoke all on function student_care_private.seven_finish(uuid,uuid,timestamptz) from public,anon,authenticated;

create or replace function public.seven_exam(op text, args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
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
 if op in ('create','schedule') then
   opening:=((args->>'date')::date+time '17:00') at time zone 'Asia/Bangkok';
   if opening is null or not isfinite(opening) then raise exception 'invalid_date'; end if;
   if op='create' then
     if left(args->>'title',length('7Days11Tests · ')) is distinct from '7Days11Tests · ' then raise exception 'invalid_title'; end if;
     eid:=public.admin_create_rich_exam(args->>'title',args->'questions',70);
   end if;
   select e.questions into questions from student_care_private.exam_sets e
    where e.id=eid and e.title like '7Days11Tests · %' and e.archived_at is null for update;
   if jsonb_array_length(questions) is distinct from 44 or exists (
     select from jsonb_array_elements(questions) q where not exists
       (select from jsonb_array_elements(allowed_tags) t where t=q->'tags')
   ) then raise exception 'check_44_skills'; end if;
   if exists(select from student_care_private.seven_attempts where exam_id=eid) then raise exception 'already_started'; end if;
   insert into student_care_private.seven_tests(exam_id,opens_at) values(eid,opening)
    on conflict(exam_id) do update set opens_at=excluded.opens_at;
   return to_jsonb(eid);
 end if;
 if op='list' then
   select jsonb_agg(jsonb_build_object('id',e.id,'title',e.title,'opens',s.opens_at,'released',s.released,
    'status',case when a1.submitted_at is not null or coalesce(a1.second_at,a1.started_at+span)+span<=cur then 'done'
      when a1.started_at is not null then 'resume' when s.opens_at>cur then 'locked' else 'open' end)
      order by s.opens_at,e.title) into result
   from student_care_private.seven_tests s join student_care_private.exam_sets e on e.id=s.exam_id
   left join student_care_private.seven_attempts a1 on a1.exam_id=e.id and a1.student_id=uid
   where e.archived_at is null;
   return coalesce(result,'[]');
 end if;
 select e.title,e.questions into exam_title,questions from student_care_private.exam_sets e
   where e.id=eid and e.archived_at is null for share;
 select * into test from student_care_private.seven_tests where exam_id=eid;
 if not found or questions is null then raise exception 'not_found'; end if;
 if op='release' then
   update student_care_private.seven_tests set released=(args->>'released')::boolean where exam_id=eid;
   return 'true';
 end if;
 if op in ('report','roster','answers') then
   -- Finalize expired attempts even if the browser was closed.
   for a in select * from student_care_private.seven_attempts
      where exam_id=eid and submitted_at is null and coalesce(second_at,started_at+span)+span<=cur
      order by student_id for update loop
     perform student_care_private.seven_finish(eid,a.student_id,coalesce(a.second_at,a.started_at+span)+span);
   end loop;
   if op='roster' then
     select jsonb_agg(jsonb_build_object('student',p.id,'name',p.display_name,'submitted',r.submitted_at,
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
      round(1000*extract(epoch from coalesce(a.second_at,a.started_at+span)-a.started_at)),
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
 if op='start' then
   insert into student_care_private.seven_attempts(exam_id,student_id) values(eid,uid) on conflict do nothing;
 end if;
 select * into a from student_care_private.seven_attempts where exam_id=eid and student_id=uid for update;
 if not found then raise exception 'not_started'; end if;
 if a.submitted_at is not null then return '{"done":true}'; end if;
 cur:=clock_timestamp();
 if a.second_at is null and cur>=a.started_at+span then
   a.second_at:=a.started_at+span;
   update student_care_private.seven_attempts set second_at=a.second_at where exam_id=eid and student_id=uid;
 end if;
 part:=case when a.second_at is null then 1 else 2 end;
 deadline:=coalesce(a.second_at,a.started_at)+span;
 if cur>=deadline then
   perform student_care_private.seven_finish(eid,uid,deadline);
   return '{"done":true}';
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
   if part=2 then
     perform student_care_private.seven_finish(eid,uid,cur);
     return '{"done":true}';
   end if;
   update student_care_private.seven_attempts set second_at=cur where exam_id=eid and student_id=uid;
   part:=2;
   deadline:=cur+span;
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
   cross join lateral jsonb_array_elements(e.questions) with ordinality z(q,n)
   where a.student_id=auth.uid() and e.archived_at is null and
   ((a.submitted_at is not null and s.released and strpos(q::text,object_name)>0) or
    (a.submitted_at is null and now()<coalesce(a.second_at,a.started_at)+interval '35 minutes'
      and (n<=22)=(a.second_at is null) and strpos((q-'correct'-'solution'-'tags')::text,object_name)>0))
 );
$$;
revoke all on function student_care_private.seven_image(text) from public,anon;
grant execute on function student_care_private.seven_image(text) to authenticated;
do $policy$
begin
 if not exists(select from pg_policies where schemaname='storage' and tablename='objects' and policyname='seven_test_images') then
   create policy seven_test_images on storage.objects for select to authenticated using (
     bucket_id='exam-images' and storage.allow_any_operation(array['storage.object.get_authenticated','storage.object.get_authenticated_info'])
     and student_care_private.seven_image(name));
 end if;
end $policy$;
notify pgrst,'reload schema';
commit;
