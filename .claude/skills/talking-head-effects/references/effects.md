# Layer stack and effect calls

## Layer stack

One stack serves every effect. The plate and every cut-out sit inside the same
camera wrapper, so pushes and the follow-cam move them together and the
cut-out stays registered on the plate. Wrappers are non-timed `div`s (GSAP
animates them, never the `<video>`). Videos are muted; the voice is a sibling
`<audio>`.

```html
<div id="root" data-composition-id="main" data-duration="62.4" data-width="1920" data-height="1080">
  <div id="th-rig">                    <!-- follow-cam: x, y -->
    <div id="th-camera">               <!-- jump zooms, pushes, camera keyframes -->
      <div id="th-room">                <!-- room effects move or filter only the background -->
        <video id="th-plate" src="assets/edited.mp4" muted playsinline
               data-start="0" data-duration="62.4" data-track-index="0"></video>
      </div>
      <div id="th-grade"></div>         <!-- gradeSwipe: graded look, wiped in -->
      <div id="th-dim"></div>           <!-- spotlight: darkens the room -->
      <div id="th-glow"></div>          <!-- spotlight: brand glow behind the head -->
      <div id="th-behind">              <!-- words and cards behind the speaker -->
        <div id="w-oneness" class="clip th-word" data-start="12.1" data-duration="2.4" data-track-index="1">ONENESS</div>
      </div>
      <div id="th-subjects">            <!-- from scripts/cutout.mjs; one per window that needs one -->
        <video id="th-subject-11-80" class="th-subject" src="assets/cutouts/subject-11.80.webm" muted playsinline
               data-start="11.800" data-duration="3.000" data-track-index="2"></video>
      </div>
      <div id="th-over"></div>          <!-- over the speaker, in the picture: brackets, orbit fronts, freezes -->
    </div>
  </div>
  <div id="th-front">                   <!-- cards, captions, logo: never moved by the camera -->
    <div id="stat-age" class="th-glass"><div class="th-value">0</div><div class="th-label">years old</div></div>
  </div>
  <audio id="voice" src="assets/edited.mp4" data-start="0" data-duration="62.4" data-track-index="9" data-volume="1"></audio>
</div>
```

Load the default look from `runtime/th-effects.css` (copy it into `assets/`).
It positions the layers and styles every card, chip and word in Bebas Neue
with Open Sans for body text, through CSS variables (`--th-accent`,
`--th-display`, `--th-body`, ...) a brand can override. The plate and cut-outs
must share `object-fit` and size. Give every timed element a stable `id`. Keep
`#root` free of `data-start` when it holds an inline video.

## Script

Load order: GSAP, `face-track.js`, `th-effects.js`, then the timeline.

```html
<link rel="stylesheet" href="assets/th-effects.css" />
<script src="assets/gsap.min.js"></script>
<script src="assets/face-track.js"></script>
<script src="assets/th-effects.js"></script>
<script>
  const tl = gsap.timeline({ paused: true });
  TH.setup({ width: 1920, height: 1080, intensity: 'bold', safeTop: 60,
             settings: { jump: { to: 1.4 }, word: { enter: 0.6 } } });
  TH.textBehind(tl, { el: '#w-oneness', start: 12.1, end: 14.5 });
  TH.jumpZoom(tl, { at: 18.3, hold: 2.2 });       // the teaching line
  TH.statCard(tl, { el: '#stat-age', start: 22.0, end: 25.0, value: 16 });
  TH.spotlight(tl, { start: 30.2, end: 36.0, keys: [
    { at: 30.2, dim: 0, glow: 0 },
    { at: 31.0, dim: 0.5, glow: 0.6, ease: 'sine.inOut' },
    { at: 34.0, dim: 0.85, glow: 1, size: 1.2, ease: 'power2.inOut' },
    { at: 36.0, dim: 0, glow: 0, ease: 'cut' } ] });
  tl.set({}, {}, 62.4);                            // pin the timeline to the film's length
  window.__timelines = window.__timelines || {};
  window.__timelines['main'] = tl;
</script>
```

## Settings and keyframes

- **Intensity** picks a preset: `calm`, `bold` (Aquarius default), `viral`.
- **`settings`** in `TH.setup` refines any preset value for the whole project,
  by group: `push`, `jump`, `follow`, `word`, `spot`, `lock`, `freeze`,
  `orbit`, `card`, `swipe`, `sil`, `photo`, `stack`, `point`, `pics`, `tier`,
  `diagram`, `tour`, `dolly`, `rack`, `parallax`, `isolate`, `aura`, `pulse`,
  `sweep`, `knock`.
  `TH.settings()` returns the values in force; paste them into VERIFY.md.
- **Per call**, any option overrides both: `TH.jumpZoom(tl, { at: 9, to: 1.5 })`.
- **Keyframes are the house default for camera moves.** Reach for
  `zoomTour` (glide to each thing, ring it, label it) or `TH.camera` before a
  preset push; use `jumpZoom` for the teaching cut and `slowPush` only when a
  single straight push is the whole idea.
- **`TH.camera(tl, keys)`** keyframes the camera by hand. Each key is
  `{ at, zoom, point: [x, y], ease }`; `point` defaults to the face, `ease:
  'cut'` jumps, any GSAP ease moves from the previous key. The camera always
  scales around the point without exposing an edge.
- **`TH.keys(tl, target, keys)`** keyframes any element or layer:
  `{ at, ...css or transform values, ease }`, with `'cut'` for a jump.
- `spotlight` takes `keys` of `{ at, dim, glow, size, ease }`.
- One camera owner at a time on `#th-camera`: `jumpZoom`, `slowPush`,
  `camera`, `zoomTour`, `lockedOn`, `overShoulder`, `dollyZoom` and
  `parallaxPush` must not overlap. `followCam` drives
  `#th-rig` and can run under them.

## Effects

### Camera

#### jumpZoom `{ at, hold, to, point, free }`
A hard cut in on the face, held 1.5 to 3 s, then a hard cut back. No
transition. Use on the line that teaches the point. `free: true` lifts the
1.5 to 3 s limit.

#### slowPush `{ start, end, to, endMode }`
Pushes toward the face across a building sentence. No zoom-out: at `end` it
jumps back to the full frame (`endMode: 'jump'`, default), or stays pushed in
for the cut that follows (`endMode: 'hold'`).

#### followCam `{ start, end, scale, strength }`
A partial, smoothed drift with the speaker on `#th-rig`. Shorts: under the
whole film. Long-form: skip it, or keep strength at 0.3 or less.

### Behind the speaker (each needs a cut-out for its window)

#### textBehind `{ el, start, end, place, overlap, advance, margin, exitStyle }`
A word rising from behind the speaker.
- `place: 'above'` puts the baseline just under the head top so the head
  covers only the bottoms of the letters. Needs headroom: most 9:16 framings.
- `place: 'wall'` sets it across the frame at eye height. A phrase splits
  around the head (first half left, rest right, hair in the gap). Most 16:9
  framings land here.
- `place: 'auto'` (default) picks `above` when it fits below `safeTop`.
- The word shrinks to fit inside a 5% margin. `advance` is the average
  character width in em (0.45 suits Bebas Neue; use ~0.6 for wide faces).
- `exitStyle: 'blow'` grows the word past the camera as it blurs out; the
  default sinks it back behind the speaker.

#### wordStack `{ el, start, end, at, max, side }`
Big words pop in behind the speaker the moment each is said, alternating left
and right of the head and stacking down, up to `max` (3) on screen. Author
`.th-stack-word` children in `el` (in `#th-behind`); `at` lists each word's
second. When one side has less than half the room of the other, every word
stacks on the roomy side (`side` forces one). For a list of short words.

#### photoBehind / mediaBehind `{ el, start, end, at, side, aspect }`
Proof photos or video clips pop in behind the head, one per beat, each
replacing the last with a hard cut. Author `.th-photo` children in `el` (in
`#th-behind`): an `img.th-photo`, or for video a non-timed wrapper holding a
muted timed video (the wrapper animates, HyperFrames plays the video):

```html
<div id="media-1">
  <div class="th-photo"><video id="broll-launch" src="assets/launch.mp4" muted playsinline
       data-start="31.2" data-duration="3.0" data-track-index="3"
       style="width:100%;height:100%;object-fit:cover"></video></div>
</div>
```

A wrapper is sized by `aspect` (default 16/9). Use for titles, events, press,
places, the product in action: real images and footage only.

#### spotlight `{ start, end, dim, ramp, glow, radius, keys }`
Dims the room around the speaker with a glow behind the head. Keyframe it
with `keys` (see above) to build, breathe, or hand over to another effect.

#### orbit `{ el, start, end, turns, radius, size }`
Cards circle the head: in front under the chin, behind the head at the top.
Author `.th-orbit-card` children in `el` (in `#th-behind`); the helper clones
them into `#th-over`. For "all of these" or a set of the academy's art.

#### overShoulder `{ el, start, end, zoom }`
The camera pushes toward a card hung on the wall at head height, its corner
tucked behind the speaker's head and shoulder. Author the card in
`#th-behind`. For before/after or proof the speaker gestures to.

#### silhouetteIntro `{ start, hold, reveal, color }`
The speaker opens as a black silhouette on a gold plate, then the room and
their colour come up. Needs a cut-out from `start`. A video or section opener.

### Over the speaker

#### lockedOn `{ start, end, label, zoom }`
Corner brackets snap onto the face from oversize, ride it, and the camera
pushes in. `label` is a Bebas chip under the chin. For "me", "this person",
or a name.

#### freezeFrame `{ el, start, end }`
The shot freezes, the room greys, and the speaker pops 4% with a white
sticker outline, then a slow push holds it alive. Make the images with
`node scripts/freeze-still.mjs <clip> --at <s>` and paste the printed
`.th-freeze` block into `#th-over`. The voice keeps playing: freeze on a pause
or a short label line, 2 to 3 s.

#### pausePoint `{ el, start, end, side, color, diagram }`
A freeze frame with a hand-drawn arrow that draws itself from the freeze's
`.th-freeze-label` to the speaker. Same images as `freezeFrame`. For "this is
the moment" or naming what the speaker is doing. Pass `diagram` (the options
of `TH.diagram` below, without times) to build a diagram under the label
while the frame is frozen.

#### diagram `{ start, end, nodes, links, points, panel, side, top, layer }`
A hand-drawn diagram builds itself beside the speaker in gold strokes:
- `nodes: [{ id, text, def, x, y, at }]`: a box draws its outline, its Bebas
  label fades up, and `def` (a short definition) appears under it. `x`, `y`
  run 0 to 1 inside the panel.
- `links: [{ from, to, label, at, curve }]`: arrows between boxes.
- `points: [{ from, to, at }]`: arrows from a box to `'face'`, to another
  box id, or to any `[x, y]` in the frame (a hand, an object).
The panel defaults to the roomier side of the head; the build squeezes to fit
the first 70% of the window. Lives in `#th-front` (`layer` to change).

#### pictureStack `{ el, start, end, focusAt, pick, side, grow }`
A loose stack of pictures floats beside the head, drifting; at `focusAt` the
`pick` picture comes forward and grows while the rest dim. Author `.th-pic`
children (each wrapping an `img`) in `el`, in `#th-behind` or `#th-front`.

### Cards in front (`#th-front`, all Bebas)

#### statCard `{ el, start, end, value, prefix, suffix, decimals, side }`
A glass card beside the head whose `.th-value` counts up for half a second and
lands exactly on `value`, with a `.th-label` line. One hero number.

#### checklist `{ el, start, end, ticks, side }`
A card whose `.th-item` rows light and tick (`.th-box`) at the seconds in
`ticks`, each on its spoken word. Title in an `h3`.

#### tierList `{ el, start, end, items, tiers, title, width, side }`
A glass tier list beside the head (S to D, labels in a gold-to-violet ramp,
dark chips with a gold edge that size to their text) with an optional Bebas
`title`. Each item `{ text, tier, at, land }` pops up when named and drops
into its tier when the verdict lands. `el` is an empty container in
`#th-front`; the panel, rows and chips are built for you.

### Look

#### gradeSwipe `{ start, end, look, before }`
The plate goes flat, then a white line wipes the graded look across the frame.
Uses `#th-grade`. For "before and after" or a mood turn.

### Keyframed highlights

#### zoomTour `{ start, end, stops, zoom, glide, ease }`
The house default for "look at this". The camera glides to each stop
`{ at, point: 'face' | [x, y], zoom, ring, size, label }`, a gold ring draws
around it with an optional Bebas label, and the camera cuts wide at `end`.
Use for a hand, a prop, a screen, then back to the face.

### Room effects (need `#th-room` and a cut-out for the window)

#### dollyZoom `{ start, end, amount, ease, point }`
The camera cuts in on the speaker, who then holds while the room slides in
behind them (`amount` < 0 slides it out). Vertigo for a realisation.

#### rackFocus `{ start, end, blur, ramp, stay, keys }`
The room drifts out of focus behind a sharp speaker and racks back (or
`stay`s). Keyframe the blur with `keys: [{ at, blur, ease }]`.

#### parallaxPush `{ start, end, to, depth, ease, point }`
A hard push (bold: 1.3) where the room counter-shrinks (0.8, never below the
frame), so the speaker clearly comes forward out of the background.

Both `dollyZoom` and `parallaxPush` grow the speaker from a point low on the
body, so the cut-out covers the smaller speaker still in the plate. After any
change to `point`, snapshot the end of the push and look beside the waist,
knees and shoulders for a second pair.

#### colorIsolate `{ start, end, ramp, contrast, dim }`
The room drains to black and white; the speaker stays in colour.

### Energy (need a cut-out)

#### auraGlow `{ start, end, size, ramp, breath, color }`
A gold glow outlines the speaker and breathes. For energy, presence, light.

#### pulseRing `{ at, count, gap, life, reach }`
Gold rings ripple out from behind the head on a key word (`at` may be a list).

#### lightSweep `{ at, duration, transition, cut, wash }`
Two uses:
- **Transition (preferred):** `transition: true` puts a wide, bright gold band
  across the whole frame in front of everything, with a warm lift that ramps
  up to the cut and back down. Set `at` to the cut; the band is mid-frame
  exactly then. `cut` (0.7 s) is the time each side; `wash` (0.45) the lift.
  Use it on section changes and jump cuts between topics. No cut-out needed.
- **Behind the speaker:** without `transition`, a narrow sheen crosses the
  room behind the speaker for a reveal or an "it clicked" line (needs a
  cut-out).

### Type and frame

#### videoInText `{ el, start, end, hold, through, advance }`
The frame goes black except a giant word that shows the video through its
letters, then the word grows and dissolves into the full picture. Author
`<div id="knock-1" class="th-knockout">EDIT</div>` in `#th-over`. A strong
opener or section turn; one word, under 8 letters.

## 9:16 from 16:9 source

Make the vertical plate first, then track and cut out that file, so the track,
the cut-outs, and the composition share one frame. Centre the crop on the
face: read the average `cx` from a track of the landscape file, then crop.

```bash
node scripts/track-face.mjs assets/edited.mp4 --out assets/face-track-16x9
# cx = average cx share; x = round(cx * W - 9/16 * H / 2), clamped to 0..W - 9/16 * H
ffmpeg -i assets/edited.mp4 -vf "crop=ih*9/16:ih:<x>:0,scale=1080:1920" -c:a copy assets/vertical.mp4
node scripts/track-face.mjs assets/vertical.mp4 --out assets/face-track
```
