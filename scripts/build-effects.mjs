#!/usr/bin/env node
// Build a talking-head effects composition from one JSON plan, so any
// pipeline (Python included) can drive the talking-head-effects skill without
// writing HTML or JavaScript. It tracks the face, makes the cut-outs and
// freeze stills each effect needs, writes index.html, and can lint it.
//
// Usage:
//   node scripts/build-effects.mjs <plan.json> [--check] [--no-media] [--lint] [--json]
//
//   --check     only validate the plan (seconds; writes nothing)
//   --no-media  skip face tracking, cut-outs and stills (reuse what exists)
//   --lint      run `hyperframes lint` on the result
//   --json      print one JSON summary line at the end (for scripts)
//
// Plan (paths are relative to the plan file unless absolute):
// {
//   "project": "video-projects/my-video",      // output folder (index.html, assets/)
//   "video": "assets/edited.mp4",               // the edited clip, relative to project
//   "width": 1920, "height": 1080,              // optional; read from the video
//   "intensity": "bold", "safeTop": 60,
//   "settings": { "jump": { "to": 1.4 } },       // optional preset overrides
//   "cuts": [12.4, 30.1],                        // optional hard cuts in the clip (face track)
//   "fontsHref": "https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Open+Sans:wght@400;600;700&display=block",
//   "effects": [
//     { "type": "textBehind", "start": 3.2, "end": 5.6, "text": "ONENESS" },
//     { "type": "zoomTour", "start": 8, "end": 12, "stops": [{ "at": 8.6, "point": "face", "label": "ME" }] },
//     { "type": "lightSweep", "at": 14.0, "transition": true }
//   ]
// }
//
// Every effect takes the options documented in
// .claude/skills/talking-head-effects/references/effects.md. Content fields
// that become HTML are listed in CONTENT below.

import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RUNTIME = join(KIT, '.claude/skills/talking-head-effects/runtime');
const args = process.argv.slice(2);
if (!args.length || args.includes('--help')) {
  console.log('Usage: node scripts/build-effects.mjs <plan.json> [--check] [--no-media] [--lint] [--json]');
  process.exit(args.length ? 0 : 1);
}
const planPath = resolve(args.find((a) => !a.startsWith('--')));
const plan = JSON.parse(readFileSync(planPath, 'utf8'));
const from = (p) => (isAbsolute(p) ? p : resolve(dirname(planPath), p));
const project = from(plan.project || '.');
const videoRel = plan.video || 'assets/edited.mp4';
const video = resolve(project, videoRel);
const quiet = args.includes('--json');
const log = (...m) => { if (!quiet) console.log(...m); };
if (!existsSync(video)) fail(`Video not found: ${video}`);
if (!args.includes('--check')) mkdirSync(join(project, 'assets'), { recursive: true });

// Effects whose window needs the speaker cut out.
const NEEDS_CUTOUT = new Set(['textBehind', 'wordStack', 'photoBehind', 'mediaBehind', 'spotlight', 'orbit', 'overShoulder',
  'silhouetteIntro', 'dollyZoom', 'rackFocus', 'parallaxPush', 'colorIsolate', 'auraGlow', 'pulseRing', 'lightSweep']);
// Fields turned into HTML; everything else is passed to the TH call.
const CONTENT = {
  textBehind: ['text'], wordStack: ['words'], photoBehind: ['media'], mediaBehind: ['media'], orbit: ['cards'],
  overShoulder: ['title', 'text', 'src'], pictureStack: ['images'], statCard: ['label'], checklist: ['title', 'items'],
  freezeFrame: ['label'], pausePoint: ['label'], videoInText: ['word'],
};
const KNOWN = new Set(['jumpZoom', 'slowPush', 'camera', 'followCam', 'textBehind', 'wordStack', 'photoBehind', 'mediaBehind',
  'spotlight', 'lockedOn', 'freezeFrame', 'pausePoint', 'orbit', 'pictureStack', 'statCard', 'checklist', 'tierList',
  'overShoulder', 'gradeSwipe', 'silhouetteIntro', 'diagram', 'zoomTour', 'dollyZoom', 'rackFocus', 'parallaxPush',
  'colorIsolate', 'auraGlow', 'pulseRing', 'lightSweep', 'videoInText']);

const meta = JSON.parse(run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', video]).stdout);
const W = plan.width || meta.streams[0].width;
const H = plan.height || meta.streams[0].height;
const D = Number(plan.duration || meta.format.duration);
const effects = (plan.effects || []).map((e, i) => {
  if (!KNOWN.has(e.type)) fail(`Effect ${i}: unknown type "${e.type}".`);
  return { ...e, id: e.id || `fx-${i + 1}` };
});
const span = (e) => {
  if (e.type === 'pulseRing') { const at = [].concat(e.at); return [Math.min(...at), Math.max(...at) + 2]; }
  if (e.type === 'lightSweep') return e.transition ? [e.at - (e.cut || 0.7), e.at + (e.cut || 0.7)] : [e.at, e.at + (e.duration || 1.1)];
  if (e.type === 'silhouetteIntro') return [e.start || 0, (e.start || 0) + 2.4];
  if (e.type === 'camera') return [e.keys[0].at, e.keys[e.keys.length - 1].at];
  return [e.start ?? e.at, e.end ?? (e.at + (e.hold || 2))];
};
// What each type must have. Keep in step with docs/PYTHON-INTEGRATION.md
// (tests/talking-head.test.mjs checks that the guide covers every type).
const REQUIRED = {
  jumpZoom: ['at'], slowPush: ['start', 'end'], camera: ['keys'], followCam: ['start', 'end'],
  textBehind: ['start', 'end', 'text'], wordStack: ['start', 'end', 'at', 'words'], photoBehind: ['start', 'end', 'media'],
  mediaBehind: ['start', 'end', 'media'], spotlight: ['start', 'end'], lockedOn: ['start', 'end'], freezeFrame: ['start', 'end'],
  pausePoint: ['start', 'end'], orbit: ['start', 'end', 'cards'], pictureStack: ['start', 'end', 'images', 'focusAt'],
  statCard: ['start', 'end', 'value'], checklist: ['start', 'end', 'items', 'ticks'], tierList: ['start', 'end', 'items'],
  overShoulder: ['start', 'end'], gradeSwipe: ['start', 'end'], silhouetteIntro: ['start'], diagram: ['start', 'end', 'nodes'],
  zoomTour: ['start', 'end', 'stops'], dollyZoom: ['start', 'end'], rackFocus: ['start', 'end'], parallaxPush: ['start', 'end'],
  colorIsolate: ['start', 'end'], auraGlow: ['start', 'end'], pulseRing: ['at'], lightSweep: ['at'], videoInText: ['start', 'end', 'word'],
};
// Effects that move the camera: their windows may not overlap.
const CAMERA = new Set(['jumpZoom', 'slowPush', 'camera', 'zoomTour', 'lockedOn', 'overShoulder', 'dollyZoom', 'parallaxPush']);
for (const e of effects) {
  const missing = REQUIRED[e.type].filter((k) => e[k] == null);
  if (missing.length) fail(`${e.id} (${e.type}): missing ${missing.join(', ')}.`);
  const [a, b] = span(e);
  if (!(a >= 0 && b <= D + 1e-6 && b > a)) fail(`${e.id} (${e.type}): window ${a} to ${b} is outside the ${D.toFixed(2)} s clip.`);
  if (e.type === 'wordStack' && e.at.length !== e.words.length) fail(`${e.id} (wordStack): give one "at" time per word.`);
  if (e.type === 'checklist' && e.ticks.length !== e.items.length) fail(`${e.id} (checklist): give one tick time per item.`);
  if (e.type === 'jumpZoom' && !e.free && e.hold != null && (e.hold < 1.5 || e.hold > 3)) fail(`${e.id} (jumpZoom): hold must be 1.5 to 3 s (or set "free": true).`);
  if (e.type === 'videoInText' && !/^\S{1,8}$/.test(String(e.word))) fail(`${e.id} (videoInText): one word of 8 letters or fewer.`);
}
const moves = effects.filter((e) => CAMERA.has(e.type)).map((e) => [e, ...span(e)]).sort((x, y) => x[1] - y[1]);
for (let i = 1; i < moves.length; i++) {
  if (moves[i][1] < moves[i - 1][2] - 1e-6) fail(`${moves[i][0].id} (${moves[i][0].type}) starts before ${moves[i - 1][0].id} (${moves[i - 1][0].type}) ends; only one camera effect at a time.`);
}
const jumps = effects.filter((e) => e.type === 'jumpZoom').map((e) => e.at).sort((x, y) => x - y);
for (let i = 1; i < jumps.length; i++) if (jumps[i] - jumps[i - 1] < 6) fail(`Jump zooms at ${jumps[i - 1]} and ${jumps[i]} s are under 6 s apart.`);
// Effects that need the speaker's face on screen. The face track fills gaps
// by interpolating, so an effect placed on b-roll or a screen recording would
// otherwise land on a laptop or a hand. Needs a track that records `seen`.
const NEEDS_FACE = new Set([...NEEDS_CUTOUT, 'jumpZoom', 'slowPush', 'lockedOn', 'freezeFrame', 'pausePoint', 'overShoulder']);
function checkFaces() {
  const trackPath = join(project, 'assets/face-track.json');
  if (!existsSync(trackPath)) return;
  const track = JSON.parse(readFileSync(trackPath, 'utf8'));
  if (!track.seen || !track.sampleTimes) return;
  for (const e of effects) {
    const onFace = NEEDS_FACE.has(e.type) && !(e.type === 'lightSweep' && e.transition)
      || (e.type === 'zoomTour' && e.stops.some((x) => !Array.isArray(x.point)));
    if (!onFace) continue;
    const [a, b] = span(e);
    const sampled = track.sampleTimes.filter((t) => t >= a && t <= b).length;
    const seen = track.seen.filter((t) => t >= a && t <= b).length;
    if (sampled >= 2 && seen / sampled < 0.6) {
      fail(`${e.id} (${e.type}): a face was found in only ${seen} of ${sampled} sampled frames from ${a} to ${b} s. Is this b-roll? Move it onto the speaker.`);
    }
  }
}
if (args.includes('--check')) {
  checkFaces();
  if (quiet) console.log(JSON.stringify({ ok: true, check: true, duration: D, effects: effects.length }));
  else console.log(`Plan OK: ${effects.length} effects in ${D.toFixed(2)} s.`);
  process.exit(0);
}

// 1. Runtime files.
copyFileSync(join(RUNTIME, 'th-effects.js'), join(project, 'assets/th-effects.js'));
copyFileSync(join(RUNTIME, 'th-effects.css'), join(project, 'assets/th-effects.css'));
copyFileSync(join(KIT, 'node_modules/gsap/dist/gsap.min.js'), join(project, 'assets/gsap.min.js'));

// 2. Face track, cut-outs, freeze stills (cached in assets/.effects-cache.json).
const cachePath = join(project, 'assets/.effects-cache.json');
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : { cutouts: {} };
const media = !args.includes('--no-media');
const node = process.execPath;
if (media && !existsSync(join(project, 'assets/face-track.js'))) {
  log('Tracking the face...');
  const cuts = plan.cuts?.length ? ['--cuts', plan.cuts.join(',')] : [];
  run(node, [join(KIT, 'scripts/track-face.mjs'), video, '--out', join(project, 'assets/face-track'), ...cuts], { cwd: project });
}
if (!existsSync(join(project, 'assets/face-track.js'))) fail('No assets/face-track.js. Run without --no-media first.');
checkFaces();

// Merge cut-out windows that touch (within 0.8 s), so one file covers them.
const windows = effects.filter((e) => NEEDS_CUTOUT.has(e.type) && !(e.type === 'lightSweep' && e.transition))
  .map(span).sort((a, b) => a[0] - b[0])
  .reduce((acc, w) => { const l = acc[acc.length - 1]; if (l && w[0] <= l[1] + 0.8) l[1] = Math.max(l[1], w[1]); else acc.push([...w]); return acc; }, []);
const subjectTags = [];
for (const [a, b] of windows) {
  const key = `${a.toFixed(3)}-${b.toFixed(3)}`;
  if (!cache.cutouts[key] && media) {
    log(`Cutting out ${a.toFixed(2)} to ${b.toFixed(2)} s...`);
    const out = run(node, [join(KIT, 'scripts/cutout.mjs'), video, '--from', String(a), '--to', String(b), '--out', join(project, 'assets/cutouts')], { cwd: project }).stdout;
    const tag = out.split('\n').map((l) => l.trim()).find((l) => l.startsWith('<video'));
    if (!tag) fail(`cutout.mjs printed no video tag for ${key}.`);
    cache.cutouts[key] = tag;
    writeFileSync(cachePath, JSON.stringify(cache, null, 2));
  }
  if (!cache.cutouts[key]) fail(`No cut-out for ${key}. Run without --no-media.`);
  subjectTags.push(cache.cutouts[key]);
}
const freezeBlocks = [];
for (const e of effects.filter((x) => x.type === 'freezeFrame' || x.type === 'pausePoint')) {
  const stem = `freeze-${Number(e.start).toFixed(2)}`;
  const still = join(project, 'assets/stills', `${stem}.png`);
  if (!existsSync(still) && media) {
    log(`Making the freeze still at ${e.start} s...`);
    run(node, [join(KIT, 'scripts/freeze-still.mjs'), video, '--at', String(e.start), '--out', join(project, 'assets/stills')], { cwd: project });
  }
  if (!existsSync(still)) fail(`No freeze still ${still}. Run without --no-media.`);
  freezeBlocks.push(`      <div id="${e.id}" class="th-freeze"><img class="th-still" src="assets/stills/${stem}.png" alt="" /><img class="th-cut" src="assets/stills/${stem}-cut.png" alt="" /><div class="th-freeze-label">${esc(e.label || '')}</div></div>`);
}

// 3. HTML for each effect that needs authored elements.
const behind = [], over = [...freezeBlocks], front = [];
let track = 20;
const src = (p) => (isAbsolute(p) ? relative(project, p) : p);
const isVideo = (p) => ['.mp4', '.mov', '.webm', '.m4v'].includes(extname(p).toLowerCase());
for (const e of effects) {
  switch (e.type) {
    case 'textBehind':
      behind.push(`      <div id="${e.id}" class="th-word">${esc(e.text)}</div>`); break;
    case 'wordStack':
      behind.push(`      <div id="${e.id}">${e.words.map((w) => `<div class="th-stack-word">${esc(w)}</div>`).join('')}</div>`); break;
    case 'photoBehind': case 'mediaBehind': {
      const items = e.media.map((m, i) => {
        const next = e.media[i + 1]?.at ?? e.end;
        if (!isVideo(m.src)) return `<img class="th-photo" src="${esc(src(m.src))}" alt="" />`;
        return `<div class="th-photo"><video id="${e.id}-v${i}" src="${esc(src(m.src))}" muted playsinline data-start="${m.at}" data-duration="${(next - m.at).toFixed(3)}" data-track-index="${track++}" style="width:100%;height:100%;object-fit:cover"></video></div>`;
      });
      e.at = e.media.map((m) => m.at);
      behind.push(`      <div id="${e.id}">${items.join('')}</div>`); break;
    }
    case 'orbit':
      behind.push(`      <div id="${e.id}">${e.cards.map((c) => `<div class="th-orbit-card">${c.src ? `<img src="${esc(src(c.src))}" alt="" />` : esc(c.text || c)}</div>`).join('')}</div>`); break;
    case 'overShoulder':
      behind.push(`      <div id="${e.id}" class="th-glass">${e.title ? `<h3>${esc(e.title)}</h3>` : ''}${e.src ? `<img src="${esc(src(e.src))}" alt="" style="width:100%;border-radius:12px" />` : ''}${e.text ? `<div class="th-label">${esc(e.text)}</div>` : ''}</div>`); break;
    case 'pictureStack':
      front.push(`    <div id="${e.id}">${e.images.map((p) => `<div class="th-pic"><img src="${esc(src(p))}" alt="" /></div>`).join('')}</div>`); break;
    case 'statCard':
      front.push(`    <div id="${e.id}" class="th-glass"><div class="th-value">0</div><div class="th-label">${esc(e.label || '')}</div></div>`); break;
    case 'checklist':
      front.push(`    <div id="${e.id}" class="th-glass">${e.title ? `<h3>${esc(e.title)}</h3>` : ''}${e.items.map((t) => `<div class="th-item"><div class="th-box"></div><span>${esc(t)}</span></div>`).join('')}</div>`); break;
    case 'tierList':
      front.push(`    <div id="${e.id}"></div>`); break;
    case 'videoInText':
      over.push(`      <div id="${e.id}" class="th-knockout">${esc(e.word)}</div>`); break;
    default: break;
  }
}
const needsEl = new Set(['textBehind', 'wordStack', 'photoBehind', 'mediaBehind', 'orbit', 'overShoulder', 'pictureStack',
  'statCard', 'checklist', 'tierList', 'videoInText', 'freezeFrame', 'pausePoint']);
const calls = effects.map((e) => {
  const opts = { ...e };
  for (const k of ['type', 'id', ...(CONTENT[e.type] || [])]) delete opts[k];
  if (needsEl.has(e.type)) opts.el = `#${e.id}`;
  if (e.type === 'camera') return `  TH.camera(tl, ${JSON.stringify(e.keys)});`;
  return `  TH.${e.type}(tl, ${JSON.stringify(opts)});`;
});

const setup = { width: W, height: H, intensity: plan.intensity || 'bold', safeTop: plan.safeTop ?? 60, ...(plan.settings ? { settings: plan.settings } : {}) };
const fonts = plan.fontsHref ?? 'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Open+Sans:wght@400;600;700&display=block';
const dur = D.toFixed(3);
const html = `<!doctype html>
<html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=${W}, height=${H}" />
<title>${esc(plan.title || 'Talking-head effects')}</title>
<script src="assets/gsap.min.js"></script>
${fonts ? `<link href="${esc(fonts)}" rel="stylesheet" />\n` : ''}<link href="assets/th-effects.css" rel="stylesheet" />
<style>* { margin: 0; padding: 0; box-sizing: border-box; } html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: #111013; } #root { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; }</style>
</head><body>
<!-- Generated by scripts/build-effects.mjs from ${esc(relative(project, planPath))}. Edit the plan and rebuild. -->
<div id="root" data-composition-id="main" data-duration="${dur}" data-width="${W}" data-height="${H}">
  <div id="th-rig"><div id="th-camera">
    <div id="th-room"><video id="th-plate" src="${esc(videoRel)}" muted playsinline data-start="0" data-duration="${dur}" data-track-index="0"></video></div>
    <div id="th-grade"></div><div id="th-dim"></div><div id="th-glow"></div>
    <div id="th-behind">
${behind.join('\n')}
    </div>
    <div id="th-subjects">
${subjectTags.map((t) => `      ${t}`).join('\n')}
    </div>
    <div id="th-over">
${over.join('\n')}
    </div>
  </div></div>
  <div id="th-front">
${front.join('\n')}
  </div>
  <audio id="voice" src="${esc(videoRel)}" data-start="0" data-duration="${dur}" data-track-index="9" data-volume="1"></audio>
</div>
<script src="assets/face-track.js"></script>
<script src="assets/th-effects.js"></script>
<script>
  const tl = gsap.timeline({ paused: true });
  TH.setup(${JSON.stringify(setup)});
${calls.join('\n')}
  tl.set({}, {}, ${dur});
  window.__timelines = window.__timelines || {};
  window.__timelines['main'] = tl;
</script></body></html>
`;
const outFile = join(project, plan.out || 'index.html');
writeFileSync(outFile, html);
if (!existsSync(join(project, 'hyperframes.json'))) {
  writeFileSync(join(project, 'hyperframes.json'), JSON.stringify({ $schema: 'https://hyperframes.heygen.com/schema/hyperframes.json', paths: { blocks: 'compositions', components: 'compositions/components', assets: 'assets' } }, null, 2) + '\n');
}
log(`Wrote ${relative(process.cwd(), outFile)}: ${effects.length} effects, ${subjectTags.length} cut-outs, ${freezeBlocks.length} freeze stills.`);

let lint = null;
if (args.includes('--lint')) {
  const hf = existsSync(join(KIT, 'node_modules/.bin/hyperframes')) ? join(KIT, 'node_modules/.bin/hyperframes') : 'hyperframes';
  const r = spawnSync(hf, ['lint', '.'], { cwd: project, encoding: 'utf8' });
  const m = /(\d+) errors?/.exec(r.stdout + r.stderr);
  lint = { errors: m ? Number(m[1]) : null, ok: r.status === 0 };
  log((r.stdout + r.stderr).trim());
}
if (quiet) console.log(JSON.stringify({ ok: true, html: outFile, project, duration: D, width: W, height: H, effects: effects.length, cutouts: subjectTags.length, stills: freezeBlocks.length, lint }));

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function run(cmd, argv, opt = {}) {
  const r = spawnSync(cmd, argv, { encoding: 'utf8', maxBuffer: 1 << 28, ...opt });
  if (r.status !== 0) fail(`${cmd} ${argv.slice(0, 2).join(' ')} failed:\n${(r.stderr || r.stdout || '').slice(-2000)}`);
  return r;
}
function fail(msg) {
  if (args.includes('--json')) console.log(JSON.stringify({ ok: false, error: msg }));
  else console.error(msg);
  process.exit(1);
}
