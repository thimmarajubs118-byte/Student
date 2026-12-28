\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-00000000000f','f@x','{"role":"faculty","name":"F"}'),
 ('00000000-0000-0000-0000-000000000005','s@x','{"role":"admin","name":"S"}');
do $$ begin assert (select role from profiles where email='s@x')='student', 'no self-made admin'; end $$;
update profiles set approved=true;
set role authenticated; set test.uid='00000000-0000-0000-0000-00000000000f';
insert into topics(owner,subject,module,name,subtopics) values (auth.uid(),'B','1','HDFS','x');
update topics set published=true; insert into questions(topic_id,text,answer,marks) values (1,'Q','secret',5);
set test.uid='00000000-0000-0000-0000-000000000005';
do $$ declare n int; begin
  assert (select count(*) from questions)=0, 'answers hidden';
  update topics set name='hack'; get diagnostics n = row_count; assert n=0, 'no student update';
  delete from topics; get diagnostics n = row_count; assert n=0, 'no student delete';
  begin insert into topics(owner,subject,module,name,subtopics) values (auth.uid(),'a','a','a','a');
    raise exception 'student inserted'; exception when insufficient_privilege then null; end;
  assert (select count(*) from test_questions(1))=1;
  perform submit_answer(1,'mine'); assert (select count(*) from test_questions(1))=0;
  assert (select count(*) from attempts)=0; end $$;
set test.uid='00000000-0000-0000-0000-00000000000f';
update attempts set score=4, feedback='ok';
do $$ begin begin update attempts set score=9; raise exception 'over max';
  exception when insufficient_privilege then null; end; end $$;
set test.uid='00000000-0000-0000-0000-000000000005';
do $$ begin assert (select score is null and answer is null from results()), 'unapproved hidden'; end $$;
set test.uid='00000000-0000-0000-0000-00000000000f'; update attempts set approved=true;
set test.uid='00000000-0000-0000-0000-000000000005';
do $$ begin assert (select score from results())=4; end $$;
set test.uid='00000000-0000-0000-0000-00000000000f'; delete from questions; delete from topics;
select 'RLS TESTS PASSED';
