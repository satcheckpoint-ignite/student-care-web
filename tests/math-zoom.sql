begin;
create temp table calendar_slots(id uuid,starts_at timestamptz,ends_at timestamptz,cancelled_at timestamptz,lesson_title text) on commit drop;
create temp table slot_owners(slot_id uuid,online_url text,handout_url text,zoom_batch int) on commit drop;
create temp table seat_bookings(slot_id uuid,student_id uuid,booked_at timestamptz,attendance_mode text) on commit drop;
create temp table users(id uuid,email text,email_confirmed_at timestamptz) on commit drop;
create temp table math_notice_log(id uuid default gen_random_uuid(),student_id uuid,slot_id uuid,booked_at timestamptz,kind text, unique(student_id,slot_id,booked_at,kind)) on commit drop;
-- Exercise the installed gate against temporary data without modifying bookings.
create temp table exam_seats(slot_id uuid,parent_id uuid,student_id uuid,attendance_mode text, booking_day date default current_date+1) on commit drop;
create temp table round_exam_units(id uuid,parent_id uuid,ordinal int) on commit drop;
create temp table slot_exams(slot_id uuid,exam_id uuid) on commit drop;
create temp table exam_submissions(slot_id uuid,student_id uuid,submitted_at timestamptz) on commit drop;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); learner uuid:=gen_random_uuid();
 src text:=pg_get_functiondef('student_care_private.math_submission_gate(uuid,jsonb)'::regprocedure);
 online jsonb:='{"resources":{"mode":"online","online_url":"demo","handout_url":"doc"},"review":[1]}';
 onsite jsonb:='{"resources":{"mode":"onsite","handout_url":"doc"}}';
 result jsonb; unit_id uuid;
begin
 execute replace(replace(src,'student_care_private.','pg_temp.'),'auth.uid()',quote_literal(learner)||'::uuid');
 insert into pg_temp.exam_seats(slot_id,parent_id,student_id,attendance_mode) values(a,a,learner,'online'),(b,a,learner,'online');
 insert into pg_temp.round_exam_units values(a,a),(b,a);
 if pg_temp.math_submission_gate(a,onsite) is distinct from onsite then raise exception 'onsite'; end if;
 if pg_temp.math_submission_gate(a,online)#>>'{resources,unlocked}' is distinct from 'false' then raise exception 'no exam'; end if;
 insert into pg_temp.slot_exams values(a);
 insert into pg_temp.exam_submissions values(a,gen_random_uuid(),now());
 result:=pg_temp.math_submission_gate(a,online);
 if result->'resources' ?| array['online_url','handout_url'] or result#>>'{resources,submitted}' is distinct from '0' then raise exception 'unsubmitted'; end if;
 insert into pg_temp.exam_submissions values(a,learner,now());
 if pg_temp.math_submission_gate(a,online)->'resources' is distinct from (online->'resources'||'{"unlocked":true,"submitted":1,"required":1}'::jsonb) then raise exception 'single'; end if;
 insert into pg_temp.slot_exams values(b);
 foreach unit_id in array array[a,b] loop
   result:=pg_temp.math_submission_gate(unit_id,online);
   if result->'resources' is distinct from '{"mode":"online","unlocked":false,"required":2,"submitted":1}'::jsonb
      or result->'review' is distinct from online->'review' then raise exception 'partial'; end if;
 end loop;
 insert into pg_temp.exam_submissions select b,student_id,now() from pg_temp.exam_seats where slot_id=a;
 if pg_temp.math_submission_gate(b,online)->'resources' is distinct from (online->'resources'||'{"unlocked":true,"submitted":2,"required":2}'::jsonb)
 or pg_temp.math_submission_gate(a,online)#>>'{resources,unlocked}' is distinct from 'true' then raise exception 'both'; end if;
 update pg_temp.exam_submissions set submitted_at=((current_date+1+time '16:00') at time zone 'Asia/Bangkok') where slot_id=b;
 if pg_temp.math_submission_gate(a,online)#>>'{resources,unlocked}' is distinct from 'false' then raise exception 'deadline'; end if;
end $test$;

create temp table exam_sets(id uuid,title text,math_handout text) on commit drop;
do $verify$
declare src text:=pg_get_functiondef('public.claim_math_zoom()'::regprocedure);
 d timestamptz:='2026-12-29 16:30+07'; a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 learner uuid:=gen_random_uuid(); msg jsonb;
begin
 src:=replace(replace(replace(src,'public.','pg_temp.'),'student_care_private.','pg_temp.'),'auth.users','pg_temp.users');
 src:=replace(src,'pg_temp.preclass_window','student_care_private.preclass_window');
 src:=replace(replace(src,'pg_temp.classroom_provider','student_care_private.classroom_provider'),'pg_temp.classroom_url','student_care_private.classroom_url');
 execute replace(pg_get_functiondef('student_care_private.math_documents(uuid)'::regprocedure),'student_care_private.','pg_temp.');
 execute replace(src,'now()',quote_literal(d-interval '5 minutes')||'::timestamptz');
 insert into pg_temp.calendar_slots values(a,d+interval '1 minute',d+interval '2 hours',null,'Sample');
 insert into pg_temp.slot_owners values(a,'https://us02web.zoom.us/j/12345678901?pwd=demo','https://example.org/doc',1);
 insert into pg_temp.seat_bookings values(a,learner,d-interval '1 hour','online');
 insert into pg_temp.users values(learner,'test@example.invalid',d);
 insert into pg_temp.round_exam_units values(a,a),(b,a);
 insert into pg_temp.slot_exams values(a,a),(b,b);
 update pg_temp.round_exam_units set ordinal=case when id=a then 1 else 2 end where parent_id=a;
 insert into pg_temp.exam_sets values(a,'A',''),(b,'B','');
 if pg_temp.math_documents(a)#>>'{0,url}' is distinct from 'https://example.org/doc' then raise exception 'legacy'; end if;
 update pg_temp.exam_sets set math_handout='https://example.org/a';
 if jsonb_array_length(pg_temp.math_documents(a))<>1 then raise exception 'duplicate docs'; end if;
 update pg_temp.exam_sets set math_handout='https://example.org/b' where id=b;
 insert into pg_temp.exam_submissions values(a,learner,d-interval '31 minutes'),(b,learner,d-interval '31 minutes');
 if pg_temp.claim_math_zoom() is not null then raise exception 'early'; end if;
 update pg_temp.calendar_slots set starts_at=d;
 update pg_temp.exam_submissions set submitted_at=d-interval '30 minutes' where slot_id=b;
 if pg_temp.claim_math_zoom() is not null then raise exception 'late'; end if;
 update pg_temp.exam_submissions set submitted_at=d-interval '31 minutes' where slot_id=b;
 update pg_temp.seat_bookings set attendance_mode='onsite';
 if pg_temp.claim_math_zoom() is not null then raise exception 'onsite'; end if;
 update pg_temp.seat_bookings set attendance_mode='online';
 update pg_temp.calendar_slots set cancelled_at=d;
 if pg_temp.claim_math_zoom() is not null then raise exception 'cancelled'; end if;
 update pg_temp.calendar_slots set cancelled_at=null;
 msg:=pg_temp.claim_math_zoom();
 if msg->>'online_url' is distinct from student_care_private.classroom_url(a) then raise exception 'wrong classroom'; end if;
 if msg#>>'{handouts,1,url}' is distinct from 'https://example.org/b' then raise exception 'two docs'; end if;
 if msg->>'kind' is distinct from 'zoom:1' or pg_temp.claim_math_zoom() is not null then raise exception 'initial or duplicate'; end if;
 update pg_temp.slot_owners set zoom_batch=2,online_url='https://meet.google.com/abc-defg-hij';
 if pg_temp.claim_math_zoom()->>'kind' is distinct from 'zoom:2' then raise exception 'resend'; end if;
end $verify$;
-- Use the installed functions with ephemeral tables and a fixed clock.
create temp table math_live_updates(id bigint,slot_id uuid,posted_at timestamptz,message text) on commit drop;
create temp view exam_rounds as select u.id,u.parent_id,s.starts_at,s.ends_at,s.cancelled_at from pg_temp.calendar_slots s join pg_temp.round_exam_units u on u.parent_id=s.id;
do $roomtest$
declare r regprocedure; src text; learner uuid; a uuid; b uuid; result jsonb; d timestamptz:='2026-12-29 16:30+07';
begin
 select student_id,slot_id into learner,a from pg_temp.seat_bookings;
 select id into b from pg_temp.round_exam_units where parent_id=a and ordinal=2;
 insert into pg_temp.exam_seats values(a,a,learner,'online','2026-12-29'),(b,a,learner,'online','2026-12-29');
 foreach r in array array['student_care_private.classroom_provider(text)'::regprocedure,
 'student_care_private.classroom_url(uuid)'::regprocedure,
 'student_care_private.classroom_posts(uuid)'::regprocedure,
 'student_care_private.math_submission_gate(uuid,jsonb)'::regprocedure,
 'student_care_private.math_release(jsonb,timestamptz,timestamptz,timestamptz)'::regprocedure,
 'student_care_private.math_zoom_gate(uuid,jsonb)'::regprocedure,
 'student_care_private.gate_math_links(uuid,jsonb)'::regprocedure,
 'student_care_private.classroom_access(uuid)'::regprocedure,
 'public.live_math_room(uuid)'::regprocedure] loop
  src:=replace(replace(pg_get_functiondef(r),'public.','pg_temp.'),'student_care_private.','pg_temp.');
  src:=replace(replace(src,'auth.uid()',quote_literal(learner)||'::uuid'),'pg_temp.checkpoint_permissions()','''{"booking":true}''::jsonb');
  execute replace(replace(src,'now()',quote_literal(d)||'::timestamptz'),'statement_timestamp()',quote_literal(d)||'::timestamptz');
 end loop;
 insert into pg_temp.math_live_updates values(1,a,d,'note'),(2,b,d,'other'),(3,a,d-interval '1 day','old');
 result:=pg_temp.live_math_room(a);
 if result->>'provider' is distinct from 'meet' or jsonb_array_length(result->'posts')<>1 or result#>>'{posts,0,message}' is distinct from 'note' then raise exception 'room / announcements %',result; end if;
 if pg_temp.live_math_room(b) is not null then raise exception 'second slot access'; end if;
 if pg_temp.gate_math_links(b,'{"resources":{"mode":"online","online_url":"old"}}')#>>'{resources,online_url}' is distinct from pg_temp.classroom_url(a) then raise exception 'wrong parent';end if;
 update pg_temp.calendar_slots set starts_at=d+interval '5 min';
 result:=pg_temp.live_math_room(a);
 if result->>'state' is distinct from 'waiting' or result->>'url' is not null then raise exception 'early release'; end if;
 update pg_temp.calendar_slots set starts_at=d;
 update pg_temp.slot_owners set online_url='';
 if pg_temp.live_math_room(a)->>'state' is distinct from 'offline' then raise exception 'offline';end if;
 update pg_temp.slot_owners set online_url='https://zoom.us/j/12345678901';
 if pg_temp.live_math_room(a)->>'provider' is distinct from 'zoom' then raise exception 'zoom'; end if;
 update pg_temp.exam_submissions set submitted_at=d-interval '30 min' where slot_id=b;
 if pg_temp.live_math_room(a) is not null then raise exception 'late access';end if;
 update pg_temp.exam_submissions set submitted_at=d-interval '31 min' where slot_id=b;
 update pg_temp.calendar_slots set ends_at=d;
 if pg_temp.live_math_room(a) is not null then raise exception 'expired access';end if;
end $roomtest$;
select 'PASS: live room, signals, deadline, onsite, cancellation, 16:25, duplicate, resend' as tests;
rollback;
