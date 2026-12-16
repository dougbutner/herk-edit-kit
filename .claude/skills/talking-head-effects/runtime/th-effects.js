/*
 * th-effects.js: talking-head effects for HyperFrames compositions.
 *
 * Copy into a project's assets/ and load it after GSAP and face-track.js:
 *   <script src="assets/face-track.js"></script>
 *   <script src="assets/th-effects.js"></script>
 *
 * Every helper adds tweens to the composition's one paused timeline,
 * synchronously, from values computed up front. Nothing reads the clock or
 * the network, so renders are deterministic.
 *
 * Layer stack (see the skill's references/effects.md for the HTML):
 *   #th-rig      follow-cam drift (x, y)
 *   #th-camera   pushes and punch-ins (scale around the face)
 *     #th-plate    the source video
 *     #th-dim      spotlight darkening of the room
 *     #th-glow     brand glow behind the head
 *     #th-grade    before/after grade overlay (gradeSwipe)
 *     #th-dim      (as above)
 *     #th-behind   words, cards and orbit backs that sit behind the speaker
 *     #th-subjects the speaker cut-outs, one <video> per window (scripts/cutout.mjs)
 *     #th-over     in the picture but over the speaker: brackets, orbit fronts, freeze frames
 *   #th-front    name tags, stat cards, checklists (not moved by the camera)
 */
(function () {
  'use strict';

  // Shared timings for the newer effects, scaled per preset below.
  var FX = {
    lock: { zoom: 1.2, snap: 0.25, every: 0.2 },
    freeze: { push: 1.06, pop: 1.04, outline: 6, grey: 0.85, dim: 0.55, ramp: 0.3 },
    orbit: { turns: 0.75, radius: 1.35, tilt: 0.28, size: 0.9, enter: 0.45 },
    card: { enter: 0.35, exit: 0.3, count: 0.5, blur: 3 },
    photo: { pop: 0.2, from: 1.15, height: 2.3 },
    stack: { pop: 0.18, from: 1.25, max: 3, size: 0.28 },
    point: { draw: 0.45, label: 0.3 },
    pics: { drift: 14, focus: 0.5, size: 0.24 },
    tier: { rowH: 92, pop: 0.25, drop: 0.45 },
    diagram: { draw: 0.4, stagger: 0.5 },
    tour: { zoom: 1.6, glide: 0.8, ease: 'power3.inOut' },
    dolly: { amount: 0.3 },
    rack: { blur: 10, ramp: 0.6 },
    parallax: { to: 1.3, depth: 0.8, ease: 'power2.inOut' },
    isolate: { ramp: 0.5, contrast: 1.15, dim: 0.85 },
    aura: { size: 20, ramp: 0.5, breath: 0.9 },
    pulse: { count: 3, gap: 0.22, life: 1.3, reach: 4.5 },
    sweep: { duration: 1.1, cut: 0.7 },
    knock: { hold: 0.9, through: 9 },
    swipe: { wipe: 1.1, look: 'saturate(1.5) contrast(1.18) brightness(1.03)', before: 'saturate(0.35) contrast(0.85) brightness(1.08)' },
    sil: { hold: 0.8, reveal: 1.2 },
  };

  var PRESETS = {
    // Teaching material that wants the speaker to carry it: motion breathes.
    calm: {
      push: { to: 1.05, inEase: 'sine.inOut', endMode: 'jump' },
      jump: { to: 1.25, hold: 2 },
      follow: { scale: 1.05, strength: 0.5, every: 0.5 },
      word: { enter: 0.7, exit: 0.5, rise: 0.35, enterEase: 'expo.out', exitEase: 'power2.in' },
      spot: { dim: 0.6, ramp: 0.6 },
    },
    // Aquarius Academy default since the first test: clearly visible moves,
    // still smooth, no shakes or glitches.
    bold: {
      push: { to: 1.1, inEase: 'sine.inOut', endMode: 'jump' },
      jump: { to: 1.35, hold: 2 },
      follow: { scale: 1.08, strength: 0.6, every: 0.4 },
      word: { enter: 0.5, exit: 0.4, rise: 0.45, enterEase: 'expo.out', exitEase: 'power2.in' },
      spot: { dim: 0.72, ramp: 0.45 },
    },
    // Opt-in for hype shorts: harder moves.
    viral: {
      push: { to: 1.15, inEase: 'sine.inOut', endMode: 'jump' },
      jump: { to: 1.5, hold: 1.8 },
      follow: { scale: 1.1, strength: 0.7, every: 0.33 },
      word: { enter: 0.3, exit: 0.27, rise: 0.5, enterEase: 'expo.out', exitEase: 'power2.in' },
      spot: { dim: 0.75, ramp: 0.4 },
    },
  };

  var state = null;

  function setup(opts) {
    var track = opts.track || window.FACE_TRACK;
    if (!track || !track.frames || !track.frames.length) throw new Error('th-effects: no face track. Run scripts/track-face.mjs and load face-track.js first.');
    state = {
      track: track,
      width: opts.width,
      height: opts.height,
      p: clonePreset(opts.intensity || 'calm'),
      rig: opts.rig || '#th-rig',
      camera: opts.camera || '#th-camera',
      dim: opts.dim || '#th-dim',
      glow: opts.glow || '#th-glow',
      safeTop: opts.safeTop == null ? 0 : opts.safeTop,
    };
    if (!state.p) throw new Error('th-effects: unknown intensity ' + opts.intensity);
    // `settings` (or the older `overrides`) refines any preset value per
    // project: { jump: { to: 1.4 }, word: { enter: 0.6 } }. TH.settings()
    // returns what is in force, for the plan and VERIFY.md.
    var custom = opts.settings || opts.overrides;
    if (custom) {
      Object.keys(custom).forEach(function (k) {
        state.p[k] = Object.assign({}, state.p[k], custom[k]);
      });
    }
    return state;
  }

  function clonePreset(name) {
    var base = PRESETS[name];
    if (!base) return null;
    var out = {};
    Object.keys(base).forEach(function (k) { out[k] = Object.assign({}, base[k]); });
    var scale = { calm: 0.85, bold: 1, viral: 1.2 }[name];
    Object.keys(FX).forEach(function (k) { out[k] = Object.assign({ scale: scale }, FX[k]); });
    out.lock.zoom = 1 + (FX.lock.zoom - 1) * scale;
    out.parallax.to = 1 + (FX.parallax.to - 1) * scale;
    out.parallax.depth = 1 - (1 - FX.parallax.depth) * scale;
    out.freeze.push = 1 + (FX.freeze.push - 1) * scale;
    return out;
  }

  function need() {
    if (!state) throw new Error('th-effects: call TH.setup() first.');
    return state;
  }

  // ---- face track lookups -------------------------------------------------

  function framesBetween(t0, t1) {
    var out = [];
    var f = need().track.frames;
    for (var i = 0; i < f.length; i++) if (f[i][0] >= t0 - 1e-6 && f[i][0] <= t1 + 1e-6) out.push(f[i]);
    if (!out.length) {
      var mid = (t0 + t1) / 2;
      var best = f[0];
      for (var j = 1; j < f.length; j++) if (Math.abs(f[j][0] - mid) < Math.abs(best[0] - mid)) best = f[j];
      out.push(best);
    }
    return out;
  }

  /** Face centre, highest head top and lowest chin over a window, in pixels. */
  function focus(t0, t1) {
    var s = need();
    var list = framesBetween(t0, t1);
    var cx = 0, cy = 0, w = 0, top = 1, chin = 0;
    list.forEach(function (r) {
      cx += r[1]; cy += r[2]; w += r[3];
      top = Math.min(top, r[5]); chin = Math.max(chin, r[6]);
    });
    var n = list.length;
    return { x: (cx / n) * s.width, y: (cy / n) * s.height, faceW: (w / n) * s.width, headTop: top * s.height, chin: chin * s.height };
  }

  // ---- camera -------------------------------------------------------------

  /**
   * Camera values that scale around a point and keep it where it is on screen.
   * Every camera move uses this (origin 0 0, x, y, scale), so moves and
   * keyframes compose without a jump when the focus point changes.
   */
  function cam(scale, fx, fy) {
    var s = need();
    var clamp = function (v, lo) { return Math.max(lo, Math.min(0, v)); };
    return {
      transformOrigin: '0px 0px',
      scale: scale,
      x: clamp(fx * (1 - scale), s.width * (1 - scale)),
      y: clamp(fy * (1 - scale), s.height * (1 - scale)),
    };
  }

  function camAt(scale, t0, t1, point) {
    var f = focus(t0, t1);
    return cam(scale, point ? point[0] : f.x, point ? point[1] : f.y);
  }

  /**
   * Jump zoom: a hard cut in on the face, held 1.5 to 3 s, then a hard cut
   * back. No transition either way; it reads as a second camera. Use on the
   * line that teaches the point. `free: true` lifts the 1.5 to 3 s limit.
   */
  function jumpZoom(tl, o) {
    var s = need(), p = Object.assign({}, s.p.jump, o);
    var hold = p.free ? p.hold : Math.max(1.5, Math.min(3, p.hold));
    tl.set(s.camera, camAt(p.to, p.at, p.at + hold, p.point), p.at);
    tl.set(s.camera, cam(1, 0, 0), p.at + hold);
  }

  /**
   * Slow push toward the face across a sentence. No zoom-out: at `end` it
   * jumps back to the full frame (`endMode: 'jump'`, default) or stays pushed
   * in for the next cut (`endMode: 'hold'`).
   */
  function slowPush(tl, o) {
    var s = need(), p = Object.assign({}, s.p.push, o);
    var mode = p.endMode;
    tl.set(s.camera, camAt(1, p.start, p.end, p.point), p.start);
    tl.to(s.camera, Object.assign(camAt(p.to, p.start, p.end, p.point), { duration: p.end - p.start, ease: p.inEase }), p.start);
    if (mode !== 'hold') tl.set(s.camera, cam(1, 0, 0), p.end);
  }

  /**
   * Keyframe the camera by hand. Each key: { at, zoom, point: [x, y] (px,
   * default the face), ease }. The first key and any `ease: 'cut'` jump to
   * the key at its time; any GSAP ease moves there from the previous key.
   *   TH.camera(tl, [{ at: 4, zoom: 1 }, { at: 6, zoom: 1.3, ease: 'power2.inOut' }, { at: 9, zoom: 1, ease: 'cut' }])
   */
  function camera(tl, list) {
    var s = need();
    var prev = null;
    list.slice().sort(function (a, b) { return a.at - b.at; }).forEach(function (k) {
      var v = camAt(k.zoom == null ? 1 : k.zoom, k.at - 0.25, k.at + 0.25, k.point);
      if (!prev || k.ease === 'cut') tl.set(s.camera, v, k.at);
      else tl.to(s.camera, Object.assign(v, { duration: k.at - prev.at, ease: k.ease || 'sine.inOut' }), prev.at);
      prev = k;
    });
  }

  /**
   * Keyframe any element or layer: TH.keys(tl, '#th-glow', [{ at: 3, opacity: 0 },
   * { at: 4, opacity: 1, scale: 1.2, ease: 'power2.out' }, { at: 7, opacity: 0, ease: 'cut' }]).
   */
  function keys(tl, target, list) {
    var prev = null;
    list.slice().sort(function (a, b) { return a.at - b.at; }).forEach(function (k) {
      var v = {};
      Object.keys(k).forEach(function (n) { if (n !== 'at' && n !== 'ease') v[n] = k[n]; });
      if (!prev || k.ease === 'cut') tl.set(target, v, k.at);
      else tl.to(target, Object.assign(v, { duration: k.at - prev.at, ease: k.ease || 'sine.inOut' }), prev.at);
      prev = k;
    });
  }

  /** The settings in force (preset plus project settings). */
  function settings() {
    return JSON.parse(JSON.stringify(need().p));
  }

  /**
   * Soft follow-cam: the frame drifts with the speaker, partially and slowly.
   * Keyframes every `every` seconds; the rig is scaled so the pan never
   * exposes an edge.
   */
  function followCam(tl, o) {
    var s = need(), p = Object.assign({}, s.p.follow, o);
    var start = p.start || 0;
    var end = p.end;
    var maxX = ((p.scale - 1) * s.width) / 2;
    var maxY = ((p.scale - 1) * s.height) / 2;
    var clamp = function (v, m) { return Math.max(-m, Math.min(m, v)); };
    var at = function (t) {
      var f = focus(t - p.every / 2, t + p.every / 2);
      return {
        x: clamp((s.width / 2 - f.x) * p.strength * p.scale, maxX),
        y: clamp((s.height * 0.4 - f.y) * p.strength * p.scale, maxY),
      };
    };
    var first = at(start);
    tl.set(s.rig, { scale: p.scale, x: first.x, y: first.y, transformOrigin: '50% 50%' }, start);
    for (var t = start; t < end - 1e-6; t += p.every) {
      var d = Math.min(p.every, end - t);
      var next = at(t + d);
      tl.to(s.rig, { x: next.x, y: next.y, duration: d, ease: 'sine.inOut' }, t);
    }
  }

  // ---- behind the speaker -------------------------------------------------

  /**
   * A word that rises from behind the head (or behind the shoulders, `wall`).
   * `above`: the baseline sits just under the head top, so the head covers only
   *          the bottom of the letters. Needs headroom: mostly 9:16.
   * `wall`:  across the frame at eye height. A phrase splits around the head
   *          (first half left, rest right, hair in the gap); a single word
   *          stays whole, so it must be at least ~3 face-widths wide to read.
   * `auto`:  `above` when it fits under the safe top, else `wall`.
   */
  function textBehind(tl, o) {
    var s = need(), p = Object.assign({}, s.p.word, o);
    var el = typeof p.el === 'string' ? document.querySelector(p.el) : p.el;
    if (!el) throw new Error('th-effects: textBehind element not found: ' + p.el);
    var f = focus(p.start, p.end);
    var size = parseFloat(window.getComputedStyle(el).fontSize) || 160;
    // Fonts may not be loaded while the timeline is built, so widths are
    // estimated from an average advance per character (Bebas Neue ~0.42em
    // with +0.02em tracking; pass `advance` for wider faces). The word shrinks
    // rather than run off the frame: a giant word cut by the edge never ships.
    var advance = p.advance || 0.45;
    var margin = p.margin == null ? s.width * 0.05 : p.margin;
    var fit = function (text, room) {
      var est = text.length * advance * size;
      if (est > room) size = Math.floor(room / (text.length * advance));
    };
    var place = p.place || 'auto';
    var top = f.headTop + (p.overlap == null ? 0.15 : p.overlap) * size - 0.72 * size;
    if (place === 'auto') place = top >= s.safeTop ? 'above' : 'wall';
    if (place === 'wall') top = f.y - 0.45 * size;
    el.style.position = 'absolute';
    el.style.lineHeight = '0.9';
    el.style.whiteSpace = 'nowrap';
    el.style.top = Math.round(top) + 'px';
    var cx = p.x == null ? f.x : p.x;
    var words = el.textContent.trim().split(/\s+/);
    if (place === 'wall' && words.length > 1 && p.split !== false) {
      // Split the phrase around the head so no word loses its middle letters:
      // the first half ends just inside the face's left edge, the rest starts
      // just inside its right edge, and the hair tucks into the gap.
      var cut = Math.ceil(words.length / 2);
      var gap = f.faceW * (p.gap == null ? 0.9 : p.gap);
      fit(words.slice(0, cut).join(' '), cx - gap / 2 - margin);
      fit(words.slice(cut).join(' '), s.width - margin - (cx + gap / 2));
      el.style.fontSize = size + 'px';
      top = f.y - 0.45 * size;
      el.style.top = Math.round(top) + 'px';
      el.textContent = '';
      el.style.left = '0px';
      el.style.width = s.width + 'px';
      var left = document.createElement('span');
      var right = document.createElement('span');
      left.textContent = words.slice(0, cut).join(' ');
      right.textContent = words.slice(cut).join(' ');
      left.style.position = right.style.position = 'absolute';
      left.style.right = Math.round(s.width - (cx - gap / 2)) + 'px';
      right.style.left = Math.round(cx + gap / 2) + 'px';
      el.appendChild(left);
      el.appendChild(right);
      place = 'split';
    } else {
      var text = words.join(' ');
      fit(text, s.width - 2 * margin);
      var half = (text.length * advance * size) / 2;
      cx = Math.max(margin + half, Math.min(s.width - margin - half, cx));
      el.style.fontSize = size + 'px';
      if (place === 'above') top = f.headTop + (p.overlap == null ? 0.15 : p.overlap) * size - 0.72 * size;
      else top = f.y - 0.45 * size;
      el.style.top = Math.round(top) + 'px';
      el.style.left = Math.round(cx) + 'px';
      el.style.transform = 'translateX(-50%)';
    }
    el.setAttribute('data-th-place', place);
    var rise = p.rise * size;
    tl.fromTo(el, { y: rise, opacity: 0 }, { y: 0, opacity: 1, duration: p.enter, ease: p.enterEase, immediateRender: true }, p.start);
    if (p.exitStyle === 'blow') {
      tl.to(el, { scale: 1.4, filter: 'blur(14px)', opacity: 0, duration: p.exit, ease: p.exitEase }, p.end - p.exit);
    } else {
      tl.to(el, { y: rise * 0.6, opacity: 0, duration: p.exit, ease: p.exitEase }, p.end - p.exit);
    }
  }

  /**
   * Dim the room and keep the speaker lit, with a glow behind the head.
   * Keyframeable: `keys: [{ at, dim, glow, size, ease }]` sets the room's
   * darkness (0 to 1), the glow's opacity (0 to 1) and size over the window,
   * so it can build, breathe, or hand over to another effect. Without keys it
   * ramps in to `dim`, holds, and ramps out. Needs a cut-out.
   */
  function spotlight(tl, o) {
    var s = need(), p = Object.assign({}, s.p.spot, o);
    var f = focus(p.start, p.end);
    var dim = document.querySelector(s.dim);
    var glow = document.querySelector(s.glow);
    var r = Math.round(f.faceW * 2.2 * (p.radius || 1));
    var g = p.glow === false ? 0 : 1;
    var list = p.keys && p.keys.length ? p.keys.slice() : [
      { at: p.start, dim: 0, glow: 0, size: 0.9 },
      { at: p.start + p.ramp, dim: p.dim, glow: g, size: 1, ease: 'sine.inOut' },
      { at: p.end - p.ramp, dim: p.dim, glow: g, size: 1.06, ease: 'sine.inOut' },
      { at: p.end, dim: 0, glow: 0, size: 1.06, ease: 'sine.inOut' },
    ];
    if (dim) {
      // Painted on the timeline: silhouetteIntro and other spotlights share #th-dim.
      tl.set(dim, { background: 'radial-gradient(circle ' + r * 1.4 + 'px at ' + Math.round(f.x) + 'px ' + Math.round(f.y) + 'px, rgba(0,0,0,0) 0%, rgba(0,0,0,1) 100%)' }, p.start - 0.001);
      keys(tl, dim, list.map(function (k) { return { at: k.at, opacity: k.dim == null ? p.dim : k.dim, ease: k.ease }; }));
    }
    if (glow) {
      tl.set(glow, { left: Math.round(f.x - r) + 'px', top: Math.round(f.y - r) + 'px', width: r * 2 + 'px', height: r * 2 + 'px' }, p.start - 0.001);
      keys(tl, glow, list.map(function (k) { return { at: k.at, opacity: k.glow == null ? 1 : k.glow, scale: k.size == null ? 1 : k.size, ease: k.ease }; }));
    }
  }

  // ---- helpers for the newer effects ----------------------------------------

  function $(sel) {
    var el = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (!el) throw new Error('th-effects: element not found: ' + sel);
    return el;
  }

  function layer(sel) {
    var el = document.querySelector(sel);
    if (!el) throw new Error('th-effects: add ' + sel + ' to the layer stack (references/effects.md).');
    return el;
  }

  function make(parent, cls, css) {
    var el = document.createElement('div');
    el.className = cls;
    el.style.position = 'absolute';
    Object.keys(css || {}).forEach(function (k) { el.style[k] = css[k]; });
    parent.appendChild(el);
    return el;
  }

  /** The side of the face with more room, and the room there in pixels. */
  function roomySide(f) {
    var s = need();
    var left = f.x - f.faceW;
    var right = s.width - (f.x + f.faceW);
    return right >= left ? { side: 'right', room: right } : { side: 'left', room: left };
  }

  // ---- locked-on ----------------------------------------------------------

  /**
   * Corner brackets snap onto the face from oversize and ride it while the
   * camera pushes in. Optional `label` sits under the chin.
   */
  function lockedOn(tl, o) {
    var s = need(), p = Object.assign({}, s.p.lock, o);
    var over = layer('#th-over');
    var box = make(over, 'th-lock', { left: '0px', top: '0px', opacity: '0' });
    var corners = ['tl', 'tr', 'bl', 'br'].map(function (c) {
      var arm = make(box, 'th-lock-' + c, { width: '22%', height: '22%' });
      var b = (p.stroke || 6) + 'px solid ' + (p.color || '#FFD700');
      arm.style[c[0] === 't' ? 'top' : 'bottom'] = '0';
      arm.style[c[1] === 'l' ? 'left' : 'right'] = '0';
      arm.style[c[0] === 't' ? 'borderTop' : 'borderBottom'] = b;
      arm.style[c[1] === 'l' ? 'borderLeft' : 'borderRight'] = b;
      return arm;
    });
    var at = function (t) {
      var f = focus(t - p.every / 2, t + p.every / 2);
      var w = f.faceW * 1.5;
      var h = (f.chin - f.headTop) * 1.12;
      return { x: f.x - w / 2, y: f.headTop - h * 0.06, width: w, height: h };
    };
    var first = at(p.start);
    tl.set(box, Object.assign({}, first, { opacity: 0, scale: 1.45, transformOrigin: '50% 50%' }), p.start - 0.001);
    tl.to(box, { opacity: 1, duration: 0.08, ease: 'none' }, p.start);
    tl.to(box, { scale: 1, duration: p.snap, ease: 'expo.out' }, p.start);
    for (var t = p.start; t < p.end - 1e-6; t += p.every) {
      var d = Math.min(p.every, p.end - t);
      tl.to(box, Object.assign({ duration: d, ease: 'sine.inOut' }, at(t + d)), t);
    }
    tl.to(box, { scale: 1.25, opacity: 0, duration: 0.25, ease: 'power2.in' }, p.end - 0.25);
    var f0 = focus(p.start, p.end);
    tl.set(s.camera, cam(1, f0.x, f0.y), p.start);
    tl.to(s.camera, Object.assign(cam(p.zoom, f0.x, f0.y), { duration: p.end - p.start - 0.45, ease: 'power2.out' }), p.start);
    tl.to(s.camera, Object.assign(cam(1, f0.x, f0.y), { duration: 0.45, ease: 'sine.inOut' }), p.end - 0.45);
    if (p.label) {
      var tag = make(over, 'th-lock-label', { left: Math.round(f0.x) + 'px', top: Math.round(f0.chin + 24) + 'px', opacity: '0', transform: 'translateX(-50%)' });
      tag.textContent = p.label;
      tl.fromTo(tag, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out', immediateRender: true }, p.start + p.snap);
      tl.to(tag, { opacity: 0, duration: 0.2, ease: 'power2.in' }, p.end - 0.25);
    }
    return corners;
  }

  // ---- freeze frame -------------------------------------------------------

  /**
   * The shot freezes, the room greys and darkens, and the speaker pops 4% with
   * a white sticker outline. `el` is an authored `.th-freeze` in #th-over
   * holding `img.th-still` and `img.th-cut` from scripts/freeze-still.mjs.
   * The one visible spring of a film.
   */
  function freezeFrame(tl, o) {
    var s = need(), p = Object.assign({}, s.p.freeze, o);
    var el = $(p.el);
    var still = el.querySelector('.th-still');
    var cut = el.querySelector('.th-cut');
    var label = el.querySelector('.th-freeze-label');
    var w = p.outline;
    var outline = ['drop-shadow(' + w + 'px 0 0 #fff)', 'drop-shadow(-' + w + 'px 0 0 #fff)', 'drop-shadow(0 ' + w + 'px 0 #fff)', 'drop-shadow(0 -' + w + 'px 0 #fff)', 'drop-shadow(0 18px 30px rgba(0,0,0,.45))'].join(' ');
    var f = focus(p.start, p.start + 0.1);
    tl.set(el, { opacity: 1 }, p.start);
    tl.set(el, { opacity: 0 }, p.end);
    tl.fromTo(still, { filter: 'grayscale(0) brightness(1)' }, { filter: 'grayscale(' + p.grey + ') brightness(' + p.dim + ')', duration: p.ramp, ease: 'sine.inOut', immediateRender: false }, p.start);
    if (cut) {
      cut.style.transformOrigin = Math.round(f.x) + 'px ' + Math.round(f.chin) + 'px';
      tl.fromTo(cut, { scale: 1, filter: 'none' }, { scale: p.pop, filter: outline, duration: 0.35, ease: 'back.out(2.2)', immediateRender: false }, p.start + 0.05);
    }
    el.style.transformOrigin = Math.round(f.x) + 'px ' + Math.round(f.y) + 'px';
    tl.fromTo(el, { scale: 1 }, { scale: p.push, duration: p.end - p.start, ease: 'none', immediateRender: false }, p.start);
    if (label) {
      tl.fromTo(label, { opacity: 0, y: 20, rotation: -4 }, { opacity: 1, y: 0, rotation: -2, duration: 0.3, ease: 'power3.out', immediateRender: true }, p.start + 0.25);
    }
  }

  // ---- orbit --------------------------------------------------------------

  /**
   * Cards circle the head: in front of the speaker on the lower half of the
   * ring, behind them on the upper half. Author the cards as `.th-orbit-card`
   * children of `el` inside #th-behind; each is cloned into #th-over and the
   * two copies trade visibility as they pass the speaker. Needs a cut-out.
   */
  function orbit(tl, o) {
    var s = need(), p = Object.assign({}, s.p.orbit, o);
    var host = $(p.el);
    var cards = Array.prototype.slice.call(host.querySelectorAll('.th-orbit-card'));
    if (!cards.length) throw new Error('th-effects: orbit needs .th-orbit-card children in ' + p.el);
    var over = layer('#th-over');
    var frontHost = make(over, 'th-orbit-front', { left: '0', top: '0', width: s.width + 'px', height: s.height + 'px' });
    var f = focus(p.start, p.end);
    var cardW = (cards[0].offsetWidth || 160) * p.size;
    // Off-centre speakers: shrink the ring so no card is cut by the frame edge.
    var rx = Math.min(f.faceW * p.radius * 1.6, Math.min(f.x, s.width - f.x) - cardW * 0.6 - s.width * 0.02);
    rx = Math.max(rx, f.faceW * 0.5 + cardW * 0.55);
    // The ring is tilted so the near side passes under the chin (never over
    // the mouth) and the far side passes behind the head.
    var cardH = (cards[0].offsetHeight || 160) * p.size;
    var cy = f.chin - (f.chin - f.headTop) * 0.25;
    var ry = Math.max(rx * p.tilt, f.chin + cardH * 0.75 - cy);
    var pairs = cards.map(function (c) {
      var twin = c.cloneNode(true);
      twin.removeAttribute('id');
      frontHost.appendChild(twin);
      [c, twin].forEach(function (n) { n.style.position = 'absolute'; n.style.left = '0'; n.style.top = '0'; n.style.opacity = '0'; });
      return [c, twin];
    });
    var proxy = { a: 0, k: 0 };
    var place = function () {
      pairs.forEach(function (pair, i) {
        var ang = proxy.a + (i / pairs.length) * Math.PI * 2;
        var x = f.x + Math.cos(ang) * rx;
        var y = cy + Math.sin(ang) * ry;
        var depth = Math.sin(ang); // +1 nearest the camera (bottom of the ring)
        var sc = p.size * (0.78 + 0.22 * (depth + 1) / 2) * proxy.k;
        var front = depth > 0;
        pair.forEach(function (n, j) {
          n.style.transform = 'translate(-50%,-50%) translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + sc.toFixed(3) + ') rotate(' + (Math.cos(ang) * -8).toFixed(1) + 'deg)';
          n.style.opacity = (j === 1) === front ? String(Math.min(1, proxy.k * 1.5)) : '0';
        });
      });
    };
    tl.set(proxy, { a: 0, k: 0, onUpdate: place, onComplete: place }, p.start - 0.001);
    tl.to(proxy, { k: 1, duration: p.enter, ease: 'expo.out', onUpdate: place }, p.start);
    tl.to(proxy, { a: Math.PI * 2 * p.turns, duration: p.end - p.start, ease: 'none', onUpdate: place }, p.start);
    tl.to(proxy, { k: 0, duration: 0.3, ease: 'power2.in', onUpdate: place }, p.end - 0.3);
  }

  // ---- proof cards ----------------------------------------------------------

  function cardIn(tl, el, p, side) {
    var tilt = side === 'left' ? 5 : -5;
    tl.fromTo(el, { opacity: 0, scale: 1.3, rotation: tilt }, { opacity: 1, scale: 1, rotation: 0, duration: p.enter, ease: 'expo.out', immediateRender: true }, p.start);
    tl.to(el, { y: 60, opacity: 0, filter: 'blur(6px)', duration: p.exit, ease: 'power2.in' }, p.end - p.exit);
  }

  function besideHead(el, f, p) {
    var s = need();
    var r = roomySide(f);
    var side = p.side || r.side;
    var w = el.offsetWidth || parseFloat(el.style.width) || 520;
    var gap = f.faceW * (p.tuck ? 0.5 - p.tuck : 0.9);
    var x = side === 'right' ? Math.min(s.width - w - s.width * 0.04, f.x + gap) : Math.max(s.width * 0.04, f.x - gap - w);
    el.style.position = 'absolute';
    el.style.left = Math.round(x) + 'px';
    el.style.top = Math.round(p.top == null ? f.headTop + (f.chin - f.headTop) * 0.2 : p.top) + 'px';
    el.style.transformOrigin = side === 'right' ? '0% 50%' : '100% 50%';
    return side;
  }

  /**
   * A glass card beside the head with one hero number that counts up and
   * lands exactly. Author `el` in #th-front with `.th-value` (the number) and
   * any label; pass `value` (number) plus optional `prefix`, `suffix`,
   * `decimals`.
   */
  function statCard(tl, o) {
    var s = need(), p = Object.assign({}, s.p.card, o);
    var el = $(p.el);
    var f = focus(p.start, p.end);
    var side = besideHead(el, f, p);
    cardIn(tl, el, p, side);
    var v = el.querySelector('.th-value');
    if (v && Number.isFinite(p.value)) {
      var dec = p.decimals || 0;
      var fmt = function (n) { return (p.prefix || '') + n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + (p.suffix || ''); };
      var proxy = { n: p.from || 0 };
      var write = function () { v.textContent = fmt(proxy.n); };
      tl.set(proxy, { n: p.from || 0, onComplete: write }, p.start - 0.001);
      // Step every frame for ~0.5 s and land exactly on the value.
      tl.to(proxy, { n: p.value, duration: p.count, ease: 'power2.out', snap: { n: dec ? Math.pow(10, -dec) : 1 }, onUpdate: write, onComplete: function () { proxy.n = p.value; write(); } }, p.start + p.enter * 0.6);
    }
  }

  /**
   * A checklist card beside the head; each item appears and ticks when it is
   * said. `el` holds `.th-item` rows (each with `.th-box`); `ticks` are the
   * seconds of each item's word.
   */
  function checklist(tl, o) {
    var s = need(), p = Object.assign({}, s.p.card, o);
    var el = $(p.el);
    var f = focus(p.start, p.end);
    var side = besideHead(el, f, p);
    cardIn(tl, el, p, side);
    var rows = Array.prototype.slice.call(el.querySelectorAll('.th-item'));
    rows.forEach(function (row, i) {
      var t = (p.ticks || [])[i];
      if (t == null) return;
      var box = row.querySelector('.th-box');
      tl.fromTo(row, { opacity: 0.25, x: -12 }, { opacity: 1, x: 0, duration: 0.3, ease: 'power3.out', immediateRender: true }, t - 0.1);
      if (box) tl.fromTo(box, { scale: 1.6, backgroundColor: 'rgba(255,215,0,0)' }, { scale: 1, backgroundColor: 'rgba(255,215,0,1)', duration: 0.25, ease: 'expo.out', immediateRender: true }, t);
    });
  }

  /**
   * The camera pushes past the speaker's shoulder to a card on the wall behind
   * them. `el` is a card in #th-behind; it needs a cut-out for the window.
   */
  function overShoulder(tl, o) {
    var s = need(), p = Object.assign({}, s.p.card, { zoom: 1 + 0.25 * s.p.card.scale }, o);
    var el = $(p.el);
    var f = focus(p.start, p.end);
    // The card hangs on the wall at head height and tucks a corner behind the
    // speaker's head and shoulder, so it reads as behind them.
    var side = besideHead(el, f, Object.assign({ top: f.headTop + (f.chin - f.headTop) * 0.1, tuck: 0.35 }, p));
    var w = el.offsetWidth || 520;
    var cx = side === 'right' ? parseFloat(el.style.left) + w * 0.35 : parseFloat(el.style.left) + w * 0.65;
    var cy = parseFloat(el.style.top) + (el.offsetHeight || 300) / 2;
    tl.fromTo(el, { opacity: 0, x: side === 'right' ? -80 : 80 }, { opacity: 1, x: 0, duration: 0.5, ease: 'expo.out', immediateRender: true }, p.start);
    tl.to(el, { opacity: 0, duration: 0.25, ease: 'power2.in' }, p.end - 0.25);
    tl.set(s.camera, cam(1, cx, cy), p.start);
    tl.to(s.camera, Object.assign(cam(p.zoom, cx, cy), { duration: 0.55, ease: 'power3.inOut' }), p.start + 0.15);
    tl.to(s.camera, Object.assign(cam(1, cx, cy), { duration: 0.5, ease: 'power3.inOut' }), p.end - 0.5);
    if (p.blur) {
      tl.fromTo(s.camera, { filter: 'blur(0px)' }, { filter: 'blur(' + p.blur + 'px)', duration: 0.27, ease: 'power1.in', yoyo: true, repeat: 1 }, p.start + 0.15);
      tl.set(s.camera, { filter: 'none' }, p.start + 0.72);
    }
  }

  // ---- look -----------------------------------------------------------------

  /**
   * Before/after: the plate starts flat, then a line wipes across and leaves
   * the graded look behind it. Uses #th-grade (a backdrop-filter overlay).
   */
  function gradeSwipe(tl, o) {
    var s = need(), p = Object.assign({}, s.p.swipe, o);
    var g = layer('#th-grade');
    // The flat look lies over the graded plate and is wiped away. (Grading on top
    // of a flattened plate cannot bring back the colour the flat look removed.)
    g.style.backdropFilter = g.style.webkitBackdropFilter = p.before;
    var plate = document.querySelector('#th-plate');
    var plain = p.look.replace(/\([^)]*\)/g, '(1)');
    var line = make(g.parentNode || layer(s.camera), 'th-swipe-line', { top: '0', left: '0', width: '4px', height: s.height + 'px', background: '#fff', boxShadow: '0 0 24px rgba(255,255,255,.8)', opacity: '0' });
    if (plate) {
      tl.fromTo(plate, { filter: plain }, { filter: p.look, duration: 0.25, ease: 'sine.inOut', immediateRender: false }, p.start);
      tl.to(plate, { filter: plain, duration: 0.3, ease: 'sine.inOut' }, p.end - 0.3);
      tl.set(plate, { filter: 'none' }, p.end);
    }
    var t0 = p.start + 0.6;
    tl.fromTo(g, { opacity: 0, clipPath: 'inset(0 0 0 0%)' }, { opacity: 1, clipPath: 'inset(0 0 0 0%)', duration: 0.25, ease: 'sine.inOut', immediateRender: true }, p.start);
    tl.to(g, { clipPath: 'inset(0 0 0 100%)', duration: p.wipe, ease: 'power2.inOut' }, t0);
    tl.fromTo(line, { x: 0, opacity: 1 }, { x: s.width, duration: p.wipe, ease: 'power2.inOut', immediateRender: false }, t0);
    tl.set(line, { opacity: 0 }, t0 + p.wipe);
    tl.set(g, { opacity: 0 }, t0 + p.wipe);
  }

  /**
   * The speaker opens as a black silhouette on a bright plate, then the room
   * and their colour come up. Needs a cut-out; the plate behind is #th-dim
   * painted with `color`.
   */
  function silhouetteIntro(tl, o) {
    var s = need(), p = Object.assign({}, s.p.sil, o);
    var subjects = layer('#th-subjects');
    var dim = layer(s.dim);
    var start = p.start || 0;
    tl.set(dim, { background: p.color || '#FFD700', opacity: 1 }, start);
    tl.set(subjects, { filter: 'brightness(0)' }, start);
    tl.to(subjects, { filter: 'brightness(1)', duration: p.reveal, ease: 'sine.inOut' }, start + p.hold);
    tl.to(dim, { opacity: 0, duration: p.reveal, ease: 'sine.inOut' }, start + p.hold);
    tl.set(dim, { background: 'none' }, start + p.hold + p.reveal + 0.01);
  }

  // ---- more behind-the-speaker effects ----------------------------------------

  /**
   * Proof photos or videos pop in behind the head, one per beat, each
   * replacing the last with a hard cut (no fade). `el` in #th-behind holds
   * `.th-photo` children: an `<img>`, or for video a `<div class="th-photo">`
   * wrapper holding a muted timed `<video>` (id, data-start at its beat,
   * data-duration, data-track-index); the wrapper is what animates. A wrapper
   * is sized by `aspect` (default 16/9). `at` lists each one's second. Also
   * `TH.mediaBehind`. Centred on the head and larger than it, so the head and
   * shoulders hold the picture's middle. Needs a cut-out.
   */
  function photoBehind(tl, o) {
    var s = need(), p = Object.assign({}, s.p.photo, o);
    var host = $(p.el);
    var photos = Array.prototype.slice.call(host.querySelectorAll('.th-photo'));
    var times = p.at || [p.start];
    photos.forEach(function (img, i) {
      var t = times[i];
      if (t == null) return;
      var next = i + 1 < times.length && times[i + 1] != null ? times[i + 1] : p.end;
      var f = focus(t, next);
      var h = (f.chin - f.headTop) * p.height;
      var side = p.side || 'center';
      var cx = side === 'center' ? f.x : side === 'left' ? f.x - f.faceW * 1.3 : f.x + f.faceW * 1.3;
      img.style.position = 'absolute';
      img.style.height = Math.round(h) + 'px';
      var tag = (img.tagName || '').toUpperCase();
      img.style.width = tag === 'IMG' && !p.aspect ? 'auto' : Math.round(h * (p.aspect || 16 / 9)) + 'px';
      img.style.left = Math.round(cx) + 'px';
      img.style.top = Math.round(Math.max(s.safeTop, f.headTop - h * 0.28)) + 'px';
      img.style.transform = 'translateX(-50%)';
      img.style.opacity = '0';
      tl.set(img, { opacity: 1, scale: p.from, transformOrigin: '50% 60%' }, t);
      tl.to(img, { scale: 1, duration: p.pop, ease: 'expo.out' }, t);
      tl.set(img, { opacity: 0 }, next);
    });
  }

  /**
   * Big words behind the speaker, each popping in the moment it is said, up to
   * `max` on screen (the oldest goes when a new one lands). Words alternate
   * left and right of the head and stack down. `el` in #th-behind holds
   * `.th-stack-word` children; `at` lists each word's second. Needs a cut-out.
   */
  function wordStack(tl, o) {
    var s = need(), p = Object.assign({}, s.p.stack, o);
    var host = $(p.el);
    var words = Array.prototype.slice.call(host.querySelectorAll('.th-stack-word'));
    var times = p.at || [];
    var f = focus(p.start, p.end);
    var margin = s.width * 0.04;
    var advance = p.advance || 0.45;
    var rowH = s.height * p.size * 0.92;
    // Off-centre speakers leave one side too narrow for big words: stack them
    // all on the roomy side instead of alternating (`side` forces it).
    var roomL = f.x - f.faceW * 0.35 - margin;
    var roomR = s.width - margin - (f.x + f.faceW * 0.35);
    var only = p.side || (Math.min(roomL, roomR) < Math.max(roomL, roomR) * 0.5 ? (roomL > roomR ? 'left' : 'right') : null);
    words.forEach(function (w, i) {
      var t = times[i];
      if (t == null) return;
      var side = only || (i % 2 === 0 ? 'left' : 'right');
      var row = only ? i % p.max : Math.floor((i % (p.max * 2)) / 2);
      var y = Math.max(s.safeTop, f.headTop) + row * rowH;
      // Rows beside the shoulders and arms step outward, so the body hides
      // only the edge of the last letter.
      var off = f.faceW * (y > f.chin ? 1.6 : y + rowH > f.chin + 40 ? 0.75 : 0.35);
      var room = side === 'left' ? f.x - off - margin : s.width - margin - (f.x + off);
      var size = Math.min(s.height * p.size, room / (Math.max(1, w.textContent.trim().length) * advance));
      w.style.position = 'absolute';
      w.style.fontSize = Math.floor(size) + 'px';
      w.style.lineHeight = '0.9';
      w.style.whiteSpace = 'nowrap';
      w.style.top = Math.round(y) + 'px';
      if (side === 'left') w.style.right = Math.round(s.width - (f.x - off)) + 'px';
      else w.style.left = Math.round(f.x + off) + 'px';
      w.style.opacity = '0';
      tl.set(w, { opacity: 1, scale: p.from, transformOrigin: side === 'left' ? '100% 50%' : '0% 50%' }, t);
      tl.to(w, { scale: 1, duration: p.pop, ease: 'expo.out' }, t);
      var gone = times[i + p.max] != null ? times[i + p.max] : p.end;
      tl.set(w, { opacity: 0 }, gone);
    });
  }

  /**
   * Pause and point: a freeze frame with a hand-drawn arrow that draws itself
   * from a label to the speaker. Same `el` as freezeFrame; the label is the
   * freeze's `.th-freeze-label`, placed on the roomier side.
   */
  function pausePoint(tl, o) {
    var s = need(), p = Object.assign({}, s.p.point, o);
    freezeFrame(tl, o);
    var el = $(p.el);
    var f = focus(p.start, p.start + 0.1);
    var side = p.side || roomySide(f).side;
    var label = el.querySelector('.th-freeze-label');
    var lx = side === 'right' ? f.x + f.faceW * 1.7 : f.x - f.faceW * 1.7;
    var ly = f.headTop + (f.chin - f.headTop) * 0.1;
    if (label) {
      // Anchor by the edge nearest the face: GSAP owns the label's transform.
      label.style.left = side === 'right' ? Math.round(lx) + 'px' : 'auto';
      label.style.right = side === 'right' ? 'auto' : Math.round(s.width - lx) + 'px';
      label.style.top = Math.round(ly - 40) + 'px';
    }
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS ? document.createElementNS(ns, 'svg') : document.createElement('svg');
    svg.setAttribute('width', s.width);
    svg.setAttribute('height', s.height);
    svg.setAttribute('class', 'th-arrow');
    svg.style.position = 'absolute';
    svg.style.left = '0';
    svg.style.top = '0';
    var tipX = side === 'right' ? f.x + f.faceW * 0.75 : f.x - f.faceW * 0.75;
    var tipY = (f.headTop + f.chin) / 2;
    var sx = lx, sy = ly + 40;
    var mx = (sx + tipX) / 2, my = Math.max(sy, tipY) + f.faceW * 0.5;
    var d = 'M' + sx + ',' + sy + ' Q' + mx + ',' + my + ' ' + tipX + ',' + tipY;
    var dir = side === 'right' ? 1 : -1;
    var head = 'M' + (tipX + dir * 34) + ',' + (tipY - 6) + ' L' + tipX + ',' + tipY + ' L' + (tipX + dir * 22) + ',' + (tipY + 30);
    [d, head].forEach(function (path, i) {
      var pe = document.createElementNS ? document.createElementNS(ns, 'path') : document.createElement('path');
      pe.setAttribute('d', path);
      pe.setAttribute('fill', 'none');
      pe.setAttribute('stroke', p.color || '#FFD700');
      pe.setAttribute('stroke-width', '9');
      pe.setAttribute('stroke-linecap', 'round');
      pe.setAttribute('stroke-linejoin', 'round');
      pe.setAttribute('pathLength', '1');
      pe.style.strokeDasharray = '1';
      pe.style.strokeDashoffset = '1';
      svg.appendChild(pe);
      var t0 = p.start + 0.3 + (i ? p.draw : 0);
      tl.fromTo(pe, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: i ? 0.15 : p.draw, ease: 'power2.out', immediateRender: true }, t0);
    });
    el.appendChild(svg);
    // Optional diagram over the frozen frame: { nodes, links, points, panel }.
    if (p.diagram) {
      diagram(tl, Object.assign({ start: p.start + 0.3 + p.draw, end: p.end, side: side === 'right' ? 'right' : 'left', top: ly + 90 }, p.diagram));
    }
  }

  /**
   * A loose stack of pictures floats beside the head, drifting, then one
   * comes forward and grows while the rest dim. `el` holds `.th-pic`
   * children (in #th-behind to sit behind the speaker, or #th-front);
   * `focusAt` is the second the `pick` (index) comes forward.
   */
  function pictureStack(tl, o) {
    var s = need(), p = Object.assign({}, s.p.pics, o);
    var host = $(p.el);
    var pics = Array.prototype.slice.call(host.querySelectorAll('.th-pic'));
    var f = focus(p.start, p.end);
    var side = p.side || roomySide(f).side;
    var size = s.height * p.size;
    var picH = size * 1.25;
    // Keep the whole cluster, and the picked picture at its focus size, inside the frame.
    var reach = size * 0.6 + size * 0.5 * (p.grow || 1.6);
    var baseX = side === 'right' ? f.x + f.faceW * 1.9 : f.x - f.faceW * 1.9;
    // The whole cluster stays clear of the face.
    var clear = f.faceW * 0.75 + size * 1.15;
    baseX = side === 'right' ? Math.max(baseX, f.x + clear) : Math.min(baseX, f.x - clear);
    baseX = Math.max(reach, Math.min(s.width - reach, baseX));
    var baseY = Math.max(s.safeTop + picH * 0.5 * (p.grow || 1.6) + 10, Math.min(s.height - picH * 0.9, f.y));
    var spots = [[-0.55, -0.35, -8], [0.5, -0.45, 7], [-0.35, 0.5, 5], [0.6, 0.42, -6], [0, 0, 2]];
    var pick = p.pick || 0;
    pics.forEach(function (pic, i) {
      var sp = spots[i % spots.length];
      pic.style.position = 'absolute';
      pic.style.width = Math.round(size) + 'px';
      pic.style.left = Math.round(baseX + sp[0] * size - size / 2) + 'px';
      pic.style.top = Math.round(baseY + sp[1] * picH - picH / 2) + 'px';
      pic.style.opacity = '0';
      var t = p.start + i * 0.12;
      tl.fromTo(pic, { opacity: 0, scale: 1.3, rotation: sp[2] * 2 }, { opacity: 1, scale: 1, rotation: sp[2], duration: 0.35, ease: 'expo.out', immediateRender: true }, t);
      tl.to(pic, { yPercent: (i % 2 ? -1 : 1) * p.drift / 3, duration: Math.max(0.5, p.end - t - 0.4), ease: 'sine.inOut' }, t + 0.35);
      if (p.focusAt != null) {
        if (i === pick) tl.to(pic, { scale: p.grow || 1.6, rotation: 0, x: -sp[0] * size, y: -sp[1] * picH, zIndex: 5, duration: p.focus, ease: 'power3.inOut' }, p.focusAt);
        else tl.to(pic, { opacity: 0.25, filter: 'blur(4px)', duration: p.focus, ease: 'sine.inOut' }, p.focusAt);
      }
      tl.to(pic, { opacity: 0, duration: 0.25, ease: 'power2.in' }, p.end - 0.25);
    });
  }

  /**
   * A tier list beside the head (S to D) on a glass panel with an optional
   * `title`. Each item pops up as it is named (`at`) and drops into its tier
   * when the verdict lands (`land`). Tier labels run a gold-to-violet ramp;
   * chips size to their text. `el` is an empty container in #th-front; rows
   * and chips are built here and styled by th-effects.css.
   * items: [{ text, tier: 'S', at, land }].
   */
  function tierList(tl, o) {
    var s = need(), p = Object.assign({}, s.p.tier, o);
    var el = $(p.el);
    var tiers = p.tiers || ['S', 'A', 'B', 'C', 'D'];
    var f = focus(p.start, p.end);
    var width = p.width || 620;
    var pad = 18, gap = 8, rowH = p.rowH;
    var titleH = p.title ? 74 : 0;
    el.className = (el.className ? el.className + ' ' : '') + 'th-tier';
    el.style.width = width + 'px';
    var height = pad * 2 + titleH + tiers.length * (rowH + gap) - gap;
    el.style.height = height + 'px';
    var side = besideHead(el, f, Object.assign({ top: Math.max(s.safeTop, Math.min(f.headTop - rowH * 0.5, s.height - height - s.height * 0.05)) }, p));
    if (p.title) {
      var h = make(el, 'th-tier-title', { left: pad + 'px', top: pad + 'px', width: width - pad * 2 + 'px', height: titleH - 10 + 'px' });
      h.textContent = p.title;
    }
    var inner = width - pad * 2;
    var rows = {};
    tiers.forEach(function (t, i) {
      var y = pad + titleH + i * (rowH + gap);
      make(el, 'th-tier-row', { left: pad + 'px', top: y + 'px', width: inner + 'px', height: rowH + 'px' });
      var lab = make(el, 'th-tier-label th-tier-' + t.toLowerCase(), { left: pad + 'px', top: y + 'px', width: rowH + 'px', height: rowH + 'px' });
      lab.textContent = t;
      rows[t] = { y: y, x: pad + rowH + 10 };
    });
    cardIn(tl, el, Object.assign({}, s.p.card, p), side);
    var chipH = rowH - 20;
    // Items are announced above the panel when there is room, so they never
    // cover the title, then fall into their tier.
    var above = (parseFloat(el.style.top) || 0) - chipH - 12 >= 0;
    (p.items || []).forEach(function (it) {
      var r = rows[it.tier] || rows[tiers[tiers.length - 1]];
      var w = Math.round(String(it.text).length * chipH * 0.36 + 34);
      var chip = make(el, 'th-tier-chip', { left: r.x + 'px', top: r.y + 10 + 'px', height: chipH + 'px', width: w + 'px', opacity: '0' });
      chip.textContent = it.text;
      r.x += w + 10;
      tl.fromTo(chip, { opacity: 0, y: above ? -(r.y + 10 + chipH + 12) : -rowH * 1.1, scale: 1.3 }, { opacity: 1, scale: 1, duration: p.pop, ease: 'expo.out', immediateRender: true }, it.at);
      tl.to(chip, { y: 0, duration: p.drop, ease: 'bounce.out' }, it.land == null ? it.at + 0.6 : it.land);
    });
  }

  /**
   * Keyframe a CSS filter from one plain number per key: `write(n)` returns the
   * filter for that number. Tweening the filter string itself is unsafe: the
   * browser reorders drop-shadow() and GSAP can restart a function from 0, so
   * the room dips to black for a moment.
   */
  function filterKeys(tl, target, list, write) {
    var proxy = { n: list[0].n };
    var apply = function () { target.style.filter = write(proxy.n); };
    list.forEach(function (k, i) {
      var prev = list[i - 1];
      if (!prev || k.at <= prev.at) tl.set(proxy, { n: k.n, onUpdate: apply, onComplete: apply }, k.at);
      else tl.fromTo(proxy, { n: prev.n }, { n: k.n, duration: k.at - prev.at, ease: k.ease || 'sine.inOut', immediateRender: false, onUpdate: apply, onComplete: apply }, prev.at);
    });
  }

  // ---- room effects (need #th-room around #th-plate, and a cut-out) ----------
  //
  // #th-room wraps the plate inside #th-camera. Moving or filtering the room
  // while the cut-out stays put separates the speaker from the background.

  /**
   * Where the speaker grows from in dollyZoom and parallaxPush: low on the
   * body, not the face. The enlarged cut-out then covers the smaller speaker
   * still in the plate; growing from the face slides the shoulders and knees
   * down and shows a second pair behind them. Kept high enough that the head
   * stays under the safe top at full zoom.
   */
  function bodyAnchor(f, k) {
    var s = need();
    var keepHead = (f.headTop * k - Math.min(s.safeTop, f.headTop)) / (k - 1);
    // About the hips. Lower than this, the arms rise off the ones in the plate.
    var hips = f.y + f.faceW * 3.3;
    return [f.x, Math.max(f.y, Math.min(s.height * 0.9, hips, keepHead))];
  }

  /**
   * Dolly zoom (vertigo): the camera cuts in on the speaker, who then holds
   * still while the room behind slides in (or out, `amount` < 0) around the
   * face. The room never grows past its own size, so the speaker in the plate
   * stays hidden behind the cut-out. Needs a cut-out.
   */
  function dollyZoom(tl, o) {
    var s = need(), p = Object.assign({}, s.p.dolly, o);
    var room = layer('#th-room');
    var f = focus(p.start, p.end);
    var k = 1 + Math.abs(p.amount);
    var pt = p.point || bodyAnchor(f, k);
    var ease = p.ease || 'power2.inOut';
    var from = p.amount >= 0 ? 1 / k : 1, to = p.amount >= 0 ? 1 : 1 / k;
    tl.set(s.camera, cam(k, pt[0], pt[1]), p.start);
    tl.set(room, { transformOrigin: pt[0].toFixed(1) + 'px ' + pt[1].toFixed(1) + 'px', scale: from }, p.start);
    tl.to(room, { scale: to, duration: p.end - p.start, ease: ease }, p.start);
    tl.set(room, { scale: 1 }, p.end);
    tl.set(s.camera, cam(1, 0, 0), p.end);
  }

  /**
   * Rack focus: the room drifts out of focus behind a sharp speaker, holds,
   * and (unless `stay`) racks back. Keyframe it with `keys: [{ at, blur, ease }]`.
   * Needs a cut-out.
   */
  function rackFocus(tl, o) {
    var s = need(), p = Object.assign({}, s.p.rack, o);
    var room = layer('#th-room');
    var list = p.keys || [
      { at: p.start, blur: 0 },
      { at: p.start + p.ramp, blur: p.blur, ease: 'power2.out' },
      { at: p.end - p.ramp, blur: p.blur, ease: 'none' },
      { at: p.end, blur: p.stay ? p.blur : 0, ease: 'power2.in' },
    ];
    filterKeys(tl, room, list.map(function (k) { return { at: k.at, n: k.blur, ease: k.ease }; }), function (n) {
      return 'blur(' + n.toFixed(2) + 'px) brightness(' + (1 - n * 0.012).toFixed(3) + ')';
    });
    tl.set(room, { filter: 'none' }, p.end + 0.001);
  }

  /**
   * Parallax push: the camera pushes in hard while the room grows much less
   * than the speaker, so the speaker comes forward out of the background.
   * The room never drops below the frame (to x depth >= 1). Needs a cut-out.
   */
  function parallaxPush(tl, o) {
    var s = need(), p = Object.assign({}, s.p.parallax, o);
    var room = layer('#th-room');
    var f = focus(p.start, p.end);
    var depth = Math.max(p.depth, 1 / p.to);
    var d = p.end - p.start;
    var pt = p.point || bodyAnchor(f, p.to);
    tl.set(s.camera, cam(1, pt[0], pt[1]), p.start);
    tl.to(s.camera, Object.assign(cam(p.to, pt[0], pt[1]), { duration: d, ease: p.ease }), p.start);
    tl.set(room, { transformOrigin: pt[0].toFixed(1) + 'px ' + pt[1].toFixed(1) + 'px', scale: 1 }, p.start);
    tl.to(room, { scale: depth, duration: d, ease: p.ease }, p.start);
    tl.set(room, { scale: 1 }, p.end);
    tl.set(s.camera, cam(1, 0, 0), p.end);
  }

  /** Colour isolate: the room drains to black and white, the speaker stays in colour. Needs a cut-out. */
  function colorIsolate(tl, o) {
    var s = need(), p = Object.assign({}, s.p.isolate, o);
    var room = layer('#th-room');
    filterKeys(tl, room, [
      { at: p.start, n: 0 },
      { at: p.start + p.ramp, n: 1 },
      { at: p.end - p.ramp, n: 1 },
      { at: p.end, n: 0 },
    ], function (n) {
      return 'grayscale(' + n.toFixed(3) + ') contrast(' + (1 + (p.contrast - 1) * n).toFixed(3) + ') brightness(' + (1 + (p.dim - 1) * n).toFixed(3) + ')';
    });
    tl.set(room, { filter: 'none' }, p.end + 0.001);
  }

  // ---- energy effects ---------------------------------------------------------

  /**
   * Aura: a gold glow outlines the speaker and breathes, on the line about
   * energy or presence. Uses the cut-out layer (#th-subjects), so the window
   * needs a cut-out.
   */
  function auraGlow(tl, o) {
    var s = need(), p = Object.assign({}, s.p.aura, o);
    var subjects = layer('#th-subjects');
    var c = p.color || '255,215,0';
    var glow = function (k) {
      return 'drop-shadow(0 0 ' + (p.size * k).toFixed(1) + 'px rgba(' + c + ',' + (0.9 * Math.min(1, k)).toFixed(2) + ')) drop-shadow(0 0 ' + (p.size * 2.5 * k).toFixed(1) + 'px rgba(' + c + ',' + (0.45 * Math.min(1, k)).toFixed(2) + '))';
    };
    var list = [{ at: p.start, n: 0.001 }, { at: p.start + p.ramp, n: 1, ease: 'sine.out' }];
    var t = p.start + p.ramp, up = false;
    while (t + p.breath <= p.end - p.ramp) {
      t += p.breath;
      list.push({ at: t, n: up ? 1 : 0.6 });
      up = !up;
    }
    list.push({ at: Math.max(t, p.end - p.ramp), n: list[list.length - 1].n });
    list.push({ at: p.end, n: 0.001, ease: 'sine.in' });
    filterKeys(tl, subjects, list, glow);
    tl.set(subjects, { filter: 'none' }, p.end + 0.001);
  }

  /**
   * Pulse rings: gold rings ripple out from behind the head on a key word
   * (`at`, or a list). Built in #th-behind, so they pass behind the speaker.
   * Needs a cut-out.
   */
  function pulseRing(tl, o) {
    var s = need(), p = Object.assign({}, s.p.pulse, o);
    var behind = layer('#th-behind');
    var times = Array.isArray(p.at) ? p.at : [p.at];
    times.forEach(function (at) {
      var f = focus(at, at + p.life);
      for (var i = 0; i < p.count; i++) {
        var d = f.faceW * 0.9;
        var ring = make(behind, 'th-ring', { left: Math.round(f.x - d / 2) + 'px', top: Math.round(f.y - d / 2) + 'px', width: Math.round(d) + 'px', height: Math.round(d) + 'px', opacity: '0' });
        var t0 = at + i * p.gap;
        tl.fromTo(ring, { scale: 0.6, opacity: 0.95 }, { scale: p.reach, opacity: 0, duration: p.life, ease: 'power2.out', immediateRender: false }, t0);
      }
    });
  }

  /**
   * Light sweep: a gold sheen crosses the frame. Default: behind the speaker
   * (needs a cut-out), for a reveal or an "it clicked" line. `transition:
   * true` makes it a cut transition: a wide, bright band crosses the whole
   * frame in front of everything and covers the cut at `at` (the cut lands
   * when the band's brightest part is mid-frame). No cut-out needed.
   */
  function lightSweep(tl, o) {
    var s = need(), p = Object.assign({}, s.p.sweep, o);
    if (p.transition) {
      var front = layer('#th-front');
      var w2 = s.width * 0.9;
      var band = make(front, 'th-sweep th-sweep-cut', { left: '0', top: '-20%', width: Math.round(w2) + 'px', height: '140%', opacity: '0' });
      var dur = p.cut * 2;
      // Centre of the band reaches the frame centre exactly at the cut.
      var x0 = -w2, x1 = s.width;
      tl.fromTo(band, { x: x0, opacity: 1 }, { x: x1, duration: dur, ease: 'sine.inOut', immediateRender: false }, p.at - p.cut);
      tl.set(band, { opacity: 0 }, p.at + p.cut);
      // A warm lift over the whole frame ramps up to the cut and back down.
      var wash = make(front, 'th-sweep-wash', { opacity: '0' });
      tl.fromTo(wash, { opacity: 0 }, { opacity: p.wash == null ? 0.45 : p.wash, duration: p.cut, ease: 'sine.in', immediateRender: false }, p.at - p.cut);
      tl.to(wash, { opacity: 0, duration: p.cut, ease: 'sine.out' }, p.at);
      return;
    }
    var behind = layer('#th-behind');
    var w = s.width * 0.35;
    var beam = make(behind, 'th-sweep', { left: '0', top: '-20%', width: Math.round(w) + 'px', height: '140%', opacity: '0' });
    tl.fromTo(beam, { x: -w * 1.2, opacity: 1 }, { x: s.width + w * 0.2, duration: p.duration, ease: 'power2.inOut', immediateRender: false }, p.at);
    tl.set(beam, { opacity: 0 }, p.at + p.duration);
  }

  // ---- type and frame ---------------------------------------------------------

  /**
   * Video in text: the frame goes dark except for a giant word that shows the
   * video through its letters, then the word grows until the picture fills
   * the frame. A strong opener or section turn. `el` is an authored
   * `.th-knockout` in #th-over holding the word.
   */
  function videoInText(tl, o) {
    var s = need(), p = Object.assign({}, s.p.knock, o);
    var el = $(p.el);
    var f = focus(p.start, p.end);
    var word = el.textContent.trim();
    var size = Math.min(s.height * 0.62, (s.width * 0.9) / (Math.max(1, word.length) * (p.advance || 0.45)));
    el.style.fontSize = Math.floor(size) + 'px';
    el.style.opacity = '0';
    tl.set(el, { opacity: 1, scale: 1, transformOrigin: Math.round(f.x) + 'px 50%' }, p.start);
    tl.to(el, { scale: 1.06, duration: p.hold, ease: 'none' }, p.start);
    var dur = p.end - p.start - p.hold;
    tl.to(el, { scale: p.through, duration: dur, ease: 'power3.in' }, p.start + p.hold);
    // Fade while it grows, so the reveal never depends on where the letters fall.
    tl.to(el, { opacity: 0, duration: dur * 0.6, ease: 'power1.in' }, p.start + p.hold + dur * 0.4);
    tl.set(el, { opacity: 0 }, p.end);
  }

  // ---- keyframed highlights -----------------------------------------------------

  /**
   * Zoom tour: a keyframed camera that glides to each point of interest
   * (a hand, an object, the face), rings it in gold, and ends with a cut wide.
   * stops: [{ at, point: [x, y] or 'face', zoom, ring, label }]. The house
   * default for "look at this" moments.
   */
  function zoomTour(tl, o) {
    var s = need(), p = Object.assign({}, s.p.tour, o);
    var over = layer('#th-over');
    var list = [{ at: p.start, zoom: 1 }];
    (p.stops || []).forEach(function (st, i) {
      var f = focus(st.at, st.at + 0.4);
      var pt = st.point && st.point !== 'face' ? st.point : [f.x, f.y];
      list.push({ at: st.at, zoom: st.zoom || p.zoom, point: pt, ease: i === 0 ? p.ease : p.ease });
      if (st.ring !== false) {
        var d = st.size || f.faceW * 1.4;
        var ns = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS ? document.createElementNS(ns, 'svg') : document.createElement('svg');
        svg.setAttribute('width', s.width); svg.setAttribute('height', s.height);
        svg.style.position = 'absolute'; svg.style.left = '0'; svg.style.top = '0';
        var c = document.createElementNS ? document.createElementNS(ns, 'ellipse') : document.createElement('ellipse');
        c.setAttribute('cx', pt[0]); c.setAttribute('cy', pt[1]); c.setAttribute('rx', d / 2); c.setAttribute('ry', d / 2.4);
        c.setAttribute('fill', 'none'); c.setAttribute('stroke', p.color || '#FFD700'); c.setAttribute('stroke-width', '7');
        c.setAttribute('pathLength', '1'); c.style.strokeDasharray = '1'; c.style.strokeDashoffset = '1';
        svg.appendChild(c); over.appendChild(svg);
        var next = (p.stops[i + 1] || {}).at || p.end;
        tl.fromTo(c, { strokeDashoffset: 1, opacity: 1 }, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.out', immediateRender: true }, st.at + p.glide * 0.6);
        tl.set(c, { opacity: 0 }, next);
        if (st.label) {
          // Sit right of the ring, or left when the zoomed frame would cut it off.
          var z = st.zoom || p.zoom;
          var farEdge = pt[0] + (d / 2 + 16 + String(st.label).length * 26 + 40) * z;
          var flip = farEdge > s.width * 0.98;
          var lab = make(over, 'th-lock-label', { left: flip ? 'auto' : Math.round(pt[0] + d / 2 + 16) + 'px', right: flip ? Math.round(s.width - (pt[0] - d / 2 - 16)) + 'px' : 'auto', top: Math.round(pt[1] - 30) + 'px', opacity: '0' });
          lab.textContent = st.label;
          tl.fromTo(lab, { opacity: 0, x: -12 }, { opacity: 1, x: 0, duration: 0.3, ease: 'power3.out', immediateRender: true }, st.at + p.glide * 0.6 + 0.2);
          tl.set(lab, { opacity: 0 }, next);
        }
      }
    });
    // Each stop is reached by a glide that starts `glide` seconds before it.
    var s2 = s;
    var prev = null;
    list.forEach(function (k) {
      var v = camAt(k.zoom, k.at - 0.25, k.at + 0.25, k.point);
      if (!prev) tl.set(s2.camera, v, k.at);
      else tl.to(s2.camera, Object.assign(v, { duration: Math.min(p.glide, k.at - prev.at), ease: p.ease }), Math.max(prev.at, k.at - p.glide));
      prev = k;
    });
    tl.set(s2.camera, cam(1, 0, 0), p.end);
  }

  // ---- diagrams -----------------------------------------------------------------

  /**
   * Diagram: a hand-drawn diagram builds itself beside the speaker. Boxes draw
   * their outlines and fill with a Bebas label, links draw as arrows, each
   * box can show a short definition under it, and pointers draw from a box to
   * the speaker's face or to any point in the frame. Pair it with
   * freezeFrame/pausePoint to explain over a frozen frame.
   *   nodes:  [{ id, text, def, x, y, at }]   x, y: 0 to 1 inside the panel
   *   links:  [{ from, to, label, at }]
   *   points: [{ from, to: 'face' | [x, y] | node id, at }]
   *   panel:  { x, y, w, h } in px (default: the roomier side of the head)
   */
  function diagram(tl, o) {
    var s = need(), p = Object.assign({}, s.p.diagram, o);
    var host = p.layer ? layer(p.layer) : layer('#th-front');
    var f = focus(p.start, p.end);
    var side = p.side || roomySide(f).side;
    var panel = p.panel || (function () {
      var w = side === 'right' ? s.width - (f.x + f.faceW * 1.1) - s.width * 0.04 : f.x - f.faceW * 1.1 - s.width * 0.04;
      var x = side === 'right' ? f.x + f.faceW * 1.1 : s.width * 0.04;
      var y = Math.max(s.safeTop, p.top == null ? s.height * 0.12 : p.top);
      return { x: x, y: y, w: Math.max(320, w), h: Math.max(240, s.height * 0.9 - y) };
    })();
    var ns = 'http://www.w3.org/2000/svg';
    var mk = function (tag) { return document.createElementNS ? document.createElementNS(ns, tag) : document.createElement(tag); };
    var svg = mk('svg');
    svg.setAttribute('width', s.width); svg.setAttribute('height', s.height);
    svg.setAttribute('class', 'th-diagram');
    svg.style.position = 'absolute'; svg.style.left = '0'; svg.style.top = '0';
    host.appendChild(svg);
    var draw = function (d, at, dur, width) {
      var pe = mk('path');
      pe.setAttribute('d', d); pe.setAttribute('fill', 'none'); pe.setAttribute('stroke', p.color || '#FFD700');
      pe.setAttribute('stroke-width', String(width || 6)); pe.setAttribute('stroke-linecap', 'round'); pe.setAttribute('stroke-linejoin', 'round');
      pe.setAttribute('pathLength', '1'); pe.style.strokeDasharray = '1'; pe.style.strokeDashoffset = '1';
      svg.appendChild(pe);
      tl.fromTo(pe, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: dur, ease: 'power2.out', immediateRender: true }, at);
      return pe;
    };
    // A slightly wobbly rectangle reads as drawn by hand.
    var wob = function (x, y, w, h, k) {
      var j = function (n) { return ((Math.sin(n * 12.9898 + k * 78.233) * 43758.5453) % 1) * 4; };
      return 'M' + (x + j(1)) + ',' + (y + j(2)) + ' L' + (x + w + j(3)) + ',' + (y + j(4)) + ' L' + (x + w + j(5)) + ',' + (y + h + j(6)) + ' L' + (x + j(7)) + ',' + (y + h + j(8)) + ' Z';
    };
    var box = {};
    var mine = [];
    var t = p.start + 0.2;
    var nN = (p.nodes || []).length, nL = (p.links || []).length + (p.points || []).length;
    // Fit the build (boxes, then links and pointers) into the first 70% of the window.
    var budget = (p.end - p.start) * 0.7 - 0.2;
    var need0 = nN * p.stagger + p.draw + nL * (p.draw + 0.1);
    if (need0 > budget && need0 > 0) p.stagger *= budget / need0, p.draw = Math.max(0.25, p.draw * budget / need0);
    (p.nodes || []).forEach(function (n, i) {
      var at = n.at == null ? t + i * p.stagger : n.at;
      var bw = n.w || Math.min(panel.w * 0.62, 70 + n.text.length * 30);
      var bh = n.h || 86;
      var x = panel.x + n.x * (panel.w - bw);
      var y = panel.y + n.y * (panel.h - bh);
      // A box with a definition reserves the space under it, so arrows leave below the text.
      var fh = bh + (n.def ? 58 : 0);
      box[n.id] = { x: x, y: y, w: bw, h: fh, cx: x + bw / 2, cy: y + fh / 2, at: at };
      draw(wob(x, y, bw, bh, i + 1), at, p.draw, 5);
      var lab = make(host, 'th-diagram-label', { left: Math.round(x) + 'px', top: Math.round(y) + 'px', width: Math.round(bw) + 'px', height: Math.round(bh) + 'px', opacity: '0' });
      lab.textContent = n.text;
      mine.push(lab);
      tl.fromTo(lab, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.25, ease: 'power3.out', immediateRender: true }, at + p.draw * 0.6);
      if (n.def) {
        var def = make(host, 'th-diagram-def', { left: Math.round(x) + 'px', top: Math.round(y + bh + 10) + 'px', width: Math.round(Math.max(bw, 260)) + 'px', opacity: '0' });
        def.textContent = n.def;
        mine.push(def);
        tl.fromTo(def, { opacity: 0, y: -6 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out', immediateRender: true }, (n.defAt == null ? at + p.draw + 0.2 : n.defAt));
      }
    });
    var anchor = function (b, tx, ty) {
      // The point on a box's edge facing (tx, ty).
      var dx = tx - b.cx, dy = ty - b.cy;
      var sx = Math.abs(dx) > 1e-6 ? (b.w / 2) / Math.abs(dx) : Infinity;
      var sy = Math.abs(dy) > 1e-6 ? (b.h / 2) / Math.abs(dy) : Infinity;
      var k = Math.min(sx, sy, 1);
      return [b.cx + dx * k, b.cy + dy * k];
    };
    var arrow = function (a, b, at, curve) {
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      var nx = -(b[1] - a[1]), ny = b[0] - a[0];
      var len = Math.sqrt(nx * nx + ny * ny) || 1;
      var c = [mx + (nx / len) * curve, my + (ny / len) * curve];
      draw('M' + a[0] + ',' + a[1] + ' Q' + c[0] + ',' + c[1] + ' ' + b[0] + ',' + b[1], at, p.draw, 6);
      var ang = Math.atan2(b[1] - c[1], b[0] - c[0]);
      var h = 26;
      var l = [b[0] - h * Math.cos(ang - 0.45), b[1] - h * Math.sin(ang - 0.45)];
      var r = [b[0] - h * Math.cos(ang + 0.45), b[1] - h * Math.sin(ang + 0.45)];
      draw('M' + l[0] + ',' + l[1] + ' L' + b[0] + ',' + b[1] + ' L' + r[0] + ',' + r[1], at + p.draw, 0.15, 6);
      return c;
    };
    (p.links || []).forEach(function (ln, i) {
      var A = box[ln.from], B = box[ln.to];
      if (!A || !B) return;
      var at = ln.at == null ? Math.max(A.at, B.at) + p.draw + 0.1 : ln.at;
      var a = anchor(A, B.cx, B.cy), b = anchor(B, A.cx, A.cy);
      var c = arrow(a, b, at, ln.curve == null ? 18 : ln.curve);
      if (ln.label) {
        var lab = make(host, 'th-diagram-def', { left: Math.round(c[0] + 12) + 'px', top: Math.round(c[1] - 20) + 'px', opacity: '0' });
        lab.textContent = ln.label;
        mine.push(lab);
        tl.fromTo(lab, { opacity: 0 }, { opacity: 1, duration: 0.25, immediateRender: true }, at + p.draw);
      }
    });
    (p.points || []).forEach(function (pt) {
      var A = box[pt.from];
      if (!A) return;
      var at = pt.at == null ? A.at + p.draw + 0.3 : pt.at;
      var target = pt.to === 'face' || pt.to == null ? (function () { var g = focus(at, at + 0.5); return [g.x + (side === 'right' ? 1 : -1) * g.faceW * 0.7, g.y]; })()
        : typeof pt.to === 'string' ? (box[pt.to] ? anchor(box[pt.to], A.cx, A.cy) : null) : pt.to;
      if (!target) return;
      arrow(anchor(A, target[0], target[1]), target, at, pt.curve == null ? 40 : pt.curve);
    });
    tl.to(svg, { opacity: 0, duration: 0.3, ease: 'power2.in' }, p.end - 0.3);
    mine.forEach(function (n) {
      tl.to(n, { opacity: 0, duration: 0.3, ease: 'power2.in' }, p.end - 0.3);
      tl.set(n, { opacity: 0 }, p.end);
    });
    tl.set(svg, { opacity: 0 }, p.end);
  }

  window.TH = {
    PRESETS: PRESETS,
    setup: setup,
    settings: settings,
    focus: focus,
    camera: camera,
    keys: keys,
    jumpZoom: jumpZoom,
    slowPush: slowPush,
    followCam: followCam,
    textBehind: textBehind,
    wordStack: wordStack,
    photoBehind: photoBehind,
    spotlight: spotlight,
    lockedOn: lockedOn,
    freezeFrame: freezeFrame,
    pausePoint: pausePoint,
    orbit: orbit,
    pictureStack: pictureStack,
    statCard: statCard,
    checklist: checklist,
    tierList: tierList,
    overShoulder: overShoulder,
    gradeSwipe: gradeSwipe,
    silhouetteIntro: silhouetteIntro,
    mediaBehind: photoBehind,
    diagram: diagram,
    zoomTour: zoomTour,
    dollyZoom: dollyZoom,
    rackFocus: rackFocus,
    parallaxPush: parallaxPush,
    colorIsolate: colorIsolate,
    auraGlow: auraGlow,
    pulseRing: pulseRing,
    lightSweep: lightSweep,
    videoInText: videoInText,
  };
})();
