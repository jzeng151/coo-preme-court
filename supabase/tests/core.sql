-- Run with psql -X -v ON_ERROR_STOP=1 on a disposable local Supabase DB.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001');
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
insert into public.takes(body) values ('Bagels need both sides toasted.');
do $$
begin
  if not exists (select from public.takes where body = 'Bagels need both sides toasted.'
    and status = 'pending' and author = auth.uid() and created_at is not null) then
    raise exception 'Submit did not create an owned pending take';
  end if;
  begin
    insert into public.takes(body,status) values ('Forged status', 'ruled');
    raise exception 'Unexpected permission to set status';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.takes(body,created_at) values ('Forged timestamp', now() - interval '1 day');
    raise exception 'Unexpected permission to set timestamp';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.votes(take_id,guilty) select id, true from public.takes where author = auth.uid();
    raise exception 'Vote admitted outside a trial';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
