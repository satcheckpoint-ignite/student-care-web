begin;
set local lock_timeout='5s';
-- Apply the same midnight limit to pre-existing per-question endpoints,
-- even if the scheduled deletion is delayed. Preserve their current authorization checks.
create function student_care_private.math_detail_active(unit_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from student_care_private.math_totals m
   where m.slot_id=unit_id and m.student_id=auth.uid()
     and m.detail_until >= (statement_timestamp() at time zone 'Asia/Bangkok')::date)
$$;
revoke all on function student_care_private.math_detail_active(uuid) from public,anon,authenticated;

do $patch$
declare patch record; src text;
begin
 for patch in select * from (values
 ('public.my_exam_practice()', 'where a.student_id=(select auth.uid())',
  'where student_care_private.math_detail_active(a.slot_id) and a.student_id=(select auth.uid())'),
 ('public.submit_exam_practice(uuid,jsonb)', 'select * into task from student_care_private.exam_practice_assignments',
  'if not student_care_private.math_detail_active(p_slot) then return ''missing''; end if;
  select * into task from student_care_private.exam_practice_assignments'),
 ('public.slot_exam_timing(uuid)', 'if not is_admin and (not student_care_private.has_student_access()',
  'if not is_admin and (not student_care_private.math_detail_active(p_slot_id) or not student_care_private.has_student_access()')
 ) as changes(signature,original,guarded)
 loop
   src:=pg_get_functiondef(patch.signature::regprocedure);
   if strpos(src,patch.original)=0 or strpos(src,'math_detail_active(')>0 then
     raise exception 'Check current definition of %',patch.signature;
   end if;
   execute replace(src,patch.original,patch.guarded);
 end loop;
end $patch$;
notify pgrst,'reload schema';
commit;
