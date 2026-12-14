begin;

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
  insert into student_care_private.seat_bookings (student_id,slot_id,booking_day,booked_at,confirmed_at)
  values (student,p_slot_id,day,booked,case when late then booked end);
  return case when late then 'booked_late' else 'booked' end;
end;
$$;
revoke all on function student_care_private.book_calendar_slot(uuid) from public, anon, authenticated;

create or replace function public.book_calendar_slot(p_slot_id uuid, p_mode text)
returns text language plpgsql security definer set search_path = ''
as $$
declare result text;
begin
  if p_mode is null or p_mode not in ('onsite', 'online') then return 'mode_required'; end if;
  result := student_care_private.book_calendar_slot(p_slot_id);
  if result in ('booked','booked_late') then
    update student_care_private.seat_bookings
    set attendance_mode = p_mode
    where student_id = auth.uid() and slot_id = p_slot_id;
  end if;
  return result;
end;
$$;
revoke all on function public.book_calendar_slot(uuid,text) from public, anon;
grant execute on function public.book_calendar_slot(uuid,text) to authenticated;

create or replace function public.calendar_booking_modes(p_start timestamptz, p_end timestamptz)
returns table (
  id uuid, starts_at timestamptz, ends_at timestamptz, lesson_title text, lesson_details text,
  is_open boolean, can_book boolean, booked_by_me boolean, day_booked_by_me boolean,
  day_count integer, my_mode text, day_bookings jsonb
)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.starts_at, s.ends_at, s.lesson_title, s.lesson_details, s.is_open,
    s.can_book and ((s.starts_at at time zone 'Asia/Bangkok')::date <> (now() at time zone 'Asia/Bangkok')::date
      or (now() at time zone 'Asia/Bangkok')::time < time '15:31'), s.booked_by_me, s.day_booked_by_me, s.day_count,
    (select b.attendance_mode from student_care_private.seat_bookings b
      where b.slot_id = s.id and b.student_id = (select auth.uid())),
    case when (select student_care_private.is_admin()) then (
      select coalesce(jsonb_agg(jsonb_build_object('name', p.display_name, 'mode', b.attendance_mode)
        order by p.display_name, p.id), '[]'::jsonb)
      from student_care_private.seat_bookings b
      join public.profiles p on p.id = b.student_id
      where b.booking_day = (s.starts_at at time zone 'Asia/Bangkok')::date
    ) else null end
  from public.calendar_booking_week(p_start, p_end) s
  order by s.starts_at;
$$;
revoke all on function public.calendar_booking_modes(timestamptz,timestamptz) from public, anon;
grant execute on function public.calendar_booking_modes(timestamptz,timestamptz) to authenticated;

commit;
