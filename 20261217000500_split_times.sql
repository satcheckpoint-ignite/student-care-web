begin;
-- Legacy submissions have null review_ms and other_ms, and retain their original elapsed_ms.
alter table student_care_private.exam_submissions
 add column if not exists review_ms jsonb,
 add column if not exists other_ms bigint;
alter table student_care_private.exam_attempt_windows add column if not exists timing_start timestamptz;
alter table student_care_private.exam_attempt_windows alter column timing_start set default clock_timestamp();
create or replace function student_care_private.save_exam_attempt(p_slot_id uuid,p_answers jsonb,p_elapsed_ms jsonb)
returns text language plpgsql security definer set search_path=''
as $$
declare revisits jsonb; other bigint; question_ms bigint; started timestamptz; starts timestamptz; expected integer; exam_questions jsonb; minutes integer; archived timestamptz; attempt_deadline timestamptz; learner uuid := auth.uid();
begin
 if not student_care_private.has_student_access() then return 'denied'; end if;
 select s.starts_at,jsonb_array_length(e.questions),e.duration_minutes,e.questions,e.archived_at into starts,expected,minutes,exam_questions,archived
 from public.calendar_slots s join student_care_private.slot_exams x on x.slot_id=s.id
 join student_care_private.exam_sets e on e.id=x.exam_id where s.id=p_slot_id for share of s,e;
 if not found then return 'denied'; end if;
 perform 1 from student_care_private.seat_bookings where slot_id=p_slot_id and student_id=learner for share;
 if not found then return 'denied'; end if;
 if archived is not null then return 'removed'; end if;
 if exists(select 1 from student_care_private.exam_submissions where slot_id=p_slot_id and student_id=learner)
   then return 'submitted'; end if;
 if not (clock_timestamp() <@ student_care_private.preclass_window(starts)) then return 'closed'; end if;
 select deadline,timing_start into attempt_deadline,started from student_care_private.exam_attempt_windows
   where slot_id=p_slot_id and student_id=learner;
 if minutes is not null and attempt_deadline is null then return 'not_started'; end if;
 if clock_timestamp() >= attempt_deadline then return 'closed'; end if;
 if jsonb_typeof(p_answers) is distinct from 'array' then return 'invalid'; end if;
 if jsonb_array_length(p_answers)<>expected or exists(
   select 1 from jsonb_array_elements(p_answers) with ordinality as a(answer,ord)
   where case when exam_questions->(a.ord::int-1)->>'kind' = 'grid'
     then jsonb_typeof(a.answer) <> 'string' or not student_care_private.grid_entry_allowed(a.answer#>>'{}')
     else jsonb_typeof(a.answer) <> 'number' or a.answer::text !~ '^[0-3]$' end
 ) then return 'invalid'; end if;
 if jsonb_typeof(p_elapsed_ms)='object' then
   revisits:=p_elapsed_ms->'review';
   if jsonb_typeof(revisits) is distinct from 'array' or jsonb_typeof(p_elapsed_ms->'solve') is distinct from 'array'
     or coalesce((p_elapsed_ms->'other')::text,'') !~ '^[0-9]{1,8}$' then return 'invalid'; end if;
   if jsonb_array_length(revisits)<>expected or exists (
     select from jsonb_array_elements(revisits) t where t::text !~ '^[0-9]{1,8}$'
   ) then return 'invalid'; end if;
   other:=(p_elapsed_ms->>'other')::bigint;
   p_elapsed_ms:=p_elapsed_ms->'solve';
 end if;
 if p_elapsed_ms is not null then
   if jsonb_typeof(p_elapsed_ms) <> 'array' then return 'invalid'; end if;
   if jsonb_array_length(p_elapsed_ms) <> expected or exists (
     select 1 from jsonb_array_elements(p_elapsed_ms) t
     where jsonb_typeof(t) <> 'number' or t::text !~ '^[0-9]{1,8}$'
   ) then return 'invalid'; end if;
   if (select sum(t::text::bigint) from jsonb_array_elements(p_elapsed_ms) t) > 86400000 then return 'invalid'; end if;
 end if;
 if revisits is not null then
   select sum(t::bigint) into question_ms from jsonb_array_elements_text(p_elapsed_ms||revisits) t;
   if question_ms+other>86400000 then return 'invalid'; end if;
   if started is not null then
     other:=greatest(other,round(extract(epoch from clock_timestamp()-started)*1000)::bigint-question_ms);
   end if;
 end if;
 insert into student_care_private.exam_submissions(slot_id,student_id,answers,elapsed_ms,review_ms,other_ms)
 values(p_slot_id,learner,p_answers,p_elapsed_ms,revisits,other)
 on conflict(slot_id,student_id) do nothing;
 return 'submitted';
end;
$$;


create or replace function public.slot_exam(p_slot_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare resources jsonb; window_at tstzrange; row_data record; submitted timestamptz; deadline_at timestamptz; admin boolean := student_care_private.is_admin();
begin
 if not admin and not exists (
   select 1 from student_care_private.seat_bookings where slot_id=p_slot_id and student_id=auth.uid()
 ) then return jsonb_build_object('status','denied'); end if;
 if not admin and not student_care_private.has_student_access() then return jsonb_build_object('status','denied'); end if;
 select s.starts_at,s.ends_at,s.cancelled_at,e.id,e.title,e.questions,e.duration_minutes,e.archived_at into row_data
 from public.calendar_slots s left join student_care_private.slot_exams x on x.slot_id=s.id
 left join student_care_private.exam_sets e on e.id=x.exam_id where s.id=p_slot_id;
 if not found then return jsonb_build_object('status','denied'); end if;
 window_at := student_care_private.preclass_window(row_data.starts_at);
 if admin then
   return jsonb_build_object('status','admin','archived',row_data.archived_at is not null,'exam_title',row_data.title,'duration_minutes',row_data.duration_minutes,'exam_id',row_data.id,'opens_at',lower(window_at),'closes_at',upper(window_at),
     'submissions',(select coalesce(jsonb_agg(jsonb_build_object(
       'name',p.display_name,'answers',t.answers,'elapsed_ms',t.elapsed_ms,'review_ms',t.review_ms,'other_ms',t.other_ms,'submitted_at',t.submitted_at,
       'score',review.score,'correct_by_question',review.correct_by_question) order by t.submitted_at),'[]'::jsonb)
       from student_care_private.exam_submissions t join public.profiles p on p.id=t.student_id
       cross join lateral (
         select count(*) filter (where checks.correct) as score,
           jsonb_agg(checks.correct order by checks.ord) as correct_by_question
         from (
           select ord,coalesce(student_care_private.exam_answer_correct(question,t.answers->(ord::int-1)),false) as correct
           from jsonb_array_elements(row_data.questions) with ordinality as q(question,ord)
         ) checks
       ) review where t.slot_id=p_slot_id),

     'questions',row_data.questions);
 end if;
 if row_data.cancelled_at is not null then return jsonb_build_object('status','denied'); end if;
 -- Keep room access available between the exam cutoff and the end of class.
 if statement_timestamp() >= lower(window_at) and statement_timestamp() < row_data.ends_at then
   select jsonb_strip_nulls(jsonb_build_object(
     'mode', b.attendance_mode,
     'online_url', case when b.attendance_mode='online' then nullif(o.online_url,'') end,
     'onsite_location', case when b.attendance_mode='onsite' then nullif(o.onsite_location,'') end,
     'handout_url', nullif(o.handout_url,'')
   )) into resources
   from student_care_private.seat_bookings b
   left join student_care_private.slot_owners o on o.slot_id=b.slot_id
   where b.slot_id=p_slot_id and b.student_id=auth.uid();
 end if;
 if row_data.id is null then return jsonb_build_object('status','none','resources',resources); end if;
 if row_data.archived_at is not null then return jsonb_build_object('status','removed','resources',resources); end if;
 select submitted_at into submitted from student_care_private.exam_submissions where slot_id=p_slot_id and student_id=auth.uid();

   select least(deadline,upper(window_at)) into deadline_at from student_care_private.exam_attempt_windows
   where slot_id=p_slot_id and student_id=auth.uid();
 return jsonb_build_object('resources',resources,'duration_minutes',row_data.duration_minutes,'deadline',deadline_at,'server_now',statement_timestamp(),'title',row_data.title,'opens_at',lower(window_at),'closes_at',upper(window_at),
   'status',case when submitted is not null then 'submitted' when statement_timestamp()>=upper(window_at) then 'closed'
     when statement_timestamp()<lower(window_at) then 'early' when row_data.duration_minutes is not null and deadline_at is null then 'ready' when deadline_at <= statement_timestamp() then 'expired' else 'open' end,
   'questions',case when submitted is null and statement_timestamp() <@ window_at and (coalesce(deadline_at > statement_timestamp(), row_data.duration_minutes is null))
     then (select jsonb_agg(jsonb_build_object('prompt',q->>'prompt','choices',q->'choices','kind',q->>'kind') order by ord)
       from jsonb_array_elements(row_data.questions) with ordinality as e(q,ord)) else null end);
end;
$$;




create or replace function public.slot_exam_timing(p_slot_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare is_admin boolean := student_care_private.is_admin();
        exam record;
        own_times jsonb; revisits jsonb; other bigint;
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
   select elapsed_ms,answers,review_ms,other_ms into own_times,own_answers,revisits,other from student_care_private.exam_submissions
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
       and (case when is_admin then (t.review_ms is not null or not exists(
         select from student_care_private.exam_submissions newer where newer.slot_id=p_slot_id and newer.review_ms is not null))
         else (t.review_ms is null)=(revisits is null) end)
       and student_care_private.exam_answer_correct(q.question,t.answers->(q.ordinality::int-1))
   ) a;
 end if;
 return jsonb_build_object('review',review,'own_ms',own_times,'review_ms',revisits,'other_ms',other,'average_ms',averages,'count',jsonb_array_length(exam.questions));
end;
$$;



-- A single row per submission. Use the same grading function as the admin report.
create or replace function public.checkpoint_score_page(p_after jsonb default null)
returns jsonb language sql stable security definer set search_path='' as $$
  with page as materialized (
    select t.slot_id,t.student_id,t.submitted_at,t.answers,t.elapsed_ms,t.review_ms,t.other_ms,
      p.display_name,s.starts_at,s.lesson_title,e.title,e.questions
    from student_care_private.exam_submissions t
    join public.profiles p on p.id=t.student_id
    join public.calendar_slots s on s.id=t.slot_id
    join student_care_private.slot_exams x on x.slot_id=t.slot_id
    join student_care_private.exam_sets e on e.id=x.exam_id
    where p_after is null or (t.submitted_at,t.slot_id,t.student_id) <
      ((p_after->>0)::timestamptz,(p_after->>1)::uuid,(p_after->>2)::uuid)
    order by t.submitted_at desc,t.slot_id desc,t.student_id desc limit 200
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'cursor',jsonb_build_array(r.submitted_at,r.slot_id,r.student_id),
    'lesson',r.lesson_title,'otherMs',r.other_ms,'starts',r.starts_at,'exam',r.title,'student',r.display_name,
    'items',(select jsonb_agg(jsonb_build_array(
      q->>'kind',r.answers->i,q->'correct',
      coalesce(student_care_private.exam_answer_correct(q,r.answers->i),false),
      r.elapsed_ms->i,r.review_ms->i
    ) order by ord) from jsonb_array_elements(r.questions) with ordinality as qs(q,ord)
      cross join lateral (select ord::int-1 as i) idx)
  ) order by r.submitted_at desc,r.slot_id desc,r.student_id desc),'[]'::jsonb) from page r;
$$;
revoke all on function public.checkpoint_score_page(jsonb) from public,anon,authenticated;
grant execute on function public.checkpoint_score_page(jsonb) to service_role;

notify pgrst,'reload schema';
commit;
