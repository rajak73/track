# Content creation UX

The screen where a business owner decides whether to spend a metered resource on something that
does not exist yet. Everything here exists to make that decision informed rather than hopeful.

## The shape of it

```
Idea  →  Storyboard  →  Estimate  →  Create  →  Progress  →  Reel ready  →  Export
```

She should never need to know that there is a video model, a render job, FFmpeg, object storage or
a provider retry policy behind any of it. Those exist; none of them are her problem.

## Storyboard

`components/app/storyboard.tsx`. Six cards, top to bottom, readable on a phone.

Each carries: the time range, the part of the reel it is (**Hook, Set-up, The service, Proof, Why
it matters, Ask them to book** — her words, not `HOOK`/`PROBLEM`/`BENEFITS`), where the footage
comes from, how many AI seconds it costs, what will be on screen, and the voiceover line.

Above them, the three numbers that answer *what am I paying for*:

```
Your footage    AI video    Text & template
      13s            3s               14s
```

**Deliberately not a timeline editor.** No scrubbing, no tracks, no drag. The owner is scanning,
not editing frames.

### Source labels

| Internally | Shown as |
|---|---|
| `BRAND_VIDEO` / `BRAND_IMAGE` | Your video / Your photo |
| `PREMIUM_AI_VIDEO` / `AI_IMAGE` | AI video / AI image |
| `TEMPLATE` / `TEXT_CARD` | Template / Text |
| `BROLL` | Stock footage |

Green for her own work, purple for generated, neutral for assembled. Never the enum.

### The one derivation worth knowing about

The reel plan (from the creative router) and the script scenes (from the model) are produced
separately, with no authored link between them. Pairing a segment with the text on screen at that
moment is therefore **an overlap in time and nothing stronger**, and the code says so. Nothing
depends on it being exact — it only decides which line of text sits beside a segment.

### Demo workspaces

Say so, on the storyboard itself: generated footage is simulated rather than produced by a video
model. A demo render must never read as customer-produced evidence.

## Reel player

`components/app/reel-player.tsx`. A reel is 9:16, so it is shown 9:16.

The frame holds its aspect ratio with padding before anything loads, so the page does not jump.
Controls: play/pause, progress with elapsed and total, mute, replay — each with an accessible name,
and the progress bar is a real `role="progressbar"`.

Every state the pipeline can be in is drawn on purpose:

| State | What she sees |
|---|---|
| `NOT_GENERATED` | "Not made yet — approve the plan and we will create it." |
| `RUNNING` | "Being made — you can leave this page, your work is saved." |
| `PREVIEW` | Rough preview frames, labelled as rough |
| `FINAL` | The finished reel |
| `FALLBACK` | The finished reel, plus "made from your own photos and templates, no premium seconds used" |
| `FAILED` | "Preview unavailable" — a **state of the product**, never a broken `<video>` element |

`FALLBACK` is an outcome, not a failure. A reel no premium provider contributed to is still a reel.

## Generation progress

`components/app/generation-progress.tsx`. **A stepper, never a percentage.**

The backend knows `QUEUED`, `PROCESSING`, `SUCCESS`, `FAILED` and nothing finer. "73%" invented
from that is a lie shaped like reassurance. Steps are done / in progress / waiting, with
screen-reader text saying which, and the spinner honours `prefers-reduced-motion`.

- **STILL_RUNNING** — says the work continues, that leaving is safe, and **not to start it again
  because that charges twice**. It is never labelled failed.
- **Failure** — three things, in order: your edits are saved · you were not charged for what did
  not happen · here is what to do next. The provider's error text stays in the operator's Jobs
  list. Actions: try again, or use the template version.
- **Complete** — restrained. "Your reel is ready" and one button.

## Rules that must not regress

1. A number the product cannot measure is never displayed as if it could.
2. Generated media in a demo workspace is always labelled.
3. Premium seconds are shown before generation, never provider cost.
4. A failure states whether she was charged.
5. Her own footage is visually distinct from generated footage, everywhere.

Covered by `e2e/tests/content-creation.spec.ts`.
