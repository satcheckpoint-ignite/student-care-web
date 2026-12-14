begin;

-- Inclusive opening, exclusive submission deadline, both by the appointment date in Thailand.
create or replace function student_care_private.preclass_window(starts timestamptz)
returns tstzrange language sql stable strict set search_path = '' as $$
  select tstzrange(((d-1 + time '16:30') at time zone 'Asia/Bangkok'),
                   ((d + time '16:00') at time zone 'Asia/Bangkok'), '[)')
  from (select (starts at time zone 'Asia/Bangkok')::date as d) local_day;
$$;
revoke all on function student_care_private.preclass_window(timestamptz) from public, anon, authenticated;

create or replace function student_care_private.keep_open_exam_time()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.starts_at is distinct from old.starts_at
    and clock_timestamp() >= lower(student_care_private.preclass_window(old.starts_at))
    and exists(select 1 from student_care_private.slot_exams where slot_id=old.id) then
   raise exception 'exam_already_open';
 end if;
 return new;
end;
$$;

create or replace function public.admin_attach_exam(p_slot_id uuid,p_exam_id uuid)
returns text language plpgsql security definer set search_path=''
as $$
declare starts timestamptz; previous uuid;
begin
 if not student_care_private.is_admin() then return 'denied'; end if;
 select starts_at into starts from public.calendar_slots where id=p_slot_id for update;
 if not found or upper(student_care_private.preclass_window(starts)) <= clock_timestamp() then return 'closed'; end if;
 select exam_id into previous from student_care_private.slot_exams where slot_id=p_slot_id;
 if previous = p_exam_id then return 'saved'; end if;
 if previous is not null and lower(student_care_private.preclass_window(starts)) <= clock_timestamp() then return 'locked'; end if;
 if p_exam_id is null then
   delete from student_care_private.slot_exams where slot_id=p_slot_id;
 else
   perform pg_advisory_xact_lock(hashtextextended('exam-role:' || p_exam_id::text,0));
   if exists (
     select 1 from student_care_private.exam_practice_links link
     join student_care_private.exam_sets source on source.id=link.source_id and source.archived_at is null
     where link.practice_id=p_exam_id
   ) then return 'practice_only'; end if;
   perform 1 from student_care_private.exam_sets where id=p_exam_id and archived_at is null for share;
   if not found then return 'removed'; end if;
   insert into student_care_private.slot_exams(slot_id,exam_id) values(p_slot_id,p_exam_id)
   on conflict(slot_id) do update set exam_id=excluded.exam_id;
 end if;
 return 'saved';
end;
$$;

create or replace function public.slot_exam(p_slot_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare window_at tstzrange; row_data record; submitted timestamptz; deadline_at timestamptz; admin boolean := student_care_private.is_admin();
begin
 if not admin and not exists (
   select 1 from student_care_private.seat_bookings where slot_id=p_slot_id and student_id=auth.uid()
 ) then return jsonb_build_object('status','denied'); end if;
 if not admin and not student_care_private.has_student_access() then return jsonb_build_object('status','denied'); end if;
 select s.starts_at,e.id,e.title,e.questions,e.duration_minutes,e.archived_at into row_data
 from public.calendar_slots s left join student_care_private.slot_exams x on x.slot_id=s.id
 left join student_care_private.exam_sets e on e.id=x.exam_id where s.id=p_slot_id;
 if not found then return jsonb_build_object('status','denied'); end if;
 window_at := student_care_private.preclass_window(row_data.starts_at);
 if admin then
   return jsonb_build_object('status','admin','archived',row_data.archived_at is not null,'exam_title',row_data.title,'duration_minutes',row_data.duration_minutes,'exam_id',row_data.id,'opens_at',lower(window_at),'closes_at',upper(window_at),
     'submissions',(select coalesce(jsonb_agg(jsonb_build_object(
       'name',p.display_name,'answers',t.answers,'elapsed_ms',t.elapsed_ms,'submitted_at',t.submitted_at,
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
 if row_data.id is null then return jsonb_build_object('status','none'); end if;
 if row_data.archived_at is not null then return jsonb_build_object('status','removed'); end if;
 select submitted_at into submitted from student_care_private.exam_submissions where slot_id=p_slot_id and student_id=auth.uid();

   select least(deadline,upper(window_at)) into deadline_at from student_care_private.exam_attempt_windows
   where slot_id=p_slot_id and student_id=auth.uid();
 return jsonb_build_object('duration_minutes',row_data.duration_minutes,'deadline',deadline_at,'server_now',statement_timestamp(),'title',row_data.title,'opens_at',lower(window_at),'closes_at',upper(window_at),
   'status',case when submitted is not null then 'submitted' when statement_timestamp()>=upper(window_at) then 'closed'
     when statement_timestamp()<lower(window_at) then 'early' when row_data.duration_minutes is not null and deadline_at is null then 'ready' when deadline_at <= statement_timestamp() then 'expired' else 'open' end,
   'questions',case when submitted is null and statement_timestamp() <@ window_at and (coalesce(deadline_at > statement_timestamp(), row_data.duration_minutes is null))
     then (select jsonb_agg(jsonb_build_object('prompt',q->>'prompt','choices',q->'choices','kind',q->>'kind') order by ord)
       from jsonb_array_elements(row_data.questions) with ordinality as e(q,ord)) else null end);
end;
$$;

create or replace function public.start_slot_exam(p_slot_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare starts timestamptz; minutes integer; archived timestamptz; current_time_at timestamptz;
begin
 if not student_care_private.has_student_access() then return jsonb_build_object('status','denied'); end if;
 select s.starts_at,e.duration_minutes,e.archived_at into starts,minutes,archived from public.calendar_slots s
 join student_care_private.slot_exams x on x.slot_id=s.id join student_care_private.exam_sets e on e.id=x.exam_id where s.id=p_slot_id for update of s for share of e;
 if not found then return jsonb_build_object('status','none'); end if;
 perform 1 from student_care_private.seat_bookings where slot_id=p_slot_id and student_id=auth.uid() for share;
 if not found then return jsonb_build_object('status','denied'); end if;
 if archived is not null then return jsonb_build_object('status','removed'); end if;
 current_time_at := clock_timestamp();
 if minutes is not null and current_time_at <@ student_care_private.preclass_window(starts)
   and not exists (select 1 from student_care_private.exam_submissions where slot_id=p_slot_id and student_id=auth.uid()) then
   insert into student_care_private.exam_attempt_windows(slot_id,student_id,deadline)
   values (p_slot_id,auth.uid(),least(upper(student_care_private.preclass_window(starts)),current_time_at + make_interval(mins=>minutes)))
   on conflict (slot_id,student_id) do nothing;
 end if;
 return public.slot_exam(p_slot_id);
end;
$$;

create or replace function student_care_private.save_exam_attempt(p_slot_id uuid,p_answers jsonb,p_elapsed_ms jsonb)
returns text language plpgsql security definer set search_path=''
as $$
declare starts timestamptz; expected integer; exam_questions jsonb; minutes integer; archived timestamptz; attempt_deadline timestamptz; learner uuid := auth.uid();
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
 select deadline into attempt_deadline from student_care_private.exam_attempt_windows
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
 if p_elapsed_ms is not null then
   if jsonb_typeof(p_elapsed_ms) <> 'array' then return 'invalid'; end if;
   if jsonb_array_length(p_elapsed_ms) <> expected or exists (
     select 1 from jsonb_array_elements(p_elapsed_ms) t
     where jsonb_typeof(t) <> 'number' or t::text !~ '^[0-9]{1,8}$'
   ) then return 'invalid'; end if;
   if (select sum(t::text::bigint) from jsonb_array_elements(p_elapsed_ms) t) > 86400000 then return 'invalid'; end if;
 end if;
 insert into student_care_private.exam_submissions(slot_id,student_id,answers,elapsed_ms)
 values(p_slot_id,learner,p_answers,p_elapsed_ms)
 on conflict(slot_id,student_id) do nothing;
 return 'submitted';
end;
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
       and statement_timestamp() <@ student_care_private.preclass_window(s.starts_at)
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

create or replace function public.slot_exam_timing(p_slot_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare is_admin boolean := student_care_private.is_admin();
        exam record;
        own_times jsonb;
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
   select elapsed_ms into own_times from student_care_private.exam_submissions
   where slot_id=p_slot_id and student_id=auth.uid();
   if not found then return null; end if;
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
 return jsonb_build_object('own_ms',own_times,'average_ms',averages,'count',jsonb_array_length(exam.questions));
end;
$$;

create or replace function public.admin_operations_today()
returns jsonb language sql stable security definer set search_path = '' as $$
  with today as (select (now() at time zone 'Asia/Bangkok')::date as day)
  select jsonb_build_object('day', d.day, 'rounds', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'title', s.lesson_title, 'starts_at', s.starts_at, 'ends_at', s.ends_at,
      'owners', coalesce(to_jsonb(o.names), '[]'::jsonb), 'exam_title', e.title,
      'questions', coalesce(jsonb_array_length(e.questions),0),
      'practice_title', practice.title,
      'cancelled_students', coalesce((
        select jsonb_agg(jsonb_build_object('name',p.display_name,'mode',c.attendance_mode,
          'cancelled_at',c.cancelled_at) order by c.cancelled_at)
        from (
          select distinct on (b.student_id) b.student_id,b.attendance_mode,b.cancelled_at
          from student_care_private.cancelled_seat_bookings b
          where b.slot_id=s.id and s.cancelled_at is null
            and (b.cancelled_at at time zone 'Asia/Bangkok')::date=d.day
            and not exists (select from student_care_private.seat_bookings active
                            where active.slot_id=s.id and active.student_id=b.student_id)
          order by b.student_id,b.cancelled_at desc
        ) c join public.profiles p on p.id=c.student_id
      ), '[]'::jsonb),
      'students', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.display_name, 'mode', b.attendance_mode, 'checked_in', b.checked_in,
          'confirmed_at', b.confirmed_at,
          'submitted_at', sub.submitted_at, 'acknowledged_at', a.acknowledged_at,
          'practice_numbers', pa.source_numbers, 'practice_submitted_at', pa.submitted_at,
          'before_cutoff', sub.submitted_at < upper(student_care_private.preclass_window(s.starts_at)),
          'correct', case when sub.submitted_at is not null then (
            select jsonb_agg(coalesce(student_care_private.exam_answer_correct(q.question,sub.answers->(q.ord::int-1)),false) order by q.ord)
            from jsonb_array_elements(e.questions) with ordinality q(question,ord)
          ) end
        ) order by p.display_name, p.id)
        from student_care_private.seat_bookings b join public.profiles p on p.id = b.student_id
        left join student_care_private.exam_submissions sub on sub.slot_id = b.slot_id and sub.student_id = b.student_id
        left join student_care_private.exam_acknowledgments a on a.slot_id = b.slot_id and a.student_id = b.student_id
        left join student_care_private.exam_practice_assignments pa on pa.slot_id=b.slot_id and pa.student_id=b.student_id
        where b.slot_id = s.id
      ), '[]'::jsonb)
    ) order by s.starts_at)
    from public.calendar_slots s
    left join student_care_private.slot_owners o on o.slot_id = s.id
    left join student_care_private.slot_exams x on x.slot_id = s.id
    left join student_care_private.exam_sets e on e.id = x.exam_id
    left join student_care_private.exam_practice_links link on link.source_id=e.id
    left join student_care_private.exam_sets practice on practice.id=link.practice_id and practice.archived_at is null
    where s.starts_at >= (d.day::timestamp at time zone 'Asia/Bangkok')
      and s.starts_at < ((d.day+1)::timestamp at time zone 'Asia/Bangkok')
  ), '[]'::jsonb))
  from today d where student_care_private.is_admin();
$$;

commit;
