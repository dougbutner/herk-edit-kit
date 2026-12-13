# Motion rules for talking-head effects

Measured numbers at 30 fps. `bold` is the Aquarius Academy default: clearly
visible moves, still smooth. `calm` suits quiet teaching; `viral` is opt-in for
hype shorts. The brand's DESIGN.md
wins where it is stricter. Several numbers were adapted from the MIT-licensed
facecammaxxing motion rules and claude-video-skills pacing rules (see
`THIRD_PARTY_NOTICES.md`).

## Intensity presets (in `runtime/th-effects.js`)

| Move | calm | bold | viral |
|---|---|---|---|
| Hook settle | 1.06 to 1.0 over 1.6 s, `power2.out` | 1.12 to 1.0 over 1.3 s, `power3.out` | 1.16 to 1.0 over 1.2 s, `cubic.out` |
| Slow push | to 1.05 across the sentence, `sine.inOut`, 0.8 s release | to 1.1, 0.6 s release | to 1.12, 0.5 s release |
| Lean-in (punch) | to 1.07 in 0.22 s, hold 0.6 s, back over 0.8 s | to 1.18 in 0.18 s with 3 px blur, back over 0.45 s | to 1.3 in 5 frames with 6 px motion blur, back in 6 frames |
| Follow-cam | scale 1.05, strength 0.5, a keyframe every 0.5 s | scale 1.08, strength 0.6, every 0.4 s | scale 1.1, strength 0.7, every 0.33 s |
| Word behind head | rises 0.35 em in 0.7 s `expo.out`; sinks out in 0.5 s | rises 0.45 em in 0.5 s; sinks out in 0.4 s | rises 0.5 em in 0.3 s; `blow` exit (grows past camera, blurs) |
| Spotlight | room to 60% dark, ramp 0.6 s | 72% dark, ramp 0.45 s | 75% dark, ramp 0.4 s |
| Name tag | chip wipes open 0.5 s `power3.out` | 0.4 s | 0.3 s |

The newer effects (`lockedOn`, `freezeFrame`, `orbit`, `statCard`,
`checklist`, `overShoulder`, `gradeSwipe`, `silhouetteIntro`) share one set of
timings, scaled 0.85x for calm and 1.2x for viral: lock-on zoom 1.2 (bold),
freeze push 1.06 with a 4% pop, cards arrive from 1.3x in 0.35 s, counters
land in 0.5 s, the grade wipe takes 1.1 s.

Override any value per call (`TH.leanIn(tl, { at: 12.3, to: 1.1 })`) or per
project (`TH.setup({ overrides: { lean: { to: 1.1 } } })`).

## Timing

- **Land decelerates, leave accelerates.** Entrances do most of their travel in
  the first 4 to 8 frames, then a soft tail (`expo.out`, `power3.out`). Exits
  ease in and leave (`power2.in`).
- **Land on the word.** An effect starts about 2 frames before its word; the
  helpers subtract 0.066 s for `leanIn`. Use `validate-beat-sync` style anchors:
  enter between 0.2 s after and 1.8 s before the word.
- **Nothing grows from zero.** Cards and tags arrive from slightly oversize,
  by unmasking, or by rising from behind the speaker.
- **Fades hide inside moves.** A pure fade, if any, lasts 2 to 4 frames.
- **Light ramps.** Any brightness change takes 12 to 30 frames. No flashes.
- **No dead frame in shorts.** A held shot keeps one living thing: a slow
  push, the follow-cam drift, a glow breathing. Long-form teaching may hold
  still; the speaker is the living thing.

## Density

- Shorts: first effect between 1.5 and 3.5 s (after the viewer has locked onto
  the face, before they swipe), at most 4 effects in any 12 s window.
- Long-form: at most one effect per spoken idea; leave whole paragraphs clean.
- One hard punch per sentence; no two punch-ins within 4 s.
- One lit thing per frame (three at most) and one accent colour.

## Layout

- Never cover the face (eyes to chin). Behind-head words show at least ~70% of
  every letter; the helper puts the baseline just under the head top.
- In 16:9 there is rarely room above the head: `textBehind` switches to `wall`
  and splits a phrase around the head. A single word on the wall needs to be
  at least three face-widths wide to read.
- A giant word is never cut by the frame edge; the helper shrinks it to fit
  inside a 5% margin. Prefer short words: 1 to 2 words, under 14 characters.
- Shorts keep the platform UI zones clear (`docs/SHORT-FORM.md`); the hero
  band is 400 to 1300 px of 1920.
- Hero numbers are at least 4% of frame height to read on a phone.

## Never ship

- An effect over the face, a word cropped by the frame, or a cut-out that
  slips against the plate.
- Corner brackets, timecodes, scene counters, or progress bars as decoration.
- Invented numbers or proof presented as real.

## Self-review after every render

1. Watch at real speed. For each effect: what is the hero, what does it say?
2. Any frame static too long (shorts), any light pop or flicker?
3. Any collision with the face, captions, logo, or platform zones?
4. Does each cut-out window start and end without a jump?
5. What would you still improve, in order of impact?
