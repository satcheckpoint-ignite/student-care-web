begin;
-- Run copies of the installed routines against isolated test rows.
create temp table exam_sets(id uuid default gen_random_uuid(),title text,questions jsonb,duration_minutes int,
 math_handout text default '',practice_only boolean default false,archived_at timestamptz) on commit drop;
create temp table exam_practice_links(source_id uuid unique,practice_id uuid,question_map integer[]) on commit drop;
create temp table slot_exams(exam_id uuid) on commit drop;
create function pg_temp.is_admin() returns boolean language sql as $$select true$$;
do $test$
declare name text; src text; a uuid; b uuid; c uuid;
 q jsonb:='[{"kind":"choice","prompt":"Test","correct":0,"choices":["a","b","c","d"],"tags":[]}]';
 url text:='https://example.org/lesson';
begin
 foreach name in array array['admin_create_rich_exam(text,jsonb,integer)','admin_set_exam_set_duration(uuid,integer)',
 'admin_math_set_save(uuid,text,jsonb,integer,jsonb,text,boolean)','admin_math_handout(uuid,text,text)',
 'admin_save_exam_practice_link(uuid,uuid,integer[])'] loop
   src:=pg_get_functiondef(('public.'||name)::regprocedure);
   execute replace(replace(src,'public.','pg_temp.'),'student_care_private.','pg_temp.');
 end loop;
 perform pg_temp.admin_math_set_save(null,'Source',q,15,null,null,false);
 perform pg_temp.admin_math_set_save(null,'Practice',q,15,null,null,true);
 perform pg_temp.admin_math_set_save(null,'Standalone',q,15,null,null,false);
 select id into strict a from pg_temp.exam_sets where title='Source';
 select id into strict b from pg_temp.exam_sets where title='Practice';
 select id into strict c from pg_temp.exam_sets where title='Standalone';
 if pg_temp.admin_save_exam_practice_link(a,b,array[1]) is not true then raise exception 'mapping'; end if;
 if pg_temp.admin_math_handout(a,url,'') is distinct from 'saved' then raise exception 'source'; end if;
 if pg_temp.admin_math_handout(b,url,'') is distinct from 'unavailable' then raise exception 'practice'; end if;
 update pg_temp.exam_sets set practice_only=false where id=b;
 if pg_temp.admin_math_handout(b,url,'') is distinct from 'unavailable' then raise exception 'linked'; end if;
 if pg_temp.admin_math_handout(c,url,'') is distinct from 'saved' then raise exception 'standalone'; end if;
 if pg_temp.admin_math_handout(c,url,'') is distinct from 'conflict' then raise exception 'stale'; end if;
 if pg_temp.admin_math_handout(c,'bad',url) is distinct from 'invalid' then raise exception 'invalid'; end if;
 perform pg_temp.admin_math_set_save(a,null,null,20,null,null,false);
 if not exists(select from pg_temp.exam_sets where id=a and duration_minutes=20 and math_handout=url) then raise exception 'preserve'; end if;
end $test$;
rollback;
