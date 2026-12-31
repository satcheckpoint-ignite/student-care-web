begin;
set local lock_timeout='5s';

-- Keep the installed schedule, claim lock, deduplication and sender grants intact.
do $migration$
declare
  src text:=pg_get_functiondef('public.claim_math_notice()'::regprocedure);
  marker constant text:=$old$'num',r.ordinal,'done'$old$;
  expanded constant text:=$new$'num',r.ordinal,'title',e.title,'duration_minutes',e.duration_minutes,'done'$new$;
begin
  if strpos(src,expanded)>0 then return; end if;
  if array_length(string_to_array(src,marker),1) is distinct from 2
     or strpos(src,'join student_care_private.exam_sets e on e.id=x.exam_id')=0 then
    raise exception 'Unexpected claim_math_notice definition';
  end if;
  execute replace(src,marker,expanded);
end $migration$;

-- Reuse the existing student-only listing. Add two counts for current bookings
-- in one read, without exposing questions, links or starting a timed attempt.
create or replace function public.my_math_appointments()
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(a) ||
    case when a.slot_id is not null and not a.cancelled and a.ends_at>now() then
      coalesce((select jsonb_build_object('required',g.required,'submitted',g.submitted)
        from student_care_private.math_round_progress(a.slot_id,auth.uid()) g
        where g.mode=a.attendance_mode),'{}'::jsonb)
    else '{}'::jsonb end),'[]'::jsonb)
  from public.my_appointments_with_response() a;
$$;
revoke all on function public.my_math_appointments() from public,anon;
grant execute on function public.my_math_appointments() to authenticated;
notify pgrst,'reload schema';
commit;
