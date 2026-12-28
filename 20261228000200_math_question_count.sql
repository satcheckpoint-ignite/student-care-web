begin;
-- The ready screen needs a count, not the question bank.
do $patch$
declare
 ddl text := pg_get_functiondef('public.slot_exam(uuid)'::regprocedure);
 marker text := 'data:=student_care_private.gate_math_links(p_slot_id,data);';
begin
 if strpos(ddl,marker)=0 then raise exception 'Missing Math submission gate'; end if;
 if strpos(ddl,'''question_count''')=0 then
   execute replace(ddl,marker,marker || $count$
 if data->>'status'='ready' then
   data:=data || jsonb_build_object('question_count',(
     select jsonb_array_length(e.questions)
     from student_care_private.slot_exams x
     join student_care_private.exam_sets e on e.id=x.exam_id
     where x.slot_id=p_slot_id and e.archived_at is null
   ));
 end if;
$count$);
 end if;
end $patch$;
commit;
