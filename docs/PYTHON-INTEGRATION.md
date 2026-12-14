# Using the talking-head effects from a Python pipeline

For AI agents and developers wiring herk-edit-kit's face-tracked effects into a
Python video workflow. The first target is the Gudasol-AI-Clone repository,
whose clips are the Aquarius Academy brand. Everything runs locally: face
tracking, cut-outs and rendering upload nothing.

## The contract in one paragraph

Python decides **what** happens **when** (from the transcript) and writes one
JSON plan. `node scripts/build-effects.mjs plan.json --lint --json` turns the
plan into a HyperFrames composition: it tracks the face, cuts the speaker out
for every effect that sits behind them, makes freeze stills, writes
`index.html`, and lints it. `npx hyperframes render` turns that into an MP4.
Python never writes HTML or JavaScript, and never imports anything from the
kit. It shells out to three commands and reads one JSON line back.

```
transcript + edited clip ──(Python: choose beats)──> plan.json
plan.json ──(node scripts/build-effects.mjs)──> index.html + assets/
index.html ──(npx hyperframes render)──> effects.mp4
```

## Requirements

- Node 22 or newer and ffmpeg/ffprobe 6 or newer on `PATH`. On Douglas's Mac
  the defaults are too old (ffmpeg 4.2, an Intel Node); point `PATH` at
  ffmpeg 7.0.1 and Node 24 for these calls only (pass `env=` to
  `subprocess.run`, do not change the system defaults).
- A checkout of herk-edit-kit with `npm install` done. Pass its path to Python
  as `HERK_KIT` (an environment variable or config value), never hard-code it.
- HyperFrames 0.10.41 (pinned in the kit's `package.json`).

## Rules that keep the effects correct

1. **Cut first, then plan.** Run silence and mistake cuts before anything
   else. The plan's times, the face track and the cut-outs all refer to the
   **edited** clip. Never mix original-recording timestamps with edited footage.
   If the clip is re-cut, delete the project's `assets/face-track.*`,
   `assets/cutouts/` and `assets/.effects-cache.json` and rebuild.
2. **Pass hard cuts.** If the edited clip has jump cuts, list their times in
   `"cuts"` so the face track does not glide across them.
3. **One project folder per video.** The builder writes `index.html`,
   `hyperframes.json` and `assets/` into `project`. Keep the edited clip inside
   `project/assets/`. Do not reuse a folder for a different clip.
4. **Times are seconds in the edited clip**, as floats. Every window must lie
   inside the clip; the builder refuses otherwise.
5. **Respect the brand density** (from `brands/aquarius-academy/DESIGN.md`):
   at most one effect per spoken idea in long-form, apart from words behind
   the head; in shorts the first effect lands between 1.5 and 3.5 s, and at
   most 4 effects in any 12 s. No two jump zooms within 6 s. One camera effect
   at a time (see "Camera owners" below).
6. **Never cover the face; never invent proof.** Photos and clips behind the
   head are real footage only. Stat cards show real numbers.
7. **Drafts only.** A rendered file is a draft for Douglas to watch. Never
   upload or post it.

## The plan

```json
{
  "project": "renders/lifelight-effects",
  "video": "assets/edited.mp4",
  "intensity": "bold",
  "safeTop": 60,
  "cuts": [41.2],
  "settings": { "aura": { "size": 16 } },
  "effects": [
    { "type": "textBehind", "start": 3.2, "end": 5.6, "text": "ONENESS" },
    { "type": "zoomTour", "start": 8.0, "end": 12.0,
      "stops": [{ "at": 8.6, "point": "face", "label": "THE SOURCE" },
                { "at": 10.2, "point": [620, 760], "zoom": 1.7, "label": "THE CRYSTAL" }] },
    { "type": "dollyZoom", "start": 14.0, "end": 17.0 },
    { "type": "pausePoint", "start": 20.0, "end": 24.0, "label": "HOW IT FLOWS",
      "diagram": { "nodes": [{ "id": "a", "text": "Breath", "def": "the first anchor", "x": 0, "y": 0 },
                             { "id": "b", "text": "Light", "x": 0.6, "y": 0.8 }],
                   "links": [{ "from": "a", "to": "b" }],
                   "points": [{ "from": "b", "to": "face" }] } },
    { "type": "lightSweep", "at": 41.2, "transition": true },
    { "type": "mediaBehind", "start": 44.0, "end": 48.0,
      "media": [{ "src": "assets/broll/forest.mp4", "at": 44.0 }, { "src": "assets/photos/retreat.jpg", "at": 46.0 }] }
  ]
}
```

Paths in the plan are relative to the plan file (for `project`) and to the
project folder (for `video` and media). Each effect's other keys are passed
straight to the runtime call, so every option in
`.claude/skills/talking-head-effects/references/effects.md` works here.

### Effect types and their content fields

Content fields become HTML; all other keys are options.

| type | needs | content fields | cut-out made |
|---|---|---|---|
| `textBehind` | `start`, `end` | `text` | yes |
| `wordStack` | `start`, `end`, `at` (one per word) | `words` | yes |
| `photoBehind` / `mediaBehind` | `start`, `end` | `media: [{ src, at }]` (images or video clips) | yes |
| `orbit` | `start`, `end` | `cards: [{ text } or { src }]` | yes |
| `overShoulder` | `start`, `end` | `title`, `text`, `src` | yes |
| `pictureStack` | `start`, `end`, `focusAt` | `images: [src]` | no |
| `statCard` | `start`, `end`, `value` (+ `prefix`, `suffix`, `decimals`) | `label` | no |
| `checklist` | `start`, `end`, `ticks` | `title`, `items: [text]` | no |
| `tierList` | `start`, `end`, `items: [{ text, tier, at, land }]`, `title` | none | no |
| `freezeFrame` / `pausePoint` | `start`, `end` (+ `diagram` on pausePoint) | `label` | still made |
| `videoInText` | `start`, `end` | `word` (one word, under 9 letters) | no |
| `diagram` | `start`, `end`, `nodes`, `links`, `points` | none | no |
| `zoomTour` | `start`, `end`, `stops` | none | no |
| `camera` | `keys: [{ at, zoom, point, ease }]` | none | no |
| `jumpZoom` | `at`, `hold` (1.5 to 3) | none | no |
| `slowPush`, `followCam`, `lockedOn`, `gradeSwipe` | `start`, `end` | none | no |
| `spotlight` | `start`, `end`, optional `keys` | none | yes |
| `silhouetteIntro` | `start` | none | yes |
| `dollyZoom`, `rackFocus`, `parallaxPush`, `colorIsolate`, `auraGlow` | `start`, `end` | none | yes |
| `pulseRing` | `at` (a time or a list) | none | yes |
| `lightSweep` | `at`; `transition: true` to cover a cut | none | only without `transition` |

**Camera owners:** `jumpZoom`, `slowPush`, `camera`, `zoomTour`, `lockedOn`,
`overShoulder`, `dollyZoom` and `parallaxPush` all drive the camera. Their
windows must not overlap. `followCam` can run under them.

### What Douglas has approved for Aquarius Academy

From `brands/aquarius-academy/DESIGN.md` (the source of truth; re-read it):

- **Default camera:** keyframes. `zoomTour` for "look at this", `camera` keys
  for other moves; `jumpZoom` for the teaching line.
- **Frequently:** `textBehind` for every key concept, `wordStack`,
  `mediaBehind` (photos or clips behind the head).
- **Regularly:** `jumpZoom`, `dollyZoom` (a favourite), `lockedOn`,
  `freezeFrame`, `pausePoint` with a `diagram`, `orbit`, `pictureStack`,
  `statCard`, `checklist`, `tierList`.
- **Transitions:** `lightSweep` with `transition: true` on section or topic
  changes.
- **Sometimes:** `silhouetteIntro`, `slowPush`, `spotlight`, `overShoulder`,
  `rackFocus`, `parallaxPush`, `colorIsolate`, `auraGlow`, `pulseRing`,
  `lightSweep` behind the speaker, `videoInText` for section openers.
- **Never:** cinema bars, punch-ins on a word, hook settle-zooms, animated
  name tags, speed ramps, stamps, glitches, confetti, social-UI mockups.

## Choosing beats from a transcript

A word-level transcript (the kit's normalized format: `[{ "text", "start",
"end" }]` per word) is enough. Good heuristics:

- The concept's name (one or two words, the first time it is said):
  `textBehind`, starting 0.1 s before the word, 2 to 3 s long.
- "Look at", "this", "here", "see" with a gesture: `zoomTour` stopping on the
  face, then on the object.
- "Realise", "suddenly", "it hit me": `dollyZoom` across the sentence.
- A number with a unit: `statCard` with the spoken value.
- "First, second, third" or a spoken list: `checklist` with `ticks` on each
  item word, or `wordStack` for short single words.
- "How it works", "the process": `pausePoint` with a `diagram`.
- A new section or topic after a cut: `lightSweep` transition at the cut.

Snap every time to a word boundary from the transcript, enter between 0.2 s
after and 1.8 s before the anchor word (the kit's beat-sync rule), and leave
whole paragraphs clean.

## A Python helper

Drop this into the Python project (for example `video/effects.py`). It has no
dependencies beyond the standard library.

```python
"""Drive herk-edit-kit's talking-head effects from Python."""
from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path

KIT = Path(os.environ["HERK_KIT"]).expanduser()  # path to the herk-edit-kit checkout
HF = str(KIT / "node_modules/.bin/hyperframes")  # the kit's pinned HyperFrames


class EffectsError(RuntimeError):
    pass


def _env() -> dict[str, str]:
    env = dict(os.environ)
    # Optional: put a newer ffmpeg / node first for these calls only.
    extra = os.environ.get("HERK_PATH_PREFIX")
    if extra:
        env["PATH"] = extra + os.pathsep + env["PATH"]
    return env


def build(plan: dict, plan_path: Path, *, media: bool = True, lint: bool = True) -> dict:
    """Write the plan, build the composition, and return the builder's summary."""
    plan_path.parent.mkdir(parents=True, exist_ok=True)
    plan_path.write_text(json.dumps(plan, indent=2))
    cmd = ["node", str(KIT / "scripts/build-effects.mjs"), str(plan_path), "--json"]
    if not media:
        cmd.append("--no-media")
    if lint:
        cmd.append("--lint")
    out = subprocess.run(cmd, capture_output=True, text=True, env=_env())
    lines = [l for l in out.stdout.splitlines() if l.startswith("{")]
    summary = json.loads(lines[-1]) if lines else {"ok": False, "error": out.stderr[-2000:]}
    if not summary.get("ok"):
        raise EffectsError(summary.get("error", "build failed"))
    if lint and summary.get("lint", {}).get("errors"):
        raise EffectsError(f"HyperFrames lint found {summary['lint']['errors']} errors in {summary['html']}")
    return summary


def snapshot(project: Path, times: list[float], out_dir: Path) -> Path:
    """Still frames for review. Look at them before rendering."""
    subprocess.run(
        [HF, "snapshot", str(project), "-o", str(out_dir),
         "--no-end", "--at", ",".join(f"{t:.2f}" for t in times)],
        check=True, env=_env(),
    )
    return out_dir / "contact-sheet.jpg"


def render(project: Path, output: Path, *, quality: str = "draft") -> Path:
    """Render the composition to an MP4 (a draft for review, never auto-posted)."""
    subprocess.run(
        [HF, "render", "--quality", quality, "--output", str(output)],
        check=True, cwd=project, env=_env(),
    )
    return output
```

Check `node_modules/.bin/hyperframes render --help` in the kit for the exact flags of the
installed version before relying on them.

Typical use:

```python
summary = build(plan, Path("renders/lifelight-effects/plan.json"))
sheet = snapshot(Path(summary["project"]), [4.0, 10.0, 15.5, 22.0, 41.2], Path("renders/lifelight-effects/snaps"))
# Inspect the contact sheet (an agent should look at it) before rendering.
render(Path(summary["project"]), Path("renders/lifelight-effects/draft.mp4"))
```

The first build is slow: face tracking takes seconds, but each cut-out runs
the background-removal model (fast with CoreML on Apple Silicon, about two
frames a second on CPU). Later builds reuse `assets/.effects-cache.json`, so
changing only text, timings inside existing windows, or card content is
instant with `--no-media`. A changed window needs a new cut-out: run without
`--no-media`.

## Verification before showing Douglas

The builder's lint pass is structural only. Before a render goes to Douglas:

1. Snapshot the middle of every effect and 0.3 s either side of every
   transition, and look: the face is never covered, labels are readable, no
   ghost copy of the speaker shows behind a cut-out (dolly zoom, parallax).
2. Render a draft and watch it at full speed with sound: cut-outs must sit
   exactly on the plate, with no one-frame jump at a window's start or end.
3. Write what you checked in the project's `VERIFY.md`.

## Where things live

| Thing | Location |
|---|---|
| Plan builder | `scripts/build-effects.mjs` |
| Runtime and default look | `.claude/skills/talking-head-effects/runtime/` |
| Every effect's options | `.claude/skills/talking-head-effects/references/effects.md` |
| Timing and density rules | `.claude/skills/talking-head-effects/references/motion-rules.md` |
| Aquarius Academy choices | `brands/aquarius-academy/DESIGN.md` |
| Lower-level tools | `scripts/track-face.mjs`, `scripts/cutout.mjs`, `scripts/freeze-still.mjs` |
