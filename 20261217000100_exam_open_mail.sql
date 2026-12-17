begin;
create or replace function student_care_private.preclass_window(starts timestamptz)
returns tstzrange language sql stable strict set search_path = '' as $$
  select tstzrange(((d-1 + time '07:00') at time zone 'Asia/Bangkok'),
                   ((d + time '16:00') at time zone 'Asia/Bangkok'), '[)')
  from (select (starts at time zone 'Asia/Bangkok')::date as d) local_day;
$$;

create table if not exists student_care_private.exam_open_mail (
  student_id uuid references auth.users(id) on delete cascade,
  slot_id uuid not null,
  booking_day date not null,
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key(student_id, slot_id, booking_day)
);
alter table student_care_private.exam_open_mail enable row level security;
revoke all on student_care_private.exam_open_mail from public,anon,authenticated;

create or replace function public.claim_open_exam_mail()
returns jsonb language sql security definer set search_path='' as $$
  with candidate as materialized (
    select b.student_id,b.slot_id,b.booking_day,u.email,s.lesson_title,s.starts_at,s.ends_at,b.attendance_mode
    from student_care_private.seat_bookings b
    join public.calendar_slots s on s.id=b.slot_id
    join student_care_private.slot_exams x on x.slot_id=s.id
    join student_care_private.exam_sets e on e.id=x.exam_id
    join auth.users u on u.id=b.student_id
    where b.booking_day=(now() at time zone 'Asia/Bangkok')::date+1
      and now() <@ student_care_private.preclass_window(s.starts_at)
      and (s.starts_at at time zone 'Asia/Bangkok')::date=b.booking_day
      and s.cancelled_at is null and e.archived_at is null
      and u.email_confirmed_at is not null and nullif(u.email,'') is not null
      and not exists (select from student_care_private.exam_submissions t
        where t.slot_id=b.slot_id and t.student_id=b.student_id)
      and not exists (select from student_care_private.exam_attempt_windows a
        where a.slot_id=b.slot_id and a.student_id=b.student_id and a.deadline<=now())
      and not exists (select from student_care_private.exam_open_mail m
        where m.student_id=b.student_id and m.slot_id=b.slot_id and m.booking_day=b.booking_day
          and (m.sent_at is not null or m.claimed_at>now()-interval '20 minutes'))
    order by b.booked_at,b.student_id limit 1 for update of b skip locked
  ), claimed as (
    insert into student_care_private.exam_open_mail as m(student_id,slot_id,booking_day)
    select student_id,slot_id,booking_day from candidate
    on conflict(student_id,slot_id,booking_day) do update set claimed_at=now()
      where m.sent_at is null and m.claimed_at<=now()-interval '20 minutes'
    returning student_id,slot_id,booking_day
  )
  select to_jsonb(c) from candidate c join claimed using(student_id,slot_id,booking_day);
$$;

create or replace function public.confirm_open_exam_mail(p_student uuid,p_slot uuid,p_day date)
returns boolean language sql security definer set search_path='' as $$
  update student_care_private.exam_open_mail set sent_at=coalesce(sent_at,now())
    where student_id=p_student and slot_id=p_slot and booking_day=p_day returning true;
$$;
revoke all on function public.claim_open_exam_mail(), public.confirm_open_exam_mail(uuid,uuid,date) from public,anon,authenticated;
grant execute on function public.claim_open_exam_mail(), public.confirm_open_exam_mail(uuid,uuid,date) to service_role;
commit;
