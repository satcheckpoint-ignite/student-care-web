begin;
alter table student_care_private.student_access add column if not exists seven_days boolean not null default false;
create or replace function public.sync_checkpoint_access(p_rows jsonb, p_links jsonb)
returns integer language plpgsql security definer set search_path = ''
as $$
declare imported integer;
begin
  perform pg_advisory_xact_lock(7308214);
  delete from student_care_private.student_access where student_code is not null;
  insert into student_care_private.student_access (student_code,email,display_name,expires_on,booking_expires_on,course_names,seven_days)
  select student_code, lower(trim(email)), left(display_name,100), greatest(booking_end,paper_end), booking_end, course_names, coalesce(seven_days,false)
  from jsonb_to_recordset(p_rows)
    as x(student_code text,email text,display_name text,booking_end date,paper_end date,course_names text[],seven_days boolean);
  get diagnostics imported = row_count;
  delete from student_care_private.past_paper_links where position is not null;
  insert into student_care_private.past_paper_links
  select ord::integer, x->>'heading', x->>'title', x->>'url', x->>'note'
  from jsonb_array_elements(p_links) with ordinality as e(x,ord);
  insert into student_care_private.sheet_sync (singleton,synced_at) values (true,clock_timestamp())
  on conflict (singleton) do update set synced_at=excluded.synced_at;
  return imported;
end;
$$;
revoke all on function public.sync_checkpoint_access(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.sync_checkpoint_access(jsonb,jsonb) to service_role;



create or replace function public.checkpoint_permissions()
returns jsonb language sql stable security definer set search_path='' as $$
  with access as (
    select max(booking_end) as booking_end, max(paper_end) as paper_end,
      (now() at time zone 'Asia/Bangkok')::date as today
    from student_care_private.student_access_dates()
  )
  select jsonb_build_object(
    'booking', coalesce(booking_end >= today, false),
    'papers', coalesce(paper_end >= today, false),
    'booking_end', booking_end,
    'website_end', paper_end,
    'seven_days', coalesce(paper_end >= today, false) and exists (
      select 1 from student_care_private.student_access a
      join public.profiles p on p.student_code=a.student_code
      join auth.users u on u.id=p.id and a.email=lower(trim(u.email))
      where p.id=(select auth.uid()) and p.role='student' and a.seven_days
    ),
    'course_names', case when paper_end >= today then (
      select a.course_names from student_care_private.student_access a
      join public.profiles p on p.student_code=a.student_code
      join auth.users u on u.id=p.id and a.email=lower(trim(u.email))
      where p.id=(select auth.uid()) and p.role='student'
    ) end,
    'pending_practice', case when booking_end >= today and paper_end >= today then (
      select count(*) from student_care_private.exam_practice_assignments
      where student_id = (select auth.uid()) and submitted_at is null
    ) else 0 end
  ) from access;
$$;

commit;
