create or replace function student_care_private.seven_close_at(opening timestamptz)
returns timestamptz language sql immutable strict set search_path = '' as $$
  select (d + case when d < date '2026-12-28' then time '22:00' else time '20:00' end)
    at time zone 'Asia/Bangkok'
  from (select (opening at time zone 'Asia/Bangkok')::date as d) x
$$;
