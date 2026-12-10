# Coo-preme Court of New York

A phone is a juror’s ballot. A projector is Judge Pigeon’s courtroom. Scan the QR code, file a hot take, and vote before the 30-second trial ends.

## Run the web app

Use Node 24 and npm. Copy `.env.example` to `.env.local`, then set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to the project URL and **publishable** key. Never put a service-role key in a `NEXT_PUBLIC_` variable.

```sh
npm ci
npm run dev
```

Visit `/` on phones and `/court` on the projector. Open the projector on the same public HTTPS origin as the phones: a QR code pointing to `localhost` won’t work for the audience. Click **ALL RISE** on the projector to unlock sound. Optional sound files belong in `public/audio/`; missing art or sound must not block play.

## Hosting checklist

- Apply the SQL migrations in `supabase/migrations` in order. For an existing installation, confirm which schema is present before applying anything.
- Enable anonymous authentication. For **Pass the bar**, also configure GitHub OAuth, manual identity linking and the site/redirect URL in Supabase Auth.
- Deploy the `judge` Edge Function, configure its webhook secret, and point a `public.takes` **UPDATE** Database Webhook at it. Keep the OpenAI key server-side. Without the webhook a timed-out deliberation becomes a mistrial, not an AI ruling.
- Set both public environment variables in Vercel for the environments you intend to use, **then rebuild**: Next.js embeds these values at build time.
- Before sharing: join from two browsers, file a case, verify the projector tally and a sealed vote after refresh, and watch a verdict and the next trial. Test the QR on a real phone. A successful frontend build alone does not verify the court.

Build locally with `npm run build && npm run typecheck`.
