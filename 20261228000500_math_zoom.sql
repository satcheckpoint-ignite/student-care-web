begin;
set local lock_timeout='5s';
alter table student_care_private.slot_owners add column if not exists zoom_batch int not null default 1;

-- Keep creation, exam attachment and handout in one transaction.
do $$
declare src text:=pg_get_functiondef('public.admin_save_round_exams(uuid,jsonb,uuid,uuid)'::regprocedure);
begin
 if strpos(src,'handout_url')=0 then
  if strpos(src,'returning id into target;')=0 then raise exception 'Unexpected creation routine'; end if;
  execute replace(src,'returning id into target;', $insert$returning id into target;
   insert into student_care_private.slot_owners(slot_id,names,handout_url)
   values(target,'{}',trim(coalesce(p_values->>'handout_url','')))
   on conflict(slot_id) do update set handout_url=excluded.handout_url;$insert$);
 end if;
end $$;
create or replace function student_care_private.require_math_handout()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.is_open and not exists(select from student_care_private.slot_owners o
 join student_care_private.slot_exams x on x.slot_id=o.slot_id
 where o.slot_id=new.id and length(o.handout_url)<=2048 and o.handout_url ~* '^https?://[^/[:space:]]+[^[:space:]]*$')
 then raise exception 'handout_required'; end if;
 return null;
end $$;
revoke all on function student_care_private.require_math_handout() from public,anon,authenticated;
create constraint trigger require_math_handout after insert or update of is_open on public.calendar_slots
 deferrable initially deferred for each row execute function student_care_private.require_math_handout();

create function public.admin_math_schedule(p_slot uuid,p_values jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
declare doc text:=trim(coalesce(p_values->>'handout_url',''));
begin
 if student_care_private.is_admin() is not true then raise exception 'denied'; end if;
 if length(doc)>2048 or (doc<>'' and doc !~* '^https?://[^/[:space:]]+[^[:space:]]*$') then raise exception 'handout_required'; end if;
 update public.calendar_slots set starts_at=(p_values->>'starts_at')::timestamptz, ends_at=(p_values->>'ends_at')::timestamptz,
 lesson_title=p_values->>'lesson_title',lesson_details=p_values->>'lesson_details',is_open=(p_values->>'is_open')::boolean
 where id=p_slot and cancelled_at is null;
 if not found then raise exception 'closed'; end if;
 insert into student_care_private.slot_owners(slot_id,names,handout_url) values(p_slot,'{}',doc)
 on conflict(slot_id) do update set handout_url=excluded.handout_url;
 return true;
end $$;

-- Calendar metadata edits must not overwrite a Zoom URL saved in Operations.
create or replace function public.admin_save_slot_resources(p_slot uuid,p_names text,p_online_url text,p_onsite_location text,p_handout_url text)
returns boolean language plpgsql security definer set search_path='' as $$
declare doc text:=trim(coalesce(p_handout_url,'')); opened boolean;
begin
 if student_care_private.is_admin() is not true or length(doc)>2048 or length(coalesce(p_onsite_location,''))>300 then return false; end if;
 select is_open into opened from public.calendar_slots where id=p_slot and cancelled_at is null for update;
 if not found or ((opened or doc<>'') and doc !~* '^https?://[^/[:space:]]+[^[:space:]]*$') then return false; end if;
 if public.admin_save_slot_owners(p_slot,p_names) is not true then return false; end if;
 update student_care_private.slot_owners set handout_url=doc, onsite_location=trim(coalesce(p_onsite_location,'')) where slot_id=p_slot;
 return true;
end $$;

create function student_care_private.math_release(payload jsonb, starts timestamptz, ends timestamptz, stamp timestamptz)
returns jsonb language sql immutable set search_path='' as $$
 select case when stamp>=starts and stamp<ends then payload
 else (payload #- '{resources,online_url}') end
$$;
revoke all on function student_care_private.math_release(jsonb,timestamptz,timestamptz,timestamptz) from public,anon,authenticated;

alter function student_care_private.gate_math_links(uuid,jsonb) rename to math_submission_gate;
create function student_care_private.gate_math_links(p_slot_id uuid,payload jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare info jsonb:=student_care_private.math_submission_gate(p_slot_id,payload); starts timestamptz; ends timestamptz;
begin
 if info#>>'{resources,mode}'='online' and info#>>'{resources,unlocked}'='true' then
  select starts_at,ends_at into starts,ends from student_care_private.exam_rounds where id=p_slot_id and cancelled_at is null;
  if not found then return info-'resources'; end if;
  info:=student_care_private.math_release(info,starts,ends,statement_timestamp());
  info:=jsonb_set(info,'{resources,opens_at}',to_jsonb(starts));
  info:=jsonb_set(info,'{resources,ends_at}',to_jsonb(ends));
 end if;
 return info;
end $$;
revoke all on function student_care_private.gate_math_links(uuid,jsonb) from public,anon,authenticated;
create function public.my_math_room(p_slot uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select student_care_private.gate_math_links(p_slot,jsonb_build_object('resources',
 jsonb_build_object('mode','online','handout_url',o.handout_url,'online_url',o.online_url)))->'resources'
 from student_care_private.exam_seats b join student_care_private.slot_owners o on o.slot_id=b.parent_id
 join public.calendar_slots s on s.id=b.parent_id
 where b.slot_id=p_slot and b.student_id=auth.uid() and b.attendance_mode='online'
 and student_care_private.has_student_access() and s.cancelled_at is null and s.ends_at>now()
$$;

create function public.admin_math_zoom(p_slot uuid,p_url text default null,p_resend boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.calendar_slots%rowtype; link text; batch int; sent int;
begin
 if student_care_private.is_admin() is not true then raise exception 'denied'; end if;
 select * into s from public.calendar_slots where id=p_slot and cancelled_at is null
 and (starts_at at time zone 'Asia/Bangkok')::date=(now() at time zone 'Asia/Bangkok')::date for share;
 if not found then raise exception 'closed'; end if;
 select online_url,zoom_batch into link,batch from student_care_private.slot_owners where slot_id=p_slot for update;
 if p_url is not null then
  if now()>=s.ends_at or length(p_url)>2048 or p_url !~* '^https://([a-z0-9-]+[.])*zoom[.](us|com)/[^[:space:]]+$' then raise exception 'invalid_zoom'; end if;
  if p_resend and (link is distinct from p_url or not exists(select from student_care_private.math_notice_log where slot_id=p_slot and kind='zoom:'||batch and sent_at is not null)) then raise exception 'refresh'; end if;
  insert into student_care_private.slot_owners(slot_id,names,online_url,zoom_batch)
  values(p_slot,'{}',p_url,coalesce(batch,1)+case when p_resend then 1 else 0 end)
  on conflict(slot_id) do update set online_url=excluded.online_url,zoom_batch=excluded.zoom_batch
  returning online_url,zoom_batch into link,batch;
 end if;
 select count(*) into sent from student_care_private.math_notice_log l join student_care_private.seat_bookings b
 on b.slot_id=l.slot_id and b.student_id=l.student_id and b.booked_at=l.booked_at
 where l.slot_id=p_slot and l.kind='zoom:'||batch and l.sent_at is not null;
 return jsonb_build_object('url',coalesce(link,''),'sent',sent,'due',s.starts_at-interval '5 minutes');
end $$;
revoke all on function public.admin_math_schedule(uuid,jsonb),public.my_math_room(uuid),public.admin_math_zoom(uuid,text,boolean) from public,anon;
grant execute on function public.admin_math_schedule(uuid,jsonb),public.my_math_room(uuid),public.admin_math_zoom(uuid,text,boolean) to authenticated;

create function public.claim_math_zoom() returns jsonb language sql security definer set search_path='' as $$
 with candidate as materialized (
 select b.student_id,b.slot_id,b.booked_at,u.email,s.lesson_title,s.starts_at,s.ends_at,
 o.online_url,o.handout_url,'zoom:'||o.zoom_batch as kind
 from public.calendar_slots s join student_care_private.slot_owners o on o.slot_id=s.id
 join student_care_private.seat_bookings b on b.slot_id=s.id join auth.users u on u.id=b.student_id
 where s.cancelled_at is null and now()>=s.starts_at-interval '5 minutes' and now()<s.ends_at
 and b.attendance_mode='online' and u.email_confirmed_at is not null and nullif(u.email,'') is not null
 and o.online_url ~* '^https://([a-z0-9-]+[.])*zoom[.](us|com)/[^[:space:]]+$'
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
do $$
declare d timestamptz:='2026-12-29 16:30+07'; payload jsonb:='{"resources":{"online_url":"zoom","handout_url":"document"}}'; x jsonb;
begin
 x:=student_care_private.math_release(payload,d,d+interval '2 hours',d-interval '5 minutes');
 if x#>>'{resources,online_url}' is not null or x#>>'{resources,handout_url}' is distinct from 'document' then raise exception 'early'; end if;
 if student_care_private.math_release(payload,d,d+interval '2 hours',d) is distinct from payload then raise exception 'start'; end if;
 if has_function_privilege('authenticated','public.claim_math_zoom()','execute') then raise exception 'mail grants'; end if;
end $$;
commit;
select 'release passed' as web, strpos(pg_get_functiondef('public.admin_save_round_exams(uuid,jsonb,uuid,uuid)'::regprocedure),'handout_url')>0 as calendar,
 count(*) filter(where coalesce(o.handout_url,'')='') as existing_missing_docs
 from public.calendar_slots s left join student_care_private.slot_owners o on o.slot_id=s.id
 where s.ends_at>now() and s.cancelled_at is null and s.is_open;
