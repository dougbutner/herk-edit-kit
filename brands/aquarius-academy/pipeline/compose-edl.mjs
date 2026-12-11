// Compose silence EDL (raw->silenced) and mistakes EDL (silenced->final) into
// keep ranges on the raw source timeline, and write an ffmpeg 4.x filter script.
import fs from "node:fs";
const [silP, misP, outP, crop] = process.argv.slice(2);
const sil = JSON.parse(fs.readFileSync(silP)).keep_ranges;
const mis = JSON.parse(fs.readFileSync(misP)).keep_ranges;
const toRaw = (a, b) => { // map [a,b] on silenced timeline -> raw segments
  const out = []; let acc = 0;
  for (const r of sil) { const len = r.end - r.start, s0 = acc, s1 = acc + len;
    const lo = Math.max(a, s0), hi = Math.min(b, s1);
    if (hi - lo > 0.001) out.push({ start: r.start + (lo - s0), end: r.start + (hi - s0) });
    acc = s1; }
  return out; };
let keep = mis.flatMap((r) => toRaw(r.start, r.end));
keep = keep.reduce((m, r) => { const l = m.at(-1); if (l && r.start - l.end < 0.01) l.end = r.end; else m.push({ ...r }); return m; }, []);
const dur = keep.reduce((s, r) => s + r.end - r.start, 0);
const f = (n) => n.toFixed(3);
let g = `[0:v]${crop},split=${keep.length}${keep.map((_, i) => `[vs${i}]`).join("")};\n[0:a]asplit=${keep.length}${keep.map((_, i) => `[as${i}]`).join("")};\n`;
keep.forEach((r, i) => {
  g += `[vs${i}]trim=start=${f(r.start)}:end=${f(r.end)},setpts=PTS-STARTPTS[v${i}];\n`;
  g += `[as${i}]atrim=start=${f(r.start)}:end=${f(r.end)},asetpts=PTS-STARTPTS,afade=t=in:d=0.015,afade=t=out:st=${f(r.end - r.start - 0.015)}:d=0.015[a${i}];\n`;
});
g += keep.map((_, i) => `[v${i}][a${i}]`).join("") + `concat=n=${keep.length}:v=1:a=1[v][a]`;
fs.writeFileSync(outP + ".filter.txt", g);
fs.writeFileSync(outP + ".edl.json", JSON.stringify({ source_keep_ranges: keep, edited_duration: +dur.toFixed(3) }, null, 1));
console.log(JSON.stringify({ segments: keep.length, edited_duration: +dur.toFixed(3) }));
