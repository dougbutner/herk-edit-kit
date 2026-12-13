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
    card: { enter: 0.35, exit: 0.3, count: 0.5 },
    swipe: { wipe: 1.1, look: 'saturate(1.5) contrast(1.18) brightness(1.03)', before: 'saturate(0.35) contrast(0.85) brightness(1.08)' },
    sil: { hold: 0.8, reveal: 1.2 },
  };

  var PRESETS = {
    // Teaching material that wants the speaker to carry it: motion breathes.
    calm: {
      push: { to: 1.05, inEase: 'sine.inOut', release: 0.8 },
      lean: { to: 1.07, attack: 0.22, hold: 0.6, release: 0.8, blur: 0 },
      hook: { from: 1.06, duration: 1.6, ease: 'power2.out' },
      follow: { scale: 1.05, strength: 0.5, every: 0.5 },
      word: { enter: 0.7, exit: 0.5, rise: 0.35, enterEase: 'expo.out', exitEase: 'power2.in' },
      spot: { dim: 0.6, ramp: 0.6 },
      tag: { enter: 0.5, exit: 0.4 },
    },
    // Aquarius Academy default since the first test: clearly visible moves,
    // still smooth, no shakes or glitches.
    bold: {
      push: { to: 1.1, inEase: 'sine.inOut', release: 0.6 },
      lean: { to: 1.18, attack: 0.18, hold: 0.55, release: 0.45, blur: 3 },
      hook: { from: 1.12, duration: 1.3, ease: 'power3.out' },
      follow: { scale: 1.08, strength: 0.6, every: 0.4 },
      word: { enter: 0.5, exit: 0.4, rise: 0.45, enterEase: 'expo.out', exitEase: 'power2.in' },
      spot: { dim: 0.72, ramp: 0.45 },
      tag: { enter: 0.4, exit: 0.3 },
    },
    // Opt-in for hype shorts: harder punches with a touch of motion blur.
    viral: {
      push: { to: 1.12, inEase: 'sine.inOut', release: 0.5 },
      lean: { to: 1.3, attack: 0.17, hold: 0.5, release: 0.2, blur: 6 },
      hook: { from: 1.16, duration: 1.2, ease: 'cubic.out' },
      follow: { scale: 1.1, strength: 0.7, every: 0.33 },
      word: { enter: 0.3, exit: 0.27, rise: 0.5, enterEase: 'expo.out', exitEase: 'power2.in' },
      spot: { dim: 0.75, ramp: 0.4 },
      tag: { enter: 0.3, exit: 0.27 },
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
    if (opts.overrides) {
      Object.keys(opts.overrides).forEach(function (k) {
        state.p[k] = Object.assign({}, state.p[k], opts.overrides[k]);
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

  /** Open punched in and settle to the full frame: the cold open is never still. */
  function hookSettle(tl, o) {
    var s = need(), p = Object.assign({}, s.p.hook, o);
    var start = p.start || 0;
    var f = focus(start, start + p.duration);
    tl.set(s.camera, { transformOrigin: f.x + 'px ' + f.y + 'px', scale: p.from }, start);
    tl.to(s.camera, { scale: 1, duration: p.duration, ease: p.ease }, start);
  }

  /** Slow push toward the face across a sentence, then release. */
  function slowPush(tl, o) {
    var s = need(), p = Object.assign({}, s.p.push, o);
    var f = focus(p.start, p.end);
    var release = Math.min(p.release, (p.end - p.start) / 3);
    tl.set(s.camera, { transformOrigin: f.x + 'px ' + f.y + 'px' }, p.start);
    tl.to(s.camera, { scale: p.to, duration: p.end - p.start - release, ease: p.inEase }, p.start);
    tl.to(s.camera, { scale: 1, duration: release, ease: 'sine.inOut' }, p.end - release);
  }

  /** Punch-in on one emphasis word. Lands ~2 frames before the word. */
  function leanIn(tl, o) {
    var s = need(), p = Object.assign({}, s.p.lean, o);
    var at = p.at - 0.066;
    var f = focus(at, at + p.attack + p.hold);
    tl.set(s.camera, { transformOrigin: f.x + 'px ' + f.y + 'px' }, at);
    tl.to(s.camera, { scale: p.to, duration: p.attack, ease: 'power3.out' }, at);
    // A slow creep while held keeps the frame alive.
    tl.to(s.camera, { scale: p.to * 1.015, duration: p.hold, ease: 'none' }, at + p.attack);
    tl.to(s.camera, { scale: 1, duration: p.release, ease: p.release < 0.3 ? 'power2.in' : 'sine.inOut' }, at + p.attack + p.hold);
    if (p.blur) {
      tl.fromTo(s.camera, { filter: 'blur(0px)' }, { filter: 'blur(' + p.blur + 'px)', duration: p.attack / 2, ease: 'power1.in', yoyo: true, repeat: 1 }, at);
      tl.fromTo(s.camera, { filter: 'blur(0px)' }, { filter: 'blur(' + p.blur + 'px)', duration: p.release / 2, ease: 'power1.in', yoyo: true, repeat: 1 }, at + p.attack + p.hold);
      tl.set(s.camera, { filter: 'none' }, at + p.attack + p.hold + p.release);
    }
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

  /** Dim the room and keep the speaker lit, with a soft glow behind the head. */
  function spotlight(tl, o) {
    var s = need(), p = Object.assign({}, s.p.spot, o);
    var f = focus(p.start, p.end);
    var dim = document.querySelector(s.dim);
    var glow = document.querySelector(s.glow);
    var r = Math.round(f.faceW * 2.2);
    if (dim) {
      // Painted on the timeline: silhouetteIntro and other spotlights share #th-dim.
      tl.set(dim, { background: 'radial-gradient(circle ' + r * 1.4 + 'px at ' + Math.round(f.x) + 'px ' + Math.round(f.y) + 'px, rgba(0,0,0,0) 0%, rgba(0,0,0,' + p.dim + ') 100%)' }, p.start - 0.001);
      tl.fromTo(dim, { opacity: 0 }, { opacity: 1, duration: p.ramp, ease: 'sine.inOut', immediateRender: true }, p.start);
      tl.to(dim, { opacity: 0, duration: p.ramp, ease: 'sine.inOut' }, p.end - p.ramp);
    }
    if (glow && p.glow !== false) {
      tl.set(glow, { left: Math.round(f.x - r) + 'px', top: Math.round(f.y - r) + 'px', width: r * 2 + 'px', height: r * 2 + 'px' }, p.start - 0.001);
      tl.fromTo(glow, { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: p.ramp * 1.5, ease: 'sine.out', immediateRender: true }, p.start);
      tl.to(glow, { scale: 1.06, duration: Math.max(0.1, p.end - p.start - p.ramp * 2.5), ease: 'sine.inOut' }, p.start + p.ramp * 1.5);
      tl.to(glow, { opacity: 0, duration: p.ramp, ease: 'sine.inOut' }, p.end - p.ramp);
    }
  }

  // ---- in front -----------------------------------------------------------

  /** Lower-third name tag: chip wipes open, the line rises under it. */
  function nameTag(tl, o) {
    var s = need(), p = Object.assign({}, s.p.tag, o);
    var el = typeof p.el === 'string' ? document.querySelector(p.el) : p.el;
    if (!el) throw new Error('th-effects: nameTag element not found: ' + p.el);
    var chip = el.querySelector('.th-chip');
    var line = el.querySelector('.th-line');
    if (chip) {
      tl.fromTo(chip, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: p.enter, ease: 'power3.out', immediateRender: true }, p.start);
      tl.to(chip, { clipPath: 'inset(0 0 0 100%)', duration: p.exit, ease: 'power2.in' }, p.end - p.exit);
    }
    if (line) {
      tl.fromTo(line, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: p.enter, ease: 'power3.out', immediateRender: true }, p.start + p.enter * 0.4);
      tl.to(line, { y: 12, opacity: 0, duration: p.exit, ease: 'power2.in' }, p.end - p.exit);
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
    tl.set(s.camera, { transformOrigin: f0.x + 'px ' + f0.y + 'px' }, p.start);
    tl.to(s.camera, { scale: p.zoom, duration: p.end - p.start - 0.45, ease: 'power2.out' }, p.start);
    tl.to(s.camera, { scale: 1, duration: 0.45, ease: 'sine.inOut' }, p.end - 0.45);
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
    var s = need(), p = Object.assign({}, s.p.card, { zoom: 1 + 0.25 * s.p.card.scale, blur: s.p.lean.blur }, o);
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
    tl.set(s.camera, { transformOrigin: Math.round(cx) + 'px ' + Math.round(cy) + 'px' }, p.start);
    tl.to(s.camera, { scale: p.zoom, duration: 0.55, ease: 'power3.inOut' }, p.start + 0.15);
    tl.to(s.camera, { scale: 1, duration: 0.5, ease: 'power3.inOut' }, p.end - 0.5);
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

  window.TH = {
    PRESETS: PRESETS,
    setup: setup,
    focus: focus,
    hookSettle: hookSettle,
    slowPush: slowPush,
    leanIn: leanIn,
    followCam: followCam,
    textBehind: textBehind,
    spotlight: spotlight,
    nameTag: nameTag,
    lockedOn: lockedOn,
    freezeFrame: freezeFrame,
    orbit: orbit,
    statCard: statCard,
    checklist: checklist,
    overShoulder: overShoulder,
    gradeSwipe: gradeSwipe,
    silhouetteIntro: silhouetteIntro,
  };
})();
