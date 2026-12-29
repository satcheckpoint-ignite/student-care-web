begin;
set local lock_timeout='5s';
select pg_advisory_xact_lock(7308214);

-- Prevent the minute worker from restoring a manually removed register entry.
-- For verified signups still waiting for their first login, remember a successful
-- sheet round-trip by Auth UUID. No duplicate names, student codes or emails.
create table student_care_private.register_imports(
 user_id uuid primary key references auth.users(id) on delete cascade
);
alter table student_care_private.register_imports enable row level security;
revoke all on student_care_private.register_imports from public, anon, authenticated;

create or replace function public.checkpoint_signups()
returns table(student_code text,email text,display_name text)
language sql stable security definer set search_path='' as $$
 select btrim(u.raw_user_meta_data->>'student_code'),lower(btrim(u.email)),btrim(u.raw_user_meta_data->>'display_name')
 from auth.users u
 where u.created_at>=timestamptz '2026-12-19 00:00:00+07' and u.deleted_at is null
 and u.email_confirmed_at is not null and u.raw_user_meta_data->>'notice_ack'<>''
 and btrim(u.raw_user_meta_data->>'student_code') ~ '^[0-9]+$'
 and btrim(u.raw_user_meta_data->>'display_name')<>'' and btrim(u.email)<>''
 and not exists(select from public.profiles p where p.id=u.id)
 and not exists(select from student_care_private.register_imports i where i.user_id=u.id)
 order by u.created_at,u.id
$$;
revoke all on function public.checkpoint_signups() from public,anon,authenticated;
grant execute on function public.checkpoint_signups() to service_role;

create function student_care_private.record_register_imports()
returns void language sql security definer set search_path='' as $$
 insert into student_care_private.register_imports(user_id)
 select u.id from auth.users u join student_care_private.student_access a
 on a.student_code=btrim(u.raw_user_meta_data->>'student_code') and a.email=lower(btrim(u.email))
 where u.email_confirmed_at is not null and u.deleted_at is null
 and not exists(select from public.profiles p where p.id=u.id)
 on conflict do nothing
$$;
create function student_care_private.register_sync_complete()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform student_care_private.record_register_imports();
 return new;
end $$;
revoke all on function student_care_private.record_register_imports(),student_care_private.register_sync_complete() from public,anon,authenticated;
create trigger register_sync_complete after insert or update on student_care_private.sheet_sync
 for each row execute function student_care_private.register_sync_complete();
select student_care_private.record_register_imports();

-- Only the service worker may request a second check against current entitlements.
create function public.checkpoint_expired_register_codes(p_dates jsonb)
returns jsonb language sql stable security definer set search_path='' as $$
 with candidates as (
  select d.key code, d.value::date last_end, (now() at time zone 'Asia/Bangkok')::date today
  from jsonb_each_text(p_dates) d where d.key ~ '^[0-9]+$'
 )
 select coalesce(jsonb_agg(c.code),'[]'::jsonb) from candidates c
 where student_care_private.retention_stage(c.last_end,c.today)=5
 and exists(select from student_care_private.sheet_sync where synced_at>now()-interval '30 minutes')
 and not exists(select from student_care_private.signup_preview s, lateral jsonb_each_text(s.records->c.code) f
                where f.value::date>c.last_end)
 and not exists(select from student_care_private.student_access a where a.student_code=c.code and a.expires_on>c.last_end)
 and not exists(select from public.profiles p left join student_care_private.retention_clock t on p.id=t.learner
  where p.student_code=c.code and (p.role is distinct from 'student' or t.code is distinct from c.code or t.last_end>c.last_end
    or exists(select from student_care_private.staff_subjects where id=p.id)
    or exists(select from student_care_private.super_staff where id=p.id)))
$$;
revoke all on function public.checkpoint_expired_register_codes(jsonb) from public,anon,authenticated;
grant execute on function public.checkpoint_expired_register_codes(jsonb) to service_role;

do $verify$
begin
 if has_function_privilege('anon','public.checkpoint_expired_register_codes(jsonb)','execute')
 or has_function_privilege('authenticated','public.checkpoint_signups()','execute')
 or not has_function_privilege('service_role','public.checkpoint_expired_register_codes(jsonb)','execute')
 then raise exception 'Register permissions failed'; end if;
 if public.checkpoint_expired_register_codes(jsonb_build_object('000000000000000000000001',
   (now() at time zone 'Asia/Bangkok')::date-2192,'000000000000000000000002',
   (now() at time zone 'Asia/Bangkok')::date-1461)) <> '["000000000000000000000001"]'::jsonb
 then raise exception 'Check retention cutoff and sync freshness'; end if;
end $verify$;
do $notice$
declare f regprocedure; src text; updated text;
begin
 foreach f in array array['student_care_private.record_signup_notice()'::regprocedure,'public.checkpoint_notice(uuid,text,text)'::regprocedure] loop
  src:=pg_get_functiondef(f);
  updated:=replace(src,'''2026-12-29.1''','''2026-12-29.1'',''2026-12-30.1''');
  if updated=src then raise exception 'Check notice format before changing versions'; end if;
  execute updated;
 end loop;
end $notice$;
notify pgrst,'reload schema';
commit;
select count(*) as new_signups, (select count(*) from student_care_private.retention_clock) tracked from public.checkpoint_signups();
