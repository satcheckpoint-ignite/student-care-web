begin;
-- Preserve the existing RPC, including its admin check, privileges and scoring rules.
do $migration$
declare
  definition text := pg_get_functiondef('public.seven_exam(text,jsonb)'::regprocedure);
  original constant text := $old$'score',cardinality(array_positions(r.marks,true))$old$;
  expanded constant text := $new$'module1',case when r.first_end is not null then cardinality(array_positions(r.marks[1:22],true)) end,
      'module2',case when r.submitted_at is not null then cardinality(array_positions(r.marks[23:44],true)) end,
      'score',cardinality(array_positions(r.marks,true))$new$;
begin
  if strpos(definition,expanded)=0 then
    if strpos(definition,original)=0 or strpos(definition,'if op=''roster'' then')=0
      or strpos(definition,'admin_only')=0 then raise exception 'Unexpected seven_exam version'; end if;
    execute replace(definition,original,expanded);
  end if;
end $migration$;
commit;
select strpos(pg_get_functiondef('public.seven_exam(text,jsonb)'::regprocedure),'r.marks[23:44]')>0 as module_scores,
has_function_privilege('anon','public.seven_exam(text,jsonb)','execute') as anonymous_access;
