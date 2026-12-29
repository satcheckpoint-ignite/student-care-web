-- SAT Checkpoint Live Classroom, Math only. Users never choose a room by URL.
begin;
set local lock_timeout='5s';
create extension if not exists pg_cron;

create table public.math_live_updates (
  id bigint generated always as identity primary key,
  slot_id uuid not null references public.calendar_slots(id) on delete cascade,
  posted_at timestamptz not null default now(),
  message text check (length(message) between 1 and 500)
);
create index math_live_recent on public.math_live_updates(slot_id,id desc);
alter table public.math_live_updates enable row level security;
revoke all on public.math_live_updates from public,anon,authenticated;
grant select on public.math_live_updates to authenticated;

create function student_care_private.classroom_url(p_slot uuid)
returns text language sql immutable strict set search_path='' as $$
 select 'https://satcheckpoint-ignite.github.io/student-care-web/?classroom='||p_slot||'#appointments'
$$;

create function student_care_private.classroom_provider(link text)
returns text language sql immutable strict set search_path='' as $$
 select case
 when length(link)>2048 or link ~ '[[:space:][:cntrl:]]' or strpos(link,chr(92))>0 then null
 when link ~* '^https://meet[.]google[.]com/[a-z]{3}-[a-z]{4}-[a-z]{3}/?([?#].*)?$' then 'meet'
 when link ~* '^https://([a-z0-9-]+[.])*zoom[.](us|com)/(j/[0-9]{9,11}|my/[a-z0-9._-]+|wc/(join/[0-9]{9,11}|[0-9]{9,11}/join))/?([?#].*)?$' then 'zoom'
 end
$$;

-- Direct SELECT / Realtime checks are independent from client-side visibility.
create function student_care_private.classroom_access(p_slot uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((public.checkpoint_permissions()->>'booking')='true' and exists(
    select 1 from public.calendar_slots s
    join student_care_private.seat_bookings b on b.slot_id=s.id
    where s.id=p_slot and s.cancelled_at is null and now()<s.ends_at
      and now()>=s.starts_at-interval '5 minutes'
      and b.student_id=auth.uid() and b.attendance_mode='online'
      and student_care_private.math_submission_gate(s.id,'{"resources":{"mode":"online"}}'::jsonb)
          #>>'{resources,unlocked}'='true'),false)
$$;
revoke all on function student_care_private.classroom_access(uuid) from public,anon;
grant execute on function student_care_private.classroom_access(uuid) to authenticated;
create policy read_own_math_live on public.math_live_updates for select to authenticated
 using(student_care_private.classroom_access(slot_id));
alter publication supabase_realtime add table public.math_live_updates;

create function student_care_private.classroom_posts(p_slot uuid)
returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(m) order by id),'[]'::jsonb) from (
  select id,posted_at,message from public.math_live_updates
  where slot_id=p_slot and message is not null
    and posted_at>=date_trunc('day',now(),'Asia/Bangkok')
  order by id desc limit 50) m
$$;
revoke all on function student_care_private.classroom_url(uuid),
 student_care_private.classroom_provider(text),student_care_private.classroom_posts(uuid) from public,anon,authenticated;

create function public.live_math_room(p_slot uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('title',s.lesson_title,'opens_at',s.starts_at,'ends_at',s.ends_at,
  'server_time',now(),'posts',student_care_private.classroom_posts(s.id),
  'state',case when now()<s.starts_at then 'waiting' when r.provider is null then 'offline' else 'ready' end,
  'url',case when now()>=s.starts_at and r.provider is not null then o.online_url end,
  'provider',case when now()>=s.starts_at then r.provider end)
 from public.calendar_slots s left join student_care_private.slot_owners o on o.slot_id=s.id
 cross join lateral (select student_care_private.classroom_provider(o.online_url) provider) r
 where s.id=p_slot and student_care_private.classroom_access(s.id)
$$;
revoke all on function public.live_math_room(uuid) from public,anon;
grant execute on function public.live_math_room(uuid) to authenticated;

-- Generated from the existing handout and exam gates. A second exam maps to its parent.
create or replace function student_care_private.gate_math_links(p_slot_id uuid,payload jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare info jsonb:=student_care_private.math_zoom_gate(p_slot_id,payload); docs jsonb; parent uuid;
begin
 if info#>>'{resources,mode}'='onsite' or
   (info#>>'{resources,mode}'='online' and info#>>'{resources,unlocked}'='true') then
   select student_care_private.math_documents(parent_id),parent_id into docs,parent from student_care_private.round_exam_units where id=p_slot_id;
   info:=jsonb_set(info,'{resources}',(info->'resources')||jsonb_build_object('handouts',coalesce(docs,'[]'::jsonb),'handout_url',docs#>>'{0,url}'));
   if info#>>'{resources,mode}'='online' then
     info:=info #- '{resources,online_url}';
     if statement_timestamp()>=(info#>>'{resources,opens_at}')::timestamptz
        and statement_timestamp()<(info#>>'{resources,ends_at}')::timestamptz then
       info:=jsonb_set(info,'{resources,online_url}',to_jsonb(student_care_private.classroom_url(parent)));
     end if;
   end if;
 end if;
 return info;
end $$;

-- Existing mail worker consumes online_url in both HTML and text. Return the classroom
-- even to already installed Apps Script versions. Keep the per-booking deduplication.
create or replace function public.claim_math_zoom() returns jsonb language sql security definer set search_path='' as $$
 with candidate as materialized (
 select b.student_id,b.slot_id,b.booked_at,u.email,s.lesson_title,s.starts_at,s.ends_at,
 student_care_private.classroom_url(s.id) as online_url,student_care_private.math_documents(s.id) as handouts,
 student_care_private.math_documents(s.id)#>>'{0,url}' as handout_url,'zoom:'||o.zoom_batch as kind
 from public.calendar_slots s join student_care_private.slot_owners o on o.slot_id=s.id
 join student_care_private.seat_bookings b on b.slot_id=s.id join auth.users u on u.id=b.student_id
 where s.cancelled_at is null and now()>=s.starts_at-interval '5 minutes' and now()<s.ends_at
 and b.attendance_mode='online' and u.email_confirmed_at is not null and nullif(u.email,'') is not null
 and student_care_private.classroom_provider(o.online_url) is not null
 and not exists(select from student_care_private.math_notice_log l where l.student_id=b.student_id and l.slot_id=b.slot_id
 and l.booked_at=b.booked_at and l.kind='zoom:'||o.zoom_batch)
 and (select bool_and(coalesce(t.submitted_at<upper(student_care_private.preclass_window(s.starts_at)),false))
 from student_care_private.round_exam_units r join student_care_private.slot_exams x on x.slot_id=r.id
 left join student_care_private.exam_submissions t on t.slot_id=r.id and t.student_id=b.student_id where r.parent_id=s.id)
 order by s.starts_at,b.booked_at limit 1 for update of b skip locked
 ), claimed as (
 insert into student_care_private.math_notice_log(student_id,slot_id,booked_at,kind)
 select student_id,slot_id,booked_at,kind from candidate on conflict do nothing returning id)
 select to_jsonb(c)||jsonb_build_object('notice_id',claimed.id) from candidate c cross join claimed;
$$;
revoke all on function public.claim_math_zoom() from public,anon,authenticated;
grant execute on function public.claim_math_zoom() to service_role;

-- NULL reads, empty string marks the room offline; a resend never changes the provider.
create or replace function public.admin_math_zoom(p_slot uuid,p_url text default null,p_resend boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.calendar_slots%rowtype; link text; batch int; sent int;
begin
 if student_care_private.is_admin() is not true or public.cp_my_subjects()->>'math' is distinct from 'true' then raise exception 'denied'; end if;
 select * into s from public.calendar_slots where id=p_slot and cancelled_at is null
 and (starts_at at time zone 'Asia/Bangkok')::date=(now() at time zone 'Asia/Bangkok')::date for update;
 if not found then raise exception 'closed'; end if;
 select online_url,zoom_batch into link,batch from student_care_private.slot_owners where slot_id=p_slot for update;
 if p_url is not null then
  if now()>=s.ends_at or (p_url<>'' and student_care_private.classroom_provider(p_url) is null) then raise exception 'invalid_zoom'; end if;
  if p_resend and (p_url='' or link is distinct from p_url or not exists(select from student_care_private.math_notice_log where slot_id=p_slot and kind='zoom:'||batch and sent_at is not null)) then raise exception 'refresh'; end if;
  if link is distinct from p_url then
    insert into public.math_live_updates(slot_id) values(p_slot);
  end if;
  insert into student_care_private.slot_owners(slot_id,names,online_url,zoom_batch)
  values(p_slot,'{}',p_url,coalesce(batch,1)+case when p_resend then 1 else 0 end)
  on conflict(slot_id) do update set online_url=excluded.online_url,zoom_batch=excluded.zoom_batch
  returning online_url,zoom_batch into link,batch;
 end if;
 select count(*) into sent from student_care_private.math_notice_log l join student_care_private.seat_bookings b
 on b.slot_id=l.slot_id and b.student_id=l.student_id and b.booked_at=l.booked_at
 where l.slot_id=p_slot and l.kind='zoom:'||batch and l.sent_at is not null;
 return jsonb_build_object('posts',student_care_private.classroom_posts(p_slot),'url',coalesce(link,''),'sent',sent,'due',s.starts_at-interval '5 minutes');
end $$;

create function public.admin_math_announce(p_slot uuid,p_message text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare msg text:=btrim(p_message); room jsonb;
begin
 if msg is null or length(msg) not between 1 and 500 or msg ~* '(https?://|www[.]|zoom[.](us|com)|meet[.]google[.]com)' then
   raise exception 'invalid_message';
 end if;
 room:=public.admin_math_zoom(p_slot,null,false);
 if not exists(select 1 from public.calendar_slots where id=p_slot and ends_at>now()) then raise exception 'closed'; end if;
 insert into public.math_live_updates(slot_id,message) values(p_slot,msg);
 return student_care_private.classroom_posts(p_slot);
end $$;
revoke all on function public.admin_math_announce(uuid,text),public.admin_math_zoom(uuid,text,boolean) from public,anon;
grant execute on function public.admin_math_announce(uuid,text),public.admin_math_zoom(uuid,text,boolean) to authenticated;

-- Bangkok 00:05 = 17:05 UTC. Delete only announcements and refresh events.
select cron.schedule('math-live-expiry','5 17 * * *',
 $job$delete from public.math_live_updates where posted_at < date_trunc('day',now(),'Asia/Bangkok')$job$);

do $verify$
begin
 if has_table_privilege('authenticated','public.math_live_updates','insert')
    or has_function_privilege('anon','public.live_math_room(uuid)','execute')
    or has_function_privilege('authenticated','public.claim_math_zoom()','execute')
    or student_care_private.classroom_provider('https://zoom.us.example.org/j/123456789') is not null
    or student_care_private.classroom_provider('https://meet.google.com/abc-defg-hij') is distinct from 'meet'
    or student_care_private.classroom_provider('https://us02web.zoom.us/j/12345678901?pwd=x') is distinct from 'zoom'
 then raise exception 'Live classroom safety check failed'; end if;
end $verify$;
notify pgrst,'reload schema';
commit;
select 'live-classroom-v1' as deployed, schedule, active from cron.job where jobname='math-live-expiry';
