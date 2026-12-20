-- Transaction-local fixtures, no real accounts or documents.
begin;
create temporary table profiles (like public.profiles including defaults including constraints) on commit drop;
create temporary table creator_reservations (like public.creator_reservations including defaults including constraints) on commit drop;
create temporary table kyc_submissions (like public.kyc_submissions including defaults including constraints) on commit drop;
do $test$
declare f text;
begin
  for f in select pg_get_functiondef(oid) from pg_proc where pronamespace='public'::regnamespace and proname in ('set_claimed_stage_name','sync_creator_review','protect_privileged_profile_columns')
  loop
    execute replace(f,'public.','pg_temp.');
  end loop;
end $test$;
create trigger sync_creator_review after insert or update of status on pg_temp.kyc_submissions for each row execute function pg_temp.sync_creator_review();
create trigger set_claimed_stage_name after update of claimed_by on pg_temp.creator_reservations for each row execute function pg_temp.set_claimed_stage_name();
create trigger protect_privileged_profile_columns before update on pg_temp.profiles for each row execute function pg_temp.protect_privileged_profile_columns();
grant all on pg_temp.profiles,pg_temp.kyc_submissions,pg_temp.creator_reservations to service_role;
set local role service_role;
do $test$
declare artist uuid:=gen_random_uuid(); reviewer uuid:=gen_random_uuid(); app uuid;
begin
insert into pg_temp.profiles(id,email,role,is_admin,display_name) values
(artist,'artist@example.invalid','collector',false,'Example'),
(reviewer,'review@example.invalid','collector',true,'Reviewer');
insert into pg_temp.creator_reservations(artist_name,claim_digest,expires_at) values('Demo',repeat('b',64),now()+interval '1 day');
update pg_temp.creator_reservations set claimed_by=artist,claimed_at=now(),claim_digest=null,expires_at=null;
if not exists(select from pg_temp.profiles where id=artist and display_name='Demo' and role='collector') then raise exception 'claim failed'; end if;
for attempt in 1..2 loop
 insert into pg_temp.kyc_submissions(user_id,full_name,country,id_type,id_number,id_document_path,selfie_path,request_type,artist_name,notice_version)
 values (artist,'Example','KE','passport','test',artist::text||'/id.jpg',artist::text||'/selfie.jpg','creator_account','Demo','test') returning id into app;
 if not exists(select from pg_temp.profiles where id=artist and kyc_status='pending' and role='collector') then raise exception 'pending failed'; end if;
 begin
 update pg_temp.kyc_submissions set status='approved',reviewer_id=artist,reviewed_at=now() where id=app;
 raise exception 'self approved';
 exception when others then if sqlerrm <> 'Invalid review' then raise; end if; end;
 update pg_temp.kyc_submissions set status=case when attempt=1 then 'rejected' else 'approved' end,reviewer_id=reviewer,reviewed_at=now() where id=app;
 if attempt=1 and not exists(select from pg_temp.profiles where id=artist and kyc_status='rejected' and role='collector') then raise exception 'rejection failed'; end if;
end loop;
if not exists(select from pg_temp.profiles where id=artist and kyc_status='approved' and role='creator' and not is_admin and kyc_id_number is null) then raise exception 'activation failed'; end if;
end $test$;
select role,kyc_status,display_name from pg_temp.profiles where not is_admin;
rollback;
