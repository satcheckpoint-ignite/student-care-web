begin;
-- Only the caller's own attendance mode and materials are visible, never the roster.
create or replace function public.rw_booking(p_action text default 'list', p_slot uuid default null, p_mode text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s cp_verbal.calendar_slots%rowtype;
  d date;
  stamp timestamptz;
  outcome text := 'list';
  cards jsonb;
  capacity constant integer := 30;
begin
  if me is null or not exists (select 1 from public.profiles p where p.id=me and p.role='student')
    or not coalesce((public.checkpoint_permissions()->'course_flags') ? 'verbal_checkpoint',false)
  then raise exception 'rw_denied' using errcode = '42501'; end if;

  if p_action in ('book','cancel') then
    select * into s from cp_verbal.calendar_slots x where x.id=p_slot for share;
    if not found or s.cancelled_at is not null then
      outcome := 'closed';
    else
      d := (s.starts_at at time zone 'Asia/Bangkok')::date;
      perform pg_advisory_xact_lock(7308299, d - date '2000-01-01');
      stamp := clock_timestamp();
      if stamp >= s.starts_at then outcome := 'closed';
      elsif p_action='cancel' then
        delete from cp_verbal.seat_bookings b where b.student_id=me and b.slot_id=s.id and not b.checked_in;
        outcome := case when found then 'cancelled' else 'unchanged' end;
      elsif not s.is_open then outcome := 'closed';
      elsif p_mode is null or p_mode not in ('online','onsite') then outcome := 'invalid_mode';
      elsif exists(select 1 from cp_verbal.seat_bookings b where b.booking_day=d and b.student_id=me) then outcome := 'already';
      elsif p_mode='onsite' and (select count(*) from cp_verbal.seat_bookings b where b.booking_day=d and b.attendance_mode='onsite') >= capacity then outcome := 'onsite_full';
      else
        insert into cp_verbal.seat_bookings(student_id,slot_id,booking_day,attendance_mode,booked_at,confirmed_at)
        values(me,s.id,d,p_mode,stamp,stamp);
        outcome := 'booked';
      end if;
    end if;
  elsif p_action is distinct from 'list' then raise exception 'invalid_action';
  end if;

  stamp := clock_timestamp();
  with slots as (
    select x.*, (x.starts_at at time zone 'Asia/Bangkok')::date as day
    from cp_verbal.calendar_slots x where x.cancelled_at is null and x.ends_at>stamp
  ), totals as (
    select b.booking_day, count(*) filter (where b.attendance_mode='onsite') as n, bool_or(b.student_id=me) as mine
    from cp_verbal.seat_bookings b where b.booking_day in (select day from slots) group by b.booking_day
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',x.id,'starts_at',x.starts_at,'ends_at',x.ends_at,'lesson_title',x.lesson_title,
    'lesson_details',x.lesson_details,'my_mode',own.attendance_mode,
    'onsite_capacity',capacity,'remaining',greatest(0,capacity-coalesce(t.n,0)),
    'state',case when own.slot_id is not null then 'booked' when t.mine then 'already'
                 else 'open' end,
    'can_cancel',own.slot_id is not null and not own.checked_in and x.starts_at>stamp,
    'online_url',case when own.attendance_mode='online' then o.online_url end,
    'onsite_location',case when own.attendance_mode='onsite' then o.onsite_location end,
    'handout_url',o.handout_url
  ) order by x.starts_at,x.id),'[]'::jsonb) into cards
  from slots x left join totals t on t.booking_day=x.day
    left join cp_verbal.seat_bookings own on own.slot_id=x.id and own.student_id=me
    left join cp_verbal.slot_owners o on o.slot_id=own.slot_id
  where (x.is_open and x.starts_at>stamp) or own.slot_id is not null;
  return jsonb_build_object('status',outcome,'slots',cards);
end;
$$;
revoke all on function public.rw_booking(text,uuid,text) from public,anon,authenticated;
grant execute on function public.rw_booking(text,uuid,text) to authenticated;
notify pgrst, 'reload schema';
commit;
select 'R&W 30 onsite daily, unlimited online' as installed,
  has_function_privilege('authenticated','public.rw_booking(text,uuid,text)','execute') as signed_in,
  has_function_privilege('anon','public.rw_booking(text,uuid,text)','execute') as anonymous;
