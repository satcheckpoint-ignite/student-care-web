begin;
set local lock_timeout='5s';

-- Count assigned units on the booking, regardless of which tab is open.
-- finish_math_timer records the effective submission time even for all blanks.
create or replace function student_care_private.math_round_progress(p_unit uuid, p_learner uuid)
returns table(mode text, required integer, submitted integer, complete boolean)
language sql stable set search_path='' as $$
  with totals as (
    select b.attendance_mode::text as mode, count(x.slot_id)::int as required,
      count(t.submitted_at) filter (where t.submitted_at <
        ((b.booking_day + time '16:00') at time zone 'Asia/Bangkok'))::int as submitted
    from student_care_private.exam_seats b
    join student_care_private.round_exam_units u on u.parent_id=b.parent_id
    left join student_care_private.slot_exams x on x.slot_id=u.id
    left join student_care_private.exam_submissions t on t.slot_id=x.slot_id and t.student_id=b.student_id
    where b.slot_id=p_unit and b.student_id=p_learner
    group by b.attendance_mode
  )
  select s.*, s.required>0 and s.required=s.submitted from totals s
$$;
revoke all on function student_care_private.math_round_progress(uuid,uuid) from public,anon,authenticated;

create or replace function student_care_private.math_submission_gate(p_slot_id uuid, payload jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare progress record; resources jsonb:=payload->'resources';
begin
  if coalesce(resources->>'mode','') not in ('online','onsite') then return payload; end if;
  select * into progress from student_care_private.math_round_progress(p_slot_id,auth.uid());
  if not found or progress.mode is distinct from (resources->>'mode') then return payload-'resources'; end if;
  -- Discard legacy URLs on both paths. Onsite retains the physical location.
  if progress.mode='onsite' then
    resources:=jsonb_strip_nulls(jsonb_build_object('onsite_location',resources->'onsite_location'));
  elsif not progress.complete then
    resources:='{}'::jsonb;
  end if;
  return jsonb_set(payload,'{resources}',resources || jsonb_build_object('mode',progress.mode,
    'required',progress.required,'submitted',progress.submitted,'unlocked',progress.complete));
end $$;

create or replace function student_care_private.gate_math_links(p_slot_id uuid,payload jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare info jsonb:=student_care_private.math_zoom_gate(p_slot_id,payload); docs jsonb; parent uuid;
begin
  if info#>>'{resources,mode}' in ('onsite','online') and info#>>'{resources,unlocked}'='true' then
    select student_care_private.math_documents(parent_id),parent_id into docs,parent
      from student_care_private.round_exam_units where id=p_slot_id;
    info:=jsonb_set(info,'{resources}',(info->'resources')||jsonb_build_object(
      'handouts',coalesce(docs,'[]'::jsonb),'handout_url',docs#>>'{0,url}'));
    if info#>>'{resources,mode}'='online' then
      info:=info #- '{resources,online_url}';
      if statement_timestamp()>=(info#>>'{resources,opens_at}')::timestamptz
         and statement_timestamp()<(info#>>'{resources,ends_at}')::timestamptz then
        info:=jsonb_set(info,'{resources,online_url}',to_jsonb(student_care_private.classroom_url(parent)));
      end if;
    end if;
  end if;
  return info;
end $$;

-- Retain the installed admin guards, audit handling and practice mapping.
-- The legacy admin_acknowledge_exam RPC delegates to the same assignment RPC.
do $migration$
declare r record; ddl text;
begin
  for r in select * from (values
    ('public.admin_set_check_in(uuid,uuid,boolean)', 'where slot_id = p_slot and student_id = p_student',
      $guard$and (not p_present or attendance_mode='online' or
        (select g.complete from student_care_private.math_round_progress(p_slot,p_student) g
         where g.mode='onsite'))$guard$),
    ('public.admin_acknowledge_and_assign_practice(uuid,uuid)', 'if not found then return ''missing''; end if;',
      $guard$if not exists (select from student_care_private.math_round_progress(p_slot,p_student) g
        where g.mode='online' or (g.mode='onsite' and g.complete)) then
        return 'sets_pending';
      end if;$guard$)
  ) as rules(fn,marker,guard)
  loop
    ddl:=pg_get_functiondef(r.fn::regprocedure);
    if strpos(ddl,r.guard)>0 then continue; end if;
    if array_length(string_to_array(ddl,r.marker),1) is distinct from 2 then
      raise exception 'Unexpected definition: %',r.fn;
    end if;
    execute replace(ddl,r.marker,r.marker || E'\n    ' || r.guard);
  end loop;
end $migration$;
notify pgrst,'reload schema';
commit;
