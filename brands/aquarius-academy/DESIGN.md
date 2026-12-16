# Aquarius Academy: Visual Identity

Brand pack for Gudasol's Aquarius Academy edits (long-form courses and
short-form clips). Every composition for an Aquarius Academy video traces its
palette, type, logo, captions, and motion back to this file.

Ground truth comes from three places, all in `~/Dropbox/htdocs/Gudasol-AI-Clone`:

- The academy's own course video, "A Course on Universal Consciousness"
  (`Aquarius Academy/sources/kk2RGJZXyvk.mp4`): yellow Bebas title chips with
  white side ticks, white Open Sans subtitles, deep-space nebula plates.
- `render-styles.json` and `Aquarius Academy/config.json`: the shorts renderer's
  `aquarius-short` look (Bebas Neue, upper case, yellow chip, 3 words, AA logo).
- `Token Images/AA-Logo[PurpleInCircle][WhiteBG][1.4][*].png`: the mark.

## Style Prompt

Aquarius Academy is a free school for universal consciousness. Frames feel like
a calm lecture held in deep space: near-black starfields washed with indigo
nebula, one bright gold chip carrying the key idea in tall Bebas capitals, and a
clean white line of Open Sans underneath. Gold is the only loud color. Purple
belongs to the space and the logo. Motion breathes: soft rises, slow drifts, no
snapping or shaking. The mood is wonder with clarity, a teacher pointing at the
sky, not a hype reel.

## Colors

| Token | Hex | Role |
|---|---|---|
| `--aa-space` | `#111013` | Primary background. Sampled from the course title plates. |
| `--aa-nebula` | `#201848` | Nebula wash, radial glows behind focal elements. |
| `--aa-indigo` | `#4B0082` | Logo disc. Panels and rules that need a brand color. |
| `--aa-gold` | `#FFD700` | THE accent. Caption chips, title chips, key numbers. |
| `--aa-ink` | `#000000` | Text on gold. |
| `--aa-white` | `#FFFFFF` | Subtitles, captions on dark, chip side ticks. |
| `--aa-mist` | `#B9B4D6` | Secondary/meta text on dark (credits, URLs, timestamps). |

The course video's encoded gold reads `#E3C826`. Treat that as compression
drift; author in `#FFD700`, the value the shorts renderer already uses.

## Typography

Both families are installed in `~/Library/Fonts` and on Google Fonts.

- **Bebas Neue Regular** (`BebasNeue Regular.otf`): titles, title chips,
  captions, lower-third names, section numbers. Always upper case. Tracking 0
  to +0.02em. Bebas Neue Bold is allowed for short-form captions only.
- **Open Sans Bold 700**: subtitles under a chip, lower-third roles, CTA lines.
  Sentence or title case, never all caps.
- **Open Sans Regular 400**: body copy, credits, source attributions, URLs.

House pattern: Bebas chip on top, Open Sans Bold line below, centered.

## Logo

- File (1920 px master): `Gudasol-AI-Clone/Token Images/AA-Logo[PurpleInCircle][WhiteBG][1.4][1920].png`
- File (small): `Gudasol-AI-Clone/Token Images/AA-Logo[PurpleInCircle][WhiteBG][1.4][512].png`
- White double "A" on an indigo `#4B0082` disc. Copy into the project's
  `assets/` (gitignored) before building.
- **Every video shows this logo in a corner, unaltered.** The Gudasol-AI-Clone
  license requires an unadulterated repo logo in a corner of any video that
  uses Gudasol's likeness: no cropping, recoloring, transparency, distortion,
  or covering. Do not reuse the translucent white watermark from the 2019
  course; it is not one of the licensed files.
- Placement:
  - Shorts (1080x1920): top-right, 164 px diameter, 36 px from the top and
    right edges. Matches the current `make_shorts.py` renders.
  - Long-form (1920x1080): bottom-right, 120 px diameter, 48 px inset. Hide it
    only under the end card, where the logo appears full size.
- Clearspace: a quarter of the logo diameter on every side. Captions and
  cards never touch it.

## Captions

| | Long-form 16:9 | Short-form 9:16 |
|---|---|---|
| Font | Bebas Neue Regular | Bebas Neue Regular (`bebas-neue`) |
| Case | Upper | Upper |
| Words on screen | Up to 3 | Up to 3 |
| Look | `yellow-chip`: black ink on `#FFD700`, white 6 px side ticks | same |
| Size | 64 px cap height | 92 px cap height |
| Place | Chip center at 86% of frame height (`youtube`) | 220 px above the bottom (`bottom-safe`) |
| Frame | Native | `face-follow`; `letterbox` on fractal art when no face holds |

- Chip padding: 0.25em vertical, 0.45em horizontal. Ticks sit 10 px outside the
  chip, full chip height. No rounded corners.
- Captions appear on the word's start time, hold until the group ends, and cut
  (no fade) to the next group.
- Source-read audiobooks (Plato and similar) already carry burned-in text. Do
  not stack captions on top of burned-in text; crop the text out or skip
  captions for that segment.

## Title card (section marker)

The signature frame from the course. Use for every section change.

- Background: `--aa-space` with a nebula plate or a radial `--aa-nebula` glow.
- Gold Bebas chip with white side ticks, centered at 14% from the top
  (long-form) or 30% (shorts). Text is the section name, 2 to 4 words.
- Open Sans Bold white subtitle 24 px below the chip.
- Optional section number in Bebas `--aa-mist` above the chip ("PART 2").
- Hold at least 2.5 s. Educational speech needs room.

## Lower third

- Bottom-left, left edge at 96 px, baseline at 84% of frame height (long-form).
  Shorts: centered, top edge at 62% so it clears the caption band.
- Line 1: name in a gold Bebas chip with the white left tick only.
- Line 2: role or source in Open Sans Bold white on a `rgba(17,16,19,0.72)`
  strip, same left edge as the chip.
- Use for: Gudasol at first appearance ("GUDASOL" / "Founder, Aquarius
  Academy"), quoted authors, and source credits for clipped material
  ("Plato, Crito" / "Read by Lewis Kirk").
- Hold 4 s, then exit with the scene or a 0.4 s fade.

## Intro (long-form only, 3 s)

1. 0.0 s: `--aa-space` with a slow nebula drift (scale 1.00 to 1.04 over the
   full intro, `sine.inOut`).
2. 0.2 s: logo rises in from 92% scale and 0 opacity, `back.out(1.4)`, 0.6 s.
3. 0.7 s: "AQUARIUS ACADEMY" in Bebas white, 0.08 s stagger per letter,
   `power3.out`.
4. 1.2 s: "aquarius.academy" in Open Sans Regular `--aa-mist`, fade up.
5. 2.6 s: blur crossfade, 0.4 s, into the cold open or first speaker shot.

Shorts get no intro. They open on the hook with the caption already running.

## Outro

- Long-form end card, 20 s (YouTube end-screen window): `--aa-space` plate,
  logo 240 px centered at 28% height, gold chip "KEEP LEARNING", Open Sans Bold
  line "Free courses at aquarius.academy". Leave two 16:9 end-screen slots
  (each 640x360) clear at 55% height, left and right.
- Shorts end, 2 s: gold chip with the ask from the clip's strategy (`ask`,
  `viral`, or `cloud`), Open Sans Bold "aquarius.academy" below. Logo stays in
  its corner.

## Backgrounds and B-roll plates

- Deep-space nebula stills and loops (the course look) for title cards and
  end cards.
- `Gudasol-AI-Clone/Gudasol Sacred Geometry Art/` and `Gudasol Fractal Art/`
  for letterbox fills and concept cutaways.
- Grades already in `tools/effects.py`: prefer `cool` for space material and
  `lift-contrast` for talking head. Use `warm` only on warm-toned footage.

## Motion Rules

- Entrances only; transitions handle exits (house rule).
- Eases: `power3.out` and `back.out(1.4)` for entrances, `sine.inOut` for
  ambient drifts, `power2.inOut` for transitions. At least two eases per scene.
- Durations: chips 0.35 to 0.5 s, titles 0.6 to 0.8 s, drifts 3 to 6 s.
- Text stagger: 0.06 to 0.08 s per letter for Bebas titles, 0.15 s per word for
  Open Sans lines.
- Transitions: blur crossfade (0.4 to 0.6 s) is primary; a slow push (0.5 s)
  for list beats. No whip pans, glitches, or shakes.
- Pacing: let a concept land. One card per idea, held for at least the full
  spoken phrase.

## Talking-head effects

Use the `talking-head-effects` skill at intensity `bold`. Douglas picked these
after three effect demos. Effects underline an idea and get out of the
way; they never shake or glitch.

| How often | Effects |
|---|---|
| Default camera | Keyframes: `zoomTour` for "look at this" and `TH.camera` keys for any other move. Presets only for the `jumpZoom` teaching cut. |
| Frequently | `textBehind` (every key concept), `wordStack`, `photoBehind` / `mediaBehind` (photos or video clips behind the head) |
| Regularly | `jumpZoom` (the teaching line), `dollyZoom` (the realisation; a favourite), `lockedOn`, `freezeFrame`, `pausePoint` (with a `diagram` to explain how parts connect), `orbit`, `pictureStack`, `statCard`, `checklist`, `tierList` |
| Transitions | `lightSweep` with `transition: true` on every section or topic change |
| Sometimes | `silhouetteIntro`, `slowPush` (ends zoomed in or jumps back, never zooms out), `spotlight` (keyframed), `overShoulder`, `rackFocus`, `parallaxPush` (bold settings, so it reads), `colorIsolate`, `auraGlow`, `pulseRing`, `lightSweep` behind the speaker, `videoInText` (section openers) |
| Available, not yet reviewed | `gradeSwipe`, `followCam` (shorts only) |
| Removed | the hook settle-zoom, the punch-in on a word, the animated name tag, and cinema bars. Use `jumpZoom` instead of a punch-in. The static lower third above still applies. |

- Words behind the head: Bebas Neue, `--aa-gold`, 1 to 2 words naming the
  concept ("ONENESS", "INNER LIGHT"). They sink back behind the speaker as
  their exit.
- Jump zoom: a hard cut in to 1.35, held 1.5 to 3 s, hard cut back.
- Cards (`statCard`, `checklist`, `tierList`, `overShoulder`): `rgba(17,16,19,.55)`
  glass, all text in Bebas Neue, numbers and headings in gold.
- `spotlight`: dim the room with the `--aa-indigo` / `--aa-nebula` glow behind
  the head, keyframed to build on the inward line.
- `orbit` and `pictureStack`: the academy's fractal and sacred geometry art.
  `photoBehind` / `mediaBehind`: real photos and footage only.
- `tierList`: the glass panel with a Bebas title and the gold-to-violet tier
  ramp from `th-effects.css`.
- `diagram`: gold hand-drawn strokes, Bebas box labels, Open Sans definitions.
- Long-form: at most one effect per spoken idea, apart from `textBehind`.
  Shorts: first effect between 1.5 and 3.5 s, at most 4 per 12 s.
- Not for this brand: speed ramps, stamps, glitches, confetti, and social-UI
  mockups (comment boxes, Follow buttons, message pop-ups).

## Copy

Titles, chips, and descriptions follow
`Gudasol-AI-Clone/Clips Tech Reference /references/style-rules/core.md`:
active voice, specific nouns, no adverbs, no em dashes, no "not X, it's Y",
no rhetorical-question hooks.

## What NOT to Do

1. No logo changes. Never recolor, fade, crop, outline, or cover the AA disc.
2. No second loud accent. Gold is the only highlight; no neon green, pink, or
   cyan graphics. (The green line grid on the warm-graded Plato shorts is off
   brand.)
3. No fonts outside Bebas Neue and Open Sans. No Arial, Helvetica, Inter, or
   system defaults.
4. No full-frame linear gradients on dark (H.264 banding). Use a nebula plate
   or a localized radial glow. Write `rgba(17,16,19,0)`, not `transparent`.
5. No lower-case Bebas, and no all-caps Open Sans.
6. No captions over burned-in source text or over the speaker's face.
7. No `Math.random()` or `Date.now()`; seed any starfield.
8. No fast sizzle pacing. This is a school.
