create table public.takes (
  id bigint generated always as identity primary key,
  author uuid not null default auth.uid() references auth.users,
  body text not null check (char_length(body) between 5 and 140),
  status text not null default 'pending' constraint takes_status_check
    check (status in ('pending', 'on_trial', 'ruled', 'dismissed')),
  trial_ends_at timestamptz, verdict text, sentence text,
  created_at timestamptz not null default clock_timestamp()
);
create table public.votes (
  take_id bigint references public.takes on delete cascade,
  voter uuid not null default auth.uid() references auth.users,
  guilty boolean not null,
  primary key (take_id, voter)
);
alter table public.takes enable row level security;
alter table public.votes enable row level security;
create policy "anyone reads takes" on public.takes for select using (true);
create policy "submit own take" on public.takes for insert to authenticated
  with check (author = (select auth.uid()));
create policy "anyone reads votes" on public.votes for select using (true);
create policy "vote only during trial" on public.votes for insert to authenticated
  with check (voter = (select auth.uid()) and exists (
    select from public.takes t where t.id = take_id and t.status = 'on_trial'
    and clock_timestamp() < t.trial_ends_at));

-- RLS restricts rows, not columns. Supabase may grant table-wide writes by default.
revoke all on public.takes, public.votes from public, anon, authenticated;
grant select on public.takes, public.votes to anon, authenticated;
grant insert (body) on public.takes to authenticated;
grant insert (take_id, guilty) on public.votes to authenticated;
grant all on public.takes, public.votes to service_role;
alter publication supabase_realtime add table public.takes, public.votes;
