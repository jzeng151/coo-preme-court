# Court database

On a fresh Supabase database, apply `001_core.sql`, then `002_court.sql`, as the database owner. Each file should be one transaction (e.g. `psql -1 -v ON_ERROR_STOP=1 -f ...`). If the original Builder Day `001` is already installed, check that both `public.takes` and `public.votes` exist and are in `supabase_realtime`, then apply **only `002`**. Do not rerun an applied migration. If an old installation has multiple `on_trial` cases, reconcile them before upgrading: the new single-active-case index rejects those rows rather than silently choosing a winner.

## Client contract

- Anonymous sign-in creates an `authenticated` juror with an alias in `profiles`. Submit `{body, evidence_path?}`; insert votes as `{take_id, guilty}`. Author and voter default to the signed-in UUID. The court alone can set status, timestamps, verdict and precedent. A filing inside 60 seconds of the last accepted one raises `Order in the court! One take per minute.`
- Evidence is **public**. Upload first to bucket `evidence`, then store just the object key, e.g. `<user.id>/1734980000000.jpg` (not the bucket prefix or URL). Use JPEG, PNG or WebP, at most 5 MiB; filenames allow letters, digits, underscores and hyphens. No upsert. The insert must reference an existing object in that juror's directory.
- Call `advance_court()` from cron or the big screen (no sign-in required). Extra calls cannot shorten a trial, deliberation, or verdict display. Without cron, use **NEXT CASE** after each timer expires; a timed-out judge gets a mistrial after 25 seconds of deliberation measured from the original trial deadline. `find_precedent(query, exclude)` is for the service-role judge. Its final UPDATE must include `status = 'deliberating'` as a condition so late webhook retries cannot overwrite a mistrial.
- The optional `advance-court` cron job runs every 5 seconds. Inspect `cron.job` if present. If installation or scheduling fails, the migration emits a warning and leaves the RPC available. After enabling a supported pg_cron version, an owner can run `select cron.schedule('advance-court','5 seconds','select public.advance_court()');`.
- Supabase Dashboard setup is separate: enable anonymous sign-in (GitHub linking optional), deploy the judge, set its secrets, and configure the authenticated `public.takes` UPDATE webhook. Never give browsers a service-role key.

## Local verification and demo seed

Use a **fresh disposable local** Supabase stack, with Auth and Storage initialized and no existing cases. No app packages are required. From the repo root with Bash and Docker, set `DB` to the actual local DB container name (`docker ps`):

```sh
DB=supabase_db_YOUR_LOCAL_PROJECT
local_sql() { docker exec -i "$DB" psql -Xq -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }
# Only if the local stack hasn't already applied these via its migration runner:
local_sql -1 < supabase/migrations/001_core.sql && local_sql -1 < supabase/migrations/002_court.sql
# Both SQL tests roll their changes back. Run before seeding.
local_sql < supabase/tests/core.sql && local_sql < supabase/tests/court.sql
python supabase/tests/concurrency.py "$DB"
# Opt-in seed (not a migration): three dedicated, sessionless demo jurors and three takes.
local_sql < scripts/seed.sql && local_sql < scripts/seed.sql && local_sql < supabase/tests/seed.sql
```

The overlap test needs two real connections, temporarily pauses the named local cron job if active, and leaves a Clerk's Log entry. The seed does not need existing users, credentials, or disabled rate limits. It retains the same three authors and cases on rerun, including cases the clock has already called. Never use the synthetic auth rows as real accounts; discard the test stack when finished.
