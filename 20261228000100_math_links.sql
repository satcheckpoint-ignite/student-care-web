begin;
-- Both the exam chooser and the results endpoint must enforce the same rule.
create or replace function student_care_private.gate_math_links(p_slot_id uuid, payload jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare required_count integer; submitted_count integer;
begin
 if payload#>>'{resources,mode}' is distinct from 'online' then return payload; end if;
 select count(*), count(t.submitted_at) into required_count,submitted_count
 from student_care_private.exam_seats b
 join student_care_private.round_exam_units u on u.parent_id=b.parent_id
 join student_care_private.slot_exams x on x.slot_id=u.id
 left join student_care_private.exam_submissions t
   on t.slot_id=u.id and t.student_id=b.student_id
 where b.slot_id=p_slot_id and b.student_id=auth.uid() and b.attendance_mode='online';
 if required_count>0 and submitted_count=required_count then
   return jsonb_set(payload,'{resources,unlocked}','true'::jsonb);
 end if;
 return jsonb_set(payload,'{resources}',jsonb_build_object(
   'mode','online','unlocked',false,'required',required_count,'submitted',submitted_count));
end $$;
revoke all on function student_care_private.gate_math_links(uuid,jsonb) from public,anon,authenticated;

create or replace function public.slot_exam(p_slot_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare data jsonb:=student_care_private.slot_exam(p_slot_id); second_id uuid;
begin
 if data->>'status'='denied' then return data; end if;
 data:=student_care_private.gate_math_links(p_slot_id,data);
 select id into second_id from student_care_private.round_exam_units where parent_id=p_slot_id and ordinal=2;
 if second_id is null then return data; end if;
 return data || jsonb_build_object('second_slot_id',second_id);
end $$;


create or replace function public.math_checkpoint_results(p_slot_id uuid) returns jsonb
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
 return student_care_private.gate_math_links(p_slot_id,base || coalesce(extra,'{}'::jsonb));
end $$;
commit;
