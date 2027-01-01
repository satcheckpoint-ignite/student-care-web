-- The live roster is a short lease per browser tab, never an attendance record.
begin;
set local lock_timeout = '5s';

create unlogged table student_care_private.math_room_tabs (
  slot_id uuid not null references public.calendar_slots(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  tab_id uuid not null,
  seen_at timestamptz not null,
  primary key(slot_id,student_id,tab_id)
);
alter table student_care_private.math_room_tabs enable row level security;
revoke all on student_care_private.math_room_tabs from public,anon,authenticated;

-- Realtime carries a change signal only. Names and portraits are read through the RPC.
create table public.math_room_signals (
  slot_id uuid primary key references public.calendar_slots(id) on delete cascade,
  changed_at timestamptz not null
);
alter table public.math_room_signals enable row level security;
revoke all on public.math_room_signals from public,anon,authenticated;
grant select on public.math_room_signals to authenticated;

create function student_care_private.math_room_staff(p_slot uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(student_care_private.is_admin()
    and public.cp_my_subjects()->>'math'='true' and exists (
      select from public.calendar_slots s where s.id=p_slot and s.cancelled_at is null
      and (s.starts_at at time zone 'Asia/Bangkok')::date=(now() at time zone 'Asia/Bangkok')::date
    ),false)
$$;
revoke all on function student_care_private.math_room_staff(uuid) from public,anon;
grant execute on function student_care_private.math_room_staff(uuid) to authenticated;
create policy room_signal_read on public.math_room_signals for select to authenticated
 using (student_care_private.classroom_access(slot_id) or student_care_private.math_room_staff(slot_id));
alter publication supabase_realtime add table public.math_room_signals;

create function public.live_math_people(p_slot uuid,p_tab uuid,p_leave boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid();
  staff boolean := p_tab is null;
  active boolean;
  changed boolean := false;
  cutoff timestamptz := now()-interval '75 seconds';
  people jsonb;
begin
  if me is null or p_slot is null or p_leave is null then return null; end if;
  if staff then
    if p_leave or not student_care_private.math_room_staff(p_slot) then return null; end if;
  else
    if not p_leave and student_care_private.classroom_access(p_slot) is not true then return null; end if;
    -- Serialize a refresh/leave across tabs for this student only.
    perform pg_advisory_xact_lock(hashtextextended(p_slot::text||me::text,0));
    if p_leave then
      delete from student_care_private.math_room_tabs
      where slot_id=p_slot and student_id=me and tab_id=p_tab;
      changed := found and not exists (select from student_care_private.math_room_tabs
        where slot_id=p_slot and student_id=me and seen_at>cutoff);
    else
      changed := not exists (select from student_care_private.math_room_tabs
        where slot_id=p_slot and student_id=me and seen_at>cutoff);
      insert into student_care_private.math_room_tabs values(p_slot,me,p_tab,now())
        on conflict(slot_id,student_id,tab_id) do update set seen_at=excluded.seen_at;
      delete from student_care_private.math_room_tabs t where t.slot_id=p_slot and t.student_id=me
        and t.tab_id in (select tab_id from student_care_private.math_room_tabs
          where slot_id=p_slot and student_id=me order by seen_at desc offset 8);
    end if;
    if changed then
      insert into public.math_room_signals values(p_slot,clock_timestamp())
        on conflict(slot_id) do update set changed_at=excluded.changed_at;
    end if;
    if p_leave then return null; end if;
  end if;
  select s.cancelled_at is null and now()>=s.starts_at-interval '5 minutes' and now()<s.ends_at
    into active from public.calendar_slots s where s.id=p_slot;
  with roster as (
    select b.student_id as id,
      coalesce(nullif(btrim(u.raw_user_meta_data->>'display_name'),''),nullif(btrim(p.display_name),'')) as nickname,
      u.raw_user_meta_data->>'checkpoint_avatar' as pet,
      active and b.attendance_mode='online' and exists(
        select from student_care_private.math_room_tabs t where t.slot_id=p_slot
          and t.student_id=b.student_id and t.seen_at>cutoff
      ) as inside
    from student_care_private.seat_bookings b join public.profiles p on p.id=b.student_id
    join auth.users u on u.id=b.student_id
    where b.slot_id=p_slot and p.role='student'
  ), safe as (
    select id,inside,
      case when nickname is null or nickname ~ '[@＠﹫]' or nickname ~ '^[[:digit:]]{8,}$'
           then 'Student' else left(regexp_replace(nickname,'[[:cntrl:]]',' ','g'),100) end as label,
      case when pet ~ '^(pet-[a-z-]{1,32}|cat|tux|dog|husky|puppy|tiger)$' then pet end as avatar,
      (('x'||right(id::text,8))::bit(32)::bigint % 6)::int as fallback
    from roster where staff or inside
  )
  select coalesce(jsonb_agg(jsonb_build_object('name',label,'avatar',avatar,'fallback',fallback)
    || case when staff then jsonb_build_object('id',id,'inside',inside)
            else jsonb_build_object('self',id=me) end
    order by (id=me) desc,label,id),'[]'::jsonb) into people from safe;
  return people;
end $$;
revoke all on function public.live_math_people(uuid,uuid,boolean) from public, anon;
grant execute on function public.live_math_people(uuid,uuid,boolean) to authenticated;

-- Expired leases are excluded immediately, even between cleanup runs.
select cron.schedule('math-room-lease-expiry','* * * * *',$job$
 delete from student_care_private.math_room_tabs t where seen_at<=now()-interval '75 seconds'
   or exists(select from public.calendar_slots s where s.id=t.slot_id and (s.ends_at<=now() or s.cancelled_at is not null));
 delete from public.math_room_signals where changed_at<now()-interval '1 day';
$job$);
notify pgrst,'reload schema';
commit;
select 'math-room-people-v1' as deployed, active from cron.job where jobname='math-room-lease-expiry';
