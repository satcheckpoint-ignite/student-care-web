begin;
create view student_care_private.my_online_submissions as
select b.slot_id,b.parent_id,e.questions
from student_care_private.exam_seats b
join student_care_private.exam_rounds s on s.id=b.slot_id
join student_care_private.exam_submissions t on t.slot_id=b.slot_id and t.student_id=b.student_id
join student_care_private.slot_exams x on x.slot_id=b.slot_id
join student_care_private.exam_sets e on e.id=x.exam_id
where b.student_id=auth.uid() and b.attendance_mode='online' and s.cancelled_at is null
and e.archived_at is null and student_care_private.has_student_access();
revoke all on student_care_private.my_online_submissions from public,anon,authenticated;

create function public.math_checkpoint_results(p_slot_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare base jsonb:=public.slot_exam_timing(p_slot_id); extra jsonb;
begin
 if jsonb_typeof(base->'review') is distinct from 'array' then return base; end if;
 select jsonb_build_object('resources',jsonb_build_object('mode','online',
 'online_url',o.online_url,'handout_url',o.handout_url),'review',(
 select jsonb_agg((base->'review'->(i::int-1)) || jsonb_build_object(
 'prompt',q->>'prompt','choices',q->'choices','solution',q->>'solution') order by i)
 from jsonb_array_elements(m.questions) with ordinality as a(q,i))) into extra
 from student_care_private.my_online_submissions m
 left join student_care_private.slot_owners o on o.slot_id=m.parent_id where m.slot_id=p_slot_id;
 return base || coalesce(extra,'{}'::jsonb);
end $$;
revoke all on function public.math_checkpoint_results(uuid) from public,anon;
grant execute on function public.math_checkpoint_results(uuid) to authenticated;

create function student_care_private.math_review_image(path text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from student_care_private.my_online_submissions m,
 lateral jsonb_array_elements(m.questions) q
 where strpos(q->>'prompt','[[image:'||path||'|')>0 or strpos(q->>'solution','[[image:'||path||'|')>0
 or exists(select from jsonb_array_elements_text(case when jsonb_typeof(q->'choices')='array'
 then q->'choices' else '[]'::jsonb end) c where strpos(c,'[[image:'||path||'|')>0));
$$;
revoke all on function student_care_private.math_review_image(text) from public,anon;
grant execute on function student_care_private.math_review_image(text) to authenticated;
create policy math_submitted_images on storage.objects for select to authenticated using (
 bucket_id='exam-images' and storage.allow_any_operation(array['storage.object.get_authenticated','storage.object.get_authenticated_info'])
 and student_care_private.math_review_image(name));
commit;
