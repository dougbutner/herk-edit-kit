#!/usr/bin/env node
// Track the speaker's face through a clip for talking-head effects.
//
// Samples face boxes with `hyperframes measure face` (OpenCV Haar cascades,
// local, no upload), interpolates and smooths them, and writes:
//   <out>.json  full track: per-frame x, y, w, h, cx, cy, headTop, chin (shares of the frame)
//   <out>.js    the same track at 10 fps as `window.FACE_TRACK = {...}` for compositions
//
// Usage:
//   node scripts/track-face.mjs <video> [--out assets/face-track] [--rate 4]
//        [--start 0] [--end <duration>] [--smooth 0.5] [--cuts 5,10.2]
//   --cuts: hard cuts in seconds; each shot is smoothed on its own

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTrack } from './lib/face-track.mjs';

const KIT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (!args.length || args.includes('--help')) {
  console.log('Usage: node scripts/track-face.mjs <video> [--out assets/face-track] [--rate 4] [--start s] [--end s] [--smooth 0.5] [--cuts 5,10.2]');
  process.exit(args.length ? 0 : 1);
}
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const video = resolve(args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--')));
if (!existsSync(video)) fail(`Video not found: ${video}`);

const probe = run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate:format=duration', '-of', 'json', video]);
const meta = JSON.parse(probe);
const stream = meta.streams[0];
const [num, den] = stream.r_frame_rate.split('/').map(Number);
const fps = Math.round((num / (den || 1)) * 1000) / 1000;
const duration = Number(meta.format.duration);
const start = Number(opt('start', 0));
const end = Math.min(duration, Number(opt('end', duration)));
const rate = Number(opt('rate', 4));
const smooth = Number(opt('smooth', 0.5));
const cuts = String(opt('cuts', '')).split(',').filter(Boolean).map(Number);
const out = resolve(opt('out', join(dirname(video), 'face-track')).replace(/\.(json|js)$/, ''));
const samples = Math.max(2, Math.ceil((end - start) * rate) + 1);

console.log(`Sampling ${samples} frames of ${video} (${start}s to ${end.toFixed(2)}s)...`);
const hf = existsSync(join(KIT, 'node_modules/.bin/hyperframes')) ? join(KIT, 'node_modules/.bin/hyperframes') : 'hyperframes';
const raw = run(hf, ['measure', 'face', video, '--start', String(start), '--end', String(end), '--samples', String(samples)]);
const measured = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
if (!measured.ok) fail(`measure face failed: ${measured.error || 'unknown error'}${measured.fix ? ` (${measured.fix})` : ''}`);
if (!measured.frames_with_face) fail('No face found. Is this a talking-head shot?');

const track = buildTrack(measured.boxes, { duration: end, fps: Math.round(fps), smoothSeconds: smooth, cuts });
const result = {
  source: video,
  width: stream.width,
  height: stream.height,
  fps: track.fps,
  duration: track.duration,
  sampled: measured.frames_sampled,
  withFace: measured.frames_with_face,
  faceHeight: measured.face_height,
  // Sampled times, and those where a face was really found (the rest are
  // interpolated). build-effects uses them to refuse face effects on b-roll.
  // `measure face` lists only the samples where it found a face, so rebuild the grid.
  sampleTimes: Array.from({ length: samples }, (_, i) => Math.round((start + (i * (end - start)) / (samples - 1)) * 1000) / 1000),
  seen: track.seen,
  reading: 'x, y, w, h, cx, cy, headTop and chin are shares of the frame; headTop estimates the hair line',
  frames: track.frames,
};
mkdirSync(dirname(out), { recursive: true });
writeFileSync(`${out}.json`, `${JSON.stringify(result)}\n`);

// Compact 10 fps copy for the browser: [t, cx, cy, w, h, headTop, chin]
const step = Math.max(1, Math.round(track.fps / 10));
const compact = track.frames.filter((_, i) => i % step === 0).map((f) => [f.t, f.cx, f.cy, f.w, f.h, f.headTop, f.chin]);
writeFileSync(`${out}.js`, `window.FACE_TRACK = ${JSON.stringify({ width: stream.width, height: stream.height, fields: ['t', 'cx', 'cy', 'w', 'h', 'headTop', 'chin'], frames: compact })};\n`);

const missed = measured.frames_sampled - measured.frames_with_face;
console.log(`Wrote ${out}.json and ${out}.js: ${track.frames.length} frames, face height ${(measured.face_height * 100).toFixed(1)}% of frame${missed ? `, ${missed} sampled frames without a face (interpolated)` : ''}${track.rejected ? `, ${track.rejected} false detections dropped` : ''}.`);

function run(cmd, argv) {
  const r = spawnSync(cmd, argv, { encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, HYPERFRAMES_NO_UPDATE_CHECK: '1' } });
  if (r.error) fail(`${cmd} failed to start: ${r.error.message}`);
  if (r.status !== 0 && !r.stdout.includes('{')) fail(`${cmd} exited ${r.status}: ${(r.stderr || r.stdout).trim().slice(-600)}`);
  return r.stdout;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
