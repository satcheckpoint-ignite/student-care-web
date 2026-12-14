begin;
create function student_care_private.unused_round(p_slot uuid)
returns boolean language sql stable set search_path='' as $$
  select not exists (select from student_care_private.seat_bookings where slot_id=p_slot)
     and not exists (select from student_care_private.cancelled_seat_bookings where slot_id=p_slot)
     and not exists (select from student_care_private.exam_attempt_windows where slot_id=p_slot)
     and not exists (select from student_care_private.exam_submissions where slot_id=p_slot);
$$;
revoke all on function student_care_private.unused_round(uuid) from public,anon,authenticated;

create function public.admin_deletable_rounds(p_start timestamptz,p_end timestamptz)
returns table(id uuid) language sql stable security definer set search_path='' as $$
  select s.id from public.calendar_slots s
  where (select student_care_private.is_admin()) and s.starts_at>=p_start and s.starts_at<p_end
    and p_end-p_start<=interval '32 days' and s.cancelled_at is null
    and student_care_private.unused_round(s.id);
$$;

create function public.admin_delete_unused_round(p_slot uuid)
returns text language plpgsql security definer set search_path='' as $$
declare slot public.calendar_slots;
begin
  if not student_care_private.is_admin() then raise exception 'admin_required'; end if;
  select * into slot from public.calendar_slots where id=p_slot for update;
  if not found then return 'missing'; end if;
  if slot.cancelled_at is not null or not student_care_private.unused_round(p_slot) then return 'protected'; end if;
  delete from student_care_private.slot_exams where slot_id=p_slot;
  delete from public.calendar_slots where id=p_slot;
  return 'deleted';
exception when foreign_key_violation then return 'protected';
end $$;
revoke all on function public.admin_deletable_rounds(timestamptz,timestamptz), public.admin_delete_unused_round(uuid) from public,anon;
grant execute on function public.admin_deletable_rounds(timestamptz,timestamptz), public.admin_delete_unused_round(uuid) to authenticated;
commit;
