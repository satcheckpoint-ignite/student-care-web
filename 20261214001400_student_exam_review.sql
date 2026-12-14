begin;

create or replace function public.slot_exam_timing(p_slot_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare is_admin boolean := student_care_private.is_admin();
        exam record;
        own_times jsonb;
        own_answers jsonb;
        review jsonb;
        averages jsonb;
begin
 if not is_admin and (not student_care_private.has_student_access() or not exists (
   select 1 from student_care_private.seat_bookings where slot_id=p_slot_id and student_id=auth.uid()
 )) then return null; end if;
 select s.starts_at, e.questions into exam from public.calendar_slots s
 join student_care_private.slot_exams x on x.slot_id=s.id
 join student_care_private.exam_sets e on e.id=x.exam_id where s.id=p_slot_id;
 if not found then return null; end if;
 if not is_admin then
   select elapsed_ms,answers into own_times,own_answers from student_care_private.exam_submissions
   where slot_id=p_slot_id and student_id=auth.uid();
   if not found then return null; end if;

   -- Only the authenticated submitter can receive this review.
   select jsonb_agg(jsonb_build_object(
     'kind', q.question->>'kind',
     'answer', own_answers->(q.ord::int-1),
     'key', q.question->'correct',
     'is_correct', coalesce(student_care_private.exam_answer_correct(
       q.question,own_answers->(q.ord::int-1)),false)
   ) order by q.ord) into review
   from jsonb_array_elements(exam.questions) with ordinality as q(question,ord);
 end if;
 if is_admin or statement_timestamp() >= upper(student_care_private.preclass_window(exam.starts_at)) then
   select jsonb_agg(a.average_ms order by q.ordinality) into averages
   from jsonb_array_elements(exam.questions) with ordinality q(question,ordinality)
   cross join lateral (
     select round(avg((t.elapsed_ms->>(q.ordinality::int-1))::bigint)) as average_ms
     from student_care_private.exam_submissions t
     where t.slot_id=p_slot_id and t.elapsed_ms is not null
       and student_care_private.exam_answer_correct(q.question,t.answers->(q.ordinality::int-1))
   ) a;
 end if;
 return jsonb_build_object('review',review,'own_ms',own_times,'average_ms',averages,'count',jsonb_array_length(exam.questions));
end;
$$;

commit;
