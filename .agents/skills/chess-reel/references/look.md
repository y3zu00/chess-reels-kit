# The look, and why it's built this way

**Every frame is the average of N samples.** Each sample jitters the camera (edges, slight depth of field), the time
(motion blur), the key light's position (soft shadows), and a "dome" light in a random direction (ambient occlusion).
5 samples make a grainy draft, 24 a fair still, 64 a finished frame. Never fake these in post.

- The dome light must not make highlights, or every sample leaves a white speck. `ChessScene.ts` patches three's light
  shader: any light bluer than it is red is diffuse only. Keep the key light's red ≥ blue.
- `three` is pinned. If you upgrade it and the patch no longer matches, the scene throws instead of rendering wrong.
- **All motion is a pure function of time** (`src/anim.ts`). No state between frames, so frames render in any order, in
  parallel, and `verify` can ask where any piece is at any moment.
- Remotion needs `--gl=angle` (set in remotion.config.ts). On a Linux machine without a GPU use `angle-egl` or `swangle`.

**Readability comes first.** `scripts/visibility.mjs` measures it in the finished video: piece against its own square.
Needed: black on dark 50, black on light 90, white on light 45, white on dark 70 (of 255).
- White on cream is the hard one. Pieces get an outline (an inside-out copy pushed along its normals): dark around white,
  light around black, which also separates overlapping black pieces.
- The outline mesh is a child of the piece's mesh with no transform of its own; copying transforms doubles the scale.
- Arrows have a dark edge so they read on cream and green. Parts behind a piece show through faintly, except under the
  piece that's moving.
- Knights are turned to show their profile: straight on or from behind they read as blobs.

**Camera:** long lens (22°), elevation 53 to 55°, azimuth ±3°, whole board always in view (`d` 30 to 33, written for a
30° lens and converted). A slow 2 to 5% push while a shot holds. It arrives 0.5 s before the move. Bigger angles crop
the corner files and tilt the name on the edge.

**Board:** site colours, flat satin squares, coordinates inside the squares, a thin glowing line around them, slate frame
with 45° edges so the name on the front faces the camera. Table: dark radial gradient with the brand's glow.

**Overlay:** everything readable is HTML/SVG over the canvas (crisp). Captions are phrases of up to 28 characters in a
fixed-size bubble, two lines at most, words brightening as they're spoken. Squares and key words are coloured.
