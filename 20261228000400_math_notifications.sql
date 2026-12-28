begin;
set local lock_timeout='5s';
do $m$
declare ddl text:=pg_get_functiondef('student_care_private.book_calendar_slot(uuid)'::regprocedure);
begin
 if position('15:31' in ddl)=0 or (position('13:00' in ddl)=0 and position('12:00' in ddl)=0) then raise exception 'Unexpected cutoff'; end if;
 execute replace(ddl,'13:00','12:00');
end $m$;

alter table student_care_private.seat_bookings add column if not exists no_show boolean not null default false;
create or replace function public.admin_math_absence(p_slot uuid,p_student uuid,p_absent boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if student_care_private.is_admin() is not true or p_absent is null then return false; end if;
 update student_care_private.seat_bookings b set no_show=p_absent
 from public.calendar_slots s where b.slot_id=s.id and s.id=p_slot and b.student_id=p_student
 and not b.checked_in and s.ends_at<=now() and s.cancelled_at is null;
 return found;
end $$;

create or replace function public.admin_math_absences()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('total',count(*) filter(where b.no_show),
 'today',coalesce(jsonb_agg(jsonb_build_object('slot',b.slot_id,'student',b.student_id))
 filter(where b.no_show and b.booking_day=(now() at time zone 'Asia/Bangkok')::date),'[]'::jsonb))
 from student_care_private.seat_bookings b join public.calendar_slots s on s.id=b.slot_id
 where s.cancelled_at is null and not b.checked_in and student_care_private.is_admin();
$$;
revoke all on function public.admin_math_absence(uuid,uuid,boolean),public.admin_math_absences() from public,anon;
grant execute on function public.admin_math_absence(uuid,uuid,boolean),public.admin_math_absences() to authenticated;
do $m$
declare ddl text:=pg_get_functiondef('public.admin_set_check_in(uuid,uuid,boolean)'::regprocedure);
begin
 if position('no_show' in ddl)=0 then
 if position('checked_in = p_present' in ddl)=0 then raise exception 'Unexpected check in'; end if;
 execute replace(ddl,'checked_in = p_present','checked_in = p_present, no_show = false');
 end if;
end $m$;

create table if not exists student_care_private.math_notice_log(
 id uuid primary key default gen_random_uuid(),student_id uuid not null references auth.users(id) on delete cascade,
 slot_id uuid not null, booked_at timestamptz not null, kind text not null,
 claimed_at timestamptz not null default now(), sent_at timestamptz,
 unique(student_id,slot_id,booked_at,kind));
alter table student_care_private.math_notice_log enable row level security;
revoke all on student_care_private.math_notice_log from public,anon,authenticated;

create or replace function student_care_private.math_notice_kind(d date, booked timestamptz, local_now timestamp)
returns text language sql immutable set search_path='' as $$
 select case
 when d=local_now::date+1 and local_now::time>=time '07:00' then 'opening'
 when d=local_now::date and local_now::time>=time '12:00' and local_now::time<time '16:00'
 then case when (booked at time zone 'Asia/Bangkok')>=d+time '12:00' then 'auto' else 'confirm' end end;
$$;
revoke all on function student_care_private.math_notice_kind(date,timestamptz,timestamp) from public,anon,authenticated;

create or replace function public.claim_math_notice()
returns jsonb language sql security definer set search_path='' as $$
 with candidate as materialized (
 select b.student_id,b.slot_id,b.booked_at,b.attendance_mode,s.lesson_title,s.starts_at,s.ends_at,
 u.email,case when b.attendance_mode='onsite' then o.onsite_location end onsite_location,
 n.kind,sets.units,b.confirmed_at
 from student_care_private.seat_bookings b join public.calendar_slots s on s.id=b.slot_id
 join auth.users u on u.id=b.student_id
 left join student_care_private.slot_owners o on o.slot_id=b.slot_id
 cross join lateral (select student_care_private.math_notice_kind(b.booking_day,b.booked_at,now() at time zone 'Asia/Bangkok') kind) n
 cross join lateral (
 select jsonb_agg(jsonb_build_object('num',r.ordinal,'done',coalesce(t.submitted_at<upper(student_care_private.preclass_window(s.starts_at)),false),
 'started',a.slot_id is not null) order by r.ordinal) units,
 bool_or(t.submitted_at is null and e.archived_at is null) pending
 from student_care_private.round_exam_units r join student_care_private.slot_exams x on x.slot_id=r.id
 join student_care_private.exam_sets e on e.id=x.exam_id
 left join student_care_private.exam_submissions t on t.slot_id=r.id and t.student_id=b.student_id
 left join student_care_private.exam_attempt_windows a on a.slot_id=r.id and a.student_id=b.student_id
 where r.parent_id=b.slot_id
 ) sets
 where n.kind is not null and s.cancelled_at is null and s.starts_at>now()
 and u.email_confirmed_at is not null and nullif(u.email,'') is not null
 and (n.kind<>'opening' or (sets.pending and not exists(select from student_care_private.exam_open_mail m
 where m.slot_id=b.slot_id and m.student_id=b.student_id and m.sent_at>=b.booked_at)))
 and not exists(select from student_care_private.math_notice_log l where l.slot_id=b.slot_id and l.student_id=b.student_id
 and l.booked_at=b.booked_at and l.kind=n.kind)
 order by s.starts_at,b.booked_at limit 1 for update of b skip locked
 ), claim as (
 insert into student_care_private.math_notice_log(student_id,slot_id,booked_at,kind)
 select student_id,slot_id,booked_at,kind from candidate on conflict do nothing returning id)
 select to_jsonb(c)||jsonb_build_object('notice_id',claim.id) from candidate c cross join claim;
$$;
create or replace function public.finish_math_notice(p_id uuid,p_sent boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_sent then update student_care_private.math_notice_log set sent_at=now() where id=p_id and sent_at is null;
 elsif p_sent=false then delete from student_care_private.math_notice_log where id=p_id and sent_at is null; end if;
end $$;
revoke all on function public.claim_math_notice(),public.finish_math_notice(uuid,boolean) from public,anon,authenticated;
grant execute on function public.claim_math_notice(),public.finish_math_notice(uuid,boolean) to service_role;

-- Both the exam chooser and the results endpoint must enforce the same rule.
create or replace function student_care_private.gate_math_links(p_slot_id uuid, payload jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare required_count integer; submitted_count integer;
begin
 if payload#>>'{resources,mode}' is distinct from 'online' then return payload; end if;
 select count(*), count(t.submitted_at) filter(where t.submitted_at < ((b.booking_day+time '16:00') at time zone 'Asia/Bangkok')) into required_count,submitted_count
 from student_care_private.exam_seats b
 join student_care_private.round_exam_units u on u.parent_id=b.parent_id
 join student_care_private.slot_exams x on x.slot_id=u.id
 left join student_care_private.exam_submissions t
   on t.slot_id=u.id and t.student_id=b.student_id
 where b.slot_id=p_slot_id and b.student_id=auth.uid() and b.attendance_mode='online';
 if required_count>0 and submitted_count=required_count then
   return jsonb_set(payload,'{resources,unlocked}','true'::jsonb);
 end if;
 return jsonb_set(payload,'{resources}',jsonb_build_object(
   'mode','online','unlocked',false,'required',required_count,'submitted',submitted_count));
end $$;
revoke all on function student_care_private.gate_math_links(uuid,jsonb) from public,anon,authenticated;

-- Exercise the installed gate against temporary data without modifying bookings.
create temp table exam_seats(slot_id uuid,parent_id uuid,student_id uuid,attendance_mode text, booking_day date default current_date+1) on commit drop;
create temp table round_exam_units(id uuid,parent_id uuid) on commit drop;
create temp table slot_exams(slot_id uuid) on commit drop;
create temp table exam_submissions(slot_id uuid,student_id uuid,submitted_at timestamptz) on commit drop;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); learner uuid:=gen_random_uuid();
 src text:=pg_get_functiondef('student_care_private.gate_math_links(uuid,jsonb)'::regprocedure);
 online jsonb:='{"resources":{"mode":"online","online_url":"demo","handout_url":"doc"},"review":[1]}';
 onsite jsonb:='{"resources":{"mode":"onsite","handout_url":"doc"}}';
 result jsonb; unit_id uuid;
begin
 execute replace(replace(src,'student_care_private.','pg_temp.'),'auth.uid()',quote_literal(learner)||'::uuid');
 insert into pg_temp.exam_seats(slot_id,parent_id,student_id,attendance_mode) values(a,a,learner,'online'),(b,a,learner,'online');
 insert into pg_temp.round_exam_units values(a,a),(b,a);
 if pg_temp.gate_math_links(a,onsite) is distinct from onsite then raise exception 'onsite'; end if;
 if pg_temp.gate_math_links(a,online)#>>'{resources,unlocked}' is distinct from 'false' then raise exception 'no exam'; end if;
 insert into pg_temp.slot_exams values(a);
 insert into pg_temp.exam_submissions values(a,gen_random_uuid(),now());
 result:=pg_temp.gate_math_links(a,online);
 if result->'resources' ?| array['online_url','handout_url'] or result#>>'{resources,submitted}' is distinct from '0' then raise exception 'unsubmitted'; end if;
 insert into pg_temp.exam_submissions values(a,learner,now());
 if pg_temp.gate_math_links(a,online)->'resources' is distinct from (online->'resources'||'{"unlocked":true}'::jsonb) then raise exception 'single'; end if;
 insert into pg_temp.slot_exams values(b);
 foreach unit_id in array array[a,b] loop
   result:=pg_temp.gate_math_links(unit_id,online);
   if result->'resources' is distinct from '{"mode":"online","unlocked":false,"required":2,"submitted":1}'::jsonb
      or result->'review' is distinct from online->'review' then raise exception 'partial'; end if;
 end loop;
 insert into pg_temp.exam_submissions select b,student_id,now() from pg_temp.exam_seats where slot_id=a;
 if pg_temp.gate_math_links(b,online)->'resources' is distinct from (online->'resources'||'{"unlocked":true}'::jsonb)
 or pg_temp.gate_math_links(a,online)#>>'{resources,unlocked}' is distinct from 'true' then raise exception 'both'; end if;
 update pg_temp.exam_submissions set submitted_at=((current_date+1+time '16:00') at time zone 'Asia/Bangkok') where slot_id=b;
 if pg_temp.gate_math_links(a,online)#>>'{resources,unlocked}' is distinct from 'false' then raise exception 'deadline'; end if;
end $test$;

commit;
select student_care_private.math_notice_kind(current_date, (current_date+time '11:59') at time zone 'Asia/Bangkok',current_date+time '12:01') as early,
student_care_private.math_notice_kind(current_date,(current_date+time '12:00') at time zone 'Asia/Bangkok',current_date+time '12:01') as noon,
student_care_private.math_notice_kind(current_date+1,now(),current_date+time '07:00') as tomorrow,
'gate tests passed' as result;
