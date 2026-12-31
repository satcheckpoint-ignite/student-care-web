begin;
set local lock_timeout='5s';

-- Before a choice, deadline is the end of the decision window. Answer
-- edits stop at recommended_until. Old attempts keep their original limits.
alter table student_care_private.exam_attempt_windows
  add column if not exists recommended_until timestamptz,
  add column if not exists extended_at timestamptz,
  add column if not exists submitted_by_choice boolean not null default false,
  add column if not exists draft jsonb,
  add column if not exists draft_revision bigint,
  add column if not exists auto_finalized_at timestamptz;
create index if not exists math_due_attempts on student_care_private.exam_attempt_windows(deadline)
 where draft_revision is not null;

-- Retain the existing per-unit access checks. Freeze both elapsed-time
-- boundaries from one clock reading on the first Start, never on resume.
do $migration$
declare
 starter text := pg_get_functiondef('public.start_slot_exam(uuid)'::regprocedure);
 reader text := pg_get_functiondef('public.slot_exam(uuid)'::regprocedure);
 writer text := pg_get_functiondef('student_care_private.save_exam_attempt(uuid,jsonb,jsonb)'::regprocedure);
 old_start constant text := 'current_time_at + make_interval(mins=>minutes)))';
 ready_marker constant text := 'data:=student_care_private.gate_math_links(p_slot_id,data);';
begin
 if strpos(starter,'recommended_until')=0 then
   if strpos(starter,old_start)=0 or strpos(starter,'exam_attempt_windows(slot_id,student_id,deadline)')=0
     or strpos(starter,'on conflict (slot_id,student_id) do nothing')=0
     or strpos(reader,ready_marker)=0 or strpos(writer,'clock_timestamp() >= attempt_deadline')=0
     or strpos(writer,'86400000')=0 then raise exception 'Unexpected Checkpoint Math timing functions'; end if;
   starter:=replace(starter,'exam_attempt_windows(slot_id,student_id,deadline)',
     'exam_attempt_windows(slot_id,student_id,deadline,timing_start,recommended_until,draft_revision)');
   starter:=replace(starter,old_start,$start$current_time_at + make_interval(mins=>minutes) + interval '30 seconds'),
     current_time_at,current_time_at + make_interval(mins=>minutes),0)$start$);
   execute starter;

   -- No draft or timing data from any other student, even in the admin response.
   execute replace(reader,ready_marker,ready_marker||$timer$
 if data->>'status'='ready' then
   data:=data||jsonb_build_object('math_timer','{}'::jsonb);
 elsif data->>'status' in ('open','expired','closed','submitted') then
   data:=data||coalesce((
     select jsonb_build_object('math_timer',jsonb_build_object(
       'started_at',w.timing_start,'recommended_until',w.recommended_until,
       'extended_at',w.extended_at,
       'automatic',w.auto_finalized_at is not null and not w.submitted_by_choice,
       'revision',w.draft_revision,
       'draft',case when data->>'status'='open' then w.draft end))
     from student_care_private.exam_attempt_windows w where w.slot_id=p_slot_id
       and w.student_id=auth.uid() and w.recommended_until is not null
   ),'{}'::jsonb);
 end if;
$timer$);
   -- The class window runs from 07:00 on the previous day to 16:00.
   -- Manual submissions must still be complete and arrive before both deadlines.
   writer:=replace(writer,'{1,8}','{1,9}');
   writer:=replace(writer,'86400000',$limit$(
     extract(epoch from (upper(student_care_private.preclass_window(starts))
                        -lower(student_care_private.preclass_window(starts))))*1000
   )$limit$);
   -- Freeze editing during the decision and exclude its duration from reports.
   writer:=replace(writer,'select deadline,timing_start into attempt_deadline,started',
     $edit$select case when extended_at is null then least(deadline,recommended_until) else deadline end,
        timing_start + coalesce(extended_at-recommended_until,interval '0') into attempt_deadline,started$edit$);
   if strpos(writer,'extended_at-recommended_until')=0 then raise exception 'Missing answer deadline'; end if;
   -- Serialize the two submit paths ahead of the unique-key insert.
   writer:=replace(writer,'where slot_id=p_slot_id and student_id=learner;',
     'where slot_id=p_slot_id and student_id=learner for update;');
   if strpos(writer,'student_id=learner for update;')=0 then raise exception 'Missing attempt lock'; end if;
   execute writer;
 end if;
end $migration$;

-- One temporary snapshot per active unit. Clear it on either manual or automatic submission.
create or replace function student_care_private.math_clear_draft()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 update student_care_private.exam_attempt_windows set draft=null,draft_revision=null
 where slot_id=new.slot_id and student_id=new.student_id and draft_revision is not null;
 return new;
end $$;
revoke all on function student_care_private.math_clear_draft() from public,anon,authenticated;
drop trigger if exists clear_math_draft on student_care_private.exam_submissions;
create trigger clear_math_draft after insert on student_care_private.exam_submissions
 for each row execute function student_care_private.math_clear_draft();

-- Runs with the attempt locked. Only server snapshots saved during the window
-- are eligible. Never accept a fresh payload once the deadline has passed.
create or replace function student_care_private.finish_math_timer(unit_id uuid,learner uuid)
returns text language plpgsql security definer set search_path='' as $$
declare
 w student_care_private.exam_attempt_windows%rowtype;
 cutoff timestamptz; count_q int; empty_times jsonb; blanks jsonb;
 solve jsonb; revisits jsonb; used_ms bigint; spent_ms bigint;
begin
 select * into w from student_care_private.exam_attempt_windows
  where slot_id=unit_id and student_id=learner for update;
 if exists(select from student_care_private.exam_submissions where slot_id=unit_id and student_id=learner)
 then return 'submitted'; end if;
 if w.draft_revision is null or w.recommended_until is null then return 'denied'; end if;
 if clock_timestamp()<w.deadline then return 'open'; end if;

 select upper(student_care_private.preclass_window(r.starts_at)),jsonb_array_length(e.questions)
 into cutoff,count_q from student_care_private.exam_rounds r
 join student_care_private.exam_seats b on b.slot_id=r.id and b.student_id=learner
 join student_care_private.slot_exams x on x.slot_id=r.id
 join student_care_private.exam_sets e on e.id=x.exam_id
 where r.id=unit_id and r.cancelled_at is null and e.archived_at is null
   and w.timing_start <@ student_care_private.preclass_window(r.starts_at)
 for share of b,e;
 if not found then
   update student_care_private.exam_attempt_windows set draft=null,draft_revision=null
    where slot_id=unit_id and student_id=learner;
   return 'removed';
 end if;
 select jsonb_agg(0),jsonb_agg('null'::jsonb) into empty_times,blanks from generate_series(1,count_q);
 solve:=coalesce(w.draft->'solve',empty_times);
 revisits:=coalesce(w.draft->'review',empty_times);
 select sum(t::bigint) into spent_ms from jsonb_array_elements_text(solve||revisits) t;
 used_ms:=round(extract(epoch from (least(w.deadline,w.recommended_until)-w.timing_start
                       +coalesce(w.deadline-w.extended_at,interval '0')))*1000);
 -- submitted_at is the effective close of the snapshot, never the cron run.
 -- For [open,16:00) this is the last instant in that exclusive window.
 insert into student_care_private.exam_submissions
  (slot_id,student_id,answers,elapsed_ms,review_ms,other_ms,submitted_at)
 values (unit_id,learner,coalesce(w.draft->'answers',blanks),solve,revisits,
  greatest(0,used_ms-spent_ms),least(w.deadline,cutoff-interval '1 microsecond'))
 on conflict (slot_id,student_id) do nothing;
 if found then
   update student_care_private.exam_attempt_windows set auto_finalized_at=clock_timestamp()
    where slot_id=unit_id and student_id=learner;
 end if;
 return 'submitted';
end $$;
revoke all on function student_care_private.finish_math_timer(uuid,uuid) from public,anon,authenticated;

-- One choice per started set. A refresh, a retry and a second tab all see
-- the same time grant. Only the server can choose the start and end times.
create or replace function public.checkpoint_math_choice(p_slot_id uuid,p_choice text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 learner uuid:=auth.uid(); w student_care_private.exam_attempt_windows%rowtype;
 now_at timestamptz; cutoff timestamptz;
begin
 if learner is null or student_care_private.has_student_access() is not true
    or p_choice is null or p_choice not in ('submit','extend') then
   return jsonb_build_object('status','denied');
 end if;
 select * into w from student_care_private.exam_attempt_windows
 where slot_id=p_slot_id and student_id=learner and recommended_until is not null for update;
 if not found then return jsonb_build_object('status','denied'); end if;
 if exists(select from student_care_private.exam_submissions where slot_id=p_slot_id and student_id=learner)
 then return jsonb_build_object('status','submitted'); end if;
 if w.draft_revision is null then return jsonb_build_object('status','removed'); end if;
 now_at:=clock_timestamp();
 if now_at>=w.deadline then
   return jsonb_build_object('status',student_care_private.finish_math_timer(p_slot_id,learner));
 end if;
 if w.extended_at is not null then return jsonb_build_object('status','extended'); end if;
 if now_at<w.recommended_until then return jsonb_build_object('status','early'); end if;
 if p_choice='submit' then
   update student_care_private.exam_attempt_windows set deadline=now_at,submitted_by_choice=true
     where slot_id=p_slot_id and student_id=learner;
   return jsonb_build_object('status',student_care_private.finish_math_timer(p_slot_id,learner),'chosen',true);
 end if;
 select upper(student_care_private.preclass_window(r.starts_at)) into cutoff
 from student_care_private.exam_rounds r
 join student_care_private.exam_seats b on b.slot_id=r.id and b.student_id=learner
 join student_care_private.slot_exams x on x.slot_id=r.id
 join student_care_private.exam_sets e on e.id=x.exam_id
 where r.id=p_slot_id and r.cancelled_at is null and e.archived_at is null
   and now_at <@ student_care_private.preclass_window(r.starts_at);
 if not found then return jsonb_build_object('status','removed'); end if;
 update student_care_private.exam_attempt_windows
 set extended_at=now_at, deadline=least(cutoff,now_at+(w.recommended_until-w.timing_start)/2),
     draft_revision=draft_revision+1
 where slot_id=p_slot_id and student_id=learner;
 return jsonb_build_object('status','extended');
end $$;
revoke all on function public.checkpoint_math_choice(uuid,text) from public,anon;
grant execute on function public.checkpoint_math_choice(uuid,text) to authenticated;

-- Compare-and-swap prevents an old tab overwriting a newer draft. A null
-- payload is a finalization/status request and cannot trigger early grading.
create or replace function public.checkpoint_math_progress(p_slot_id uuid,p_revision bigint,p_snapshot jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 learner uuid:=auth.uid(); w student_care_private.exam_attempt_windows%rowtype;
 qs jsonb; n int; answers jsonb; total_ms bigint; now_at timestamptz;
begin
 if learner is null or student_care_private.has_student_access() is not true then
   return jsonb_build_object('status','denied');
 end if;
 select * into w from student_care_private.exam_attempt_windows
 where slot_id=p_slot_id and student_id=learner and recommended_until is not null for update;
 if not found then return jsonb_build_object('status','denied'); end if;
 if exists(select from student_care_private.exam_submissions where slot_id=p_slot_id and student_id=learner)
 then return jsonb_build_object('status','submitted'); end if;
 now_at:=clock_timestamp();
 if now_at>=w.deadline then
   return jsonb_build_object('status',student_care_private.finish_math_timer(p_slot_id,learner));
 end if;
 select e.questions into qs from student_care_private.exam_rounds r
 join student_care_private.exam_seats b on b.slot_id=r.id and b.student_id=learner
 join student_care_private.slot_exams x on x.slot_id=r.id
 join student_care_private.exam_sets e on e.id=x.exam_id
 where r.id=p_slot_id and r.cancelled_at is null and e.archived_at is null
   and now_at <@ student_care_private.preclass_window(r.starts_at);
 if not found or w.draft_revision is null then return jsonb_build_object('status','removed'); end if;
 if w.extended_at is null and now_at>=w.recommended_until then
   return jsonb_build_object('status','decision','server_now',now_at);
 end if;
 if p_snapshot is null then
   return jsonb_build_object('status',case when w.extended_at is null then 'open' else 'extended' end,'server_now',now_at);
 end if;
 if w.draft_revision is distinct from p_revision then return jsonb_build_object('status','stale'); end if;
 n:=jsonb_array_length(qs);
 if octet_length(p_snapshot::text)>16384 or jsonb_typeof(p_snapshot->'answers') is distinct from 'array'
   or jsonb_typeof(p_snapshot->'solve') is distinct from 'array'
   or jsonb_typeof(p_snapshot->'review') is distinct from 'array'
 then return jsonb_build_object('status','invalid'); end if;
 if jsonb_array_length(p_snapshot->'answers')<>n or jsonb_array_length(p_snapshot->'solve')<>n
   or jsonb_array_length(p_snapshot->'review')<>n
   or exists(select from jsonb_array_elements((p_snapshot->'solve')||(p_snapshot->'review')) t
      where t::text !~ '^[0-9]{1,9}$')
 then return jsonb_build_object('status','invalid'); end if;
 select sum(t::bigint) into total_ms from jsonb_array_elements_text((p_snapshot->'solve')||(p_snapshot->'review')) t;
 if total_ms > round(extract(epoch from (least(w.deadline,w.recommended_until)-w.timing_start
                      +coalesce(w.deadline-w.extended_at,interval '0')))*1000)
 then return jsonb_build_object('status','invalid'); end if;
 -- A partial Grid-in such as "-" or "3/" is blank, never a failed submission.
 select jsonb_agg(case
   when qs->(i::int-1)->>'kind'='grid' then case when jsonb_typeof(v)='string'
     and student_care_private.grid_entry_allowed(v#>>'{}') then v end
   when v::text ~ '^[0-3]$' then v end order by i) into answers
 from jsonb_array_elements(p_snapshot->'answers') with ordinality a(v,i);
 update student_care_private.exam_attempt_windows
 set draft=jsonb_build_object('answers',answers,'solve',p_snapshot->'solve','review',p_snapshot->'review'),
     draft_revision=draft_revision+1
 where slot_id=p_slot_id and student_id=learner;
 return jsonb_build_object('status','saved','revision',w.draft_revision+1);
end $$;
revoke all on function public.checkpoint_math_progress(uuid,bigint,jsonb) from public,anon;
grant execute on function public.checkpoint_math_progress(uuid,bigint,jsonb) to authenticated;

-- Background tabs and closed browsers cannot be relied on to run JS timers.
create or replace function student_care_private.finish_due_math()
returns void language plpgsql security definer set search_path='' as $$
declare a record;
begin
 for a in select slot_id,student_id from student_care_private.exam_attempt_windows
   where draft_revision is not null and deadline<=statement_timestamp()
   order by deadline for update skip locked
 loop
   begin
     perform student_care_private.finish_math_timer(a.slot_id,a.student_id);
   exception when others then
     raise warning 'Checkpoint Math timer failure (SQLSTATE %), will retry',sqlstate;
   end;
 end loop;
end $$;
revoke all on function student_care_private.finish_due_math() from public,anon,authenticated;
select cron.schedule('math-attempt-timeout','* * * * *','select student_care_private.finish_due_math()');
notify pgrst,'reload schema';
commit;
