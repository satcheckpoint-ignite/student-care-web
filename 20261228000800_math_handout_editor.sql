begin;
set local lock_timeout='5s';

-- Report the role even if a separate practice mapping request fails.
create or replace function public.admin_math_sets() returns table(id uuid,title text,question_count integer,duration_minutes integer,math_handout text,practice_only boolean)
language sql stable security definer set search_path='' as $$
 select s.id,s.title,s.question_count,s.duration_minutes,e.math_handout,e.practice_only or exists(
   select from student_care_private.exam_practice_links l
   join student_care_private.exam_sets src on src.id=l.source_id
   where l.practice_id=e.id and src.archived_at is null)
 from public.admin_exam_sets_with_duration() s join student_care_private.exam_sets e on e.id=s.id
 where student_care_private.is_admin() and s.title not like '7Days11Tests · %';
$$;

create or replace function public.admin_math_set_save(p_exam_id uuid,p_title text,p_questions jsonb,p_minutes integer,p_notes jsonb,p_doc text,p_practice boolean)
returns text language plpgsql security definer set search_path='' as $$
declare doc text:=trim(coalesce(p_doc,'')); target uuid:=p_exam_id; result text; practice boolean;
begin
 if student_care_private.is_admin() is not true then raise exception 'denied'; end if;
 if target is null then
  if p_title like '7Days11Tests · %' then raise exception 'wrong_collection'; end if;
  practice:=coalesce(p_practice,false);
 else
  select e.practice_only or exists(select from student_care_private.exam_practice_links l where l.practice_id=e.id)
   into practice from student_care_private.exam_sets e where e.id=target and e.archived_at is null
   and e.title not like '7Days11Tests · %' for update;
  if not found then raise exception 'missing_set'; end if;
 end if;
 if not practice and doc<>'' and (length(doc)>2048 or doc !~* '^https?://[^/[:space:]]+[^[:space:]]*$') then raise exception 'handout_required'; end if;
 if target is null then
  target:=public.admin_create_rich_exam(p_title,p_questions,p_minutes);
  update student_care_private.exam_sets set math_handout=case when practice then '' else doc end,practice_only=practice where id=target;
 else
  if p_notes is not null then
   result:=public.admin_save_exam_notes(target,p_minutes,p_questions,p_notes);
  else
   result:=public.admin_set_exam_set_duration(target,p_minutes);
  end if;
  if result is distinct from 'saved' then return result; end if;
  if not practice and doc<>'' then update student_care_private.exam_sets set math_handout=doc where id=target; end if;
 end if;
 return 'saved';
end $$;

-- Check the current role and the value the admin opened.
create or replace function public.admin_math_handout(p_exam_id uuid,p_url text,p_previous text)
returns text language plpgsql security definer set search_path='' as $$
declare doc text:=trim(coalesce(p_url,'')); previous text;
begin
 if student_care_private.is_admin() is not true then raise exception 'denied'; end if;
 if length(doc)>2048 or doc !~* '^https?://[^/[:space:]]+[^[:space:]]*$' then return 'invalid'; end if;
 perform pg_advisory_xact_lock(hashtextextended('exam-role:'||p_exam_id::text,0));
 select e.math_handout into previous from student_care_private.exam_sets e
 where e.id=p_exam_id and e.archived_at is null and not e.practice_only
 and e.title not like '7Days11Tests · %'
 and not exists(select from student_care_private.exam_practice_links l
 join student_care_private.exam_sets src on src.id=l.source_id
 where l.practice_id=e.id and src.archived_at is null) for update;
 if not found then return 'unavailable'; end if;
 if previous is distinct from p_previous then return 'conflict'; end if;
 update student_care_private.exam_sets set math_handout=doc where id=p_exam_id;
 return 'saved';
end $$;
revoke all on function public.admin_math_handout(uuid,text,text) from public,anon;
grant execute on function public.admin_math_handout(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
