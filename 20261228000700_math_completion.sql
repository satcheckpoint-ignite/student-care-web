begin;
set local lock_timeout='5s';
-- Counts reflect the assigned exams, independently of how many documents were posted.
create or replace function student_care_private.math_submission_gate(p_slot_id uuid, payload jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare required_count integer; submitted_count integer;
begin
 if payload#>>'{resources,mode}' is distinct from 'online' then return payload; end if;
 select count(*), count(t.submitted_at) filter(where t.submitted_at < ((b.booking_day+time '16:00') at time zone 'Asia/Bangkok')) into required_count,submitted_count
 from student_care_private.exam_seats b
 join student_care_private.round_exam_units u on u.parent_id=b.parent_id
 join student_care_private.slot_exams x on x.slot_id=u.id
 left join student_care_private.exam_submissions t
   on t.slot_id=u.id and t.student_id=b.student_id
 where b.slot_id=p_slot_id and b.student_id=auth.uid() and b.attendance_mode='online';
 if required_count>0 and submitted_count=required_count then
   return jsonb_set(payload,'{resources}',(payload->'resources')||jsonb_build_object(
     'unlocked',true,'required',required_count,'submitted',submitted_count));
 end if;
 return jsonb_set(payload,'{resources}',jsonb_build_object(
   'mode','online','unlocked',false,'required',required_count,'submitted',submitted_count));
end $$;
commit;
