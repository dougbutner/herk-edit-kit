# Aquarius Academy long-form pipeline

Highest-quality default, as set in `../DESIGN.md` ("Delivery and mastering").
Run every step from the video project folder (`video-projects/<slug>/`).

1. Transcribe the source (local faster-whisper or Scribe). Normalize to `{ words: [{ text, start, end }] }`.
2. Plan the silence and mistake cuts with the kit's skills, without `--apply`:
   `cut-silences.mjs`, `find-cut-candidates.mjs`, review, then `apply-cuts.mjs`.
3. `node compose-edl.mjs <silence-edl> <mistakes-edl> work/final "<crop>"` merges both into source keep ranges (`work/final.edl.json`).
4. `node retime.mjs assets/<stem>.mistakes-transcript.json work/final.edl.json assets/final-transcript.json` puts words on the frame-accurate timeline.
5. Write `beats.json` (see `beats.example.json`): sections, lower thirds, plates, and `render` `{ width, height, overlayOnly: true }` at source width.
6. `node build.mjs`, then `npx hyperframes lint`, then
   `npx hyperframes render --format png-sequence -o work/overlay --fps 24000/1001 --workers 6 --no-low-memory-mode`.
7. `FFMPEG=<ffmpeg> ./fractal-layer.sh <total-seconds> work/fx/fractal-layer.mp4` builds the fractal layer: 6 fractals, 71 s segments, slow counter-rotation, 4 s fades, at half resolution.
8. `node master.mjs master.json measure` checks loudness (pass 1). Then run `node master.mjs master.json` for the single-pass master: native-resolution cut, 11% screen-blend fractals, graphics overlay, -14 LUFS / -1 dBTP linear loudnorm, x264 CRF 14 slow.

Why graphics-only: one encode generation from the original file, ffmpeg blend modes for the fractal layer, and HyperFrames never encodes the footage (its encode fell back to 0.76 Mbps on this Mac).
