begin;
set local lock_timeout='5s';

-- Each assigned source must provide its own link. Practice links and legacy
-- slot attachments are intentionally not counted.
create or replace function student_care_private.math_round_ready(p_slot uuid)
returns boolean language sql stable set search_path='' as $$
 select coalesce(bool_or(u.ordinal=1) and bool_and(coalesce(
   e.archived_at is null and not e.practice_only and
   e.math_handout ~* '^https?://[^/[:space:]]+[^[:space:]]*$',false)),false)
 from student_care_private.round_exam_units u
 left join student_care_private.slot_exams x on x.slot_id=u.id
 left join student_care_private.exam_sets e on e.id=x.exam_id
 where u.parent_id=p_slot;
$$;
revoke all on function student_care_private.math_round_ready(uuid) from public,anon,authenticated;

-- Existing deferred calendar trigger sees the final mappings at commit.
create or replace function student_care_private.require_math_handout()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.calendar_slots where id=new.id and is_open and cancelled_at is null)
    and not student_care_private.math_round_ready(new.id) then
   raise exception 'handout_required';
 end if;
 return null;
end $$;

-- Preserve installed booking rules, locks, notification logic and access checks.
do $migration$
declare
 booking text:=pg_get_functiondef('student_care_private.book_calendar_slot(uuid)'::regprocedure);
 listing text:=pg_get_functiondef('public.calendar_booking_modes(timestamptz,timestamptz)'::regprocedure);
 mapping text:=pg_get_functiondef('public.admin_save_round_exams(uuid,jsonb,uuid,uuid)'::regprocedure);
 choices text:=pg_get_functiondef('public.admin_round_choices(uuid)'::regprocedure);
begin
 if strpos(booking,'not slot.is_open')=0 or strpos(listing,'s.lesson_details, s.is_open,')=0
 or strpos(listing,'s.can_book and')=0 or strpos(mapping,'result:=public.admin_attach_exam')=0
 or strpos(choices,'''selected'',')=0 then raise exception 'unexpected calendar routines'; end if;

 -- Old open rounds pause automatically. Keep booked students and historical records intact.
 execute replace(booking,'not slot.is_open','not slot.is_open or not student_care_private.math_round_ready(p_slot_id)');
 execute replace(replace(listing,'s.lesson_details, s.is_open,',
   's.lesson_details, s.is_open and (s.starts_at<=now() or student_care_private.math_round_ready(s.id)),'),
   's.can_book and','s.can_book and student_care_private.math_round_ready(s.id) and');

 -- Changing assigned exams must not bypass the calendar trigger. Drafting and
 -- reassignment share the same transaction, so a failed reassignment rolls back both.
 execute replace(mapping,'result:=public.admin_attach_exam',$guard$
 if p_slot is not null and p_values->>'save_as_draft'='true' then
   update public.calendar_slots set is_open=false where id=target and is_open;
 end if;
 if exists(select from public.calendar_slots where id=target and is_open)
 and exists(select from student_care_private.exam_sets e where e.id in (p_first,p_second)
   and e.math_handout !~* '^https?://[^/[:space:]]+[^[:space:]]*$') then
    raise exception 'handout_required';
 end if;
 result:=public.admin_attach_exam$guard$);
 execute replace(choices,'''selected'',',$fields$'is_open',(select is_open from public.calendar_slots where id=p_slot),
 'selected',$fields$);
end $migration$;
notify pgrst,'reload schema';
commit;
