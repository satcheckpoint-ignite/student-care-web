begin;

alter table student_care_private.slot_owners
  add column if not exists online_url text not null default '',
  add column if not exists onsite_location text not null default '';

create or replace function public.admin_slot_details(p_start timestamptz, p_end timestamptz)
returns table(slot_id uuid, names text[], online_url text, onsite_location text)
language sql stable security definer set search_path = '' as $$
  select o.slot_id, o.names, o.online_url, o.onsite_location
  from student_care_private.slot_owners o
  join public.calendar_slots s on s.id = o.slot_id
  where student_care_private.is_admin() and s.starts_at >= p_start and s.starts_at < p_end;
$$;

create or replace function public.admin_save_slot_details(
  p_slot uuid, p_names text, p_online_url text, p_onsite_location text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  link text := trim(coalesce(p_online_url,''));
  place text := trim(coalesce(p_onsite_location,''));
begin
  if not student_care_private.is_admin() or length(link) > 2048 or length(place) > 300
    or (link <> '' and link !~* '^https?://[^/[:space:]]+[^[:space:]]*$')
    then return false;
  end if;
  perform 1 from public.calendar_slots where id = p_slot and cancelled_at is null for share;
  if not found then return false; end if;
  if not public.admin_save_slot_owners(p_slot,p_names) then return false; end if;
  update student_care_private.slot_owners
  set online_url = link, onsite_location = place where slot_id = p_slot;
  return true;
end;
$$;
revoke all on function public.admin_slot_details(timestamptz,timestamptz),
  public.admin_save_slot_details(uuid,text,text,text) from public, anon;
grant execute on function public.admin_slot_details(timestamptz,timestamptz),
  public.admin_save_slot_details(uuid,text,text,text) to authenticated;

commit;
