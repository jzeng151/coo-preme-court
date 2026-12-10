# Set up the pigeon judge

The `judge` Edge Function is a database webhook, not a browser API. It needs the court migrations (`001_core.sql`, then `002_court.sql`) and the built-in Supabase Edge Runtime. It works without an OpenAI account. The function has no npm imports or app dependencies.

## Operator setup (hosted)

1. In the target project, confirm the court migrations are applied and `public.find_precedent(query, exclude)` exists. Do not run the setup against a different project.
2. In **Edge Functions → Secrets**, set `JUDGE_WEBHOOK_SECRET` to a unique random value (e.g. 32 random bytes encoded as hex). Keep it in a password manager; it is **not** an anon key, service-role key, or juror JWT. Optionally add `OPENAI_API_KEY` with access to `gpt-4o-mini`. Never use `NEXT_PUBLIC_` for either. The runtime supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; do not put the latter in the webhook.
3. From the integrated checkout, deploy only this function: `supabase functions deploy judge --project-ref <project-ref>`. The checked-in `[functions.judge] verify_jwt = false` lets the database call the endpoint without a user JWT; the handler independently requires the shared secret **before** reading the body or using the service role. Do not disable JWT verification globally.
4. In **Database → Webhooks**, enable webhooks if needed and create `judge-on-update`: schema **public**, table **takes**, event **UPDATE** only. Choose **HTTP Request**, method **POST**, URL `https://<project-ref>.supabase.co/functions/v1/judge`. Headers: `Content-Type: application/json` and `x-judge-secret: <the exact JUDGE_WEBHOOK_SECRET>`. Set the HTTP timeout to **25000 ms** and use the standard database event payload (including `type`, `schema`, `table`, `record`, `old_record`). No `Authorization` or `apikey` header is required. Restrict who can view or edit webhook configuration. To rotate, change both copies; mismatches fail closed.
5. Submit and finish a trial. Check the stored `takes.status`, `verdict`, `sentence` and the `Edge Function` clerk log. A second similar ruled case can also produce a `pgvector` log. If the webhook is unhealthy, inspect webhook request history and function logs, not browser logs. A `MISTRIAL` is the database watchdog, **not** a successful invocation.

## What happens on failure?

| Condition | Result |
|---|---|
| Missing function secret / incorrect caller secret | `503` / `401`; no database or AI calls. Non-POST requests get `405`, malformed or unrelated envelopes `400`. |
| Update did not enter deliberation, or stored case already finished | `204`; nothing to write. Only the id and transition are taken from the event. Body, vote counts and precedent come from the database. |
| Successful inference | Mean-pooled, normalized **384-dimensional `gte-small`** embedding. The RPC must return a different case with similarity **strictly greater than 0.85** to cite it. |
| Embedding unavailable, invalid, or slower than 6 seconds | No fabricated vector: save `NULL` embedding and precedent; still rule. Cold model downloads can cause this on the first case. |
| Precedent RPC fails or no qualifying case exists | Keep the valid embedding for future cases, but don't cite or log a precedent. |
| No OpenAI key, timeout (4.5 seconds), HTTP error, invalid JSON/verdict/sentence | Use the jury majority and a canned New York sentence. Ties, including no votes, are `GUILTY`. Cite a qualifying case even in the canned sentence. The fallback does not perform content moderation. |
| OpenAI enabled | Only case text, vote counts and qualifying precedent are sent to OpenAI (no voter IDs or credentials). A valid `GUILTY`, `ACQUITTED`, or `CONTEMPT OF COURT` may overrule the jury. Sentence: fewer than 30 words, at most 240 characters, exactly one “coo”, and a citation if applicable. |
| Database read/count/update fails | `503`; do not guess vote counts. Database requests have a 3-second timeout. If an update response is lost, it may already have committed; replay safely. A case that stays deliberating is eligible for the database `MISTRIAL` 25 seconds after its trial deadline on the next `advance_court` tick. |
| Concurrent webhook or late completion after mistrial | Update matches **both id and `status=deliberating`**. Only the winner logs; the loser returns `204`. A dropped clerk-log write after a successful ruling is best effort: no rollback, retry, or duplicate judgment. |

## Local verification (no hosted writes or OpenAI key)

Run from the repository root. Deno 2 checks the function separately from Next.js:

```sh
deno check --no-config --no-lock supabase/functions/judge/index.ts
deno test --no-config --no-lock supabase/functions/judge/judge_test.ts
```

Without a global Deno installation, prefix each `deno ...` command with `npm exec --yes --package=deno --`. These tests simulate external transports, including optional OpenAI success and failure. They do not call OpenAI.

For real inference and pgvector, install Docker, Python 3 and the Supabase CLI (or make `npx` available), then run:

```sh
python supabase/functions/judge/tests/local_court.py
```

The smoke test creates a uniquely named disposable local project, applies the court migrations, starts an Edge Runtime container and submits synthetic database webhook events via HTTP. It checks the stored vector and its norm, an actual prior-case citation, a rejected caller, a duplicate delivery and the clerk log. Docker needs network access to download images and model weights on first use. The test removes its own project and containers afterward. `--migrations <directory>` can point to a separate copy of the two court migrations when testing this branch before integration.
