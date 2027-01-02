begin;
-- Access still comes from checkpoint_permissions(). The sale sets an expiry,
-- not a cohort. Keep the same scope for list, attempts, reports and images.
create or replace function student_care_private.seven_round_ids(rights jsonb)
returns uuid[] language sql stable set search_path='' as $round$
  select array(
    select exam_id from (
      select s.exam_id, s.opens_at, row_number() over (
        partition by date_trunc('month',s.opens_at at time zone 'Asia/Bangkok')
        order by s.opens_at,s.exam_id
      ) as position
      from student_care_private.seven_tests s
      join student_care_private.exam_sets e on e.id=s.exam_id
      join student_care_private.exam_sets f on f.id=s.second_id
      where rights->>'seven_days'='true'
        and e.archived_at is null and f.archived_at is null
    ) published
    where position<=7 order by opens_at,exam_id
  )
$round$;
revoke all on function student_care_private.seven_round_ids(jsonb) from public,anon,authenticated;
commit;
