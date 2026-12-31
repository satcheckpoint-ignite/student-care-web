begin;
set local lock_timeout='5s';

-- Only a persisted submission for this student in this round opens set 2.
create or replace function student_care_private.math_needs_first(unit_id uuid, learner uuid)
returns boolean language sql stable set search_path='' as $$
 select exists (
   select from student_care_private.round_exam_units u
   where u.id=unit_id and u.ordinal=2
     and not exists (
       select from student_care_private.exam_submissions t
       where t.slot_id=u.parent_id and t.student_id=learner and t.submitted_at is not null
     )
 );
$$;
revoke all on function student_care_private.math_needs_first(uuid,uuid) from public,anon,authenticated;

-- Do not strand a student who started set 2 under the previous rules.
lock table student_care_private.exam_attempt_windows in share row exclusive mode;
do $migration$
declare r record; ddl text;
begin
 if exists (
   select from student_care_private.exam_attempt_windows w
   where (w.deadline>now() or w.draft_revision is not null)
     and student_care_private.math_needs_first(w.slot_id,w.student_id)
     and not exists (select from student_care_private.exam_submissions t
                     where t.slot_id=w.slot_id and t.student_id=w.student_id)
 ) then raise exception 'Active second set. Retry after it finishes.'; end if;

 -- Keep existing checks and grants. Abort atomically on unexpected definitions.
 for r in select * from (values
 ('public.slot_exam(uuid)','data:=student_care_private.gate_math_links(p_slot_id,data);',
 $p$if data->>'status' not in ('admin','denied','submitted')
    and student_care_private.math_needs_first(p_slot_id,auth.uid()) then
   return jsonb_build_object('status','locked','title',data->'title','duration_minutes',data->'duration_minutes');
 end if;$p$),
 ('public.start_slot_exam(uuid)','current_time_at := clock_timestamp();',
 $p$if student_care_private.math_needs_first(p_slot_id,auth.uid()) then return public.slot_exam(p_slot_id); end if;$p$),
 ('student_care_private.save_exam_attempt(uuid,jsonb,jsonb)','if archived is not null then',
 $p$if student_care_private.math_needs_first(p_slot_id,learner) then return 'locked'; end if;$p$),
 ('student_care_private.can_download_exam_image(text)','and statement_timestamp() <@ student_care_private.preclass_window(s.starts_at)',
 $p$and not student_care_private.math_needs_first(s.id,b.student_id)$p$),
 ('public.checkpoint_math_choice(uuid,text)','now_at:=clock_timestamp();',
 $p$if student_care_private.math_needs_first(p_slot_id,learner) then return jsonb_build_object('status','locked'); end if;$p$),
 ('public.checkpoint_math_progress(uuid,bigint,jsonb)','now_at:=clock_timestamp();',
 $p$if student_care_private.math_needs_first(p_slot_id,learner) then return jsonb_build_object('status','locked'); end if;$p$),
 ('student_care_private.finish_math_timer(uuid,uuid)','if clock_timestamp()<w.deadline then',
 $p$if student_care_private.math_needs_first(unit_id,learner) then return 'locked'; end if;$p$)
 ) as rules(fn,marker,guard)
 loop
   ddl:=pg_get_functiondef(r.fn::regprocedure);
   if strpos(ddl,r.guard)>0 then continue; end if;
   if array_length(string_to_array(ddl,r.marker),1) is distinct from 2 then
     raise exception 'Unexpected definition: %',r.fn;
   end if;
   execute replace(ddl,r.marker,r.guard || E'\n ' || r.marker);
 end loop;
end $migration$;
notify pgrst,'reload schema';
commit;
