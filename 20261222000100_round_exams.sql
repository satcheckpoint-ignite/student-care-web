begin;

-- One physical booking, up to two independently keyed exam attempts.
lock table public.calendar_slots in share row exclusive mode;
create table student_care_private.round_exam_units(
 id uuid primary key default gen_random_uuid(),
 parent_id uuid not null references public.calendar_slots(id) on delete cascade,
 ordinal smallint not null check(ordinal in (1,2)),
 unique(parent_id,ordinal), check((ordinal=1)=(id=parent_id))
);
alter table student_care_private.round_exam_units enable row level security;
insert into student_care_private.round_exam_units select id,id,1 from public.calendar_slots;
create function student_care_private.first_round_unit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into student_care_private.round_exam_units values(new.id,new.id,1);
 return new;
end $$;
revoke all on function student_care_private.first_round_unit() from public,anon,authenticated;
create trigger first_round_unit after insert on public.calendar_slots
for each row execute function student_care_private.first_round_unit();
alter table student_care_private.slot_exams
 drop constraint slot_exams_slot_id_fkey,
 add foreign key(slot_id) references student_care_private.round_exam_units(id) on delete cascade;

create view student_care_private.exam_rounds as
 select u.id,u.parent_id,u.ordinal,s.starts_at,s.ends_at,s.lesson_title,s.cancelled_at,s.is_open
 from public.calendar_slots s join student_care_private.round_exam_units u on u.parent_id=s.id;
create view student_care_private.exam_seats as
 select u.id slot_id,b.slot_id parent_id,b.student_id,b.booking_day,b.confirmed_at,b.booked_at,b.attendance_mode,b.checked_in
 from student_care_private.seat_bookings b join student_care_private.round_exam_units u on u.parent_id=b.slot_id;
revoke all on student_care_private.round_exam_units,student_care_private.exam_rounds,student_care_private.exam_seats from public,anon,authenticated;

-- Preserve the installed timing, grading, access checks and report formats.
-- Only exam readers use the expanded rows. Attendance and bookings stay per round.
do $$
declare r record; ddl text;
begin
 for r in select p.oid,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname in ('public','student_care_private') and p.proname in
 ('admin_operations_today','slot_exam','start_slot_exam','save_exam_attempt','slot_exam_timing','slot_exam_was_removed',
 'can_download_exam_image','admin_exam_report_rounds','checkpoint_score_page','admin_acknowledge_exam',
 'admin_acknowledge_and_assign_practice','my_exam_practice','submit_exam_practice','admin_set_exam_set_duration')
 loop
  ddl:=pg_get_functiondef(r.oid);
  if ddl like '%public.calendar_slots%' or ddl like '%student_care_private.seat_bookings%' then
   ddl:=replace(ddl,'public.calendar_slots','student_care_private.exam_rounds');
   ddl:=replace(ddl,'student_care_private.seat_bookings','student_care_private.exam_seats');
   ddl:=replace(ddl,'o.slot_id=b.slot_id','o.slot_id=b.parent_id');
   if r.proname='admin_exam_report_rounds' then
     ddl:=replace(ddl,'''slot_id'',s.id','''slot_id'',s.id,''parent_id'',s.parent_id');
     ddl:=replace(ddl,'order by s.starts_at desc,s.id','order by s.starts_at desc,s.parent_id,s.ordinal');
   end if;
   if r.proname='admin_operations_today' then
     ddl:=replace(ddl,'''id'', s.id, ''title''','''id'', s.id, ''parent_id'', s.parent_id, ''ordinal'', s.ordinal, ''title''');
     ddl:=replace(ddl,'o.slot_id = s.id','o.slot_id = s.parent_id');
     ddl:=replace(ddl,'b.slot_id=s.id and s.cancelled_at','b.slot_id=s.parent_id and s.cancelled_at');
     ddl:=replace(ddl,'active.slot_id=s.id','active.parent_id=s.parent_id');
   end if;
   execute ddl;
  end if;
 end loop;
end $$;

alter function public.slot_exam(uuid) set schema student_care_private;
revoke all on function student_care_private.slot_exam(uuid) from public,anon,authenticated;
create function public.slot_exam(p_slot_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare data jsonb:=student_care_private.slot_exam(p_slot_id); second_id uuid;
begin
 if data->>'status'='denied' then return data; end if;
 select id into second_id from student_care_private.round_exam_units where parent_id=p_slot_id and ordinal=2;
 if second_id is null then return data; end if;
 return data || jsonb_build_object('second_slot_id',second_id);
end $$;
revoke all on function public.slot_exam(uuid) from public,anon;
grant execute on function public.slot_exam(uuid) to authenticated;

create or replace function student_care_private.unused_round(p_slot uuid)
returns boolean language sql stable set search_path='' as $$
 select not exists(select from student_care_private.seat_bookings where slot_id=p_slot)
 and not exists(select from student_care_private.cancelled_seat_bookings where slot_id=p_slot)
 and not exists(select from student_care_private.round_exam_units u where u.parent_id=p_slot and
 (exists(select from student_care_private.exam_attempt_windows where slot_id=u.id)
 or exists(select from student_care_private.exam_submissions where slot_id=u.id)));
$$;
create function public.admin_round_choices(p_slot uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'selected',(select jsonb_agg(x.exam_id order by u.ordinal) from student_care_private.round_exam_units u
 join student_care_private.slot_exams x on x.slot_id=u.id where u.parent_id=p_slot),
 'sets',coalesce((select jsonb_agg(to_jsonb(s)) from public.admin_exam_sets_with_duration() s
 where s.title not like '7Days11Tests · %' and s.question_count>0 and not exists(
 select from student_care_private.exam_practice_links l join student_care_private.exam_sets src on src.id=l.source_id
 where l.practice_id=s.id and src.archived_at is null)), '[]'::jsonb))
 where student_care_private.is_admin();
$$;

-- Require one transaction for creation and attachment, including calls from older clients.
revoke insert(starts_at,ends_at,lesson_title,lesson_details,is_open) on public.calendar_slots from authenticated;
revoke execute on function public.admin_attach_exam(uuid,uuid) from public,anon,authenticated;
create function public.admin_save_round_exams(p_slot uuid,p_values jsonb,p_first uuid,p_second uuid)
returns text language plpgsql security definer set search_path='' as $$
declare
 target uuid:=p_slot; unit uuid; previous uuid; starts timestamptz; result text; src uuid;
begin
 if not student_care_private.is_admin() then raise exception 'denied'; end if;
 if p_first is null or p_second=p_first then raise exception 'choose_exam'; end if;
 if target is null then
   insert into public.calendar_slots(starts_at,ends_at,lesson_title,lesson_details,is_open)
   values((p_values->>'starts_at')::timestamptz,(p_values->>'ends_at')::timestamptz,
          trim(p_values->>'lesson_title'),coalesce(p_values->>'lesson_details',''),(p_values->>'is_open')::boolean)
   returning id into target;
 else
   perform 1 from public.calendar_slots where id=target and cancelled_at is null for update;
   if not found then raise exception 'closed'; end if;
 end if;
 for src in select unnest(array_remove(array[p_first,p_second],null)) order by 1 loop
   perform pg_advisory_xact_lock(hashtextextended('exam-role:'||src::text,0));
   perform 1 from student_care_private.exam_sets where id=src and archived_at is null
     and title not like '7Days11Tests · %' and jsonb_array_length(questions)>0 for share;
   if not found or exists(select from student_care_private.exam_practice_links l
     join student_care_private.exam_sets e on e.id=l.source_id
     where l.practice_id=src and e.archived_at is null) then raise exception 'choose_exam'; end if;
 end loop;
 result:=public.admin_attach_exam(target,p_first);
 if result is distinct from 'saved' then raise exception '%',result; end if;
 select u.id,x.exam_id into unit,previous from student_care_private.round_exam_units u
 join student_care_private.slot_exams x on x.slot_id=u.id where u.parent_id=target and u.ordinal=2;
 if previous is not distinct from p_second then return 'saved'; end if;
 select starts_at into starts from public.calendar_slots where id=target;
 if previous is not null and clock_timestamp()>=lower(student_care_private.preclass_window(starts)) then
   raise exception 'locked';
 end if;
 if p_second is null then
   delete from student_care_private.round_exam_units where id=unit;
 else
   if unit is null then
     insert into student_care_private.round_exam_units(parent_id,ordinal) values(target,2) returning id into unit;
   end if;
   insert into student_care_private.slot_exams values(unit,p_second)
   on conflict(slot_id) do update set exam_id=excluded.exam_id;
 end if;
 return 'saved';
end;
$$;
revoke all on function public.admin_round_choices(uuid), public.admin_save_round_exams(uuid,jsonb,uuid,uuid) from public,anon;
grant execute on function public.admin_round_choices(uuid), public.admin_save_round_exams(uuid,jsonb,uuid,uuid) to authenticated;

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
  union all
  select s.id,s.starts_at,s.ends_at,s.lesson_title,''::text,false,false,false,false,0,null::text,null::jsonb,false
  from public.calendar_slots s where (select student_care_private.has_student_access())
    and p_end>p_start and p_end-p_start<=interval '7 days' and s.starts_at>=p_start and s.starts_at<p_end
    and s.is_open and s.cancelled_at is null and s.ends_at<=now()
    and not exists(select from student_care_private.seat_bookings b where b.slot_id=s.id and b.student_id=auth.uid())
  order by 2;
$$;


notify pgrst,'reload schema';
commit;
