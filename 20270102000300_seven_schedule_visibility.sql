-- Math Pro Max only. Admin bypass remains in public.seven_exam.
-- Keep ranking over the complete month before filtering for a student's history.
begin;
create or replace function student_care_private.seven_round_ids(rights jsonb)
returns uuid[] language sql stable set search_path='' as $round$
  with calendar as (
    select date_trunc('month',now() at time zone 'Asia/Bangkok') as first_day
  )
  select array(
    select p.exam_id from (
      select s.exam_id, s.opens_at, row_number() over (
        partition by date_trunc('month',s.opens_at at time zone 'Asia/Bangkok')
        order by s.opens_at,s.exam_id
      ) as position
      from student_care_private.seven_tests s
      join student_care_private.exam_sets e on e.id=s.exam_id
      join student_care_private.exam_sets f on f.id=s.second_id
      cross join calendar c
      where rights->>'seven_days'='true'
        and e.archived_at is null and f.archived_at is null
        and s.opens_at < ((c.first_day+interval '3 months') at time zone 'Asia/Bangkok')
    ) p cross join calendar c
    where p.position<=7 and (
      p.opens_at >= (c.first_day at time zone 'Asia/Bangkok')
      or exists (
        select 1 from student_care_private.seven_attempts a
        where a.exam_id=p.exam_id and a.student_id=(select auth.uid())
          and (a.submitted_at is not null or a.second_at is not null)
      )
    )
    order by p.opens_at,p.exam_id
  )
$round$;
revoke all on function student_care_private.seven_round_ids(jsonb) from public,anon,authenticated;
commit;
