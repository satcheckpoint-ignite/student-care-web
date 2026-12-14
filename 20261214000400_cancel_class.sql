begin;
create extension if not exists pg_net;
alter table public.calendar_slots add column cancelled_at timestamptz;
create function student_care_private.lock_cancelled_slot() returns trigger
language plpgsql set search_path='' as $$
begin
  if old.cancelled_at is not null then raise exception 'slot_cancelled'; end if;
  return new;
end $$;
create trigger lock_cancelled_slot before update on public.calendar_slots
for each row execute function student_care_private.lock_cancelled_slot();

create table public.class_cancellation_notices (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  slot_id uuid not null references public.calendar_slots(id),
  lesson_title text not null, starts_at timestamptz not null, ends_at timestamptz not null,
  reason text not null, created_at timestamptz not null default now(),
  unique(student_id,slot_id)
);
alter table public.class_cancellation_notices enable row level security;
revoke all on public.class_cancellation_notices from public,anon,authenticated;
grant select on public.class_cancellation_notices to authenticated;
create policy own_notices on public.class_cancellation_notices for select to authenticated
using (student_id = (select auth.uid()));
alter publication supabase_realtime add table public.class_cancellation_notices;

create table student_care_private.cancellation_mail (
  notice_id uuid primary key references public.class_cancellation_notices on delete cascade,
  ticket uuid not null, retry_after timestamptz not null default now(),
  attempt uuid, sent_at timestamptz
);
create index cancellation_mail_pending on student_care_private.cancellation_mail(retry_after) where sent_at is null;
revoke all on student_care_private.cancellation_mail from public,anon,authenticated;

create table student_care_private.cancellation_delivery (
  singleton boolean primary key check (singleton), endpoint text not null
);
revoke all on student_care_private.cancellation_delivery from public,anon,authenticated;
create function public.configure_cancellation_delivery(p_url text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_url !~ '^https://script[.]google[.]com/macros/s/[A-Za-z0-9_-]+/exec$' then raise exception 'invalid_endpoint'; end if;
  insert into student_care_private.cancellation_delivery values(true,p_url)
  on conflict(singleton) do update set endpoint=excluded.endpoint;
end $$;
revoke all on function public.configure_cancellation_delivery(text) from public,anon,authenticated;
grant execute on function public.configure_cancellation_delivery(text) to service_role;

create function public.admin_cancel_class(p_slot uuid,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.calendar_slots; batch uuid := gen_random_uuid(); affected integer; endpoint text;
begin
  if not student_care_private.is_admin() then raise exception 'admin_required'; end if;
  select * into strict s from public.calendar_slots where id=p_slot for update;
  if s.cancelled_at is not null then return jsonb_build_object('already',true); end if;
  if s.ends_at<=now() or length(trim(coalesce(p_reason,''))) not between 1 and 300 then raise exception 'invalid_cancellation'; end if;
  update public.calendar_slots set is_open=false,cancelled_at=now() where id=p_slot;
  with removed as (
    delete from student_care_private.seat_bookings where slot_id=p_slot returning *
  ), archived as (
    insert into student_care_private.cancelled_seat_bookings(student_id,slot_id,booking_day,attendance_mode,booked_at)
    select student_id,slot_id,booking_day,attendance_mode,booked_at from removed returning student_id
  ), notices as (
    insert into public.class_cancellation_notices(student_id,slot_id,lesson_title,starts_at,ends_at,reason)
    select student_id,s.id,s.lesson_title,s.starts_at,s.ends_at,trim(p_reason) from archived returning id
  )
  insert into student_care_private.cancellation_mail(notice_id,ticket) select id,batch from notices;
  get diagnostics affected=row_count;
  select d.endpoint into endpoint from student_care_private.cancellation_delivery d where singleton;
  if affected>0 and endpoint is not null then
    begin
      perform net.http_post(url:=endpoint,body:=jsonb_build_object('ticket',batch),timeout_milliseconds:=60000);
    exception when others then
      raise warning 'Could not wake cancellation mail worker. Scheduled delivery will retry.';
    end;
  end if;
  return jsonb_build_object('count',affected);
end $$;
revoke all on function public.admin_cancel_class(uuid,text) from public,anon;
grant execute on function public.admin_cancel_class(uuid,text) to authenticated;

create function public.claim_class_cancellation_mail(p_ticket uuid,p_limit integer)
returns table(notice_id uuid,attempt uuid,email text,lesson_title text,starts_at timestamptz,ends_at timestamptz,reason text)
language sql security definer set search_path='' as $$
  with candidates as (
    select m.notice_id,u.email from student_care_private.cancellation_mail m
    join public.class_cancellation_notices n on n.id=m.notice_id join auth.users u on u.id=n.student_id
    where m.sent_at is null and m.retry_after<=now() and (p_ticket is null or m.ticket=p_ticket)
      and u.email is not null and u.email_confirmed_at is not null
    order by m.retry_after,m.notice_id limit greatest(0,least(20,p_limit)) for update of m skip locked
  ), claimed as (
    update student_care_private.cancellation_mail m set attempt=gen_random_uuid(),retry_after=now()+interval '10 minutes'
    from candidates c where m.notice_id=c.notice_id returning m.notice_id,m.attempt,c.email
  )
  select c.notice_id,c.attempt,c.email::text,n.lesson_title,n.starts_at,n.ends_at,n.reason
  from claimed c join public.class_cancellation_notices n on n.id=c.notice_id;
$$;
create function public.confirm_class_cancellation_mail(p_notice uuid,p_attempt uuid) returns void
language sql security definer set search_path='' as $$
  update student_care_private.cancellation_mail set sent_at=now()
  where notice_id=p_notice and attempt=p_attempt and sent_at is null;
$$;
revoke all on function public.claim_class_cancellation_mail(uuid,integer),public.confirm_class_cancellation_mail(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_class_cancellation_mail(uuid,integer),public.confirm_class_cancellation_mail(uuid,uuid) to service_role;
commit;
