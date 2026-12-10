-- Opt-in local demo fixtures. Never run as part of a migration or a deployment.
-- Three synthetic, sessionless jurors; no credentials and no real audience attribution.
begin;
select pg_advisory_xact_lock(73421,2);
create temporary table demo_filings (juror uuid primary key, body text not null) on commit drop;
insert into demo_filings values
  ('6cbc09a4-1e62-4cb9-b042-f2e6be345d31','The best seat on the subway is no seat at all.'),
  ('ba7a04c7-2188-4d97-b2b3-2753f591d92c','A bagel cut like sandwich bread is still a bagel.'),
  ('fc7b9cd5-30c1-4a62-8f1d-2b76c1615c2e','Every bodega cat deserves a rent-stabilized apartment.');
insert into auth.users(id,aud,role,is_anonymous,raw_app_meta_data,created_at,updated_at)
  select juror,'authenticated','authenticated',true,'{"court_fixture":"demo-v1"}'::jsonb,now(),now()
  from demo_filings on conflict(id) do nothing;
do $$ begin
  if exists(select from demo_filings f join auth.users u on u.id=f.juror
    where u.is_anonymous is distinct from true or u.raw_app_meta_data->>'court_fixture' is distinct from 'demo-v1') then
    raise exception 'Reserved seed ID already belongs to a non-demo user; nothing seeded.';
  end if;
end $$;
insert into public.takes(author,body)
  select f.juror,f.body from demo_filings f where not exists
  (select from public.takes t where t.author=f.juror and t.body=f.body) order by f.juror;
commit;
