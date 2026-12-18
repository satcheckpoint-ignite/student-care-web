begin;

-- Normalize titles used by existing rounds, including Algebra1, Algebra 2 and Geometry01.
create or replace function student_care_private.lesson_topic(title text)
returns text language sql immutable strict set search_path = '' as $$
  with names as (
    select regexp_replace(btrim(title), '[[:space:]#()_.0-9-]+$', '') as base
  )
  select case regexp_replace(lower(base), '[[:space:]&+_./-]+', '', 'g')
    when 'algebra' then 'Algebra'
    when 'coordinatesgraphs' then 'Coordinates & Graphs'
    when 'coordinatesandgraphs' then 'Coordinates & Graphs'
    when 'coordinates' then 'Coordinates & Graphs'
    when 'graphs' then 'Coordinates & Graphs'
    when 'function' then 'Function'
    when 'functions' then 'Function'
    when 'problemsolving' then 'Problem Solving'
    when 'dataanalysis' then 'Data Analysis'
    when 'geometry' then 'Geometry & Trigonometry'
    when 'trigonometry' then 'Geometry & Trigonometry'
    when 'geometrytrigonometry' then 'Geometry & Trigonometry'
    when 'geometryandtrigonometry' then 'Geometry & Trigonometry'
    else coalesce(nullif(base,''), btrim(title))
  end from names;
$$;

-- Read the actual check-ins, including past rounds. Undoing a check-in immediately restores eligibility.
create or replace function student_care_private.checked_lessons()
returns table(topic text, lesson_title text, starts_at timestamptz, attendance_mode text)
language sql stable set search_path = '' as $$
  select student_care_private.lesson_topic(s.lesson_title), s.lesson_title, s.starts_at, b.attendance_mode
  from student_care_private.seat_bookings b join public.calendar_slots s on s.id=b.slot_id
  where b.student_id=(select auth.uid()) and b.checked_in and s.cancelled_at is null;
$$;

create or replace function student_care_private.full_lesson_topics()
returns setof text language sql stable set search_path = '' as $$
  select h.topic from student_care_private.checked_lessons() h group by h.topic having count(*) >= 4;
$$;

create or replace function public.my_learning_history()
returns table(topic text, lesson_title text, starts_at timestamptz, attendance_mode text)
language sql stable security definer set search_path = '' as $$
  select h.* from student_care_private.checked_lessons() h
  where exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='student')
    and (select public.checkpoint_permissions()->>'papers')='true'
  order by h.starts_at desc;
$$;

-- Keep the existing Admin calendar and the seat counts intact.
create or replace function public.student_calendar_booking_modes(p_start timestamptz, p_end timestamptz)
returns table (
  id uuid, starts_at timestamptz, ends_at timestamptz, lesson_title text, lesson_details text,
  is_open boolean, can_book boolean, booked_by_me boolean, day_booked_by_me boolean,
  day_count integer, my_mode text, day_bookings jsonb, lesson_limit_reached boolean
)
language sql stable security definer set search_path = '' as $$
  select c.id, c.starts_at, c.ends_at, c.lesson_title, c.lesson_details, c.is_open,
    c.can_book and f.topic is null, c.booked_by_me, c.day_booked_by_me, c.day_count,
    c.my_mode, null::jsonb, f.topic is not null and not c.booked_by_me
  from public.calendar_booking_modes(p_start,p_end) c
  left join student_care_private.full_lesson_topics() f(topic)
    on f.topic=student_care_private.lesson_topic(c.lesson_title)
  where (select student_care_private.has_student_access())
  order by c.starts_at;
$$;

revoke all on function student_care_private.lesson_topic(text), student_care_private.checked_lessons(),
  student_care_private.full_lesson_topics() from public, anon, authenticated;
revoke all on function public.my_learning_history(), public.student_calendar_booking_modes(timestamptz,timestamptz)
  from public, anon;
grant execute on function public.my_learning_history(), public.student_calendar_booking_modes(timestamptz,timestamptz)
  to authenticated;

-- Check inside the existing booking transaction even when the browser has an old calendar.
create or replace function student_care_private.book_calendar_slot(p_slot_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  student uuid := auth.uid();
  slot public.calendar_slots%rowtype;
  day date;
  booked timestamptz;
  local_now timestamp;
  late boolean := false;
begin
  if not student_care_private.has_student_access() then return 'not_eligible'; end if;

  select * into slot from public.calendar_slots s where s.id = p_slot_id for share;
  if not found or not slot.is_open or slot.starts_at <= clock_timestamp() then return 'closed'; end if;
  day := (slot.starts_at at time zone 'Asia/Bangkok')::date;
  perform pg_advisory_xact_lock(7308215, day - date '2000-01-01');

  -- Decide after waiting for the daily capacity lock, even for a stale browser tab.
  booked := clock_timestamp();
  local_now := booked at time zone 'Asia/Bangkok';
  if day = local_now::date then
    if local_now::time >= time '15:31' then return 'cutoff'; end if;
    late := local_now::time >= time '13:00';
  end if;
  if slot.starts_at <= booked or slot.cancelled_at is not null then return 'closed'; end if;
  if exists (select 1 from student_care_private.seat_bookings b
    where b.student_id = student and b.booking_day = day) then
    return 'already_booked';
  end if;
  if (select count(*) from student_care_private.seat_bookings b where b.booking_day = day) >= 20 then
    return 'full';
  end if;
  if student_care_private.lesson_topic(slot.lesson_title) in
    (select * from student_care_private.full_lesson_topics()) then
    return 'lesson_limit';
  end if;
  insert into student_care_private.seat_bookings (student_id,slot_id,booking_day,booked_at,confirmed_at)
  values (student,p_slot_id,day,booked,case when late then booked end);
  return case when late then 'booked_late' else 'booked' end;
end;
$$;
revoke all on function student_care_private.book_calendar_slot(uuid) from public, anon, authenticated;

commit;
