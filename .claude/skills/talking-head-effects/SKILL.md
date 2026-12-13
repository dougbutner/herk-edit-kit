---
name: talking-head-effects
description: Add face-tracked effects to talking-head footage in HyperFrames - words that sit behind the speaker's head, slow pushes, punch-ins on an emphasis word, a soft follow-cam, a hook settle-zoom, a spotlight that dims the room, and name tags - with a calm or viral intensity per brand. Use when asked for text behind the head, behind-the-speaker words, punch-ins, zooms on a word, follow-cam, spotlight, face tracking, or "viral talking-head effects" on a long-form or short-form edit.
---

# Talking-head effects

Effects that know where the speaker's face is. Two local tools feed them:
`scripts/track-face.mjs` (face boxes from `hyperframes measure face`, smoothed)
and `scripts/cutout.mjs` (the speaker cut out with `hyperframes remove-background`
for the seconds an effect sits behind them). Both run on the machine, no upload.
`runtime/th-effects.js` turns a plan into GSAP tweens on the composition's one
timeline.

Read [references/motion-rules.md](references/motion-rules.md) before planning and
[references/effects.md](references/effects.md) for the layer stack and each
effect's call. The brand's DESIGN.md sets the intensity and the type; for
Aquarius Academy that is `calm` (see its "Talking-head effects" section).

## When an effect earns its place

An effect performs the sentence it lands on. Mark the sentences that carry a
claim, a turn, or a name; the rest stays clean footage. Ask of each one: what
does this make the viewer believe or remember? If the answer is "it looks
cool", leave the shot alone.

| The sentence... | Effect |
|---|---|
| opens the video | `hookSettle` (the cold open is never a still frame) |
| names the idea in one or two words | `textBehind` |
| builds an argument over several seconds | `slowPush` |
| hits one emphasis word | `leanIn` |
| turns inward, quiet, or profound | `spotlight` |
| introduces a person or source | `nameTag` (the brand's lower third) |
| runs long with no other beat (shorts) | `followCam` under everything |

## Workflow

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
4. **Cut out** each window that has `textBehind` or `spotlight`:
   `node scripts/cutout.mjs <clip> --from <start> --to <end>` pads 0.3 s each
   side, snaps to frames, checks the frame count, and prints the `<video>` tag.
   CoreML on Apple Silicon is fast; CPU runs about 2 frames a second at 1080p,
   so start cut-outs in the background and keep building.
5. **Build** the layer stack from `references/effects.md`. Copy
   `runtime/th-effects.js` and the GSAP build from `node_modules/gsap/dist/`
   into the project's `assets/`. Call `TH.setup` once with the brand's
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
- One camera move at a time on `#th-camera`; `followCam` drives `#th-rig`, so
  it can run under pushes and punch-ins.
- One hard punch per sentence at most, and no two punch-ins within 4 s.
- Cut-outs come from the same edited file the plate plays, at the same frame
  rate. Re-run `cutout.mjs` after any re-cut.
- Keep shorts content inside the platform safe zone (`docs/SHORT-FORM.md`).
- Effects are drafts: the user watches the render before anything is posted.

## Provenance

The effect vocabulary follows public talking-head skills that circulated in
2026 (claude-video-effects, facecammaxxing, video-edit-skill, and
claude-video-skills). This skill is a fresh HyperFrames implementation; no code
or assets were copied. See `THIRD_PARTY_NOTICES.md`.
