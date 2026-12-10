-- Exercise the database as the same roles used by PostgREST. Use a clean local DB.
begin;
insert into auth.users(id) values
  ('00000000-0000-4000-8000-000000000011'), ('00000000-0000-4000-8000-000000000012');
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000011';
do $$
begin
  if not exists (select from public.profiles where id = auth.uid() and alias ~ '^Pigeon #[0-9]{4}$') then
    raise exception 'Missing juror alias'; end if;
  begin
    insert into public.takes(body,evidence_path) values ('Unfiled exhibit', auth.uid() || '/42.jpg');
    raise exception 'Nonexistent object accepted';
  exception when check_violation then null; end;
  begin
    insert into storage.objects(bucket_id,name) values ('evidence','00000000-0000-4000-8000-000000000012/42.jpg');
    raise exception 'Cross-user upload accepted';
  exception when insufficient_privilege then null; end;
end $$;
insert into storage.objects(bucket_id,name) values ('evidence',auth.uid() || '/42.jpg');
insert into public.takes(body,evidence_path) values ('The ferry beats the train.', auth.uid() || '/42.jpg');
do $$ begin
  begin
    insert into public.takes(body) values ('No waiting in this court.');
    raise exception 'Cooldown not applied';
  exception when raise_exception then
    if sqlerrm <> 'Order in the court! One take per minute.' then raise; end if;
  end;
end $$;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000012';
do $$ begin
  begin
    insert into public.takes(body,evidence_path) values ('Wrong owner photo','00000000-0000-4000-8000-000000000011/42.jpg');
    raise exception 'Another juror''s exhibit accepted';
  exception when check_violation then null; end;
end $$;
do $$ begin
  begin
    insert into public.takes(author,body) values ('00000000-0000-4000-8000-000000000011','Borrowed badge');
    raise exception 'Another author accepted';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.takes(author,body) values (auth.uid(),'Queens has the best bagels.');
set local role anon;
select public.advance_court();
select public.advance_court();
set local role authenticated;
insert into public.votes(take_id,guilty) select id, true from public.takes where status='on_trial';
do $$ begin
  if (select count(*) from public.votes where voter=auth.uid()) <> 1 then raise exception 'Missing sealed vote'; end if;
  begin
    insert into public.votes(take_id,guilty) select id, false from public.takes where status='on_trial';
    raise exception 'Duplicate vote accepted';
  exception when unique_violation then null; end;
end $$;
reset role;
update public.takes set trial_ends_at=clock_timestamp()-interval '1 second' where status='on_trial';
select public.advance_court();
do $$ begin
  if (select count(*) from public.takes where status='deliberating') <> 1 then raise exception 'No deliberation'; end if;
end $$;
update public.takes set trial_ends_at=clock_timestamp()-interval '26 seconds' where status='deliberating';
select public.advance_court();
do $$ begin
  if (select count(*) from public.takes where verdict='MISTRIAL' and status='ruled') <> 1 then raise exception 'No mistrial'; end if;
  if exists(select from public.takes where status='on_trial') then raise exception 'Skipped verdict display'; end if;
end $$;
update public.takes set ruled_at=clock_timestamp()-interval '11 seconds', embedding=array_fill(1::real,array[384])::extensions.vector where status='ruled';
select public.advance_court();
set local role service_role;
do $$ begin
  if (select count(*) from public.takes where status='on_trial') <> 1 then raise exception 'Next case not called'; end if;
  if not exists(select from public.find_precedent(array_fill(1::real,array[384])::extensions.vector, -1) where similarity > 0.99) then raise exception 'No matching precedent'; end if;
  if not exists(select from public.repeat_offenders where convictions=0 and cases=1) then raise exception 'Missing docket ranking'; end if;
  if (select count(*) from public.court_log where feature='Cron') <> 2 then raise exception 'Unexpected calls logged'; end if;
end $$;
rollback;
