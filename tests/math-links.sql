-- Exercise the installed gate against temporary data without modifying bookings.
begin;
create temp table exam_seats(slot_id uuid,parent_id uuid,student_id uuid,attendance_mode text, booking_day date default current_date+1) on commit drop;
create temp table round_exam_units(id uuid,parent_id uuid) on commit drop;
create temp table slot_exams(slot_id uuid) on commit drop;
create temp table exam_submissions(slot_id uuid,student_id uuid,submitted_at timestamptz) on commit drop;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); learner uuid:=gen_random_uuid();
 src text:=pg_get_functiondef('student_care_private.math_submission_gate(uuid,jsonb)'::regprocedure);
 online jsonb:='{"resources":{"mode":"online","online_url":"demo","handout_url":"doc"},"review":[1]}';
 onsite jsonb:='{"resources":{"mode":"onsite","onsite_location":"Room 1","handout_url":"legacy","handouts":[{"url":"doc"}],"online_url":"zoom"}}';
 result jsonb; unit_id uuid;
begin
 execute replace(pg_get_functiondef('student_care_private.math_round_progress(uuid,uuid)'::regprocedure),'student_care_private.','pg_temp.');
 execute replace(replace(src,'student_care_private.','pg_temp.'),'auth.uid()',quote_literal(learner)||'::uuid');
 insert into pg_temp.exam_seats(slot_id,parent_id,student_id,attendance_mode) values(a,a,learner,'online'),(b,a,learner,'online');
 insert into pg_temp.round_exam_units values(a,a),(b,a);
 if pg_temp.math_submission_gate(a,onsite) ? 'resources' then raise exception 'mode mismatch'; end if;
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
 update pg_temp.exam_seats set attendance_mode='onsite';
 foreach unit_id in array array[a,b] loop
   result:=pg_temp.math_submission_gate(unit_id,onsite);
   if result->'resources' is distinct from '{"mode":"onsite","onsite_location":"Room 1","unlocked":false,"required":2,"submitted":1}'::jsonb
     then raise exception 'onsite partial: %',result; end if;
 end loop;
 update pg_temp.exam_submissions set submitted_at=submitted_at-interval '1 microsecond' where slot_id=b;
 result:=pg_temp.math_submission_gate(b,onsite);
 if result#>>'{resources,unlocked}' is distinct from 'true' or result->'resources' ? 'online_url'
   then raise exception 'onsite complete'; end if;
 update pg_temp.slot_exams set slot_id=gen_random_uuid() where slot_id=b;
 if pg_temp.math_submission_gate(a,onsite)#>>'{resources,unlocked}' is distinct from 'true' then raise exception 'onsite single'; end if;
 update pg_temp.slot_exams set slot_id=gen_random_uuid() where slot_id=a;
 if pg_temp.math_submission_gate(a,onsite)#>>'{resources,unlocked}' is distinct from 'false' then raise exception 'no onsite set'; end if;
end $test$;
rollback;
select 'PASS: onsite, no exam, other student, single, partial (both IDs), complete' as checks;
