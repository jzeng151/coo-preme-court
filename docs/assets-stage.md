# Replacement guide: projector assets

`/court` loads MP3s from `public/audio/` after **ALL RISE**. A missing or undecodable file skips that sound without interrupting the trial. Replace a file under the same name to change a cue; no external audio service is needed.

| Cue | MP3 basename(s), in playback order | Source |
| --- | --- | --- |
| Call a trial | `flutter` | Supplied Firefly pigeon wings, take 2 |
| Reveal ruling | `gavel` | Supplied wooden gavel strike, take 2 |
| Begin sentence | `coo` | Supplied double pigeon coo, take 1 |
| Contempt or overrule | `gasp`, `gasp-2`, `gasp-3` | Supplied courtroom gasps, takes 1, 2, 3 |
| Acquittal | `cheer` | Supplied cheering and clapping, take 1 |
| Conviction | `boo`, `boo-4` | Supplied boos and laughter, takes 1, 4 |
| Open court / music loop at 25% | `all-rise` / `bgm` | Synthesized placeholders |
| Host requests next case / tomato hits bench | `order` / `splat` | Synthesized placeholders |

Gasps and boos cycle independently on each projector, starting with take 1. The supplied WAVs were encoded at their original duration with `ffmpeg -i input.wav -map_metadata -1 -ar 44100 -ac 2 -c:a libmp3lame -q:a 5 output.mp3`. Only the MP3s ship. To fill missing synthesized placeholders, run `python docs/assets-generate.py` with FFmpeg on PATH. It skips existing files and does not generate stand-ins for the supplied sounds.

The final-five-second tick (880 Hz) and vote blip (660 Hz) are 40 ms square waves; no audio asset is required. Mute silences all projector audio. The phone page does not import the mixer.

See [Judge art](judge-art.md) for the judge sprites and animation assets. `Courtroom.tsx` contains the separate background artwork. The QR is generated locally from the projector’s current origin, so use a URL phones can reach (not localhost) at the event.

## Local verification (no live court writes)

Run `node --test components/stage/*.test.mjs` (Node 24) and `npm run typecheck`. For browser tests, build with `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3143` and `NEXT_PUBLIC_SUPABASE_ANON_KEY=local-stage-test-only`, then `npm run start -- --hostname 127.0.0.1 --port 3142`. Do not deploy this test build. Run in another shell:

```sh
uv run --no-project --with playwright --with pillow --with zxing-cpp python components/stage/browser_smoke.py
uv run --no-project --with playwright python components/stage/browser_trial.py
```

The tests use installed Edge on Windows or Playwright Chromium elsewhere (`uv run --no-project --with playwright playwright install chromium`). The trial fixture intercepts only the loopback API and WebSocket; it does not seed Supabase. The smoke test decodes the real QR and deliberately returns a 404 for one optional cue.
