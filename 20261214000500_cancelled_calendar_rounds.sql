begin;
create table public.calendar_cancelled_rounds (
  id uuid primary key references public.calendar_slots(id) on delete cascade,
  starts_at timestamptz not null, ends_at timestamptz not null, lesson_title text not null
);
create index calendar_cancelled_rounds_start on public.calendar_cancelled_rounds(starts_at);
alter table public.calendar_cancelled_rounds enable row level security;
revoke all on public.calendar_cancelled_rounds from public,anon,authenticated;
grant select on public.calendar_cancelled_rounds to authenticated;
create policy booking_students on public.calendar_cancelled_rounds for select to authenticated
using ((select student_care_private.has_student_access()) or (select student_care_private.is_admin()));

create function student_care_private.publish_cancelled_round() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.calendar_cancelled_rounds(id,starts_at,ends_at,lesson_title)
  values(new.id,new.starts_at,new.ends_at,new.lesson_title);
  return new;
end $$;
revoke all on function student_care_private.publish_cancelled_round() from public,anon,authenticated;
create trigger publish_cancelled_round after update of cancelled_at on public.calendar_slots
for each row when (old.cancelled_at is null and new.cancelled_at is not null)
execute function student_care_private.publish_cancelled_round();
insert into public.calendar_cancelled_rounds(id,starts_at,ends_at,lesson_title)
select id,starts_at,ends_at,lesson_title from public.calendar_slots where cancelled_at is not null;
alter publication supabase_realtime add table public.calendar_cancelled_rounds;
commit;
