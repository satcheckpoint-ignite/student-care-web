begin;
alter table student_care_private.seat_bookings add column if not exists confirmed_at timestamptz;

create or replace function public.respond_today(p_slot uuid,p_booked_at timestamptz,p_confirm boolean)
returns text language plpgsql security definer set search_path='' as $$
declare
  learner uuid := auth.uid();
  slot_start timestamptz;
  today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if p_confirm is null or learner is null or not student_care_private.has_student_access()
    or not exists (select from public.profiles where id=learner and role='student')
    then return 'denied'; end if;

  select starts_at into slot_start from public.calendar_slots
    where id=p_slot and cancelled_at is null for share;
  if not found or (slot_start at time zone 'Asia/Bangkok')::date<>today then return 'closed'; end if;
  -- Match the booking lock order and reject stale tabs after cancellation and rebooking.
  perform pg_advisory_xact_lock(7308215, today - date '2000-01-01');
  perform 1 from student_care_private.seat_bookings
    where slot_id=p_slot and student_id=learner and booking_day=today
      and booked_at=p_booked_at and not checked_in for update;
  if not found or slot_start<=clock_timestamp() then return 'closed'; end if;
  if not p_confirm then return public.cancel_calendar_booking(p_slot); end if;
  update student_care_private.seat_bookings set confirmed_at=coalesce(confirmed_at,clock_timestamp())
    where student_id=learner and slot_id=p_slot;
  return 'confirmed';
end $$;
revoke all on function public.respond_today(uuid,timestamptz,boolean) from public,anon;
grant execute on function public.respond_today(uuid,timestamptz,boolean) to authenticated;

create or replace function public.my_appointments_with_response()
returns table (
  title text, starts_at timestamptz, ends_at timestamptz,
  location text, attendance_mode text, cancelled boolean,
  slot_id uuid, booked_at timestamptz, confirmed_at timestamptz, can_respond boolean
)
language sql stable security definer set search_path = ''
as $$
  with student as (
    select p.id
    from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'student'
      and (select student_care_private.has_student_access())
  )
  select s.lesson_title, s.starts_at, s.ends_at, null::text, b.attendance_mode, false,
    b.slot_id, b.booked_at, b.confirmed_at,
    b.booking_day=(now() at time zone 'Asia/Bangkok')::date and s.starts_at>now()
      and s.cancelled_at is null and not b.checked_in
  from student_care_private.seat_bookings b
  join student u on u.id = b.student_id
  join public.calendar_slots s on s.id = b.slot_id
  union all
  select s.lesson_title, s.starts_at, s.ends_at, null::text, b.attendance_mode, true, b.slot_id, b.booked_at, null, false
  from student_care_private.cancelled_seat_bookings b
  join student u on u.id = b.student_id
  join public.calendar_slots s on s.id = b.slot_id
  union all
  select a.title, a.starts_at, null::timestamptz, a.location, null::text, a.status = 'cancelled', null, null, null, false
  from public.appointments a
  join student u on u.id = a.student_id;
$$;

revoke all on function public.my_appointments_with_response() from public, anon, authenticated;
grant execute on function public.my_appointments_with_response() to authenticated;

create or replace function public.booking_reminder_queue()
returns table(student_id uuid, booking_day date)
language sql stable security definer set search_path='' as $$
  select b.student_id,b.booking_day
  from student_care_private.seat_bookings b
  join public.calendar_slots s on s.id=b.slot_id
  join auth.users u on u.id=b.student_id
  where b.booking_day=(now() at time zone 'Asia/Bangkok')::date
    and (now() at time zone 'Asia/Bangkok')::time >= time '12:00'
    and (now() at time zone 'Asia/Bangkok')::time < time '13:00'
    and s.cancelled_at is null and s.starts_at>now() and u.email_confirmed_at is not null and u.email is not null
    and not exists(select 1 from student_care_private.booking_reminder_log l
      where l.student_id=b.student_id and l.booking_day=b.booking_day)
  order by s.starts_at,b.student_id;
$$;

create or replace function public.claim_booking_reminder(p_student uuid,p_day date)
returns jsonb language sql security definer set search_path='' as $$
  with reminder as materialized (
    select b.student_id,b.booking_day,b.slot_id,u.email,b.attendance_mode,s.lesson_title,s.starts_at,s.ends_at
    from student_care_private.seat_bookings b
    join public.calendar_slots s on s.id=b.slot_id
    join auth.users u on u.id=b.student_id
    join public.booking_reminder_queue() q on q.student_id=b.student_id and q.booking_day=b.booking_day
    where b.student_id=p_student and b.booking_day=p_day
    for update of b
  ), claimed as (
    insert into student_care_private.booking_reminder_log(student_id,booking_day)
    select r.student_id,r.booking_day from reminder r
    on conflict do nothing returning student_id,booking_day
  )
  select to_jsonb(r) from reminder r join claimed c using(student_id,booking_day);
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
          'before_cutoff', sub.submitted_at < ((d.day + time '16:30') at time zone 'Asia/Bangkok'),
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
