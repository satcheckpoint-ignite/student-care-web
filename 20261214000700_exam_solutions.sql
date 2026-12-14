begin;

create or replace function public.admin_save_exam_notes(
  p_exam_id uuid, p_minutes integer, p_original jsonb, p_notes jsonb
) returns text language plpgsql security definer set search_path = '' as $$
declare
  current_questions jsonb;
  updated jsonb := '[]';
  note jsonb;
  question jsonb;
begin
  if not student_care_private.is_admin() then return 'denied'; end if;
  if p_minutes is not null and p_minutes not between 1 and 1440 then return 'invalid'; end if;
  select questions into current_questions from student_care_private.exam_sets
    where id=p_exam_id and archived_at is null for update;
  if not found then return 'missing'; end if;
  if p_original is distinct from current_questions then return 'conflict'; end if;
  if jsonb_typeof(p_notes) is distinct from 'array'
    or jsonb_array_length(p_notes) <> jsonb_array_length(current_questions) then return 'invalid'; end if;
  for i in 0..jsonb_array_length(current_questions)-1 loop
    note := p_notes->i;
    question := current_questions->i;
    if jsonb_typeof(note->'solution') is distinct from 'string'
      or length(note->>'solution') > 8000
      or jsonb_typeof(note->'tags') is distinct from 'array' then return 'invalid'; end if;
    if (jsonb_array_length(note->'tags') > 2 and note->'tags' is distinct from question->'tags')
      or exists (select from jsonb_array_elements(note->'tags') tag
        where jsonb_typeof(tag) <> 'string' or length(trim(tag#>>'{}')) not between 1 and 60)
      then return 'invalid'; end if;
    updated := updated || jsonb_build_array(question || jsonb_build_object(
      'tags',note->'tags','solution',note->>'solution'));
  end loop;
  update student_care_private.exam_sets set questions=updated,duration_minutes=p_minutes where id=p_exam_id;
  return 'saved';
end $$;
revoke all on function public.admin_save_exam_notes(uuid,integer,jsonb,jsonb) from public,anon;
grant execute on function public.admin_save_exam_notes(uuid,integer,jsonb,jsonb) to authenticated;

-- Match assigned subsets by question content, never by their position in the subset.
-- Ambiguous or archived sets retain the solution saved at assignment time.
create or replace function student_care_private.practice_solution(p_title text, p_question jsonb)
returns text language sql stable set search_path='' as $$
  select case when count(*)=1 then max(item->>'solution') else p_question->>'solution' end
  from student_care_private.exam_sets e
  cross join lateral jsonb_array_elements(e.questions) item
  where e.title=p_title and e.archived_at is null
    and item - 'tags' - 'solution' = p_question - 'tags' - 'solution';
$$;
revoke all on function student_care_private.practice_solution(text,jsonb) from public,anon,authenticated;

create or replace function public.my_exam_practice()
returns table(slot_id uuid, practice_title text, source_numbers integer[], assigned_at timestamptz,
  submitted_at timestamptz, score integer, questions jsonb)
language sql stable security definer set search_path = '' as $$
  select a.slot_id,a.practice_title,a.source_numbers,a.assigned_at,a.submitted_at,a.score,
    (
      select jsonb_agg(jsonb_build_object('prompt',q->>'prompt','kind',q->>'kind','choices',q->'choices') ||
        case when a.submitted_at is null then '{}'::jsonb else jsonb_build_object(
          'answer', a.answers->(position::int-1), 'key', q->'correct',
          'solution', student_care_private.practice_solution(a.practice_title,q),
          'is_correct', coalesce(student_care_private.exam_answer_correct(q,a.answers->(position::int-1)),false)
        ) end order by position)
      from jsonb_array_elements(a.questions) with ordinality as t(q,position)
    )
  from student_care_private.exam_practice_assignments a
  where a.student_id=(select auth.uid()) and (select public.student_has_access()) and (select student_care_private.has_student_access())
  order by a.assigned_at desc;
$$;
commit;
