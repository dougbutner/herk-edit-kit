---
name: talking-head-effects
description: Add face-tracked effects to talking-head footage in HyperFrames - words, word stacks, photos and videos behind the speaker's head, keyframed zoom tours, jump zooms, slow pushes, camera keyframes, dolly zoom, rack focus, parallax push, colour isolate, aura, pulse rings, light sweep, video in text, light-sweep transitions, diagrams, follow-cam, keyframeable spotlight, locked-on brackets, freeze frames and pause-and-point arrows, orbiting cards, picture stacks, stat cards, checklists, tier lists, over-the-shoulder cards, grade swipes, and silhouette intros - with calm, bold, or viral intensity and per-project settings. Use when asked for text behind the head, behind-the-speaker words or photos, jump zooms, zooms on a word, keyframes, follow-cam, spotlight, face tracking, tier list, freeze frame, orbit, locked-on, stat card, diagram, dolly zoom, transition, before/after, or "viral talking-head effects" on a long-form or short-form edit.
---

# Talking-head effects

Effects that know where the speaker's face is. Local tools feed them:
`scripts/track-face.mjs` (face boxes from `hyperframes measure face`, smoothed)
and `scripts/cutout.mjs` (the speaker cut out with `hyperframes remove-background`
for the seconds an effect sits behind them), and `scripts/freeze-still.mjs`
(a still and its cut-out for a freeze frame). All run on the machine, no upload.
`runtime/th-effects.js` turns a plan into GSAP tweens on the composition's one
timeline.

Read [references/motion-rules.md](references/motion-rules.md) before planning and
[references/effects.md](references/effects.md) for the layer stack and each
effect's call. The brand's DESIGN.md sets the intensity and the type; for
Aquarius Academy that is `bold` (see its "Talking-head effects" section).

## When an effect earns its place

An effect performs the sentence it lands on. Mark the sentences that carry a
claim, a turn, or a name; the rest stays clean footage. Ask of each one: what
does this make the viewer believe or remember? If the answer is "it looks
cool", leave the shot alone.

| The sentence... | Effect |
|---|---|
| names the idea in one or two words (use often) | `textBehind` |
| lists short words one after another | `wordStack` |
| names a title, event, place, or press (real photo or clip) | `photoBehind` / `mediaBehind` |
| teaches the point | `jumpZoom` (cut in, hold 1.5 to 3 s, cut back) |
| says "look at this", or moves between things | `zoomTour` (keyframed: glide, ring, label) |
| builds an argument over several seconds | `TH.camera` keyframes, or `slowPush` |
| explains how parts connect | `pausePoint` with `diagram`, or `diagram` |
| lands a realisation | `dollyZoom` |
| asks the viewer to focus on the speaker | `rackFocus` or `colorIsolate` |
| steps forward to say what matters | `parallaxPush` |
| is about energy, presence, or light | `auraGlow` |
| drops the key word or a big claim | `pulseRing` |
| changes section or topic (a cut) | `lightSweep` with `transition: true` |
| is the "it clicked" moment | `lightSweep` behind the speaker |
| opens a section with one word | `videoInText` |
| turns inward, quiet, or profound | `spotlight` (keyframe it) |
| points at the speaker or a person ("me", "this guy") | `lockedOn` |
| is a pause, a reveal, or "this is the moment" | `freezeFrame` or `pausePoint` |
| lists a set of things at once | `orbit` or `pictureStack` |
| states one number | `statCard` |
| lists steps or items one by one | `checklist` |
| ranks or sorts things | `tierList` |
| contrasts before and after, or shows proof | `overShoulder` or `gradeSwipe` |
| opens a video or section | `silhouetteIntro` |
| runs long with no other beat (shorts) | `followCam` under everything |

Keyframes are the default camera: plan camera moves as `zoomTour` or
`TH.camera` keys, and keep presets for the jump-zoom teaching cut. For a move
no helper covers, `TH.keys` keyframes any layer (see "Settings and keyframes"
in effects.md).

## Workflow

**Shortcut for scripts and other languages:** describe the beats in one JSON
plan and run `node scripts/build-effects.mjs plan.json --lint`. It does steps
2, 4 and 5 below (track, cut out, build) and writes `index.html`. See
`docs/PYTHON-INTEGRATION.md` for the plan format and a Python helper.

1. **Cut first.** Run silence and mistake cuts; track and cut out the edited
   video, never the raw one (cut times would no longer match).
2. **Track the face** once per edited clip:
   `node scripts/track-face.mjs video-projects/<slug>/assets/<clip>.mp4 --out video-projects/<slug>/assets/face-track`
   It writes `face-track.json` (per frame) and `face-track.js` (10 fps, for
   the page). It reports the face height; under ~6% of the frame the effects
   have little to hold on to.
3. **Plan the beats** in `EFFECTS-PLAN.md`: time, anchor phrase, effect, why.
   Respect the density caps in the motion rules. Post the plan to the user and
   keep going unless they asked to approve it first.
4. **Cut out** each window that has `textBehind`, `wordStack`,
   `photoBehind`, `spotlight`, `orbit`, `overShoulder`, `silhouetteIntro`, or a
   room or energy effect (`dollyZoom`, `rackFocus`, `parallaxPush`,
   `colorIsolate`, `auraGlow`, `pulseRing`, `lightSweep`), and make freeze stills with
   `node scripts/freeze-still.mjs <clip> --at <s>`:
   `node scripts/cutout.mjs <clip> --from <start> --to <end>` pads 0.3 s each
   side, snaps to frames, checks the frame count, and prints the `<video>` tag.
   CoreML on Apple Silicon is fast; CPU runs about 2 frames a second at 1080p,
   so start cut-outs in the background and keep building.
5. **Build** the layer stack from `references/effects.md`. Copy
   `runtime/th-effects.js`, `runtime/th-effects.css`, and the GSAP build from
   `node_modules/gsap/dist/` into the project's `assets/`. Call `TH.setup` once with the brand's
   intensity, then one helper per beat.
6. **Verify** (gates below), then render per `hyperframes-cli`.

## Gates

- `npx hyperframes lint` and `node scripts/preflight.mjs <project>`: zero errors.
- Snapshot every effect at its entrance, middle, and exit
  (`hyperframes snapshot --at ...`). Check: the face is never covered; a word
  behind the head shows at least ~70% of every letter; no word is cut by the
  frame edge; the cut-out edge has no halo against the word; captions and the
  logo keep their own places.
- In the draft render, scrub each cut-out window: the cut-out must sit exactly
  on the plate (no double edges or a one-frame jump at its start or end).
- Watch at full speed: any frame static for more than 3 frames in a short? Any
  light pop? Is there one lit thing per frame?
- Record the results in `VERIFY.md`.

## Rules

- Never cover the face (eyes to chin). Cards and tags sit beside the head or
  below the chin.
- One camera move at a time on `#th-camera` (`jumpZoom`, `slowPush`,
  `camera`, `zoomTour`, `lockedOn`, `overShoulder`, `dollyZoom`,
  `parallaxPush`); `followCam` drives `#th-rig`, so
  it can run under jump zooms and pushes.
- No two jump zooms within 6 s.
- Cut-outs come from the same edited file the plate plays, at the same frame
  rate. Re-run `cutout.mjs` after any re-cut.
- Keep shorts content inside the platform safe zone (`docs/SHORT-FORM.md`).
- Effects are drafts: the user watches the render before anything is posted.

## Keeping other repos in step

Other repositories drive these effects through `docs/PYTHON-INTEGRATION.md`
and `scripts/build-effects.mjs`. Any change to an effect or its options
updates the runtime, `references/effects.md`, that guide, the builder, and
the brand DESIGN.md together; `npm test` checks that every effect appears in
all of them.

## Provenance

The effect vocabulary follows public talking-head skills that circulated in
2026 (claude-video-effects, facecammaxxing, video-edit-skill, and
claude-video-skills). This skill is a fresh HyperFrames implementation; no code
or assets were copied. See `THIRD_PARTY_NOTICES.md`.
