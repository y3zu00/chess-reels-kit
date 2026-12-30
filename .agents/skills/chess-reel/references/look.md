# The look, and why it's built this way

**Every frame is the average of N samples.** Each sample jitters the camera (edges, slight depth of field), the time
(motion blur), the key light's position (soft shadows), and a "dome" light in a random direction (ambient occlusion).
5 samples make a grainy draft, 24 a fair still, 64 a finished frame. Never fake these in post.

- The dome light must not make highlights, or every sample leaves a white speck. `ChessScene.ts` patches three's light
  shader: any light bluer than it is red is diffuse only. Keep the key light's red ≥ blue. (The mint rim light is bluer on
  purpose: it only brightens edges.)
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

**Camera:** long lens (22°), elevation 58 to 62°, azimuth about ±5° (180° more from Black's side). Each beat gets its
own shot, framed by `autoShots()` in `src/anim.ts`: close on the squares that beat is about (`d` 21 to 26, the pieces read
big on a phone), the whole board (`d` 31) for overviews and puzzles. The board's far edge is solved to sit just under the
coach's bubble (lower when the action is on the far two ranks, so the pieces' heads have room); the near side may run off the
bottom, but nothing the beat is about goes under the apps' buttons. `d` is written for a 30° lens and converted. A slow
2 to 5% push while a shot holds; it starts moving about 0.6 s before the move and settles as the piece lands. A beat can
ask for a wide shot (`"cam": { "wide": true }`: 28° up, `d` 42, 20° to the side); the shot after it swoops in over
1.6 s. Every hook starts with the camera already moving: 12%
further out and 5° round, settling over 1.2 s (`HOOK_PUSH`, `HOOK_TURN`, `HOOK_IN` in `src/anim.ts`), so the first
frames are never a still picture. Usually leave `cam` out of scripts.

**Two looks.** `"look"` in `brand.json` (or in one script) picks one. **`plain`** is the default since 30 December 2026:
the owner asked for the look of the early December videos, with the motion of the chess reels that do best on Instagram.
**`coach`** is Coach Rep on the site's floor; everything below that isn't under "Plain" describes it.

**Plain** (`src/Plain.tsx`): near-black, no mascot, floor lines, rays, confetti or gags (the build stops on `gags`; set
`"look": "coach"` to use them). Inter, one large title card for the hook, then up to 24 characters at a time on small dark
tiles. The motion, all in `src/anim.ts`:
- It opens with a swoop (`SWOOP`): from further out, lower and round to the side, down onto the board in about a second.
- The camera swings 8 to 13° from side to side with the beats and never quite rests. The whole near edge stays in shot.
- Squares light up yellow and orange in turn as a piece crosses them, and stay lit until the next move. Knights walk
  their L. This replaces the arrow before each move; arrows in the script (threats, ideas) still draw.
- The web address is printed large on the board's near edge, and the coordinates sit in the squares' corners. The
  comment card is placed so it covers neither the address nor the mated king.

**Floor and light (coach look, the site's backdrop):** no desk and no props. The board stands on the site's `ChessFloor`: night
squares (`bg`, `floorCheck`), one board square each and lined up with the board so it looks set into an endless floor,
thin charcoal lines (`floorLine`), and now and then a square that lights up green and fades (the site's twinkle, driven by
the frame's time). A soft green light pools round the board and far out everything fades to night, so a wide shot never
finds an edge. It's a flat, unlit shader like the site's canvas; the board's shadow falls on a shadow-only layer above
it. Over the whole picture the site's `Rays` (`src/Rays.tsx`, ported from its code) shine green from the top centre,
swaying and swelling slowly, blended as light.

**People:** the coach reels have none. The promos' players are MakeHuman people (CC0; `scripts/make-opponent.py` builds
one in Blender from a recipe in `scripts/opponents.json`, into `public/opponents/`), posed in code in `src/promo/Fighter.ts`;
their look is in [promo.md](promo.md). They're toon shaded, and hair, brows, lashes and the eyes' clear outer layer are
cut at half alpha. The rig must be added before the clothes, hair and eyes, or they don't move with the body.

**Board:** a thick slate board (`H` 0.95): the printed top, then a polished rounded crest, a lighter 45° angled face, and darker
straight sides (the rim is swept around the top's outline by `sweep()`, shaded per profile point). Its outer edge is 4.75
squares from the centre (the print covers 4.68); the camera frames the print's edge. The coordinates and the brand's site are printed on its top (a canvas texture, so the print is lit like the
frame: a flat sticker that ignores the light looks fake), a thin inlay line, satin squares with a faint print grain.
From Black's side the print is generated for Black (files H to A, ranks 8 to 1).

**The brand's style (BlunderRep):** the overlay follows the site's DESIGN.md so a viewer who taps through lands on
something that looks the same. Nunito (900 for lines, 800 for labels), flat fills, no gradients, no glows, no neon.
Every pressable looking thing is "chunky": a face, a border and a solid lower edge in its rim colour, and a white
highlight along the top (`chunk()` in `src/Overlay.tsx`). Dark cards: `#181C22`, a `#282E38` border all the way round,
a `#090B0E` lower edge. Move badges are flat circles with a darker lip: `!!` teal, `!` green, `?` orange, `??` red.
The coach is Rep (the site's mascot: a white knight with a green sweatband and a whistle), drawn by the site's own
component into `public/rep/<mood>.svg`, one file per mood, facing left and right. `brand.json`'s `moods` map the
script's moods to his faces (good is happy, great is proud, blunder is shocked, inaccuracy is confused). He moves like a cartoon (`act()` in `Overlay.tsx`): he breathes, bobs on each word, jolts and shakes at a blunder, hops once for good and twice for great, double-takes at an inaccuracy and tilts his head while thinking. The board uses
the app's classic squares (`#EEEED2` and `#769656`). There's no end card: the video ends on its last line with the
comment sticker (`src/Ask.tsx`): a white card tilted a little, Nunito 900, the keyword on a green chunky tile and the
real 💬 and 👇 emoji, popping in with a bounce. It sizes itself to fit its box (`src/askBox.ts`) whatever the keyword
and promise, and sits under the board or high in the picture, wherever it covers nothing that matters (the mated king,
the escape squares). `npm run preview -- <id> [seconds…]` shows all of it without a voice.

**Overlay:** everything readable is HTML/SVG over the canvas (crisp). The coach (Coach Rep in the example brand: a knight in a ring)
says each line in a dark speech bubble at the top, under his name and a tag for his mood (`mood` in the script: the face,
the ring colour and the tag change together, and he pops when they do). Lines are phrases of up to 28 characters, cut at
punctuation and never ending on a little word ("This knight move / is checkmate on move 7"); each word lights up as it's
spoken, key words are coloured (good, bad, gold), squares in the square colour. The hook's line is lit from the first
frame (it's the thumbnail), and the bubble eases back in after a stamp or a timer. Stamps are a tilted tile. Puzzles get a "YOUR TURN" tile
and a ring timer. `src/phrases.ts` cuts the narration into lines, and `verify` checks the same lines.
