#!/usr/bin/env node
// Make the two images a freeze frame needs: the frame at a time, and the
// speaker cut out of it (hyperframes remove-background, local).
//
// Usage:
//   node scripts/freeze-still.mjs <video> --at 14.2 [--out assets/stills]
//
// Prints the .th-freeze block to place in #th-over.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (!args.length || args.includes('--help')) {
  console.log('Usage: node scripts/freeze-still.mjs <video> --at <seconds> [--out dir]');
  process.exit(args.length ? 0 : 1);
}
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const video = resolve(args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--')));
if (!existsSync(video)) fail(`Video not found: ${video}`);
if (opt('at') === undefined) fail('Give --at <seconds>.');

const meta = JSON.parse(run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate', '-of', 'json', video]));
const [num, den] = meta.streams[0].r_frame_rate.split('/').map(Number);
const fps = num / (den || 1);
const frame = Math.round(Number(opt('at')) * fps);
const at = frame / fps;
const outDir = resolve(opt('out', join(dirname(video), 'stills')));
mkdirSync(outDir, { recursive: true });
const stem = `freeze-${at.toFixed(2)}`;
const still = join(outDir, `${stem}.png`);
const cut = join(outDir, `${stem}-cut.png`);

// Decode from the start of the second before, then step to the exact frame.
run('ffmpeg', ['-v', 'error', '-y', '-ss', Math.max(0, at - 1).toFixed(6), '-i', video, '-vf', `select=gte(n\\,${Math.round(Math.min(at, 1) * fps)})`, '-frames:v', '1', still]);
const hf = existsSync(join(KIT, 'node_modules/.bin/hyperframes')) ? join(KIT, 'node_modules/.bin/hyperframes') : 'hyperframes';
const soft = join(outDir, `.${stem}-soft.png`);
run(hf, ['remove-background', still, '-o', soft], true);
// The sticker outline amplifies faint alpha into white smears (a chair edge, a
// shadow), so drop everything under half opacity and firm up the rest.
run('ffmpeg', ['-v', 'error', '-y', '-i', soft, '-vf', "format=rgba,lutrgb=a='clip((val-140)*2.6,0,255)'", '-frames:v', '1', cut]);
rmSync(soft, { force: true });

const src = (p) => (p.includes('/assets/') ? p.slice(p.lastIndexOf('/assets/') + 1) : p);
console.log(`Wrote ${still} and ${cut} (frame ${frame}, ${at.toFixed(3)} s).`);
console.log('Place in #th-over (it stays hidden until TH.freezeFrame shows it):');
console.log(`  <div id="${stem.replace('.', '-')}" class="th-freeze">
    <img class="th-still" src="${src(still)}" />
    <img class="th-cut" src="${src(cut)}" />
    <div class="th-freeze-label">LABEL</div>
  </div>`);

function run(cmd, argv, inherit = false) {
  const r = spawnSync(cmd, argv, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: inherit ? ['ignore', 'inherit', 'inherit'] : 'pipe' });
  if (r.error) fail(`${cmd} failed to start: ${r.error.message}`);
  if (r.status !== 0) fail(`${cmd} exited ${r.status}${r.stderr ? `: ${r.stderr.trim().slice(-600)}` : ''}`);
  return r.stdout || '';
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
