begin;
create temp table calendar_slots(id uuid, is_open boolean, cancelled_at timestamptz) on commit drop;
create temp table round_exam_units(id uuid,parent_id uuid,ordinal int) on commit drop;
create temp table slot_exams(slot_id uuid,exam_id uuid) on commit drop;
create temp table exam_sets(id uuid,math_handout text,practice_only boolean default false, archived_at timestamptz) on commit drop;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); src text;
begin
 execute replace(pg_get_functiondef('student_care_private.math_round_ready(uuid)'::regprocedure),'student_care_private.','pg_temp.');
 src:=pg_get_functiondef('student_care_private.require_math_handout()'::regprocedure);
 execute replace(replace(src,'student_care_private.','pg_temp.'),'public.calendar_slots','pg_temp.calendar_slots');
 create constraint trigger verify_docs after insert or update of is_open on pg_temp.calendar_slots
 deferrable initially deferred for each row execute function pg_temp.require_math_handout();
 insert into pg_temp.round_exam_units values(a,a,1);
 insert into pg_temp.slot_exams values(a,a);
 insert into pg_temp.exam_sets values(a,''),(b,'');
 begin
   insert into pg_temp.calendar_slots values(a,true,null);
   set constraints all immediate;
   raise exception 'open without document';
 exception when raise_exception then if sqlerrm<>'handout_required' then raise; end if; end;
 insert into pg_temp.calendar_slots values(a,false,null);
 set constraints all immediate;
 update pg_temp.exam_sets set math_handout='https://example.org/a' where id=a;
 update pg_temp.calendar_slots set is_open=true where id=a;
 insert into pg_temp.round_exam_units values(b,a,2);
 insert into pg_temp.slot_exams values(b,b);
 if pg_temp.math_round_ready(a) then raise exception 'partial'; end if;
 update pg_temp.calendar_slots set is_open=false where id=a;
 begin
   update pg_temp.calendar_slots set is_open=true where id=a;
   raise exception 'reopened without both';
 exception when raise_exception then if sqlerrm<>'handout_required' then raise; end if; end;
 update pg_temp.exam_sets set math_handout='https://example.org/a' where id=b;
 update pg_temp.calendar_slots set is_open=true where id=a;
 if not pg_temp.math_round_ready(a) then raise exception 'both'; end if;
 if strpos(pg_get_functiondef('student_care_private.book_calendar_slot(uuid)'::regprocedure),'math_round_ready')=0
 or strpos(pg_get_functiondef('public.admin_save_round_exams(uuid,jsonb,uuid,uuid)'::regprocedure),'save_as_draft')=0
 then raise exception 'guards'; end if;
end $test$;
rollback;
