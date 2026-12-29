-- Run after both Math report migrations. No persisted changes.
begin;
create temp table math_totals (like student_care_private.math_totals including indexes) on commit drop;
create temp table exam_submissions(slot_id uuid,student_id uuid,primary key(slot_id,student_id)) on commit drop;
create temp table exam_attempt_windows(slot_id uuid,student_id uuid) on commit drop;
create temp table exam_practice_assignments(slot_id uuid,student_id uuid,submitted_at timestamptz,score int,source_numbers int[],foreign key(slot_id,student_id) references pg_temp.exam_submissions on delete cascade) on commit drop;
do $qa$
declare day0 date := (now() at time zone 'Asia/Bangkok')::date; a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); uid uuid:=gen_random_uuid(); output jsonb;
begin
 execute replace(pg_get_functiondef('student_care_private.expire_math_reports()'::regprocedure),'student_care_private.','pg_temp.');
 insert into pg_temp.math_totals values(a,uid,9,11,null,null,day0,day0+8),(b,uid,10,12,null,null,day0-1,day0+8),(c,uid,11,13,null,null,day0-1,day0-1);
 insert into pg_temp.exam_submissions select slot_id,student_id from pg_temp.math_totals;
 insert into pg_temp.exam_attempt_windows select * from pg_temp.exam_submissions;
 insert into pg_temp.exam_practice_assignments select slot_id,student_id,now(),1,array[3,5] from pg_temp.exam_submissions;
 perform pg_temp.expire_math_reports();
 perform pg_temp.expire_math_reports();
 if (select count(*) from pg_temp.exam_submissions)<>1 or (select slot_id from pg_temp.exam_submissions)<>a
 or (select count(*) from pg_temp.exam_attempt_windows)<>1 or (select count(*) from pg_temp.exam_practice_assignments)<>1
 or (select count(*) from pg_temp.math_totals)<>2 or not exists(select from pg_temp.math_totals where slot_id=b and score=10 and practice_score=1 and practice_total=2)
 or exists(select from pg_temp.math_totals where slot_id=c) then raise exception 'expiry test'; end if;
 if has_function_privilege('anon','public.my_math_reports(uuid)','execute') or has_function_privilege('authenticated','student_care_private.expire_math_reports()','execute') or public.my_math_reports() <> '[]'::jsonb then raise exception 'permissions'; end if;
 execute replace(replace(replace(pg_get_functiondef('public.my_math_reports(uuid)'::regprocedure),'FUNCTION public.my_math_reports','FUNCTION pg_temp.mock_reports'),'public.checkpoint_permissions()','jsonb_build_object(''booking'',true)'),'auth.uid()','current_setting(''qa.learner'')::uuid');
 perform set_config('qa.learner',uid::text,true);
 if pg_temp.mock_reports()<>'[]'::jsonb then raise exception 'other student'; end if;
 select m.student_id,r.parent_id into uid,a from student_care_private.math_totals m join student_care_private.exam_rounds r on r.id=m.slot_id join student_care_private.slot_exams x on x.slot_id=m.slot_id join student_care_private.exam_sets e on e.id=x.exam_id where e.archived_at is null and r.cancelled_at is null limit 1;
 if uid is not null then
 perform set_config('qa.learner',uid::text,true);
 output:=pg_temp.mock_reports(a);
 if jsonb_array_length(output)=0 or not exists(select from jsonb_array_elements(output) j where jsonb_array_length(j->'questions')=(j->>'total')::int) or exists(select from jsonb_array_elements(pg_temp.mock_reports()) j where j ? 'questions') then raise exception 'report data'; end if;
 end if;
end $qa$;
select count(*) as total_scores,min(course_end) as first_expiry,min(detail_until) as first_detail_expiry,count(*) filter(where detail_until<(now() at time zone 'Asia/Bangkok')::date) as expired, (select count(*) from cron.job where jobname='math-report-expiry' and active) as jobs from student_care_private.math_totals;
rollback;
