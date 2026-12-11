# Coo-preme Court of New York

A pixel-art party game for one projector and a roomful of phones. File a hot take like “A bagel is just a sandwich.” The jury gets 30 seconds to vote; a pigeon in a judge’s wig gets the last word.

## Play

1. Open the [courtroom](https://coo-preme-court.vercel.app/court) on the big screen and click **ALL RISE** to turn on sound.
2. Scan its QR code or [join the jury](https://coo-preme-court.vercel.app/) on your phone. You get a pigeon alias without creating an account.
3. File a take (5–140 characters, one per minute). When a case opens, vote **GUILTY** for a bad take or **ACQUITTED** for one you agree with. The tally updates on the projector.

## Run locally

Use Node 24 and npm. [Set up the Supabase database](docs/database.md), enable anonymous sign-ins, and [connect the judge webhook](docs/judge.md). The judge can cite a similar past ruling using pgvector. Without an OpenAI key, it follows the jury and picks a canned sentence.

Copy [`.env.example`](.env.example) to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` to your project URL and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to its **publishable** key, never the service-role key.

```sh
npm ci
npm run dev
```

Open `/` for the ballot or `/court` for the projector. For an in-person game, use a URL the phones can reach; a QR code pointing to `localhost` won’t work. See the [projector asset guide](docs/assets-stage.md) to change the art or sound.
