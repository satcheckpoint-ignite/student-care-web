begin;
set local lock_timeout='5s';
alter table student_care_private.exam_sets add column if not exists math_handout text not null default '',
 add column if not exists practice_only boolean not null default false;

create function public.admin_math_sets() returns table(id uuid,title text,question_count integer,duration_minutes integer,math_handout text,practice_only boolean)
language sql stable security definer set search_path='' as $$
 select s.id,s.title,s.question_count,s.duration_minutes,e.math_handout,e.practice_only
 from public.admin_exam_sets_with_duration() s join student_care_private.exam_sets e on e.id=s.id
 where student_care_private.is_admin() and s.title not like '7Days11Tests · %';
$$;

create function public.admin_math_set_save(p_exam_id uuid,p_title text,p_questions jsonb,p_minutes integer,p_notes jsonb,p_doc text,p_practice boolean)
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
 if not practice and (length(doc)>2048 or doc !~* '^https?://[^/[:space:]]+[^[:space:]]*$') then raise exception 'handout_required'; end if;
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
  if not practice then update student_care_private.exam_sets set math_handout=doc where id=target; end if;
 end if;
 return 'saved';
end $$;
revoke all on function public.admin_math_sets(),public.admin_math_set_save(uuid,text,jsonb,integer,jsonb,text,boolean) from public,anon;
grant execute on function public.admin_math_sets(),public.admin_math_set_save(uuid,text,jsonb,integer,jsonb,text,boolean) to authenticated;

-- A previous document belongs only to its own slot; never infer a set-wide assignment.
create function student_care_private.math_documents(p_parent uuid) returns jsonb
language sql stable set search_path='' as $$
 with docs as (
 select r.ordinal,e.title,nullif(e.math_handout,'') url,o.handout_url legacy
 from student_care_private.round_exam_units r join student_care_private.slot_exams x on x.slot_id=r.id
 join student_care_private.exam_sets e on e.id=x.exam_id
 left join student_care_private.slot_owners o on o.slot_id=r.parent_id
 where r.parent_id=p_parent
 ), candidates as (
 select ordinal,title,url from docs where url is not null
 union all select 3,'',legacy from docs where url is null and nullif(legacy,'') is not null
 ), unique_docs as (
 select url,min(ordinal) pos, string_agg(title,' / ' order by ordinal) filter(where title<>'') label
 from candidates group by url)
 select coalesce(jsonb_agg(jsonb_build_object('url',url,'title',coalesce(label,'')) order by pos),'[]'::jsonb) from unique_docs;
$$;
revoke all on function student_care_private.math_documents(uuid) from public,anon,authenticated;

-- Add documents only after the submission and time gates have run.
alter function student_care_private.gate_math_links(uuid,jsonb) rename to math_zoom_gate;
create function student_care_private.gate_math_links(p_slot_id uuid,payload jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare info jsonb:=student_care_private.math_zoom_gate(p_slot_id,payload); docs jsonb;
begin
 if info#>>'{resources,mode}'='onsite' or
   (info#>>'{resources,mode}'='online' and info#>>'{resources,unlocked}'='true') then
   select student_care_private.math_documents(parent_id) into docs from student_care_private.round_exam_units where id=p_slot_id;
   info:=jsonb_set(info,'{resources}',(info->'resources')||jsonb_build_object('handouts',coalesce(docs,'[]'::jsonb),'handout_url',docs#>>'{0,url}'));
 end if;
 return info;
end $$;
revoke all on function student_care_private.gate_math_links(uuid,jsonb) from public,anon,authenticated;

create or replace function public.admin_round_choices(p_slot uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'selected',(select jsonb_agg(x.exam_id order by u.ordinal) from student_care_private.round_exam_units u
 join student_care_private.slot_exams x on x.slot_id=u.id where u.parent_id=p_slot),
 'sets',coalesce((select jsonb_agg(to_jsonb(s)) from public.admin_math_sets() s
 where not s.practice_only and s.question_count>0 and not exists(
 select from student_care_private.exam_practice_links l join student_care_private.exam_sets src on src.id=l.source_id
 where l.practice_id=s.id and src.archived_at is null)), '[]'::jsonb))
 where student_care_private.is_admin();
$$;

create or replace function student_care_private.require_math_handout()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.is_open and not exists(select from student_care_private.slot_exams x where x.slot_id=new.id)
 then raise exception 'choose_exam'; end if;
 return null;
end $$;

do $$
declare src text:=pg_get_functiondef('public.admin_save_round_exams(uuid,jsonb,uuid,uuid)'::regprocedure);
begin
 if strpos(src,'and title not like')=0 then raise exception 'Unexpected round routine'; end if;
 execute replace(src,'and title not like','and not practice_only and title not like');
end $$;

create or replace function public.admin_math_schedule(p_slot uuid,p_values jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if student_care_private.is_admin() is not true then raise exception 'denied'; end if;
 update public.calendar_slots set starts_at=(p_values->>'starts_at')::timestamptz, ends_at=(p_values->>'ends_at')::timestamptz,
 lesson_title=p_values->>'lesson_title',lesson_details=p_values->>'lesson_details',is_open=(p_values->>'is_open')::boolean
 where id=p_slot and cancelled_at is null;
 if not found then raise exception 'closed'; end if;
 return true;
end $$;

-- Calendar metadata edits must not overwrite a Zoom URL saved in Operations.
create or replace function public.admin_save_slot_resources(p_slot uuid,p_names text,p_online_url text,p_onsite_location text,p_handout_url text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if student_care_private.is_admin() is not true or length(coalesce(p_onsite_location,''))>300 then return false; end if;
 perform 1 from public.calendar_slots where id=p_slot and cancelled_at is null for update;
 if not found then return false; end if;
 if public.admin_save_slot_owners(p_slot,p_names) is not true then return false; end if;
 update student_care_private.slot_owners set onsite_location=trim(coalesce(p_onsite_location,'')) where slot_id=p_slot;
 return true;
end $$;

create or replace function public.my_math_room(p_slot uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select student_care_private.gate_math_links(p_slot,jsonb_build_object('resources',
 jsonb_build_object('mode','online','handout_url',o.handout_url,'online_url',o.online_url)))->'resources'
 from student_care_private.exam_seats b left join student_care_private.slot_owners o on o.slot_id=b.parent_id
 join public.calendar_slots s on s.id=b.parent_id
 where b.slot_id=p_slot and b.student_id=auth.uid() and b.attendance_mode='online'
 and student_care_private.has_student_access() and s.cancelled_at is null and s.ends_at>now()
$$;

create or replace function public.claim_math_zoom() returns jsonb language sql security definer set search_path='' as $$
 with candidate as materialized (
 select b.student_id,b.slot_id,b.booked_at,u.email,s.lesson_title,s.starts_at,s.ends_at,
 o.online_url,student_care_private.math_documents(s.id) as handouts,
 student_care_private.math_documents(s.id)#>>'{0,url}' as handout_url,'zoom:'||o.zoom_batch as kind
 from public.calendar_slots s join student_care_private.slot_owners o on o.slot_id=s.id
 join student_care_private.seat_bookings b on b.slot_id=s.id join auth.users u on u.id=b.student_id
 where s.cancelled_at is null and now()>=s.starts_at-interval '5 minutes' and now()<s.ends_at
 and b.attendance_mode='online' and u.email_confirmed_at is not null and nullif(u.email,'') is not null
 and o.online_url ~* '^https://([a-z0-9-]+[.])*zoom[.](us|com)/[^[:space:]]+$'
 and not exists(select from student_care_private.math_notice_log l where l.student_id=b.student_id and l.slot_id=b.slot_id
 and l.booked_at=b.booked_at and l.kind='zoom:'||o.zoom_batch)
 and (select bool_and(coalesce(t.submitted_at<upper(student_care_private.preclass_window(s.starts_at)),false))
 from student_care_private.round_exam_units r join student_care_private.slot_exams x on x.slot_id=r.id
 left join student_care_private.exam_submissions t on t.slot_id=r.id and t.student_id=b.student_id where r.parent_id=s.id)
 order by s.starts_at,b.booked_at limit 1 for update of b skip locked
 ), claimed as (
 insert into student_care_private.math_notice_log(student_id,slot_id,booked_at,kind)
 select student_id,slot_id,booked_at,kind from candidate on conflict do nothing returning id)
 select to_jsonb(c)||jsonb_build_object('notice_id',claimed.id) from candidate c cross join claimed;
$$;
notify pgrst,'reload schema';
commit;
