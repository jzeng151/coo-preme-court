# Judge Pigeon at the bench

The projector uses the supplied **Pigeon Judge Animation Pack**. Each lossless WebP is an untrimmed, transparent 256 × 256 canvas. The wig, robe, wings **and gavel** are part of the actor. Do not composite a second gavel or fit individual frames to their changing silhouettes.

| Pack pose | What the judge does | Court cue | Playback |
| --- | --- | --- | --- |
| `neutral` | Blinks at the jury | Open bench / no case; fallback for an unknown ruling | 3.20 s loop |
| `listening` | Tilts the head toward testimony | Trial opens | 1.77 s once |
| `skeptical` | Narrows one eye | Deliberation starts | 1.77 s once |
| `shocked` | Opens eyes and beak, lifts wings | Mistrial | 1.77 s once |
| `laughing` | Throws the head back, eyes closed | Reserved; not served. No laugh at a juror or a ruling. | 1.60 s once |
| `not_guilty` | Opens a wing to release the defendant | Acquitted | 1.77 s once |
| `guilty` | Lifts and strikes the gavel | Guilty | 1.47 s once |
| `angry` | Scowls and points a wing | Contempt of court | 1.77 s once |

These are reactions to case state, not to interim votes. One-shots finish on the canonical neutral frame; clock and tally updates do not replay them. The verdict stamp and caption carry the ruling independently of motion. The scene uses the supplied desktop and mobile backgrounds in `public/backgrounds/`. The judge’s feet align to the painted bench; the full robe and gavel stay visible. At 700px or less the projector uses the 4:3 composition, which also appears on the juror pass.

`public/sprites/judge/` contains only the seven used `animations/*.webp` files and `still.png` (the pack's `frames/neutral/00.png`, unchanged). The phone seal always uses that still. The projector uses it before **ALL RISE**, while connecting or offline, and for reduced motion or a browser without WebP support. The original ZIP, authoring tools, contact sheet, previews, atlas, and alternate encodings are not runtime assets.
