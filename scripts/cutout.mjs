#!/usr/bin/env node
// Cut the speaker out of a window of a clip, for effects that sit behind the
// head (text-behind, spotlight). Wraps `hyperframes remove-background` (local
// u2net model, no upload) and keeps the cut-out frame-locked to the source:
// the window is snapped to source frames, re-encoded at a constant frame rate,
// and the cut-out's frame count must match the window's.
//
// Usage:
//   node scripts/cutout.mjs <video> --from 12.4 --to 15.9 [--out assets/cutouts]
//        [--pad 0.3] [--quality best|balanced|fast] [--device auto|cpu|coreml|cuda]
//   node scripts/cutout.mjs <video> --whole
//
// Prints the <video> tag to place over the behind layer.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (!args.length || args.includes('--help')) {
  console.log('Usage: node scripts/cutout.mjs <video> (--from s --to s | --whole) [--out dir] [--pad 0.3] [--quality best] [--device auto]');
  process.exit(args.length ? 0 : 1);
}
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const video = resolve(args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--')));
if (!existsSync(video)) fail(`Video not found: ${video}`);

const meta = JSON.parse(run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate,height,color_space:format=duration', '-of', 'json', video]));
const [num, den] = meta.streams[0].r_frame_rate.split('/').map(Number);
const fps = num / (den || 1);
const duration = Number(meta.format.duration);
// remove-background writes BT.709 but decodes an untagged file as BT.601, which
// shifts the speaker's skin tone against the plate. Untagged HD video is BT.709
// in practice (and is how the browser shows the plate), so say so explicitly.
const { height, color_space: colorSpace } = meta.streams[0];
const tagHd = (!colorSpace || colorSpace === 'unknown') && height >= 720
  ? ['-vf', 'setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709']
  : [];
const whole = args.includes('--whole');
const pad = Number(opt('pad', 0.3));
if (!whole && (opt('from') === undefined || opt('to') === undefined)) fail('Give --from and --to (seconds), or --whole.');

// Pad the window so the cut-out covers the effect's entrance and exit, then snap to frames.
const fromFrame = whole ? 0 : Math.max(0, Math.floor((Number(opt('from')) - pad) * fps));
const toFrame = whole ? Math.floor(duration * fps) : Math.min(Math.floor(duration * fps), Math.ceil((Number(opt('to')) + pad) * fps));
const frames = toFrame - fromFrame;
if (frames <= 0) fail('Empty window.');
const from = fromFrame / fps;
const length = frames / fps;

const outDir = resolve(opt('out', join(dirname(video), 'cutouts')));
mkdirSync(outDir, { recursive: true });
const stem = whole ? 'subject-whole' : `subject-${from.toFixed(2)}`;
const windowFile = join(outDir, `.${stem}-window.mp4`);
const subject = join(outDir, `${stem}.webm`);

console.log(`Window ${from.toFixed(3)}s + ${length.toFixed(3)}s (${frames} frames at ${fps.toFixed(3)} fps)`);
run('ffmpeg', ['-v', 'error', '-y', '-ss', from.toFixed(6), '-i', video, '-frames:v', String(frames), '-an', ...tagHd, '-r', `${num}/${den || 1}`, '-fps_mode', 'cfr', '-c:v', 'libx264', '-crf', '12', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', windowFile]);

const hf = existsSync(join(KIT, 'node_modules/.bin/hyperframes')) ? join(KIT, 'node_modules/.bin/hyperframes') : 'hyperframes';
console.log('Removing the background (CoreML on Apple Silicon is fast; CPU runs about 2 frames a second at 1080p)...');
run(hf, ['remove-background', windowFile, '-o', subject, '--quality', opt('quality', 'best'), '--device', opt('device', 'auto')], true);

const got = Number(run('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', subject]).trim());
rmSync(windowFile, { force: true });
if (Math.abs(got - frames) > 1) fail(`Cut-out has ${got} frames, the window has ${frames}. The cut-out would drift; check the source for variable frame rate.`);

const rel = relative(process.cwd(), subject);
// Compositions load media relative to the project folder, the parent of assets/.
const src = subject.includes('/assets/') ? subject.slice(subject.lastIndexOf('/assets/') + 1) : rel;
// Round the start down: a start even 0.3 ms after the frame boundary makes every
// lookup land on the previous cut-out frame, one frame behind the plate.
const startAttr = (Math.floor(from * 1e4 + 1e-6) / 1e4).toFixed(4);
console.log(`Wrote ${rel} (${got} frames).`);
console.log('Place it over the behind layer, inside the camera wrapper, with the same size and transform as the plate:');
console.log(`  <video id="th-subject-${from.toFixed(2).replace(".", "-")}" class="th-subject" src="${src}" muted playsinline data-start="${startAttr}" data-duration="${length.toFixed(3)}" data-track-index="2"></video>`);

function run(cmd, argv, inherit = false) {
  const r = spawnSync(cmd, argv, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: inherit ? ['ignore', 'inherit', 'inherit'] : 'pipe' });
  if (r.error) fail(`${cmd} failed to start: ${r.error.message}`);
  if (r.status !== 0) fail(`${basename(cmd)} exited ${r.status}${r.stderr ? `: ${r.stderr.trim().slice(-600)}` : ''}`);
  return r.stdout || '';
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
