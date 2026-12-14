begin;
create table if not exists student_care_private.privacy_acknowledgements (
  user_id uuid not null references auth.users(id) on delete cascade,
  notice_version text not null,
  language text not null check (language in ('th','en')),
  source text not null check (source in ('signup','login')),
  acknowledged_at timestamptz not null default now(),
  primary key (user_id, notice_version)
);
alter table student_care_private.privacy_acknowledgements enable row level security;
revoke all on student_care_private.privacy_acknowledgements from public, anon, authenticated;

-- Capture only at creation, even if email confirmation delays the first session.
create or replace function student_care_private.record_signup_notice()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data->>'notice_ack' = '2026-12-14.1'
     and new.raw_user_meta_data->>'notice_lang' in ('th','en') then
    insert into student_care_private.privacy_acknowledgements(user_id,notice_version,language,source)
    values(new.id,'2026-12-14.1',new.raw_user_meta_data->>'notice_lang','signup');
  end if;
  return new;
end $$;
revoke all on function student_care_private.record_signup_notice() from public, anon, authenticated;
create or replace trigger checkpoint_signup_notice after insert on auth.users
for each row execute function student_care_private.record_signup_notice();

-- Null language checks status without writing. Never accept another account's response.
create or replace function public.checkpoint_notice(p_user uuid, p_version text, p_ack_language text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_user is distinct from auth.uid()
     or p_version is distinct from '2026-12-14.1' then
    raise exception 'Invalid account or notice version';
  end if;
  if p_ack_language is not null then
    insert into student_care_private.privacy_acknowledgements(user_id,notice_version,language,source)
    values(auth.uid(),p_version,p_ack_language,'login') on conflict do nothing;
  end if;
  return exists(select from student_care_private.privacy_acknowledgements
    where user_id=auth.uid() and notice_version=p_version);
end $$;
revoke all on function public.checkpoint_notice(uuid,text,text) from public, anon;
grant execute on function public.checkpoint_notice(uuid,text,text) to authenticated;
commit;
