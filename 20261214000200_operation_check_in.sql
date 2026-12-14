begin;
alter table student_care_private.seat_bookings add column if not exists checked_in boolean not null default false;

create or replace function public.admin_set_check_in(p_slot uuid, p_student uuid, p_present boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not student_care_private.is_admin() or p_present is null then return false; end if;
  update student_care_private.seat_bookings set checked_in = p_present
  where slot_id = p_slot and student_id = p_student
    and booking_day = (now() at time zone 'Asia/Bangkok')::date;
  return found;
end;
$$;
revoke all on function public.admin_set_check_in(uuid,uuid,boolean) from public, anon;
grant execute on function public.admin_set_check_in(uuid,uuid,boolean) to authenticated;

create or replace function public.admin_operations_today()
returns jsonb language sql stable security definer set search_path = '' as $$
  with today as (select (now() at time zone 'Asia/Bangkok')::date as day)
  select jsonb_build_object('day', d.day, 'rounds', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'title', s.lesson_title, 'starts_at', s.starts_at, 'ends_at', s.ends_at,
      'owners', coalesce(to_jsonb(o.names), '[]'::jsonb), 'exam_title', e.title,
      'questions', coalesce(jsonb_array_length(e.questions),0),
      'practice_title', practice.title,
      'students', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.display_name, 'mode', b.attendance_mode, 'checked_in', b.checked_in,
          'submitted_at', sub.submitted_at, 'acknowledged_at', a.acknowledged_at,
          'practice_numbers', pa.source_numbers, 'practice_submitted_at', pa.submitted_at,
          'before_cutoff', sub.submitted_at < ((d.day + time '16:30') at time zone 'Asia/Bangkok'),
          'correct', case when sub.submitted_at is not null then (
            select jsonb_agg(coalesce(student_care_private.exam_answer_correct(q.question,sub.answers->(q.ord::int-1)),false) order by q.ord)
            from jsonb_array_elements(e.questions) with ordinality q(question,ord)
          ) end
        ) order by p.display_name, p.id)
        from student_care_private.seat_bookings b join public.profiles p on p.id = b.student_id
        left join student_care_private.exam_submissions sub on sub.slot_id = b.slot_id and sub.student_id = b.student_id
        left join student_care_private.exam_acknowledgments a on a.slot_id = b.slot_id and a.student_id = b.student_id
        left join student_care_private.exam_practice_assignments pa on pa.slot_id=b.slot_id and pa.student_id=b.student_id
        where b.slot_id = s.id
      ), '[]'::jsonb)
    ) order by s.starts_at)
    from public.calendar_slots s
    left join student_care_private.slot_owners o on o.slot_id = s.id
    left join student_care_private.slot_exams x on x.slot_id = s.id
    left join student_care_private.exam_sets e on e.id = x.exam_id
    left join student_care_private.exam_practice_links link on link.source_id=e.id
    left join student_care_private.exam_sets practice on practice.id=link.practice_id and practice.archived_at is null
    where s.starts_at >= (d.day::timestamp at time zone 'Asia/Bangkok')
      and s.starts_at < ((d.day+1)::timestamp at time zone 'Asia/Bangkok')
  ), '[]'::jsonb))
  from today d where student_care_private.is_admin();
$$;
commit;
