begin;

-- Keep the existing private function's signature, owner and privileges.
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
  -- Serialize the same student's requests even when the target days differ.
  perform pg_advisory_xact_lock(7308216, hashtext(student::text));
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
  -- Cancellations remove the seat. Only bookings after today in Bangkok use this allowance.
  if day > local_now::date and (
    select count(*) from student_care_private.seat_bookings b
    where b.student_id = student and b.booking_day > local_now::date
  ) >= 10 then
    return 'advance_limit';
  end if;
  insert into student_care_private.seat_bookings (student_id,slot_id,booking_day,booked_at,confirmed_at)
  values (student,p_slot_id,day,booked,case when late then booked end);
  return case when late then 'booked_late' else 'booked' end;
end;
$$;

commit;
