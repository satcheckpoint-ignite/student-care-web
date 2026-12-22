begin;
-- Both exam units inherit the parent cancellation timestamp, even after hiding.
-- Preserve the existing roster, student cancellation history and admin guard.
do $migration$
declare
  ddl text := pg_get_functiondef('public.admin_operations_today()'::regprocedure);
  original text := 'where s.starts_at >= (d.day::timestamp';
  filtered text := 'where s.cancelled_at is null and s.starts_at >= (d.day::timestamp';
begin
  if strpos(ddl,filtered)>0 then return; end if;
  if strpos(ddl,'from student_care_private.exam_rounds s')=0
     or array_length(string_to_array(ddl,original),1)<>2 then
    raise exception 'Unexpected admin_operations_today definition';
  end if;
  execute replace(ddl,original,filtered);
end $migration$;
commit;
