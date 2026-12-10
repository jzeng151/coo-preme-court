# Replacement guide: projector assets

`/court` works without audio hardware or any MP3. All bundled sounds are original synthesized placeholders. Replace the matching MP3s in `public/audio/`; no code changes or external audio service are needed. To rebuild the placeholders, run `python docs/assets-generate.py` with `ffmpeg` on PATH.

| Basename | Cue |
| --- | --- |
| `bgm` | Loop at 25% after **ALL RISE** |
| `all-rise`, `flutter`, `order` | Open court, call a trial, host requests next case |
| `gavel`, `coo` | Reveal ruling, begin sentence |
| `gasp`, `cheer`, `boo` | Contempt/overrule, acquittal, conviction |
| `splat` | Tomato hits the bench |

The final-five-second tick (880 Hz) and vote blip (660 Hz) are 40 ms square waves; no audio asset is required. Mute silences all projector audio. The phone page does not import the mixer.

`components/stage/Sprite.tsx` holds pixel maps and palette keys for the judge, gavel, reactions and insignia. Edit the rows, keeping each row in a sprite the same width. `Courtroom.tsx` contains the separate background artwork. The QR is generated locally from the projector’s current origin, so use a URL phones can reach (not localhost) at the event.

## Local verification (no live court writes)

Run `node --test components/stage/model.test.mjs` and `npm run typecheck`. For browser tests, build with `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3143` and `NEXT_PUBLIC_SUPABASE_ANON_KEY=local-stage-test-only`, then `npm run start -- --hostname 127.0.0.1 --port 3142`. Do not deploy this test build. Run in another shell:

```sh
uv run --no-project --with playwright --with pillow --with zxing-cpp python components/stage/browser_smoke.py
uv run --no-project --with playwright python components/stage/browser_trial.py
```

The tests use installed Edge on Windows or Playwright Chromium elsewhere (`uv run --no-project --with playwright playwright install chromium`). The trial fixture intercepts only the loopback API and WebSocket; it does not seed Supabase. The smoke test decodes the real QR and deliberately returns a 404 for one optional cue.
