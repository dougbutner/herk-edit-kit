// Pure helpers for talking-head effects: turn sparse face boxes into a smooth
// per-frame track, and answer layout questions (where is the head top, where
// should a camera push centre, where can a word sit behind the head).
//
// Boxes come from `hyperframes measure face`: [x, y, w, h] as shares of the
// frame, where the box is the Haar frontal-face box (brows to chin). The hair
// line sits roughly a third of a box height above it.

export const HAIR_ABOVE_BOX = 0.35;

/** Keep only samples that found a face, sorted by time. */
export function cleanSamples(boxes) {
  return (boxes || [])
    .filter((b) => Array.isArray(b?.box) && b.box.length === 4 && b.box.every(Number.isFinite))
    .map((b) => ({ t: Number(b.t), x: b.box[0], y: b.box[1], w: b.box[2], h: b.box[3] }))
    .filter((s) => Number.isFinite(s.t))
    .sort((a, b) => a.t - b.t);
}

/**
 * Drop false detections. A cascade sometimes boxes a patterned shirt or a hand
 * for one sample; smoothing would then drag the camera toward it. A sample is
 * dropped when its centre or size is far from the median of its neighbours
 * (about 1.25 s either side at the default 4 samples a second).
 */
export function rejectOutliers(samples, { reach = 5, maxShift = 0.35, maxResize = 0.3 } = {}) {
  if (samples.length < 5) return samples;
  const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
  const kept = samples.filter((s, i) => {
    const near = samples.slice(Math.max(0, i - reach), i + reach + 1);
    const h = median(near.map((n) => n.h));
    const w = median(near.map((n) => n.w));
    const cx = median(near.map((n) => n.x + n.w / 2));
    const cy = median(near.map((n) => n.y + n.h / 2));
    return Math.abs(s.x + s.w / 2 - cx) <= maxShift * 2 * w
      && Math.abs(s.y + s.h / 2 - cy) <= maxShift * h
      && Math.abs(s.h - h) <= maxResize * h;
  });
  return kept.length ? kept : samples;
}

/** Linear interpolation of a sample at time t (clamped at the ends). */
export function sampleAt(samples, t) {
  if (!samples.length) return null;
  if (t <= samples[0].t) return { ...samples[0], t };
  const last = samples[samples.length - 1];
  if (t >= last.t) return { ...last, t };
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const k = (t - a.t) / (b.t - a.t || 1);
  const mix = (p, q) => p + (q - p) * k;
  return { t, x: mix(a.x, b.x), y: mix(a.y, b.y), w: mix(a.w, b.w), h: mix(a.h, b.h) };
}

/**
 * Resample to a fixed rate and smooth with a centred moving average.
 * Detectors jitter a few pixels per frame; a camera that follows that jitter
 * reads as shaky, so the default window is half a second.
 * `cuts` lists the hard cuts in seconds: each shot is cleaned, interpolated and
 * smoothed on its own, so the face never drifts toward the next shot's framing.
 */
export function buildTrack(boxes, { duration, fps = 30, smoothSeconds = 0.5, cuts = [] } = {}) {
  const found = cleanSamples(boxes);
  const edges = [...cuts].filter((c) => c > 0).sort((a, b) => a - b);
  const shotOf = (t) => edges.filter((c) => t >= c - 1e-4).length;
  const shots = new Map();
  for (const s of found) shots.set(shotOf(s.t), [...(shots.get(shotOf(s.t)) || []), s]);
  for (const [k, list] of shots) shots.set(k, rejectOutliers(list));
  const samples = [...shots.values()].flat().sort((a, b) => a.t - b.t);
  if (!samples.length) throw new Error('No face found in any sampled frame.');
  const end = Number.isFinite(duration) ? duration : samples[samples.length - 1].t;
  const count = Math.max(1, Math.round(end * fps) + 1);
  const raw = [];
  for (let i = 0; i < count; i += 1) raw.push(sampleAt(shots.get(shotOf(i / fps)) || samples, i / fps));
  const half = Math.max(0, Math.round((smoothSeconds * fps) / 2));
  const shotIds = raw.map((_, i) => shotOf(i / fps));
  const frames = raw.map((_, i) => {
    let from = i;
    let to = i;
    while (from > 0 && i - from < half && shotIds[from - 1] === shotIds[i]) from -= 1;
    while (to < raw.length - 1 && to - i < half && shotIds[to + 1] === shotIds[i]) to += 1;
    const acc = { x: 0, y: 0, w: 0, h: 0 };
    for (let j = from; j <= to; j += 1) for (const key of Object.keys(acc)) acc[key] += raw[j][key];
    const n = to - from + 1;
    const f = { t: round(i / fps, 4) };
    for (const key of Object.keys(acc)) f[key] = round(acc[key] / n, 4);
    f.cx = round(f.x + f.w / 2, 4);
    f.cy = round(f.y + f.h / 2, 4);
    f.headTop = round(Math.max(0, f.y - HAIR_ABOVE_BOX * f.h), 4);
    f.chin = round(Math.min(1, f.y + f.h), 4);
    return f;
  });
  return { fps, duration: round(end, 4), sampled: samples.length, rejected: found.length - samples.length, seen: samples.map((x) => round(x.t, 3)), frames };
}

/** Frames of a track inside [t0, t1]. */
export function framesBetween(track, t0, t1) {
  return track.frames.filter((f) => f.t >= t0 - 1e-6 && f.t <= t1 + 1e-6);
}

/** Average face centre over a window: the camera's push target. */
export function focusBetween(track, t0, t1) {
  const span = framesBetween(track, t0, t1);
  const list = span.length ? span : [nearest(track, (t0 + t1) / 2)];
  const avg = (key) => list.reduce((s, f) => s + f[key], 0) / list.length;
  return { cx: round(avg('cx'), 4), cy: round(avg('cy'), 4), headTop: round(Math.min(...list.map((f) => f.headTop)), 4), chin: round(Math.max(...list.map((f) => f.chin)), 4) };
}

/** How far the head travels during a window, as a share of frame height. */
export function headTravel(track, t0, t1) {
  const span = framesBetween(track, t0, t1);
  if (span.length < 2) return 0;
  const ys = span.map((f) => f.headTop);
  const xs = span.map((f) => f.cx);
  return round(Math.max(Math.max(...ys) - Math.min(...ys), Math.max(...xs) - Math.min(...xs)), 4);
}

/**
 * Where to put a word behind the head so it stays readable.
 * The word's baseline sits just below the highest head top in the window, so
 * the head only covers the bottom of the letters. Returns the CSS `top` of a
 * line box with line-height 0.9 in pixels, or `null` when there is no room
 * above the head (then place the word beside the head or in front instead).
 */
export function behindWordTop(track, t0, t1, { fontSize, frameHeight, safeTop = 0, overlap = 0.15 } = {}) {
  const { headTop } = focusBetween(track, t0, t1);
  const headPx = headTop * frameHeight;
  const baselineFromTop = 0.72 * fontSize; // cap height ~0.72em for Bebas and most display faces
  const top = Math.round(headPx + overlap * fontSize - baselineFromTop);
  return top < safeTop ? null : top;
}

/** Camera values for GSAP: transform-origin in px that keeps the face still while scaling. */
export function pushOrigin(track, t0, t1, { width, height }) {
  const { cx, cy } = focusBetween(track, t0, t1);
  return { originX: Math.round(cx * width), originY: Math.round(cy * height) };
}

function nearest(track, t) {
  return track.frames.reduce((best, f) => (Math.abs(f.t - t) < Math.abs(best.t - t) ? f : best), track.frames[0]);
}

function round(v, places) {
  const m = 10 ** places;
  return Math.round(v * m) / m;
}
