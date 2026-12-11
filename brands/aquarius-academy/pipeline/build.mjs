// Builds index.html for an Aquarius Academy long-form edit.
// Inputs: beats.json (video path, transcript path, sections, lower thirds).
// Layout follows brands/aquarius-academy/DESIGN.md.
import fs from "node:fs";

const cfg = JSON.parse(fs.readFileSync(process.argv[2] || "beats.json", "utf8"));
const tx = JSON.parse(fs.readFileSync(cfg.transcript, "utf8"));
const V = cfg.videoDuration;          // seconds of edited talking-head footage
const INTRO = 3.0, XF = 0.4;          // intro length, blur crossfade
const V0 = INTRO - XF;                // video start on the master timeline
const END = cfg.endCard ?? 20;
const END0 = +(V0 + V).toFixed(3);
const TOTAL = +(END0 + END).toFixed(3);
const W = cfg.render?.width ?? 1920, H = cfg.render?.height ?? 1080, S = W / 1920;
const OVERLAY = !!cfg.render?.overlayOnly;   // graphics only, transparent bg, composited later by ffmpeg
const plates = cfg.plates ?? {};
const plate = (name, file) => `<div class="plate p-${name}"><img src="assets/${file}" alt=""></div><div class="plate p2 p-${name}"><img src="assets/${file}" alt=""></div><div class="vig"></div>`;
const r = (n) => +n.toFixed(3);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ---------- caption groups: up to 3 words, break on punctuation / pauses ----------
const words = tx.words.filter((w) => (w.type ?? "word") === "word" && w.text.trim());
const groups = [];
let cur = [];
const flush = () => { if (cur.length) groups.push(cur); cur = []; };
words.forEach((w, i) => {
  const next = words[i + 1];
  cur.push(w);
  const ends = /[.!?,;:]$/.test(w.text);
  const gap = next ? next.start - w.end : 99;
  if (cur.length >= 3 || ends || gap > 0.35) flush();
});
flush();
// hide captions while a full-screen section card is up
const cardSpans = cfg.sections.map((s) => [s.at - 0.1, s.at + s.hold + 0.5]);
const covered = (t) => cardSpans.some(([a, b]) => t >= a && t < b);
const caps = [];
groups.forEach((g, i) => {
  const s = g[0].start;
  const nextStart = groups[i + 1] ? groups[i + 1][0].start : g.at(-1).end + 0.4;
  const e = Math.min(nextStart, g.at(-1).end + 0.6);
  if (covered(s)) return;
  const text = g.map((w) => w.text).join(" ").replace(/[.,;:!?]+$/, "").replace(/[“”"]/g, "");
  caps.push({ s: r(V0 + s), e: r(V0 + e), text: text.toUpperCase() });
});

// ---------- HTML ----------
const sectionHtml = cfg.sections.map((s, i) => `
  <div id="sec-${i}" class="clip card" data-start="${r(V0 + s.at)}" data-duration="${r(s.hold + 0.5)}" data-track-index="${6 + (i % 2)}">
    ${plate("sec" + i, s.plate ?? "plate-membrane.jpg")}
    <div class="card-inner">
      ${s.part ? `<div class="part">${esc(s.part)}</div>` : ""}
      <div class="chip big">${esc(s.title)}</div>
      ${s.sub ? `<div class="sub">${esc(s.sub)}</div>` : ""}
    </div>
  </div>`).join("");

const ltHtml = cfg.lowerThirds.map((l, i) => `
  <div id="lt-${i}" class="clip lt" data-start="${r(V0 + l.at)}" data-duration="${l.hold ?? 4.4}" data-track-index="${4 + (i % 2)}">
    <div class="chip lt-chip">${esc(l.name)}</div>
    <div class="lt-role">${esc(l.role)}</div>
  </div>`).join("");

const capHtml = caps.map((c, i) => `<div class="cap" id="c${i}"><span class="chip cap-chip">${esc(c.text)}</span></div>`).join("\n");

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=${W}, height=${H}">
<title>${esc(cfg.title)}</title>
<script src="assets/gsap.min.js"></script>
<style>
@font-face{font-family:"Bebas Neue";src:url("assets/fonts/BebasNeue-Regular.otf") format("opentype");font-weight:400}
@font-face{font-family:"Open Sans";src:url("assets/fonts/OpenSans-Regular.ttf") format("truetype");font-weight:400}
@font-face{font-family:"Open Sans";src:url("assets/fonts/OpenSans-Bold.ttf") format("truetype");font-weight:700}
:root{--aa-space:#111013;--aa-nebula:#201848;--aa-indigo:#4B0082;--aa-gold:#FFD700;--aa-ink:#000;--aa-white:#fff;--aa-mist:#B9B4D6;--aa-strip:rgba(17,16,19,0.72)}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:${OVERLAY ? "rgba(0,0,0,0)" : "var(--aa-space)"};color:#fff;font-family:"Open Sans",sans-serif}
#root{position:relative;width:${W}px;height:${H}px;overflow:hidden;background:${OVERLAY ? "rgba(0,0,0,0)" : "var(--aa-space)"}}
#stage{position:absolute;left:0;top:0;width:1920px;height:1080px;zoom:${S}}
#face-wrap{position:absolute;inset:0;overflow:hidden;z-index:0}
#face{position:absolute;inset:0;width:1920px;height:1080px;object-fit:cover;filter:contrast(1.06) saturate(1.12)}
.chip{position:relative;display:inline-block;background:var(--aa-gold);color:var(--aa-ink);font-family:"Bebas Neue",sans-serif;text-transform:uppercase;line-height:1;padding:.25em .45em .18em;letter-spacing:.01em}
.chip::before,.chip::after{content:"";position:absolute;top:0;bottom:0;width:6px;background:#fff}
.chip::before{left:-16px}.chip::after{right:-16px}
.lt-chip::after{display:none}
/* plates */
.card{position:absolute;inset:0;z-index:20;overflow:hidden;background:var(--aa-space)}
.plate{position:absolute;left:50%;top:50%;width:2300px;height:2300px;margin:-1150px 0 0 -1150px;opacity:.62}
.plate img{width:100%;height:100%;object-fit:cover;display:block}
.plate.p2{opacity:.28;mix-blend-mode:screen}
.vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 46%,rgba(32,24,72,0.18),rgba(17,16,19,0.55) 55%,rgba(17,16,19,0.92) 100%)}
.card-inner{position:relative;z-index:1;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;padding:120px}
.part{font-family:"Bebas Neue";font-size:44px;color:var(--aa-mist);letter-spacing:.08em}
.chip.big{font-size:128px}
.sub{font-weight:700;font-size:40px;color:#fff;text-align:center;max-width:1400px}
/* intro */
#intro .card-inner{gap:18px}
#intro-logo{width:260px;height:260px}
#intro-name{font-family:"Bebas Neue";font-size:120px;letter-spacing:.04em;color:#fff;display:flex}
#intro-name span{display:inline-block;white-space:pre}
#intro-url{font-size:32px;color:var(--aa-mist)}
/* logo bug: unaltered, bottom-right, 120px, 48px inset */
#logo{position:absolute;right:48px;bottom:48px;width:120px;height:120px;z-index:30}
/* lower third */
.lt{position:absolute;left:96px;top:742px;z-index:15;display:flex;flex-direction:column;align-items:flex-start;gap:10px}
.lt .lt-chip{font-size:64px;margin-left:16px}
.lt-role{font-weight:700;font-size:34px;background:var(--aa-strip);padding:8px 18px;margin-left:16px}
/* captions: chip centre at 86% height */
#caps{position:absolute;inset:0;z-index:12;pointer-events:none}
.cap{position:absolute;left:0;right:0;top:${Math.round(1080 * 0.86)}px;transform:translateY(-50%);text-align:center;opacity:0}
.cap-chip{font-size:64px}
/* end card */
#endcard .card-inner{justify-content:flex-start;padding-top:${Math.round(1080 * 0.28) - 120}px;gap:26px}
#end-logo{width:240px;height:240px}
#end-line{font-weight:700;font-size:40px}
</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${TOTAL}" data-width="${W}" data-height="${H}">
<div id="stage">
${OVERLAY ? "" : `  <div id="face-wrap">
    <video id="face" data-start="${V0}" data-duration="${V}" data-track-index="0" src="${cfg.video}" muted playsinline></video>
  </div>
  <audio id="voice" data-start="${V0}" data-duration="${V}" data-track-index="1" data-volume="1" src="${cfg.video}"></audio>`}

  <div id="intro" class="clip card" data-start="0" data-duration="${INTRO}" data-track-index="2">
    ${plate("intro", plates.intro ?? "plate-space.jpg")}
    <div class="card-inner">
      <img id="intro-logo" src="assets/aa-logo-512.png" alt="Aquarius Academy">
      <div id="intro-name">${[..."AQUARIUS ACADEMY"].map((c) => `<span>${c}</span>`).join("")}</div>
      <div id="intro-url">aquarius.academy</div>
    </div>
  </div>

  <img id="logo-bug" class="clip" data-start="${V0}" data-duration="${r(V)}" data-track-index="3" src="assets/aa-logo-512.png" alt="" style="position:absolute;right:48px;bottom:48px;width:120px;height:120px;z-index:30">
${ltHtml}
  <div id="caps" class="clip" data-start="${V0}" data-duration="${r(V)}" data-track-index="8">
${capHtml}
  </div>
${sectionHtml}
  <div id="endcard" class="clip card" data-start="${END0}" data-duration="${END}" data-track-index="9">
    ${plate("end", plates.end ?? "plate-space.jpg")}
    <div class="card-inner">
      <img id="end-logo" src="assets/aa-logo-512.png" alt="Aquarius Academy">
      <div class="chip big" id="end-chip">KEEP LEARNING</div>
      <div id="end-line">Free courses at aquarius.academy</div>
    </div>
  </div>
</div>
</div>
<script>
const tl = gsap.timeline({ paused: true });
const V0 = ${V0}, END0 = ${END0}, TOTAL = ${TOTAL};
// intro
tl.to("#intro", { scale: 1.04, duration: ${INTRO}, ease: "sine.inOut" }, 0);
tl.from("#intro-logo", { scale: 0.92, opacity: 0, duration: 0.6, ease: "back.out(1.4)" }, 0.2);
tl.from("#intro-name span", { opacity: 0, y: 30, duration: 0.5, stagger: 0.05, ease: "power3.out" }, 0.7);
tl.from("#intro-url", { opacity: 0, y: 10, duration: 0.5, ease: "power2.out" }, 1.4);
tl.to("#intro", { opacity: 0, filter: "blur(18px)", duration: ${XF}, ease: "power2.inOut" }, ${INTRO - XF});
${OVERLAY ? "" : `tl.from("#face-wrap", { filter: "blur(18px)", duration: ${XF}, ease: "power2.inOut" }, ${V0});`}
tl.from("#logo-bug", { opacity: 0, duration: 0.5, ease: "power2.out" }, V0 + 0.4);
// lower thirds
${cfg.lowerThirds.map((l, i) => `tl.from("#lt-${i} .lt-chip", { x: -40, opacity: 0, duration: 0.45, ease: "power3.out" }, ${r(V0 + l.at + 0.05)});
tl.from("#lt-${i} .lt-role", { x: -30, opacity: 0, duration: 0.45, ease: "back.out(1.4)" }, ${r(V0 + l.at + 0.25)});
tl.to("#lt-${i}", { opacity: 0, duration: 0.4, ease: "power2.inOut" }, ${r(V0 + l.at + (l.hold ?? 4.4) - 0.4)});`).join("\n")}
// section cards: blur crossfade in, hold, blur crossfade out
${cfg.sections.map((s, i) => { const a = r(V0 + s.at); return `tl.from("#sec-${i}", { opacity: 0, filter: "blur(16px)", duration: 0.45, ease: "power2.inOut" }, ${a});
tl.from("#sec-${i} .chip", { y: 30, opacity: 0, duration: 0.5, ease: "back.out(1.4)" }, ${r(a + 0.2)});
tl.from("#sec-${i} .sub", { y: 16, opacity: 0, duration: 0.5, ease: "power3.out" }, ${r(a + 0.45)});
${s.part ? `tl.from("#sec-${i} .part", { opacity: 0, duration: 0.5, ease: "sine.inOut" }, ${r(a + 0.1)});` : ""}
tl.to("#sec-${i}", { opacity: 0, filter: "blur(16px)", duration: 0.45, ease: "power2.inOut" }, ${r(a + s.hold + 0.05)});`; }).join("\n")}
// captions: cut on, cut off
const CAPS = ${JSON.stringify(caps.map((c) => [c.s, c.e]))};
CAPS.forEach(([s, e], i) => { tl.set("#c" + i, { opacity: 1 }, s); tl.set("#c" + i, { opacity: 0 }, e); });
// end card
tl.from("#endcard", { opacity: 0, filter: "blur(16px)", duration: 0.5, ease: "power2.inOut" }, END0);
tl.from("#end-logo", { scale: 0.92, opacity: 0, duration: 0.6, ease: "back.out(1.4)" }, END0 + 0.3);
tl.from("#end-chip", { y: 30, opacity: 0, duration: 0.5, ease: "power3.out" }, END0 + 0.7);
tl.from("#end-line", { y: 14, opacity: 0, duration: 0.5, ease: "power2.out" }, END0 + 1.0);
tl.to("#endcard", { scale: 1.03, duration: ${END}, ease: "sine.inOut" }, END0);
tl.to("#endcard .card-inner", { opacity: 0, duration: 1.0, ease: "power2.inOut" }, TOTAL - 1.0);
// ambient fractal drift on card plates
const drift = (sel, t0, dur, dir) => {
  tl.fromTo(sel + " .plate:not(.p2)", { rotation: -4 * dir, scale: 1.0 }, { rotation: 4 * dir, scale: 1.12, duration: dur, ease: "sine.inOut" }, t0);
  tl.fromTo(sel + " .plate.p2", { rotation: 6 * dir, scale: 1.15 }, { rotation: -6 * dir, scale: 1.0, duration: dur, ease: "sine.inOut" }, t0);
};
drift("#intro", 0, ${INTRO}, 1);
${cfg.sections.map((s, i) => `drift("#sec-${i}", ${r(V0 + s.at)}, ${r(s.hold + 0.5)}, ${i % 2 ? -1 : 1});`).join("\n")}
drift("#endcard", END0, ${END}, -1);
window.__timelines = window.__timelines || {};
window.__timelines["main"] = tl;
</script></body></html>
`;
fs.writeFileSync(process.argv[3] || "index.html", html);
console.log(JSON.stringify({ total: TOTAL, captions: caps.length, sections: cfg.sections.length, lowerThirds: cfg.lowerThirds.length }));
