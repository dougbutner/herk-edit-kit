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
 *     #th-behind   words and cards that sit behind the speaker
 *     .th-subject  the speaker cut-out for that window (scripts/cutout.mjs)
 *   #th-front    name tags and anything in front (not moved by the camera)
 */
(function () {
  'use strict';

  var PRESETS = {
    // Aquarius Academy default: motion breathes, no snapping or shaking.
    calm: {
      push: { to: 1.05, inEase: 'sine.inOut', release: 0.8 },
      lean: { to: 1.07, attack: 0.22, hold: 0.6, release: 0.8, blur: 0 },
      hook: { from: 1.06, duration: 1.6, ease: 'power2.out' },
      follow: { scale: 1.05, strength: 0.5, every: 0.5 },
      word: { enter: 0.7, exit: 0.5, rise: 0.35, enterEase: 'expo.out', exitEase: 'power2.in' },
      spot: { dim: 0.6, ramp: 0.6 },
      tag: { enter: 0.5, exit: 0.4 },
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
      p: PRESETS[opts.intensity || 'calm'],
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
      dim.style.background = 'radial-gradient(circle ' + r * 1.4 + 'px at ' + Math.round(f.x) + 'px ' + Math.round(f.y) + 'px, rgba(0,0,0,0) 0%, rgba(0,0,0,' + p.dim + ') 100%)';
      tl.fromTo(dim, { opacity: 0 }, { opacity: 1, duration: p.ramp, ease: 'sine.inOut', immediateRender: true }, p.start);
      tl.to(dim, { opacity: 0, duration: p.ramp, ease: 'sine.inOut' }, p.end - p.ramp);
    }
    if (glow && p.glow !== false) {
      glow.style.left = Math.round(f.x - r) + 'px';
      glow.style.top = Math.round(f.y - r) + 'px';
      glow.style.width = glow.style.height = r * 2 + 'px';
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
  };
})();
