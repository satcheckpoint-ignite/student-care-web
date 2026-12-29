begin;
set local lock_timeout='5s';

-- Independent of raw submissions so the score can outlive the question data.
create table student_care_private.math_totals (
 slot_id uuid not null references student_care_private.round_exam_units(id) on delete cascade,
 student_id uuid not null references public.profiles(id) on delete cascade,
 score integer not null, total integer not null,
 practice_score integer, practice_total integer,
 detail_until date not null, course_end date not null,
 primary key (slot_id,student_id)
);
alter table student_care_private.math_totals enable row level security;
revoke all on student_care_private.math_totals from public,anon,authenticated;
create index math_totals_student on student_care_private.math_totals(student_id,course_end);
create index math_totals_cleanup on student_care_private.math_totals(detail_until);

-- Snapshot the entitlement at submission. A later purchase must not revive old results.
create function student_care_private.capture_math_score(unit_id uuid, learner uuid)
returns void language sql security definer set search_path='' as $$
 insert into student_care_private.math_totals(slot_id,student_id,score,total,detail_until,course_end)
 select t.slot_id,t.student_id,
 (select count(*)::int from jsonb_array_elements(e.questions) with ordinality q(item,i)
  where student_care_private.exam_answer_correct(item,t.answers->(i::int-1))),
 jsonb_array_length(e.questions),least(d.last_day,access_end.expires),coalesce(access_end.expires,d.last_day)
 from student_care_private.exam_submissions t
 join student_care_private.exam_rounds r on r.id=t.slot_id
 join student_care_private.slot_exams x on x.slot_id=t.slot_id
 join student_care_private.exam_sets e on e.id=x.exam_id
 cross join lateral (select (r.starts_at at time zone 'Asia/Bangkok')::date+30 last_day) d
 cross join lateral (
   select max(coalesce(a.course_info#>>'{flags,math_checkpoint}',a.booking_expires_on::text)::date) expires
   from public.profiles p join auth.users u on u.id=p.id
   join student_care_private.student_access a on a.student_code=p.student_code and a.email=lower(trim(u.email))
   where p.id=t.student_id
 ) access_end
 where t.slot_id=unit_id and t.student_id=learner
 on conflict (slot_id,student_id) do nothing
$$;
create function student_care_private.on_math_submission()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform student_care_private.capture_math_score(new.slot_id,new.student_id);
 return new;
end $$;
create trigger store_math_total after insert on student_care_private.exam_submissions
 for each row execute function student_care_private.on_math_submission();

do $$
begin
 perform student_care_private.capture_math_score(t.slot_id,t.student_id)
 from student_care_private.exam_submissions t;
 if exists(select from student_care_private.exam_submissions t
   left join student_care_private.math_totals m using(slot_id,student_id) where m.slot_id is null)
 then raise exception 'Incomplete Math score backfill'; end if;
end $$;

-- Cascades remove the corresponding practice copy, answers and acknowledgment.
-- Keep only the two scores, never the student's list of missed question numbers.
create function student_care_private.expire_math_reports()
returns void language plpgsql security definer set search_path='' as $$
declare today date := (statement_timestamp() at time zone 'Asia/Bangkok')::date;
begin
 update student_care_private.math_totals m
 set practice_score=a.score,practice_total=cardinality(a.source_numbers)
 from student_care_private.exam_practice_assignments a
 where a.slot_id=m.slot_id and a.student_id=m.student_id and a.submitted_at is not null
 and m.detail_until<today and m.course_end>=today;
 delete from student_care_private.exam_attempt_windows w
 using student_care_private.math_totals m
 where w.slot_id=m.slot_id and w.student_id=m.student_id and m.detail_until<today;
 delete from student_care_private.exam_submissions t
 using student_care_private.math_totals m
 where t.slot_id=m.slot_id and t.student_id=m.student_id and m.detail_until<today;
 delete from student_care_private.math_totals where course_end<today;
end $$;
revoke all on function student_care_private.expire_math_reports(),
 student_care_private.capture_math_score(uuid,uuid),student_care_private.on_math_submission()
 from public,anon,authenticated;

-- Without a round id return only dashboard metadata. Recheck on every open/download.
create function public.my_math_reports(p_round uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare learner uuid := auth.uid();
 today date := (statement_timestamp() at time zone 'Asia/Bangkok')::date;
begin
 if learner is null or (public.checkpoint_permissions()->>'booking') is distinct from 'true'
 then return '[]'::jsonb; end if;
 return coalesce((
 select jsonb_agg(jsonb_build_object(
   'parent_id',r.parent_id,'slot_id',m.slot_id,'ordinal',r.ordinal,
   'title',r.lesson_title,'day',(r.starts_at at time zone 'Asia/Bangkok')::date,
   'mode',b.attendance_mode,'score',m.score,'total',m.total,
   'practice_score',m.practice_score,'practice_total',m.practice_total,
   'detail_until',m.detail_until,'course_end',m.course_end,
   'available',status.ok,
   'remaining_ms',floor(extract(epoch from (((m.detail_until+1)::timestamp at time zone 'Asia/Bangkok')-statement_timestamp()))*1000)
 ) || case when p_round is not null and status.ok then jsonb_build_object(
   'name',p.display_name,'duration',e.duration_minutes,'other',t.other_ms,
   'questions',(select jsonb_agg(jsonb_build_object(
     'kind',item->>'kind','answer',t.answers->(i::int-1),'key',item->'correct',
     'correct',coalesce(student_care_private.exam_answer_correct(item,t.answers->(i::int-1)),false),
     'solve',t.elapsed_ms->(i::int-1),'review',t.review_ms->(i::int-1)
   ) order by i) from jsonb_array_elements(e.questions) with ordinality q(item,i))
 ) else '{}'::jsonb end order by r.starts_at desc,r.parent_id,r.ordinal)
 from student_care_private.math_totals m
 join student_care_private.exam_rounds r on r.id=m.slot_id
 join student_care_private.exam_seats b on b.slot_id=m.slot_id and b.student_id=m.student_id
 join public.profiles p on p.id=m.student_id
 left join student_care_private.slot_exams x on x.slot_id=m.slot_id
 left join student_care_private.exam_sets e on e.id=x.exam_id
 left join student_care_private.exam_submissions t on t.slot_id=m.slot_id and t.student_id=m.student_id
 cross join lateral (select m.detail_until>=today and t.slot_id is not null
   and e.id is not null and e.archived_at is null as ok) status
 where m.student_id=learner and m.course_end>=today and r.cancelled_at is null
   and (p_round is null or r.parent_id=p_round)
   and (r.ends_at<=statement_timestamp() or exists (
     select from student_care_private.exam_acknowledgments a where a.slot_id=m.slot_id and a.student_id=learner))
 ),'[]'::jsonb);
end $$;
revoke all on function public.my_math_reports(uuid) from public,anon;
grant execute on function public.my_math_reports(uuid) to authenticated;
select cron.schedule('math-report-expiry','0 * * * *','select student_care_private.expire_math_reports()');
notify pgrst,'reload schema';
commit;
