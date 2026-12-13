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
    <div id="th-camera">               <!-- hook, pushes, punch-ins: scale around the face -->
      <video id="th-plate" src="assets/edited.mp4" muted playsinline
             data-start="0" data-duration="62.4" data-track-index="0"></video>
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
  <div id="th-front">                   <!-- tags, captions, logo: never moved by the camera -->
    <div id="tag-gudasol" class="clip th-tag" data-start="3.0" data-duration="4.0" data-track-index="3">
      <div class="th-chip">GUDASOL</div>
      <div class="th-line">Founder, Aquarius Academy</div>
    </div>
  </div>
  <audio id="voice" src="assets/edited.mp4" data-start="0" data-duration="62.4" data-track-index="9" data-volume="1"></audio>
</div>
```

```css
#root { position: relative; overflow: hidden; }
#th-rig, #th-camera { position: absolute; inset: 0; }
#th-plate, .th-subject { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
#th-grade, #th-dim, #th-behind, #th-subjects, #th-over, #th-front { position: absolute; inset: 0; }
#th-grade { clip-path: inset(0 100% 0 0); }
#th-dim, #th-glow { opacity: 0; }
#th-glow { position: absolute; border-radius: 50%;
  background: radial-gradient(circle, rgba(75,0,130,.55) 0%, rgba(32,24,72,.35) 45%, rgba(32,24,72,0) 70%); }
.th-word { font-family: "Bebas Neue", sans-serif; font-size: 300px; color: #FFD700; letter-spacing: .02em; }
```

The plate and cut-outs must share `object-fit` and size. Give every timed
element a stable `id`. Keep `#root` free of `data-start` when it holds an
inline video.

## Script

Load order: GSAP, `face-track.js`, `th-effects.js`, then the timeline.

```html
<script src="assets/gsap.min.js"></script>
<script src="assets/face-track.js"></script>
<script src="assets/th-effects.js"></script>
<script>
  const tl = gsap.timeline({ paused: true });
  TH.setup({ width: 1920, height: 1080, intensity: 'bold', safeTop: 60 });
  TH.hookSettle(tl, { start: 0 });
  TH.nameTag(tl, { el: '#tag-gudasol', start: 3.0, end: 7.0 });
  TH.slowPush(tl, { start: 7.4, end: 11.6 });
  TH.textBehind(tl, { el: '#w-oneness', start: 12.1, end: 14.5 });
  TH.spotlight(tl, { start: 20.2, end: 26.0 });
  TH.leanIn(tl, { at: 31.42 });               // the emphasis word's start time
  tl.set({}, {}, 62.4);                        // pin the timeline to the film's length
  window.__timelines = window.__timelines || {};
  window.__timelines['main'] = tl;
</script>
```

## Effects

### hookSettle `{ start = 0, from, duration }`
Opens punched in on the face and settles to the full frame. Use on the first
shot of every short; on long-form, on the cold open only.

### slowPush `{ start, end, to }`
Pushes toward the face across a sentence that builds, then releases in the
last third of a second or so. Pick sentences of 3 to 8 s.

### leanIn `{ at, to, attack, hold, release }`
A punch on one emphasis word, starting 2 frames before `at`. Keep it to words
that carry the sentence: a number, a name, a turn ("but", "never").

### followCam `{ start, end, scale, strength }`
A partial, smoothed drift with the speaker on `#th-rig`. It never exposes an
edge (the rig is scaled up by `scale`). Shorts: under the whole film. Long-form:
skip it, or keep strength at 0.3 or less.

### textBehind `{ el, start, end, place, overlap, advance, margin, exitStyle }`
A word rising from behind the speaker. Needs a cut-out covering
`start - 0.3` to `end + 0.3`.
- `place: 'above'` puts the baseline just under the head top so the head
  covers only the bottoms of the letters. Needs headroom: most 9:16 framings.
- `place: 'wall'` sets it across the frame at eye height. A phrase splits
  around the head (first half left, rest right, hair in the gap). Most 16:9
  framings land here.
- `place: 'auto'` (default) picks `above` when it fits below `safeTop`.
- The word shrinks to fit inside a 5% margin. `advance` is the average
  character width in em (0.45 suits Bebas Neue; use ~0.6 for wide faces).
- `exitStyle: 'blow'` (viral) grows the word past the camera as it blurs out;
  the default sinks it back behind the speaker.

### spotlight `{ start, end, dim, ramp, glow }`
Dims the room around the speaker and lights a glow behind the head. Needs a
cut-out for the window so the speaker stays fully lit. Use for the quiet,
inward line, once or twice a video.

### nameTag `{ el, start, end }`
Wipes a `.th-chip` open and lifts a `.th-line` under it. Style and place it
with the brand's lower-third spec; it sits in `#th-front`, so the camera never
moves it.

### lockedOn `{ start, end, label, zoom }`
Corner brackets snap onto the face from oversize, ride it, and the camera
pushes in. `label` is a chip under the chin (style `.th-lock-label`). Use for
"this person", "me", or a name. Uses `#th-camera`.

### freezeFrame `{ el, start, end }`
The shot freezes, the room greys, and the speaker pops 4% with a white sticker
outline, then a slow push holds it alive. Make the images with
`node scripts/freeze-still.mjs <clip> --at <s>` and paste the printed
`.th-freeze` block (still, cut-out, optional `.th-freeze-label`) into
`#th-over`. The voice keeps playing, so freeze on a pause or a short label
line, 2 to 3 s.

### orbit `{ el, start, end, turns, radius, size }`
Cards circle the head: in front under the chin, behind the head at the top.
Author `.th-orbit-card` children inside `el` in `#th-behind`; the helper clones
them into `#th-over`. Needs a cut-out. Use for "all of these", a set of
tools, or the user's own art.

### statCard `{ el, start, end, value, prefix, suffix, decimals, side }`
A glass card beside the head (the roomier side unless `side` is given) whose
`.th-value` counts up for half a second and lands exactly on `value`. One hero
number, at least 4% of frame height. Author it in `#th-front`.

### checklist `{ el, start, end, ticks, side }`
A card beside the head whose `.th-item` rows light and tick (`.th-box`) at
the seconds in `ticks`, each on its spoken word. Author it in `#th-front`.

### overShoulder `{ el, start, end, zoom }`
The camera pushes toward a card hung on the wall at head height, its corner
tucked behind the speaker's head and shoulder. Author the card in
`#th-behind`. Needs a cut-out. Use for before/after or a proof the speaker
gestures to.

### gradeSwipe `{ start, end, look, before }`
The plate goes flat, then a white line wipes the graded look across the frame.
Uses `#th-grade` (a `backdrop-filter` overlay). For "before and after" or a
mood turn.

### silhouetteIntro `{ start, hold, reveal, color }`
The speaker opens as a black silhouette on a gold plate, then the room and
their colour come up over about a second. Needs a cut-out from 0 s. Use as the
first shot of a video or section.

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
