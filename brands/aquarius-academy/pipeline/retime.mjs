// Retime the mistakes transcript (exact-cut timeline) onto the frame-accurate
// footage master.mjs renders, so captions and beats stay locked to picture.
import fs from "node:fs";
const [txIn, edlP, txOut, sfArg] = process.argv.slice(2);
const SF = +sfArg || 24000 / 1001;
const keep = JSON.parse(fs.readFileSync(edlP)).source_keep_ranges;
let ce = 0, cf = 0;
const segs = keep.map((r) => { const k0 = Math.ceil(r.start * SF - 1e-6), k1 = Math.ceil(r.end * SF - 1e-6);
  const s = { ...r, ce, cf, f0: k0 / SF, d: (k1 - k0) / SF }; ce += r.end - r.start; cf += s.d; return s; });
export const map = (t) => {
  let s = segs.findLast((x) => t >= x.ce - 1e-9) ?? segs[0];
  const src = s.start + (t - s.ce);
  return +Math.min(Math.max(s.cf + (src - s.f0), s.cf), s.cf + s.d).toFixed(3);
};
const tx = JSON.parse(fs.readFileSync(txIn));
tx.words.forEach((w) => { w.start = map(w.start); w.end = map(w.end); });
tx.audio_duration_secs = +cf.toFixed(3);
fs.writeFileSync(txOut, JSON.stringify(tx, null, 1));
console.log(JSON.stringify({ footage: tx.audio_duration_secs }));
