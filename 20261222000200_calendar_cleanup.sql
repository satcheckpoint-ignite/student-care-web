begin;
-- The publication row controls calendar visibility only. Keep the original
-- cancelled slot, notices, mail, attendance and exam records when hiding.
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
  join public.calendar_slots c on c.id=s.id
  where c.cancelled_at is null or exists(select from public.calendar_cancelled_rounds p where p.id=s.id)
  order by s.starts_at;
$$;

create function student_care_private.calendar_action(p_slot uuid)
returns text language sql stable set search_path='' as $$
 select case
   when exists(select from student_care_private.seat_bookings b where b.slot_id=s.id) then null
   when s.cancelled_at is not null and not exists(select from public.calendar_cancelled_rounds p where p.id=s.id) then null
   when student_care_private.unused_round(s.id)
    and not exists(select from public.class_cancellation_notices n where n.slot_id=s.id) then 'delete'
   when s.cancelled_at is not null then 'hide'
 end from public.calendar_slots s where s.id=p_slot;
$$;
revoke all on function student_care_private.calendar_action(uuid) from public,anon,authenticated;

create function public.admin_calendar_actions(p_start timestamptz,p_end timestamptz)
returns table(id uuid,action text) language sql stable security definer set search_path='' as $$
 select s.id,student_care_private.calendar_action(s.id)
 from public.calendar_slots s where (select student_care_private.is_admin())
 and s.starts_at>=p_start and s.starts_at<p_end and p_end-p_start<=interval '32 days';
$$;

create function public.admin_cleanup_cancelled_round(p_slot uuid,p_action text)
returns text language plpgsql security definer set search_path='' as $$
declare s public.calendar_slots;
begin
 if not student_care_private.is_admin() then raise exception 'admin_required'; end if;
 select * into s from public.calendar_slots where id=p_slot for update;
 if not found then return 'missing'; end if;
 if s.cancelled_at is null or p_action is null or p_action not in ('delete','hide')
    or student_care_private.calendar_action(p_slot) is distinct from p_action then return 'protected'; end if;
 if p_action='hide' then
   delete from public.calendar_cancelled_rounds where id=p_slot;
   return 'hidden';
 end if;
 -- Cascades to calendar publication and exam links only. Source sets stay intact.
 delete from public.calendar_slots where id=p_slot;
 return 'deleted';
exception when foreign_key_violation then return 'protected';
end $$;
revoke all on function public.admin_calendar_actions(timestamptz,timestamptz),public.admin_cleanup_cancelled_round(uuid,text) from public,anon;
grant execute on function public.admin_calendar_actions(timestamptz,timestamptz),public.admin_cleanup_cancelled_round(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
