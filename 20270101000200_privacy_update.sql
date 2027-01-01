-- Add the same version to the signup trigger and login RPC, keeping cached
-- clients working. No student rows, grants or previous evidence are changed.
begin;
set local lock_timeout = '5s';
do $notice$
declare
  f regprocedure;
  src text;
  anchor constant text := quote_literal('2026-12-30.1');
  current_notice constant text := quote_literal('2027-01-01.1');
begin
  foreach f in array array['student_care_private.record_signup_notice()'::regprocedure,
                           'public.checkpoint_notice(uuid,text,text)'::regprocedure] loop
    src := pg_get_functiondef(f);
    if position(current_notice in src) = 0 then
      if array_length(string_to_array(src,anchor),1) is distinct from 2 then
        raise exception 'Unexpected notice version list in %',f;
      end if;
      execute replace(src,anchor,anchor || ',' || current_notice);
    end if;
    if position(current_notice in pg_get_functiondef(f)) = 0 then
      raise exception 'Notice update failed for %',f;
    end if;
  end loop;
  if not exists (select 1 from pg_trigger where tgrelid='auth.users'::regclass
      and tgfoid='student_care_private.record_signup_notice()'::regprocedure and tgenabled in ('O','A'))
    or not has_function_privilege('authenticated','public.checkpoint_notice(uuid,text,text)','EXECUTE')
    or has_function_privilege('anon','public.checkpoint_notice(uuid,text,text)','EXECUTE') then
    raise exception 'Check signup trigger and notice permissions';
  end if;
end $notice$;
notify pgrst,'reload schema';
commit;
select '2027-01-01.1' as notice_version,
  position('2027-01-01.1' in pg_get_functiondef('student_care_private.record_signup_notice()'::regprocedure))>0 as signup_ready,
  position('2027-01-01.1' in pg_get_functiondef('public.checkpoint_notice(uuid,text,text)'::regprocedure))>0 as login_ready;
