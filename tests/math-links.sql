-- Exercise the installed gate against temporary data without modifying bookings.
create temp table exam_seats(slot_id uuid,parent_id uuid,student_id uuid,attendance_mode text, booking_day date default current_date+1) on commit drop;
create temp table round_exam_units(id uuid,parent_id uuid) on commit drop;
create temp table slot_exams(slot_id uuid) on commit drop;
create temp table exam_submissions(slot_id uuid,student_id uuid,submitted_at timestamptz) on commit drop;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); learner uuid:=gen_random_uuid();
 src text:=pg_get_functiondef('student_care_private.math_submission_gate(uuid,jsonb)'::regprocedure);
 online jsonb:='{"resources":{"mode":"online","online_url":"demo","handout_url":"doc"},"review":[1]}';
 onsite jsonb:='{"resources":{"mode":"onsite","handout_url":"doc"}}';
 result jsonb; unit_id uuid;
begin
 execute replace(replace(src,'student_care_private.','pg_temp.'),'auth.uid()',quote_literal(learner)||'::uuid');
 insert into pg_temp.exam_seats(slot_id,parent_id,student_id,attendance_mode) values(a,a,learner,'online'),(b,a,learner,'online');
 insert into pg_temp.round_exam_units values(a,a),(b,a);
 if pg_temp.math_submission_gate(a,onsite) is distinct from onsite then raise exception 'onsite'; end if;
 if pg_temp.math_submission_gate(a,online)#>>'{resources,unlocked}' is distinct from 'false' then raise exception 'no exam'; end if;
 insert into pg_temp.slot_exams values(a);
 insert into pg_temp.exam_submissions values(a,gen_random_uuid(),now());
 result:=pg_temp.math_submission_gate(a,online);
 if result->'resources' ?| array['online_url','handout_url'] or result#>>'{resources,submitted}' is distinct from '0' then raise exception 'unsubmitted'; end if;
 insert into pg_temp.exam_submissions values(a,learner,now());
 if pg_temp.math_submission_gate(a,online)->'resources' is distinct from (online->'resources'||'{"unlocked":true,"submitted":1,"required":1}'::jsonb) then raise exception 'single'; end if;
 insert into pg_temp.slot_exams values(b);
 foreach unit_id in array array[a,b] loop
   result:=pg_temp.math_submission_gate(unit_id,online);
   if result->'resources' is distinct from '{"mode":"online","unlocked":false,"required":2,"submitted":1}'::jsonb
      or result->'review' is distinct from online->'review' then raise exception 'partial'; end if;
 end loop;
 insert into pg_temp.exam_submissions select b,student_id,now() from pg_temp.exam_seats where slot_id=a;
 if pg_temp.math_submission_gate(b,online)->'resources' is distinct from (online->'resources'||'{"unlocked":true,"submitted":2,"required":2}'::jsonb)
 or pg_temp.math_submission_gate(a,online)#>>'{resources,unlocked}' is distinct from 'true' then raise exception 'both'; end if;
 update pg_temp.exam_submissions set submitted_at=((current_date+1+time '16:00') at time zone 'Asia/Bangkok') where slot_id=b;
 if pg_temp.math_submission_gate(a,online)#>>'{resources,unlocked}' is distinct from 'false' then raise exception 'deadline'; end if;
end $test$;
select 'PASS: onsite, no exam, other student, single, partial (both IDs), complete' as checks;
