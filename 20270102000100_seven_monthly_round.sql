begin;

-- The sync tags eligible course items with the SALE_DATE month (YYYY-MM).
-- The caller supplies server permissions only. The annual flags stay unchanged.
create or replace function student_care_private.seven_round_ids(rights jsonb)
returns uuid[] language sql stable set search_path='' as $round$
  with registration as (
    select max(item->>'seven_month') as ym
    from jsonb_array_elements(nullif(rights->'course_items','null'::jsonb)) item
    where rights->>'seven_days'='true'
      and item->>'seven_month' ~ '^[0-9]{4}-(0[1-9]|1[012])$'
  )
  select array(
    select s.exam_id
    from registration r
    join student_care_private.seven_tests s
      on to_char(s.opens_at at time zone 'Asia/Bangkok','YYYY-MM')=r.ym
    join student_care_private.exam_sets e on e.id=s.exam_id
    join student_care_private.exam_sets f on f.id=s.second_id
    where e.archived_at is null and f.archived_at is null
    order by s.opens_at,s.exam_id limit 7
  )
$round$;
revoke all on function student_care_private.seven_round_ids(jsonb) from public,anon,authenticated;

-- Keep the original RPCs, grants, timer, grading and admin operations.
do $install$
declare
  exam text := pg_get_functiondef('public.seven_exam(text,jsonb)'::regprocedure);
  image_fn text := pg_get_functiondef('student_care_private.seven_image(text)'::regprocedure);
  vars text := 'uid uuid:=auth.uid();';
  list_op text := $a$if op='list' then$a$;
  list_filter text := 'where e.archived_at is null and f.archived_at is null;';
  image_filter text := 'where a.student_id=auth.uid() and e.archived_at is null';
begin
  if strpos(exam,'student_care_private.seven_round_ids(')=0 then
    if strpos(exam,vars)=0 or strpos(exam,list_op)=0 or strpos(exam,list_filter)=0
       or strpos(exam,'a1.student_id=uid')=0 or strpos(exam,'public.checkpoint_permissions()')=0
       or strpos(exam,'from student_care_private.seven_tests where exam_id=eid for share;')<strpos(exam,list_op)
    then raise exception 'Unexpected seven_exam definition'; end if;
    exam := replace(exam,vars,vars||' round_ids uuid[];');
    exam := replace(exam,list_op,$gate$if not admin_ok then
   round_ids:=student_care_private.seven_round_ids(public.checkpoint_permissions());
   if op is distinct from 'list' and not coalesce(eid=any(round_ids),false) then
     raise exception 'denied';
   end if;
 end if;
 if op='list' then$gate$);
    exam := replace(exam,list_filter,'where e.archived_at is null and f.archived_at is null and (admin_ok or e.id=any(round_ids));');
    execute exam;
  end if;
  if strpos(image_fn,'student_care_private.seven_round_ids(')=0 then
    if strpos(image_fn,image_filter)=0 then raise exception 'Unexpected seven_image definition'; end if;
    execute replace(image_fn,image_filter,image_filter||' and s.exam_id=any(student_care_private.seven_round_ids(public.checkpoint_permissions()))');
  end if;
end
$install$;
commit;
