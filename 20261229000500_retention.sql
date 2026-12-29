begin;
set local lock_timeout='5s';
select pg_advisory_xact_lock(7308214);

-- Keep the last confirmed expiry even when a roster row disappears.
create table student_care_private.retention_clock(
 learner uuid primary key references public.profiles(id) on delete cascade,
 code text not null, last_end date not null, cleared_through date
);
alter table student_care_private.retention_clock enable row level security;
revoke all on student_care_private.retention_clock from public,anon,authenticated;
create index retention_deadlines on student_care_private.retention_clock(last_end);

create function student_care_private.retention_stage(last_end date, today date)
returns int language sql immutable strict set search_path='' as $$
 select case when today>(last_end+interval '5 years')::date then 5
             when today>(last_end+interval '1 year')::date then 1 else 0 end
$$;
create function student_care_private.remember_ends()
returns void language sql security definer set search_path='' as $$
 insert into student_care_private.retention_clock as t(learner,code,last_end)
 select p.id,p.student_code,d.last_end from public.profiles p
 cross join student_care_private.signup_preview s
 cross join lateral (select max(value::date) last_end from jsonb_each_text(s.records->p.student_code)) d
 where p.role='student' and d.last_end is not null
 on conflict(learner) do update set last_end=excluded.last_end
 where t.code=excluded.code and t.last_end<excluded.last_end
$$;
create function student_care_private.observe_access_sync()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform student_care_private.remember_ends();
 -- Do not reimport stale account details left in the operator's source.
 delete from student_care_private.student_access a where
 student_care_private.retention_stage(a.expires_on,(now() at time zone 'Asia/Bangkok')::date)=5;
 return new;
end $$;
create trigger remember_course_expiry after insert or update on student_care_private.sheet_sync
 for each row execute function student_care_private.observe_access_sync();
select student_care_private.remember_ends();

-- Only the private Sheets worker can extend dates. No access is granted by this clock.
create function public.checkpoint_retention_review(p_dates jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'Asia/Bangkok')::date;
begin
 perform pg_advisory_xact_lock(7308214);
 if not exists(select from student_care_private.sheet_sync where synced_at>now()-interval '30 minutes')
 or jsonb_typeof(p_dates) is distinct from 'object' or p_dates='{}'::jsonb then
   raise exception 'Retention paused until a fresh sync';
 end if;
 perform student_care_private.remember_ends();
 update student_care_private.retention_clock t set last_end=(p_dates->>t.code)::date
 where (p_dates->>t.code)::date>t.last_end;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',t.learner,'code',t.code,'last',t.last_end)),'[]'::jsonb)
 from student_care_private.retention_clock t join public.profiles p on p.id=t.learner and p.student_code=t.code
 where p.role='student' and student_care_private.retention_stage(t.last_end,today)>0
 and not exists(select from student_care_private.staff_subjects where id=p.id)
 and not exists(select from student_care_private.super_staff where id=p.id));
end $$;
revoke all on function public.checkpoint_retention_review(jsonb) from public,anon,authenticated;
grant execute on function public.checkpoint_retention_review(jsonb) to service_role;

-- Confirm only the exact batch already processed by the private archive worker.
create function public.checkpoint_retention_finish(p_batch jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; today date:=(now() at time zone 'Asia/Bangkok')::date;
 histories int:=0; accounts int:=0; uid uuid; stage int;
begin
 perform pg_advisory_xact_lock(7308214);
 if not exists(select from student_care_private.sheet_sync where synced_at>now()-interval '30 minutes') then
   raise exception 'Stale sync';
 end if;
 for r in select t.* from student_care_private.retention_clock t
 join public.profiles p on p.id=t.learner and p.student_code=t.code
 where p.role='student' and exists(select from jsonb_to_recordset(p_batch) b(id uuid,code text,last date)
  where b.id=t.learner and b.code=t.code and b.last=t.last_end)
 and not exists(select from student_care_private.staff_subjects where id=p.id)
 and not exists(select from student_care_private.super_staff where id=p.id)
 and not exists(select from student_care_private.student_access a where a.student_code=t.code and a.expires_on>t.last_end)
 for update of t,p
 loop
   uid:=r.learner;
   stage:=student_care_private.retention_stage(r.last_end,today);
   if stage=0 then continue; end if;
   if r.cleared_through is distinct from r.last_end or stage=5 then
     delete from public.appointments where student_id=uid;
     delete from public.class_cancellation_notices where student_id=uid;
     delete from student_care_private.seat_bookings where student_id=uid;
     delete from student_care_private.cancelled_seat_bookings where student_id=uid;
     delete from student_care_private.booking_reminder_log where student_id=uid;
     delete from student_care_private.math_notice_log where student_id=uid;
     delete from student_care_private.exam_open_mail where student_id=uid;
     delete from student_care_private.seven_attempts where student_id=uid;
     delete from student_care_private.seven_failures where student_id=uid;
     delete from cp_verbal.seat_bookings where student_id=uid;
     -- The cancellation trigger above writes a mirror row.
     delete from cp_verbal.rw_sheet_cancelled where student_id=uid;
     delete from cp_verbal.cancelled_seat_bookings where student_id=uid;
     delete from cp_verbal.class_cancellation_notices where student_id=uid;
     delete from cp_verbal.practice_runs where student=uid;
     delete from cp_verbal.seven_attempts where student_id=uid;
     delete from cp_verbal.seven_failures where student_id=uid;
     delete from cp_verbal.exam_attempt_windows where student_id=uid;
     delete from cp_verbal.exam_submissions where student_id=uid;
     update student_care_private.retention_clock set cleared_through=r.last_end where learner=uid;
     histories:=histories+1;
   end if;
   if stage=5 then
     delete from student_care_private.exam_attempt_windows where student_id=uid;
     delete from student_care_private.exam_submissions where student_id=uid;
     delete from student_care_private.student_access where student_code=r.code;
     delete from auth.users where id=uid;
     if not found then raise exception 'Student account removal failed'; end if;
     accounts:=accounts+1;
   end if;
 end loop;
 return jsonb_build_object('histories',histories,'accounts',accounts);
end $$;
revoke all on function public.checkpoint_retention_finish(jsonb) from public,anon,authenticated;
grant execute on function public.checkpoint_retention_finish(jsonb) to service_role;
revoke all on function student_care_private.retention_stage(date,date),
 student_care_private.remember_ends(),student_care_private.observe_access_sync() from public,anon,authenticated;
notify pgrst,'reload schema';
-- Serve the previous version to cached clients while the site rolls out.
create or replace function student_care_private.record_signup_notice()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.raw_user_meta_data->>'notice_ack' in ('2026-12-14.1','2026-12-29.1')
 and new.raw_user_meta_data->>'notice_lang' in ('th','en') then
 insert into student_care_private.privacy_acknowledgements(user_id,notice_version,language,source)
 values(new.id,new.raw_user_meta_data->>'notice_ack',new.raw_user_meta_data->>'notice_lang','signup');
 end if;
 return new;
end $$;
create or replace function public.checkpoint_notice(p_user uuid,p_version text,p_ack_language text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or p_user is distinct from auth.uid() or p_version is null
 or p_version not in ('2026-12-14.1','2026-12-29.1') then raise exception 'Invalid account or notice version'; end if;
 if p_ack_language is not null then
 insert into student_care_private.privacy_acknowledgements(user_id,notice_version,language,source)
 values(auth.uid(),p_version,p_ack_language,'login') on conflict do nothing;
 end if;
 return exists(select from student_care_private.privacy_acknowledgements where user_id=auth.uid() and notice_version=p_version);
end $$;
do $test$
begin
 if student_care_private.retention_stage('2027-05-08','2028-05-08')<>0
 or student_care_private.retention_stage('2027-05-08','2028-05-09')<>1
 or student_care_private.retention_stage('2027-05-08','2032-05-08')<>1
 or student_care_private.retention_stage('2027-05-08','2032-05-09')<>5
 or student_care_private.retention_stage('2028-02-29','2029-02-28')<>0
 or student_care_private.retention_stage('2028-02-29','2029-03-01')<>1
 or has_function_privilege('anon','public.checkpoint_retention_review(jsonb)','execute')
 or has_function_privilege('authenticated','public.checkpoint_retention_finish(jsonb)','execute')
 then raise exception 'Retention validation failed'; end if;
end $test$;
commit;
select count(*) as clocks, min(last_end) as earliest_expiry, count(*) filter(where last_end+interval '1 year'<current_date) as due_now from student_care_private.retention_clock;
