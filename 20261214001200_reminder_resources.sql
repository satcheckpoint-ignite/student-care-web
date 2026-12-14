begin;
alter table student_care_private.slot_owners add column if not exists handout_url text not null default '';

create or replace function public.admin_slot_resources(p_start timestamptz, p_end timestamptz)
returns table(slot_id uuid, names text[], online_url text, onsite_location text, handout_url text)
language sql stable security definer set search_path='' as $$
  select d.slot_id, d.names, d.online_url, d.onsite_location, o.handout_url
  from public.admin_slot_details(p_start,p_end) d
  join student_care_private.slot_owners o on o.slot_id=d.slot_id
  where student_care_private.is_admin();
$$;

create or replace function public.admin_save_slot_resources(
  p_slot uuid, p_names text, p_online_url text, p_onsite_location text, p_handout_url text
) returns boolean language plpgsql security definer set search_path='' as $$
declare document_link text := trim(coalesce(p_handout_url,''));
begin
  if not student_care_private.is_admin() or length(document_link)>2048
    or (document_link<>'' and document_link !~* '^https?://[^/[:space:]]+[^[:space:]]*$')
  then return false; end if;
  if not public.admin_save_slot_details(p_slot,p_names,p_online_url,p_onsite_location)
  then return false; end if;
  update student_care_private.slot_owners set handout_url=document_link where slot_id=p_slot;
  return true;
end;
$$;
revoke all on function public.admin_slot_resources(timestamptz,timestamptz),
  public.admin_save_slot_resources(uuid,text,text,text,text) from public,anon;
grant execute on function public.admin_slot_resources(timestamptz,timestamptz),
  public.admin_save_slot_resources(uuid,text,text,text,text) to authenticated;

create or replace function public.claim_booking_reminder(p_student uuid,p_day date)
returns jsonb language sql security definer set search_path='' as $$
  with reminder as materialized (
    select b.student_id,b.booking_day,b.slot_id,u.email,b.attendance_mode,s.lesson_title,s.starts_at,s.ends_at,
      case when b.attendance_mode='online' then nullif(o.online_url,'') end as online_url,
      case when b.attendance_mode='onsite' then nullif(o.onsite_location,'') end as onsite_location,
      nullif(o.handout_url,'') as handout_url
    from student_care_private.seat_bookings b
    join public.calendar_slots s on s.id=b.slot_id
    left join student_care_private.slot_owners o on o.slot_id=s.id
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

revoke all on function public.claim_booking_reminder(uuid,date) from public,anon,authenticated;
grant execute on function public.claim_booking_reminder(uuid,date) to service_role;
commit;
