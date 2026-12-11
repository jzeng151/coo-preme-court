-- After running scripts/seed.sql twice on a clean local DB, with the same 3 jurors.
do $$ begin
  if (select count(*) from public.takes where body in (
    'The best seat on the subway is no seat at all.',
    'A bagel cut like sandwich bread is still a bagel.',
    'Every bodega cat deserves a rent-stabilized apartment.'
  )) <> 3 then raise exception 'Expected exactly the three demo cases'; end if;
  if (select count(distinct author) from public.takes) <> 3 then raise exception 'Expected three independent jurors'; end if;
end $$;
