-- After 20261218000100_seven_exam_window.sql. Keep the existing list permission
-- check and the join to the caller's own attempt. No answer keys or marks leave it.
begin;
do $migration$
declare
  definition text := pg_get_functiondef('public.seven_exam(text,jsonb)'::regprocedure);
  original constant text := $old$'part',case when a1.first_end is null then 1 else 2 end,$old$;
  expanded constant text := original || $new$
    'module1',case when a1.first_end is not null then cardinality(array_positions(a1.marks[1:22],true)) end,$new$;
begin
  if strpos(definition,'uid uuid:=auth.uid()')=0
     or strpos(definition,'a1.exam_id=e.id and a1.student_id=uid')=0
     or strpos(definition,'student_care_private.seven_close_at(s.opens_at)')=0
     or strpos(definition,original)=0 then
    raise exception 'Unexpected seven_exam definition. Check the exam window migration.';
  end if;
  if strpos(definition,expanded)=0 then
    execute replace(definition,original,expanded);
  end if;
end $migration$;
commit;
select strpos(pg_get_functiondef('public.seven_exam(text,jsonb)'::regprocedure),
              'a1.marks[1:22]')>0 as module_one_score;
