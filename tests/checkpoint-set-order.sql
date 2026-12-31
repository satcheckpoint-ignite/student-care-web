-- Verify installed code against two synthetic rounds. No student data is written.
begin;
create temporary table round_exam_units(id uuid, parent_id uuid, ordinal integer) on commit drop;
create temporary table exam_submissions(slot_id uuid, student_id uuid, submitted_at timestamptz) on commit drop;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
 other_id uuid:=gen_random_uuid(); f regprocedure;
begin
 execute replace(pg_get_functiondef('student_care_private.math_needs_first(uuid,uuid)'::regprocedure),
                 'student_care_private.', 'pg_temp.');
 insert into pg_temp.round_exam_units values (a,a,1),(b,a,2),(other_id,other_id,1);
 insert into pg_temp.exam_submissions values(a,other_id,now()),(other_id,s,now());
 if pg_temp.math_needs_first(a,s) or pg_temp.math_needs_first(other_id,s)
    or not pg_temp.math_needs_first(b,s) then raise exception 'Initial gate failed'; end if;
 insert into pg_temp.exam_submissions values(a,s,now());
 if pg_temp.math_needs_first(b,s) then raise exception 'Submission did not unlock'; end if;
 foreach f in array array['public.slot_exam(uuid)','public.start_slot_exam(uuid)',
   'student_care_private.save_exam_attempt(uuid,jsonb,jsonb)',
   'student_care_private.can_download_exam_image(text)','public.checkpoint_math_choice(uuid,text)',
   'public.checkpoint_math_progress(uuid,bigint,jsonb)','student_care_private.finish_math_timer(uuid,uuid)']::regprocedure[]
 loop
   if strpos(pg_get_functiondef(f),'student_care_private.math_needs_first(')=0 then
     raise exception 'Guard not installed: %',f;
   end if;
 end loop;
 if has_function_privilege('authenticated','student_care_private.math_needs_first(uuid,uuid)','EXECUTE')
    or has_function_privilege('anon','student_care_private.math_needs_first(uuid,uuid)','EXECUTE')
 then raise exception 'Guard must remain private'; end if;
end $test$;
rollback;
select 'PASS - 7 guards, student and round isolation, submission unlock' as checkpoint_order;
