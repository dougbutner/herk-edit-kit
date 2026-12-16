# Using the talking-head effects from a Python pipeline

For AI agents and developers wiring herk-edit-kit's face-tracked effects into a
Python video workflow. The first target is the Gudasol-AI-Clone repository,
whose clips are the Aquarius Academy brand. Everything runs locally: face
tracking, cut-outs and rendering upload nothing.

This guide is kept current with the kit: `npm test` fails if an effect is
missing from it or an example in it no longer passes the plan check. Read it
from the kit checkout you will run (the `HERK_KIT` folder), not from a copy.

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
6. **Face effects go on the speaker, never on b-roll.** Most effects follow
   the face. On a screen recording, a cutaway or a shot with nobody in it, the
   face track only guesses, and the effect lands on a laptop or a hand. Put
   them where the speaker is on screen. The builder refuses an effect when a
   face was found in fewer than 60% of the sampled frames of its window (a
   face track made by this kit since 15 December 2026 records them). Only
   `lightSweep` transitions, `videoInText`, `statCard`, `checklist`,
   `tierList`, `diagram` (without arrows to `"face"`), `pictureStack`,
   `camera` (with `[x, y]` points), `zoomTour` (with `[x, y]` points),
   `gradeSwipe` and `followCam` can sit on b-roll.
7. **Never cover the face; never invent proof.** Photos and clips behind the
   head are real footage only. Stat cards show real numbers.
8. **Drafts only.** A rendered file is a draft for Douglas to watch. Never
   upload or post it.

## The plan

```json
{
  "project": "renders/lifelight-effects",
  "video": "assets/edited.mp4",
  "intensity": "bold",
  "safeTop": 60,
  "cuts": [41.2],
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

## Effect catalogue

Every effect the builder accepts, with when to use it and a line you can copy
into `"effects"`. Times are seconds in the edited clip. Options not shown keep
the Aquarius Academy defaults (`bold`); the full option list for each is in
`.claude/skills/talking-head-effects/references/effects.md`. How often each is
used comes from Douglas's picks (above). A test fails if a type is missing
here, so this list is always the complete set.

Before building, run `node scripts/build-effects.mjs plan.json --check --json`.
It takes a second and rejects a plan with a face effect on b-roll (once the
face is tracked), a missing field, a window outside
the clip, two camera effects at once, jump zooms under 6 s apart, a word list
whose times don't match its words, or a `videoInText` word that is too long.

### Camera

#### `zoomTour` (default camera for "look at this")
The camera glides to each stop, a gold ring draws around it with an optional
label, then the camera cuts wide at `end`. Use when the speaker points at a
hand, an object or a screen. 3 to 6 s; 1 to 3 stops. `point` is `"face"` or
`[x, y]` in pixels of the edited clip.
```json
{ "type": "zoomTour", "start": 8.0, "end": 12.0, "stops": [{ "at": 8.6, "point": "face", "label": "THE SOURCE" }, { "at": 10.2, "point": [620, 760], "zoom": 1.7, "label": "THE CRYSTAL" }] }
```

#### `camera` (default camera for any other move)
Keyframes: `zoom` 1 is the full frame; `point` is `"face"`, `[x, y]` or left
out (the face); `ease` is a GSAP ease, or `"cut"` for a hard cut. End on
`"zoom": 1`.
```json
{ "type": "camera", "keys": [{ "at": 20.0, "zoom": 1 }, { "at": 22.0, "zoom": 1.25, "point": "face", "ease": "sine.inOut" }, { "at": 24.5, "zoom": 1, "ease": "cut" }] }
```

#### `jumpZoom` (regularly: the teaching line)
A hard cut in on the face, held 1.5 to 3 s, then a hard cut back. Put `at` on
the first word of the line that teaches the point. Never two within 6 s.
```json
{ "type": "jumpZoom", "at": 31.4, "hold": 2.2 }
```

#### `dollyZoom` (regularly: a favourite)
The camera cuts in on the speaker, who holds still while the room slides in
behind them. For a realisation: "and then it hit me", "suddenly". 2.5 to 4 s,
across the sentence.
```json
{ "type": "dollyZoom", "start": 14.0, "end": 17.0 }
```

#### `parallaxPush` (sometimes)
A strong push in while the room shrinks back, so the speaker comes forward out
of the background. For a statement that should land hard. 3 to 5 s.
```json
{ "type": "parallaxPush", "start": 40.0, "end": 44.0 }
```

#### `lockedOn` (regularly)
Gold corner brackets snap onto the face and the camera pushes in; `label` is
a chip under the chin. For "me", "this person", a name. 2 to 3 s.
```json
{ "type": "lockedOn", "start": 50.0, "end": 52.5, "label": "GUDASOL" }
```

#### `slowPush` (sometimes)
A slow push toward the face across a building sentence. It never zooms out:
it jumps back to the full frame at `end`, or stays in with `"endMode": "hold"`
for a cut that follows. 3 to 8 s.
```json
{ "type": "slowPush", "start": 60.0, "end": 66.0 }
```

#### `overShoulder` (sometimes)
A card hangs on the wall at head height, tucked behind the speaker, and the
camera pushes toward it. For before/after or proof the speaker gestures to.
3 to 5 s. Content: `title`, `text` and/or an image `src`.
```json
{ "type": "overShoulder", "start": 70.0, "end": 74.0, "title": "BEFORE", "text": "Scattered focus", "src": "assets/photos/before.jpg" }
```

#### `followCam` (shorts only; not yet reviewed by Douglas)
A slow, smoothed drift with the speaker under the whole short. Not a camera
owner, so other camera effects can run over it. Skip it in long-form.
```json
{ "type": "followCam", "start": 0.0, "end": 45.0 }
```

### Behind the speaker

#### `textBehind` (frequently: every key concept)
The concept's name rises from behind the speaker's head. 1 or 2 words, under
14 letters, the first time the concept is said. Start 0.1 s before the word;
2 to 3 s.
```json
{ "type": "textBehind", "start": 3.2, "end": 5.6, "text": "ONENESS" }
```

#### `wordStack` (frequently)
Short words pop in behind the speaker as each is said, alternating sides.
For a spoken list of single words. One `at` per word, on the word.
```json
{ "type": "wordStack", "start": 80.0, "end": 84.0, "words": ["BREATH", "LIGHT", "SOUND"], "at": [80.2, 81.3, 82.5] }
```

#### `mediaBehind` / `photoBehind` (frequently)
Real photos or video clips pop in behind the head, one per beat, each
replacing the last with a hard cut. For a place, an event, a retreat, the
thing being described. Real footage only. One `at` per item. Images: jpg or
png; clips: mp4, mov, webm.
```json
{ "type": "mediaBehind", "start": 44.0, "end": 48.0, "media": [{ "src": "assets/broll/forest.mp4", "at": 44.0 }, { "src": "assets/photos/retreat.jpg", "at": 46.0 }] }
```

#### `orbit` (regularly)
Cards circle the head, in front under the chin and behind it at the top. For
"all of these" or a set of the academy's art. 3 to 5 s, 3 to 6 cards.
```json
{ "type": "orbit", "start": 90.0, "end": 94.0, "cards": [{ "src": "assets/art/fractal-1.jpg" }, { "src": "assets/art/sacred-2.jpg" }, { "text": "SOUND" }] }
```

#### `spotlight` (sometimes)
The room dims around the speaker with a glow behind the head. For an inward,
quiet line. 3 to 6 s. Optional `keys: [{ at, dim }]` to build or breathe.
```json
{ "type": "spotlight", "start": 100.0, "end": 104.0 }
```

#### `silhouetteIntro` (sometimes)
The speaker opens as a black silhouette on gold, then the room and colour
come up. For the first seconds of a video or section. Lasts about 2.4 s.
```json
{ "type": "silhouetteIntro", "start": 0.0 }
```

### Over the speaker

#### `freezeFrame` (regularly)
The picture freezes, the room greys, the speaker pops forward with a white
outline and a label. Freeze on a pause or a short label line: the voice keeps
playing. 2 to 3 s.
```json
{ "type": "freezeFrame", "start": 110.0, "end": 112.5, "label": "THE MOMENT" }
```

#### `pausePoint` (regularly, with a diagram)
A freeze frame with a hand-drawn arrow from the label to the speaker. Add a
`diagram` (the `diagram` options without times) to explain how parts connect
while the frame is frozen. 3 to 5 s.
```json
{ "type": "pausePoint", "start": 20.0, "end": 24.0, "label": "HOW IT FLOWS", "diagram": { "nodes": [{ "id": "a", "text": "Breath", "def": "the first anchor", "x": 0, "y": 0 }, { "id": "b", "text": "Light", "x": 0.6, "y": 0.8 }], "links": [{ "from": "a", "to": "b" }], "points": [{ "from": "b", "to": "face" }] } }
```

#### `diagram` (regularly)
A hand-drawn diagram builds beside the speaker without freezing: boxes with
Bebas labels and an optional `def`, arrows between them (`links`), and arrows
from a box to the face, another box or any `[x, y]` (`points`). `x` and `y`
run 0 to 1 inside the panel. For "how it works". 4 to 8 s, at most 5 boxes.
```json
{ "type": "diagram", "start": 120.0, "end": 127.0, "nodes": [{ "id": "mind", "text": "Mind", "def": "where it starts", "x": 0, "y": 0 }, { "id": "body", "text": "Body", "x": 0.6, "y": 0.5 }], "links": [{ "from": "mind", "to": "body", "label": "signals" }], "points": [{ "from": "body", "to": "face" }] }
```

#### `pictureStack` (regularly)
A loose stack of pictures floats beside the head; at `focusAt` the `pick`
picture (an index from 0) comes forward and grows. For "one of these stood
out". 3 to 5 s.
```json
{ "type": "pictureStack", "start": 130.0, "end": 134.0, "images": ["assets/art/a.jpg", "assets/art/b.jpg", "assets/art/c.jpg"], "focusAt": 132.0, "pick": 1 }
```

### Cards in front

#### `statCard` (regularly)
A glass card counts up and lands on a real number, with a label. Only numbers
the speaker says. 2.5 to 4 s.
```json
{ "type": "statCard", "start": 140.0, "end": 143.0, "value": 12, "suffix": " PILLARS", "label": "of consciousness" }
```

#### `checklist` (regularly)
A card whose rows tick on their spoken words. One tick time per item.
```json
{ "type": "checklist", "start": 150.0, "end": 156.0, "title": "THE PRACTICE", "items": ["Breathe", "Listen", "Act"], "ticks": [151.0, 152.6, 154.1] }
```

#### `tierList` (regularly)
A glass S-to-D tier list. Each item pops up when named (`at`) and drops into
its tier when the verdict lands (`land`). 5 to 10 s.
```json
{ "type": "tierList", "start": 160.0, "end": 168.0, "title": "PRACTICES", "items": [{ "text": "Breathwork", "tier": "S", "at": 160.5, "land": 162.0 }, { "text": "Scrolling", "tier": "D", "at": 163.0, "land": 165.0 }] }
```

### Room and energy (seasoning: at most one a minute, never two in a row)

#### `rackFocus` (sometimes)
The room drifts out of focus behind a sharp speaker, then racks back (or
`"stay": true`). For "forget everything around you". 3 to 5 s.
```json
{ "type": "rackFocus", "start": 170.0, "end": 174.0 }
```

#### `colorIsolate` (sometimes)
The room drains to black and white; the speaker stays in colour. For "only
this matters". 3 to 5 s.
```json
{ "type": "colorIsolate", "start": 180.0, "end": 184.0 }
```

#### `auraGlow` (sometimes)
A gold glow outlines the speaker and breathes. For energy, presence, light.
3 to 5 s.
```json
{ "type": "auraGlow", "start": 190.0, "end": 194.0 }
```

#### `pulseRing` (sometimes)
Gold rings ripple out from behind the head on a key word. `at` is one time or
a list (at least 2 s apart).
```json
{ "type": "pulseRing", "at": [200.2, 203.0] }
```

#### `lightSweep` (transitions: every section or topic change)
With `"transition": true`, a bright gold band crosses the whole frame and
hides a cut; set `at` to the exact cut time. Use it on section and topic
changes, not on every cut. Without `transition`, a narrow sheen crosses the
room behind the speaker for an "it clicked" line (sometimes).
```json
{ "type": "lightSweep", "at": 41.2, "transition": true }
```

#### `gradeSwipe` (not yet reviewed by Douglas)
The picture goes flat, then a white line wipes the graded look across it. For
"before and after" or a change of mood. 2 to 3 s.
```json
{ "type": "gradeSwipe", "start": 210.0, "end": 212.5 }
```

### Type

#### `videoInText` (sometimes: section openers)
The frame goes black except one giant word that shows the video through its
letters, then the word grows and dissolves into the picture. One word, 8
letters or fewer. 2 to 3 s, at a section start.
```json
{ "type": "videoInText", "start": 220.0, "end": 222.5, "word": "AQUARIUS" }
```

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
    cmd = ["node", str(KIT / "scripts/build-effects.mjs"), str(plan_path), "--json"]  # add "--check" to only validate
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

## Wiring it into Gudasol-AI-Clone

Read from that repository on 14 December 2026. Names are more reliable than
line numbers; re-check both before editing. Leave your edits there uncommitted
for Douglas to review.

### What is there

| Thing | Where |
|---|---|
| Main loop (cut, review, post) | `tools/ceo.py`: `run`, `fill`, `review`, `approve`, `place`, `post`, `serve` |
| Cutting, framing, captions | `tools/make_shorts.py`: `transcribe_hf`, `plan_layout`, `render_picture`, `composite_top` |
| Existing picture effects | `tools/effects.py`: MoviePy presets, `apply(picture, dest, slug, params)` |
| Existing HyperFrames card | `tools/strategies.py`: `burn`, `_hyperframes_render`, `_node_home` |
| Separate beat renderer | `scripts/render_queue_worker.py` with `handlers/` (MoviePy) |
| Style choices | `render-styles.json`, and `config.json` in each project folder |
| Transcripts | beside each source: `<name>.transcript.json`, `.srt` (faster-whisper) |
| Sources and finished shorts | `<project>/sources/`, `<project>/<title>/*.mp4` |
| State | `data/ceo.sqlite` |

Python is 3.10; `tools/ceo-place.sh` runs it with the miniforge build unless
`CEO_PYTHON` is set. Each project folder has its own `.env`, with shared keys
in the root `.env`. Never print or copy their values.

### Where the effects go

In `tools/ceo.py`, each short is made in this order:

```
shorts.render_picture(...)   -> picture.mp4    1080x1920, sound, no captions or logo
fxcat.apply(...)             -> effected.mp4   MoviePy preset
   >>> herk-edit-kit effects go here <<<
shorts.composite_top(...)    -> final short    opening hook, logo, captions, end card
strategies.burn(...)         -> bottom card, first 2.4 s
```

Put them before `composite_top`. After it, the captions and logo are part of
the picture, so a camera move would zoom them and a cut-out would cover them.

- **Time.** `picture.mp4` starts at 0, the transcript uses the source's clock.
  Subtract the short's `start` from every word time, and keep only the words
  inside `start` to `end`.
- **Transcript.** `words` in the JSON already has `text`, `start` and `end`.
- **One mover at a time.** Use the `none` MoviePy preset when the plan has a
  camera effect; `slow-push` would move the same picture twice.
- **Layout.** Start with the `full` layout. `main-bottom` and `cutaway` put
  art over part of the frame, and the effects know nothing about it.
- **Face follow.** `render_picture` pans and jumps the 9:16 crop. Put the
  times of its jumps in `"cuts"`.
- **Keep clear** of the opening hook (its length is decided inside
  `composite_top`), the last 1.5 s or so (the Aquarius Academy end card), the
  logo (top right) and the captions. Read `composite_top` for the real values.
- **Check parallax and dolly in 9:16.** Snapshot the end of the push at full
  size and look under the arms for a sliver of the speaker in the plate. If
  one shows, lower `to` (try 1.15) or move `point`.
- **If the effects fail, carry on.** Catch `EffectsError` and the subprocess
  errors, log them, and pass `effected` on unchanged.

```python
def add_effects(effected: Path, words: list[dict], start: float, end: float, work: Path) -> Path:
    """Return the clip with effects, or the same clip if nothing fits or a step fails."""
    local = [{**w, "start": w["start"] - start, "end": w["end"] - start}
             for w in words if w["start"] >= start and w["end"] <= end]
    beats = choose_beats(local, end - start)  # yours to write: see "Choosing beats"
    if not beats:
        return effected
    project = work / "herk"
    (project / "assets").mkdir(parents=True, exist_ok=True)
    shutil.copy2(effected, project / "assets/edited.mp4")
    try:
        build({"project": str(project), "video": "assets/edited.mp4", "effects": beats},
              project / "plan.json")
        return render(project, work / "herk.mp4", quality="delivery")
    except (EffectsError, subprocess.SubprocessError, OSError) as exc:
        print(f"effects left off: {exc}", file=sys.stderr)
        return effected
```

### Traps

- **A finished short can post itself.** `ceo.py` saves a new short as
  `rendered` once a project has three posts, and the scheduled `place` command
  posts `rendered` shorts. Until Douglas says otherwise, save any short that
  has these effects as `awaiting_approval`. He releases it with
  `python3 tools/ceo.py approve <short_id>`. Test on a copy of a clip outside
  the loop first.
- **Do not copy `_hyperframes_render`.** It runs `npx --yes hyperframes`, which
  fetches whatever version is newest, and stops after 180 seconds. Use the
  kit's own copy (`HF` in the helper) and allow far longer: cut-outs plus
  rendering take minutes for each short.
- **Scheduled jobs have a different `PATH`.** `ffmpeg` there is 4.2. Set
  `HERK_PATH_PREFIX` to a folder with ffmpeg 6 or newer and one with Node 22 or
  newer. `strategies._node_home()` already finds a new enough Node.
- **Renders block the loop.** Time one short before turning this on for `fill`.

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
