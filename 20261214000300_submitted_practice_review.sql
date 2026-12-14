begin;
create or replace function public.my_exam_practice()
returns table(slot_id uuid, practice_title text, source_numbers integer[], assigned_at timestamptz,
  submitted_at timestamptz, score integer, questions jsonb)
language sql stable security definer set search_path = '' as $$
  select a.slot_id,a.practice_title,a.source_numbers,a.assigned_at,a.submitted_at,a.score,
    (
      select jsonb_agg(jsonb_build_object('prompt',q->>'prompt','kind',q->>'kind','choices',q->'choices') ||
        case when a.submitted_at is null then '{}'::jsonb else jsonb_build_object(
          'answer', a.answers->(position::int-1), 'key', q->'correct',
          'is_correct', coalesce(student_care_private.exam_answer_correct(q,a.answers->(position::int-1)),false)
        ) end order by position)
      from jsonb_array_elements(a.questions) with ordinality as t(q,position)
    )
  from student_care_private.exam_practice_assignments a
  where a.student_id=(select auth.uid()) and (select public.student_has_access()) and (select student_care_private.has_student_access())
  order by a.assigned_at desc;
$$;

create or replace function student_care_private.can_download_exam_image(object_name text)
returns boolean language sql stable security definer set search_path=''
as $$
 select student_care_private.is_admin() or (
   public.student_has_access() and student_care_private.has_student_access() and exists (
     select 1 from student_care_private.exam_practice_assignments a
     cross join lateral jsonb_array_elements(a.questions) q
     where a.student_id=auth.uid()
       and (strpos(q->>'prompt','[[image:'||object_name||'|') > 0
         or exists (select 1 from jsonb_array_elements_text(
           case when jsonb_typeof(q->'choices')='array' then q->'choices' else '[]'::jsonb end) c
           where strpos(c,'[[image:'||object_name||'|') > 0))
   )
 ) or (
   student_care_private.has_student_access() and exists (
     select 1 from student_care_private.seat_bookings b
     join public.calendar_slots s on s.id=b.slot_id
     join student_care_private.slot_exams x on x.slot_id=s.id
     join student_care_private.exam_sets e on e.id=x.exam_id
     left join student_care_private.exam_attempt_windows w on w.slot_id=s.id and w.student_id=b.student_id
     where b.student_id=auth.uid() and e.archived_at is null
       and statement_timestamp() >= s.starts_at-interval '24 hours' and statement_timestamp() < s.starts_at
       and coalesce(w.deadline > statement_timestamp(),e.duration_minutes is null)
       and not exists (select 1 from student_care_private.exam_submissions t where t.slot_id=s.id and t.student_id=b.student_id)
       and exists (
         select 1 from jsonb_array_elements(e.questions) q
         where strpos(q->>'prompt','[[image:'||object_name||'|') > 0
           or exists (select 1 from jsonb_array_elements_text(coalesce(q->'choices','[]'::jsonb)) c
             where strpos(c,'[[image:'||object_name||'|') > 0)
       )
   )
 );
$$;

commit;

