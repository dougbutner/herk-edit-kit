// Final master for an Aquarius Academy long-form edit, in ONE encode generation:
//   source footage (native res, cut by EDL, cropped to 16:9)
//   + moving fractal layer (screen blend, low opacity)
//   + HyperFrames graphics (transparent PNG sequence)
//   + mastered voice (highpass, denoise, compression, two-pass loudnorm)
// Usage: node master.mjs master.json
import fs from "node:fs";
import { spawnSync } from "node:child_process";

const m = JSON.parse(fs.readFileSync(process.argv[2] || "master.json", "utf8"));
const FF = m.ffmpeg;
const keep = JSON.parse(fs.readFileSync(m.edl, "utf8")).source_keep_ranges;
const f = (n) => n.toFixed(3);
const N = keep.length;
const LEAD = m.leadIn, TAIL = m.tail, FPS = m.fps;

// ---- audio chain shared by both passes ----
const voice = `highpass=f=80,afftdn=nr=10:nf=-40,acompressor=threshold=-21dB:ratio=3:attack=8:release=160:makeup=2,volume=5dB,alimiter=limit=0.79:attack=5:release=60:level=disabled`;
// audio segments are aligned to the frames each video trim actually keeps, so sync never drifts
const SF = m.sourceFps; // e.g. 24000/1001
const seg = keep.map((r) => { const k0 = Math.ceil(r.start * SF - 1e-6), k1 = Math.ceil(r.end * SF - 1e-6); return { s: k0 / SF, d: (k1 - k0) / SF }; });
console.log("edited footage", f(seg.reduce((t, x) => t + x.d, 0)), "s");
const audioCut = seg.map((x, i) =>
  `[0:a]atrim=start=${f(x.s)}:duration=${x.d.toFixed(6)},asetpts=PTS-STARTPTS,apad=whole_dur=${x.d.toFixed(6)},atrim=duration=${x.d.toFixed(6)},afade=t=in:d=0.012,afade=t=out:st=${f(x.d - 0.012)}:d=0.012[a${i}];`).join("\n")
  + "\n" + keep.map((_, i) => `[a${i}]`).join("") + `concat=n=${N}:v=0:a=1,${voice}`;

const run = (args, capture) => {
  const p = spawnSync(FF, args, { encoding: "utf8", stdio: capture ? ["ignore", "ignore", "pipe"] : "inherit", maxBuffer: 1 << 26 });
  if (p.status !== 0) { console.error(p.stderr?.slice(-3000)); process.exit(1); }
  return p.stderr;
};

// ---- pass 1: measure loudness ----
const L = m.loudness; // { I, TP, LRA }
fs.writeFileSync("work/measure.filter.txt", `${audioCut},loudnorm=I=${L.I}:TP=${L.TP}:LRA=${L.LRA}:print_format=json[out]`);
const err = run(["-hide_banner", "-nostats", "-i", m.source, "-/filter_complex", "work/measure.filter.txt", "-map", "[out]", "-f", "null", "-"], true);
const meas = JSON.parse(err.slice(err.lastIndexOf("{"), err.lastIndexOf("}") + 1));
console.log("measured", meas.input_i, "LUFS, TP", meas.input_tp, "LRA", meas.input_lra, "offset", meas.target_offset);
if (process.argv[3] === "measure") process.exit(0);

// ---- pass 2: full composite ----
const total = m.totalDuration;
const vcut = `[0:v]${m.crop},split=${N}${keep.map((_, i) => `[vs${i}]`).join("")};\n`
  + keep.map((r, i) => `[vs${i}]trim=start=${f(r.start)}:end=${f(r.end)},setpts=PTS-STARTPTS[v${i}];`).join("\n") + "\n"
  + keep.map((_, i) => `[v${i}]`).join("") + `concat=n=${N}:v=1:a=0,fps=${FPS},${m.grade},`
  + `tpad=start_duration=${LEAD}:stop_mode=clone:stop_duration=${TAIL + 1},trim=duration=${f(total)},setsar=1,format=gbrp[foot];`;
const fx = `[1:v]scale=${m.width}:${m.height}:flags=bicubic,fps=${FPS},trim=duration=${f(total)},setpts=PTS-STARTPTS,format=gbrp[fx];`
  + `[foot][fx]blend=all_mode=screen:all_opacity=${m.fractalOpacity},format=yuv444p[bg];`;
const gfx = `[2:v]fps=${FPS},format=yuva444p[gfx];[bg][gfx]overlay=format=yuv444:eof_action=pass,trim=duration=${f(total)},format=${m.pixFmt}[vout];`;
const ms = Math.round(LEAD * 1000);
const aud = `${audioCut},loudnorm=I=${L.I}:TP=${L.TP}:LRA=${L.LRA}:measured_I=${meas.input_i}:measured_TP=${meas.input_tp}:measured_LRA=${meas.input_lra}:measured_thresh=${meas.input_thresh}:offset=${meas.target_offset}:linear=true,`
  + `aresample=48000,adelay=${ms}|${ms},apad,atrim=duration=${f(total)}[aout]`;
fs.writeFileSync("work/master.filter.txt", [vcut, fx, gfx, aud].join("\n"));

run(["-hide_banner", "-y", "-i", m.source, "-i", m.fractal, "-framerate", FPS, "-i", m.overlayPattern,
  "-/filter_complex", "work/master.filter.txt", "-map", "[vout]", "-map", "[aout]",
  ...m.videoCodec, "-c:a", "aac", "-b:a", "320k", "-ar", "48000", "-movflags", "+faststart", m.output]);
console.log("wrote", m.output);
