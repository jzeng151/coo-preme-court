create extension if not exists vector with schema extensions;

alter table public.takes drop constraint takes_status_check;
alter table public.takes add constraint takes_status_check
  check (status in ('pending','on_trial','deliberating','ruled','dismissed'));
alter table public.takes
  add column ruled_at timestamptz,
  add column embedding extensions.vector(384),
  add column precedent_id bigint references public.takes,
  add column evidence_path text,
  add constraint evidence_belongs_to_author check (evidence_path is null or
    (split_part(evidence_path,'/',1) = author::text and
     evidence_path ~ '^[0-9a-f-]+/[a-zA-Z0-9_-]+[.](jpg|jpeg|png|webp)$'));
create unique index takes_one_active on public.takes ((true)) where status in ('on_trial','deliberating');
create index takes_docket_queue on public.takes (created_at,id) where status='pending';
create index takes_recent_rulings on public.takes (ruled_at desc) where ruled_at is not null;

create table public.court_log (
  id bigint generated always as identity primary key,
  feature text not null, message text not null, at timestamptz not null default now()
);
create table public.profiles (id uuid primary key references auth.users on delete cascade, alias text not null);
alter table public.court_log enable row level security;
alter table public.profiles enable row level security;
create policy "anyone reads log" on public.court_log for select using (true);
create policy "anyone reads profiles" on public.profiles for select using (true);
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, alias) values (new.id, 'Pigeon #' || floor(random()*9000+1000)::int);
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
insert into public.profiles (id,alias)
  select id,'Pigeon #' || floor(random()*9000+1000)::int from auth.users on conflict (id) do nothing;

-- Unique-key arbitration (not a snapshot-based SELECT followed by INSERT) serializes
-- competing submissions even if this author's first two transactions overlap.
create schema court_private;
revoke all on schema court_private from public, anon, authenticated;
create table court_private.cooldowns (author uuid primary key references auth.users on delete cascade, filed_at timestamptz not null);
insert into court_private.cooldowns (author,filed_at)
  select author,max(created_at) from public.takes where created_at > now()-interval '60 seconds' group by author;
create function public.one_take_per_minute() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and new.author is distinct from auth.uid() then
    raise exception 'Use your own juror badge.' using errcode='42501'; end if;
  if new.evidence_path is not null and (split_part(new.evidence_path,'/',1) <> new.author::text or not exists (
    select from storage.objects where bucket_id='evidence' and name=new.evidence_path
  )) then raise exception 'Upload your own evidence before filing.' using errcode='23514'; end if;
  insert into court_private.cooldowns as c (author,filed_at) values (new.author,clock_timestamp())
    on conflict (author) do update set filed_at=excluded.filed_at
    where c.filed_at <= excluded.filed_at - interval '60 seconds';
  if not found then raise exception 'Order in the court! One take per minute.'; end if;
  return new;
end $$;
revoke all on function public.one_take_per_minute() from public, anon, authenticated;
create trigger rate_limit before insert on public.takes for each row execute function public.one_take_per_minute();

-- Lock the parent until the vote commits: deliberation cannot start while a
-- valid ballot is in flight. Check wall time after acquiring the lock.
create function court_private.seal_ballot() returns trigger
language plpgsql security definer set search_path = '' as $$
declare active public.takes%rowtype;
begin
  select * into active from public.takes where id=new.take_id for share;
  if active.status is distinct from 'on_trial' or active.trial_ends_at is null or active.trial_ends_at <= clock_timestamp() then
    raise exception 'Voting is closed.' using errcode='42501'; end if;
  return new;
end $$;
create trigger seal_ballot before insert on public.votes for each row execute function court_private.seal_ballot();

create function public.advance_court() returns void
language plpgsql security definer set search_path = '' as $$
declare tick timestamptz;
begin
  -- Timer and manual callers share one transaction lock; a busy tick is a no-op.
  if not pg_try_advisory_xact_lock(73421,1) then return; end if;
  tick := clock_timestamp();
  update public.takes set status='deliberating' where status='on_trial' and trial_ends_at <= tick;
  update public.takes set status='ruled', verdict='MISTRIAL',
    sentence='The judge flew off after a bagel. Coo.', ruled_at=tick
    where status='deliberating' and trial_ends_at <= tick - interval '25 seconds';
  if not exists (select from public.takes where status in ('on_trial','deliberating')) and
     not exists (select from public.takes where ruled_at > tick - interval '10 seconds') then
    update public.takes set status='on_trial', trial_ends_at=tick + interval '30 seconds'
      where id=(select id from public.takes where status='pending' order by created_at,id limit 1);
    if found then insert into public.court_log(feature,message) values ('Cron','The court calls the next case'); end if;
  end if;
end $$;
revoke all on function public.advance_court() from public;
grant execute on function public.advance_court() to anon, authenticated, service_role;

create function public.find_precedent(query extensions.vector(384), exclude bigint)
returns table(id bigint,body text,verdict text,similarity double precision)
language sql stable set search_path = '' as $$
  select t.id,t.body,t.verdict,1 - (t.embedding operator(extensions.<=>) query)
  from public.takes t where t.status='ruled' and t.id<>exclude and t.embedding is not null
  order by t.embedding operator(extensions.<=>) query,t.id limit 1;
$$;
revoke all on function public.find_precedent(extensions.vector,bigint) from public, anon, authenticated;
grant execute on function public.find_precedent(extensions.vector,bigint) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values ('evidence','evidence',true,5242880,array['image/jpeg','image/png','image/webp']);
create policy "upload own evidence" on storage.objects for insert to authenticated with check (
  bucket_id='evidence' and split_part(name,'/',1)=(select auth.uid())::text and
  name ~ '^[0-9a-f-]+/[a-zA-Z0-9_-]+[.](jpg|jpeg|png|webp)$');
create view public.repeat_offenders with (security_invoker=true) as
  select p.alias,count(*) filter (where t.verdict='GUILTY') as convictions,count(*) as cases
  from public.takes t join public.profiles p on p.id=t.author where t.status='ruled'
  group by p.id,p.alias order by convictions desc,cases desc,p.id limit 5;

-- Reassert the boundary even for installations upgrading from the original 001.
revoke all on public.takes, public.votes, public.court_log, public.profiles, public.repeat_offenders from public, anon, authenticated;
grant select on public.takes, public.votes, public.court_log, public.profiles, public.repeat_offenders to anon, authenticated, service_role;
grant insert (author,body,evidence_path) on public.takes to authenticated;
grant insert (take_id,voter,guilty) on public.votes to authenticated;
grant all on public.takes, public.votes, public.court_log, public.profiles to service_role;
alter publication supabase_realtime add table public.court_log;

-- Keep optional infrastructure in its own PL/pgSQL subtransaction. Hosts
-- without pg_cron or seconds schedules still get a functioning manual RPC.
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('advance-court','5 seconds','select public.advance_court()');
exception when others then
  raise warning 'Automatic advance not scheduled (%). Use NEXT CASE.', sqlerrm;
end $$;
