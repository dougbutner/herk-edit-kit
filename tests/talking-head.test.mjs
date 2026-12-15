import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import vm from 'node:vm';
import { buildTrack, cleanSamples, rejectOutliers, sampleAt, focusBetween, headTravel, behindWordTop, pushOrigin, HAIR_ABOVE_BOX } from '../scripts/lib/face-track.mjs';

const root = resolve(import.meta.dirname, '..');
const boxes = [
  { t: 0, box: [0.45, 0.2, 0.15, 0.27] },
  { t: 1, box: null },
  { t: 2, box: [0.47, 0.22, 0.15, 0.27] },
  { t: 4, box: [0.43, 0.2, 0.16, 0.28] },
];

test('cleanSamples drops frames without a face and sorts by time', () => {
  const s = cleanSamples([boxes[2], boxes[1], boxes[0]]);
  assert.deepEqual(s.map((x) => x.t), [0, 2]);
});

test('sampleAt interpolates between samples and clamps at the ends', () => {
  const s = cleanSamples(boxes);
  assert.equal(sampleAt(s, 1).x.toFixed(3), '0.460');
  assert.equal(sampleAt(s, -1).x, 0.45);
  assert.equal(sampleAt(s, 9).x, 0.43);
});

test('buildTrack fills every frame, smooths, and derives head top and chin', () => {
  const track = buildTrack(boxes, { duration: 4, fps: 10, smoothSeconds: 0.4 });
  assert.equal(track.frames.length, 41);
  const f = track.frames[0];
  assert.ok(Math.abs(f.headTop - (f.y - HAIR_ABOVE_BOX * f.h)) < 1e-3);
  assert.ok(Math.abs(f.chin - (f.y + f.h)) < 1e-3);
  for (let i = 1; i < track.frames.length; i += 1) assert.ok(track.frames[i].t > track.frames[i - 1].t);
});

test('a false detection on a shirt is dropped, real head movement is kept', () => {
  const run = Array.from({ length: 12 }, (_, i) => ({ t: i / 4, box: [0.37 + i * 0.004, 0.29, 0.071, 0.126] }));
  assert.equal(rejectOutliers(cleanSamples(run)).length, 12);
  run[6] = { t: 1.5, box: [0.35, 0.44, 0.13, 0.23] };
  const track = buildTrack(run, { duration: 2.75, fps: 30 });
  assert.equal(track.rejected, 1);
  assert.ok(track.frames.every((f) => Math.abs(f.cy - 0.353) < 0.002));
});

test('cuts keep each shot\'s face position to itself', () => {
  const two = Array.from({ length: 17 }, (_, i) => ({ t: i / 4, box: [i < 8 ? 0.2 : 0.7, 0.2, 0.1, 0.18] }));
  const track = buildTrack(two, { duration: 4, fps: 30, cuts: [2] });
  assert.ok(track.frames.filter((f) => f.t < 1.999).every((f) => f.x === 0.2));
  assert.ok(track.frames.filter((f) => f.t >= 2).every((f) => f.x === 0.7));
});

test('buildTrack refuses a clip with no face', () => {
  assert.throws(() => buildTrack([{ t: 0, box: null }], { duration: 1 }), /No face/);
});

test('focus, travel, and push origin describe a window', () => {
  const track = buildTrack(boxes, { duration: 4, fps: 10, smoothSeconds: 0 });
  const f = focusBetween(track, 0, 2);
  assert.ok(f.cx > 0.5 && f.cx < 0.56);
  assert.ok(headTravel(track, 0, 4) > 0);
  const o = pushOrigin(track, 0, 2, { width: 1920, height: 1080 });
  assert.equal(o.originX, Math.round(f.cx * 1920));
});

test('behindWordTop keeps the baseline just under the head top, or reports no room', () => {
  const track = buildTrack([{ t: 0, box: [0.4, 0.3, 0.2, 0.2] }, { t: 1, box: [0.4, 0.3, 0.2, 0.2] }], { duration: 1, fps: 10, smoothSeconds: 0 });
  const top = behindWordTop(track, 0, 1, { fontSize: 200, frameHeight: 1920, safeTop: 220 });
  const headPx = (0.3 - HAIR_ABOVE_BOX * 0.2) * 1920;
  assert.equal(top, Math.round(headPx + 0.15 * 200 - 0.72 * 200));
  assert.equal(behindWordTop(track, 0, 1, { fontSize: 200, frameHeight: 400, safeTop: 220 }), null);
});

test('th-effects runtime builds tweens from a face track without a browser clock', () => {
  const calls = [];
  const el = { style: {}, textContent: 'GAME CHANGER', setAttribute() {}, appendChild() {}, querySelector: () => null };
  const sandbox = {
    window: {
      FACE_TRACK: { width: 1920, height: 1080, frames: [[0, 0.5, 0.35, 0.15, 0.27, 0.11, 0.47], [10, 0.52, 0.36, 0.15, 0.27, 0.12, 0.48]] },
      getComputedStyle: () => ({ fontSize: '300px' }),
    },
    document: { querySelector: (q) => (q === '#word' ? el : { style: {} }), createElement: () => ({ style: {} }) },
  };
  vm.runInNewContext(readFileSync(join(root, '.claude/skills/talking-head-effects/runtime/th-effects.js'), 'utf8'), sandbox);
  const TH = sandbox.window.TH;
  const tl = new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, args]); return tl; } });
  TH.setup({ width: 1920, height: 1080, intensity: 'calm', safeTop: 60 });
  TH.jumpZoom(tl, { at: 0.5, hold: 9 });
  TH.slowPush(tl, { start: 2, end: 6 });
  TH.camera(tl, [{ at: 7, zoom: 1 }, { at: 8, zoom: 1.3, ease: 'power2.inOut' }, { at: 9, zoom: 1, ease: 'cut' }]);
  TH.followCam(tl, { start: 0, end: 2 });
  TH.textBehind(tl, { el: '#word', start: 1, end: 3, place: 'wall' });
  TH.spotlight(tl, { start: 4, end: 8 });
  assert.ok(calls.length > 10);
  assert.ok(calls.every(([, args]) => args.every((a) => a === undefined || typeof a !== 'number' || Number.isFinite(a))));
  const pushIn = calls.find(([name, args]) => name === 'to' && args[0] === '#th-camera' && args[1].scale === 1.05);
  assert.ok(pushIn, 'calm slow push goes to 1.05');
  const sets = calls.filter(([name, args]) => name === 'set' && args[0] === '#th-camera');
  assert.ok(sets.some(([, a]) => a[1].scale === 1.25 && a[2] === 0.5), 'jump zoom cuts in');
  assert.ok(sets.some(([, a]) => a[1].scale === 1 && a[2] === 3.5), 'jump zoom holds at most 3 s, then cuts back');
  assert.ok(sets.some(([, a]) => a[1].scale === 1 && a[2] === 6), 'slow push jumps back at its end, no zoom-out');
  assert.ok(!calls.some(([name, args]) => name === 'to' && args[0] === '#th-camera' && args[1].scale === 1 && args[2] > 5 && args[2] < 6), 'no zoom-out tween before the push ends');
  for (const [, a] of sets) { assert.ok(a[1].x <= 0 && a[1].x >= 1920 * (1 - a[1].scale) - 1e-6, 'camera never exposes an edge'); }
  assert.equal(el.style.fontSize !== undefined, true);
  assert.throws(() => TH.setup({ width: 1, height: 1, intensity: 'loud' }), /unknown intensity/);
});

test('th-effects newer effects build finite tweens on a fake page', () => {
  const calls = [];
  const node = (cls = '') => {
    const n = { className: cls, style: {}, children: [], textContent: '', offsetWidth: 500, offsetHeight: 160,
      appendChild(c) { this.children.push(c); return c; }, setAttribute() {}, removeAttribute() {},
      cloneNode() { return node(this.className); },
      querySelector(q) { return this.querySelectorAll(q)[0] || node(q.slice(1)); },
      querySelectorAll(q) { return ['.th-orbit-card', '.th-item', '.th-photo', '.th-stack-word', '.th-pic'].includes(q) ? [node('a'), node('b'), node('c')] : []; } };
    return n;
  };
  const page = {};
  const sandbox = {
    window: { FACE_TRACK: { width: 1920, height: 1080, frames: [[0, 0.5, 0.35, 0.15, 0.27, 0.11, 0.47], [30, 0.5, 0.35, 0.15, 0.27, 0.11, 0.47]] }, getComputedStyle: () => ({ fontSize: '200px' }) },
    document: { querySelector: (q) => (page[q] ||= node(q)), createElement: () => node(), createElementNS: () => node() },
  };
  vm.runInNewContext(readFileSync(join(root, '.claude/skills/talking-head-effects/runtime/th-effects.js'), 'utf8'), sandbox);
  const TH = sandbox.window.TH;
  const tl = new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, args]); return tl; } });
  TH.setup({ width: 1920, height: 1080, intensity: 'bold' });
  TH.lockedOn(tl, { start: 1, end: 3, label: 'ME' });
  TH.freezeFrame(tl, { el: '#fz', start: 4, end: 6 });
  TH.orbit(tl, { el: '#orb', start: 6, end: 9 });
  TH.statCard(tl, { el: '#stat', start: 9, end: 11, value: 42 });
  TH.checklist(tl, { el: '#list', start: 11, end: 14, ticks: [11.5, 12, 12.5] });
  TH.overShoulder(tl, { el: '#card', start: 14, end: 17 });
  TH.gradeSwipe(tl, { start: 17, end: 20 });
  TH.silhouetteIntro(tl, { start: 0 });
  TH.photoBehind(tl, { el: '#ph', start: 20, end: 23, at: [20, 21.5] });
  TH.wordStack(tl, { el: '#ws', start: 23, end: 26, at: [23.2, 24, 24.8] });
  TH.pictureStack(tl, { el: '#pics', start: 26, end: 29, focusAt: 27.5 });
  TH.tierList(tl, { el: '#tier', start: 29, end: 32, items: [{ text: 'A', tier: 'S', at: 29.5, land: 30 }] });
  TH.spotlight(tl, { start: 32, end: 35, keys: [{ at: 32, dim: 0 }, { at: 33, dim: 0.8, ease: 'power2.inOut' }, { at: 35, dim: 0, ease: 'cut' }] });
  assert.ok(calls.length > 30);
  for (const [, args] of calls) for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a));
  const lockZoom = calls.find(([n, a]) => n === 'to' && a[0] === '#th-camera' && Math.abs(a[1].scale - 1.2) < 1e-9);
  assert.ok(lockZoom, 'bold lock-on pushes to 1.2');
});

test('th-effects attention set (room, energy, type, tour, diagram) builds finite tweens', () => {
  const calls = [];
  const node = (cls = '') => {
    const n = { className: cls, tagName: 'DIV', style: {}, children: [], textContent: 'EDIT', offsetWidth: 500, offsetHeight: 160,
      appendChild(c) { this.children.push(c); return c; }, setAttribute() {}, removeAttribute() {},
      cloneNode() { return node(this.className); },
      querySelector(q) { return this.querySelectorAll(q)[0] || node(q.slice(1)); },
      querySelectorAll(q) { return q === '.th-photo' ? [node('th-photo')] : []; } };
    return n;
  };
  const page = {};
  const sandbox = {
    window: { FACE_TRACK: { width: 1920, height: 1080, frames: [[0, 0.5, 0.35, 0.15, 0.27, 0.11, 0.47], [40, 0.5, 0.35, 0.15, 0.27, 0.11, 0.47]] }, getComputedStyle: () => ({ fontSize: '200px' }) },
    document: { querySelector: (q) => (page[q] ||= node(q)), createElement: () => node(), createElementNS: () => node() },
  };
  vm.runInNewContext(readFileSync(join(root, '.claude/skills/talking-head-effects/runtime/th-effects.js'), 'utf8'), sandbox);
  const TH = sandbox.window.TH;
  const tl = new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, args]); return tl; } });
  TH.setup({ width: 1920, height: 1080, intensity: 'bold' });
  TH.dollyZoom(tl, { start: 0, end: 3 });
  TH.rackFocus(tl, { start: 3, end: 6 });
  TH.parallaxPush(tl, { start: 6, end: 9 });
  TH.colorIsolate(tl, { start: 9, end: 12 });
  TH.auraGlow(tl, { start: 12, end: 15 });
  TH.pulseRing(tl, { at: [15, 16] });
  TH.lightSweep(tl, { at: 17 });
  TH.videoInText(tl, { el: '#knock', start: 18, end: 20 });
  TH.lightSweep(tl, { at: 21.5, transition: true });
  assert.equal(TH.cinemaBars, undefined, 'cinema bars were removed');
  TH.zoomTour(tl, { start: 23, end: 28, stops: [{ at: 24, point: 'face', label: 'HERE' }, { at: 26, point: [600, 700], zoom: 1.8 }] });
  TH.pausePoint(tl, { el: '#fz', start: 28, end: 33, diagram: { nodes: [{ id: 'a', text: 'Raw', def: 'what we shot', x: 0, y: 0 }, { id: 'b', text: 'Cut', x: 0.5, y: 1 }], links: [{ from: 'a', to: 'b', label: 'then' }], points: [{ from: 'b', to: 'face' }, { from: 'a', to: [100, 900] }] } });
  TH.mediaBehind(tl, { el: '#media', start: 33, end: 36, at: [33] });
  TH.tierList(tl, { el: '#tier', title: 'Tools', start: 36, end: 39, items: [{ text: 'Charts', tier: 'S', at: 36.5 }, { text: 'Stock', tier: 'C', at: 37 }] });
  assert.ok(calls.length > 40);
  for (const [, args] of calls) for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a));
  // Dolly zoom and parallax grow the speaker from below the face, so the
  // cut-out covers the speaker in the plate, and the head stays in frame.
  const origins = calls.filter(([, a]) => a[0] && a[0].className === '#th-room' && a[1] && a[1].transformOrigin);
  assert.ok(origins.length >= 2);
  for (const [, a] of origins) assert.ok(parseFloat(a[1].transformOrigin.split(' ')[1]) > 0.35 * 1080 + 100, 'anchored on the body');
  // Dolly zoom never grows the room past 1, so the speaker in the plate stays hidden.
  const room = calls.filter(([, a]) => a[0] && a[0].className === '#th-room' && a[1] && typeof a[1].scale === 'number');
  assert.ok(room.length && room.every(([, a]) => a[1].scale <= 1 + 1e-9), 'room never scales above 1');
  // Every camera keyframe keeps the frame edges covered.
  for (const [n, a] of calls) if ((n === 'set' || n === 'to') && a[0] && a[0].className === '#th-camera' && a[1].scale) {
    assert.ok(a[1].x <= 1e-6 && a[1].x >= 1920 * (1 - a[1].scale) - 1e-6, 'camera never exposes an edge');
  }
  // The diagram's build lands inside its window (28 to 33 s).
  const diag = calls.filter(([n, a]) => n === 'fromTo' && typeof a[3] === 'number' && a[3] > 28 && a[3] < 34);
  assert.ok(diag.length > 5 && diag.every(([, a]) => a[3] < 33), 'diagram builds before its end');
});

test('build-effects turns a JSON plan into a composition (no media steps)', { skip: spawnSync('ffprobe', ['-version']).status !== 0 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'th-build-'));
  mkdirSync(join(dir, 'assets'));
  spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=320x180:d=6', '-pix_fmt', 'yuv420p', join(dir, 'assets/clip.mp4')]);
  writeFileSync(join(dir, 'assets/face-track.js'), 'window.FACE_TRACK = {"width":320,"height":180,"frames":[[0,0.5,0.35,0.15,0.27,0.11,0.47],[6,0.5,0.35,0.15,0.27,0.11,0.47]]};');
  writeFileSync(join(dir, 'plan.json'), JSON.stringify({ project: '.', video: 'assets/clip.mp4', effects: [
    { type: 'statCard', start: 0.5, end: 2, value: 7, label: 'days <strong>' },
    { type: 'zoomTour', start: 2, end: 4, stops: [{ at: 2.5, point: 'face' }] },
    { type: 'lightSweep', at: 5, transition: true },
  ] }));
  const r = spawnSync(process.execPath, [join(root, 'scripts/build-effects.mjs'), join(dir, 'plan.json'), '--no-media', '--json'], { encoding: 'utf8' });
  const summary = JSON.parse(r.stdout.trim().split('\n').pop());
  assert.equal(summary.ok, true, r.stdout + r.stderr);
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  assert.match(html, /<div id="th-room"><video id="th-plate"/);
  assert.match(html, /days &lt;strong&gt;/);
  assert.match(html, /TH\.statCard\(tl, \{"start":0.5,"end":2,"value":7,"el":"#fx-1"\}\)/);
  assert.match(html, /TH\.lightSweep\(tl, \{"at":5,"transition":true\}\)/);
  writeFileSync(join(dir, 'plan.json'), JSON.stringify({ project: '.', video: 'assets/clip.mp4', effects: [{ type: 'cinemaBars', start: 0, end: 1 }] }));
  const refused = spawnSync(process.execPath, [join(root, 'scripts/build-effects.mjs'), join(dir, 'plan.json'), '--no-media', '--json'], { encoding: 'utf8' });
  assert.equal(refused.status, 1);
  assert.match(refused.stdout, /unknown type/);
});

test('the Python guide documents every effect, and each example passes the plan check', { skip: spawnSync('ffprobe', ['-version']).status !== 0 }, () => {
  const guide = readFileSync(join(root, 'docs/PYTHON-INTEGRATION.md'), 'utf8');
  const builder = readFileSync(join(root, 'scripts/build-effects.mjs'), 'utf8');
  const reference = readFileSync(join(root, '.claude/skills/talking-head-effects/references/effects.md'), 'utf8');
  const known = new Set(JSON.parse(/const KNOWN = new Set\((\[[^\]]+\])\)/.exec(builder)[1].replace(/'/g, '"')));
  const runtime = readFileSync(join(root, '.claude/skills/talking-head-effects/runtime/th-effects.js'), 'utf8');
  const exported = [...runtime.slice(runtime.lastIndexOf('PRESETS: PRESETS')).matchAll(/^\s+(\w+): \w+,?$/gm)].map((m) => m[1])
    .filter((n) => !['setup', 'settings', 'focus', 'keys'].includes(n));
  assert.deepEqual([...known].sort(), exported.sort(), 'the builder accepts every runtime effect');
  const cat = guide.slice(guide.indexOf('## Effect catalogue'), guide.indexOf('## Choosing beats'));
  const examples = [...cat.matchAll(/```json\n(.+)\n```/g)].map((m) => JSON.parse(m[1]));
  const covered = new Set(cat.match(/^#### `[^\n]+/gm).flatMap((h) => [...h.matchAll(/`(\w+)`/g)].map((m) => m[1])));
  for (const type of known) {
    assert.ok(covered.has(type), `the catalogue has a heading for ${type}`);
    assert.match(guide, new RegExp('\\| [^\\n]*`' + type + '`'), `the type table lists ${type}`);
    assert.match(reference, new RegExp(`(####|TH\\.)[^\\n]*\\b${type}\\b`), `references/effects.md describes ${type}`);
  }
  const dir = mkdtempSync(join(tmpdir(), 'th-guide-'));
  mkdirSync(join(dir, 'assets'));
  spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=160x90:r=5:d=240', '-pix_fmt', 'yuv420p', join(dir, 'assets/clip.mp4')]);
  for (const e of examples) {
    assert.ok(known.has(e.type), `example type ${e.type} is known`);
    writeFileSync(join(dir, 'plan.json'), JSON.stringify({ project: '.', video: 'assets/clip.mp4', effects: [e] }));
    const r = spawnSync(process.execPath, [join(root, 'scripts/build-effects.mjs'), join(dir, 'plan.json'), '--check', '--json'], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${e.type} example: ${r.stdout}${r.stderr}`);
  }
  const bad = [
    [{ type: 'jumpZoom', at: 10 }, { type: 'jumpZoom', at: 13 }],
    [{ type: 'dollyZoom', start: 10, end: 14 }, { type: 'zoomTour', start: 12, end: 15, stops: [{ at: 12.5, point: 'face' }] }],
    [{ type: 'wordStack', start: 1, end: 3, words: ['A', 'B'], at: [1.2] }],
    [{ type: 'textBehind', start: 1, end: 3 }],
  ];
  for (const effects of bad) {
    writeFileSync(join(dir, 'plan.json'), JSON.stringify({ project: '.', video: 'assets/clip.mp4', effects }));
    const r = spawnSync(process.execPath, [join(root, 'scripts/build-effects.mjs'), join(dir, 'plan.json'), '--check', '--json'], { encoding: 'utf8' });
    assert.equal(r.status, 1, `refused: ${JSON.stringify(effects)}`);
  }
});

test('build-effects refuses face effects where the track found no face', { skip: spawnSync('ffprobe', ['-version']).status !== 0 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'th-face-'));
  mkdirSync(join(dir, 'assets'));
  spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=160x90:r=5:d=20', '-pix_fmt', 'yuv420p', join(dir, 'assets/clip.mp4')]);
  const times = Array.from({ length: 81 }, (_, i) => i / 4);
  writeFileSync(join(dir, 'assets/face-track.json'), JSON.stringify({ sampleTimes: times, seen: times.filter((t) => t < 10), frames: [] }));
  const check = (effects) => {
    writeFileSync(join(dir, 'plan.json'), JSON.stringify({ project: '.', video: 'assets/clip.mp4', effects }));
    return spawnSync(process.execPath, [join(root, 'scripts/build-effects.mjs'), join(dir, 'plan.json'), '--check', '--json'], { encoding: 'utf8' });
  };
  assert.equal(check([{ type: 'textBehind', start: 2, end: 4, text: 'ON' }]).status, 0);
  const onBroll = check([{ type: 'textBehind', start: 12, end: 14, text: 'OFF' }]);
  assert.equal(onBroll.status, 1);
  assert.match(onBroll.stdout, /b-roll/);
  assert.equal(check([{ type: 'statCard', start: 12, end: 14, value: 3 }]).status, 0, 'cards may sit on b-roll');
  assert.equal(check([{ type: 'lightSweep', at: 12, transition: true }]).status, 0, 'transitions may sit on b-roll');
  assert.equal(check([{ type: 'zoomTour', start: 12, end: 14, stops: [{ at: 12.5, point: 'face' }] }]).status, 1);
});
