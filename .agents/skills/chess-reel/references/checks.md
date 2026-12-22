# Checks

`verify` (runs inside `npm run video`, twice) covers:
1. the 3D board equals the real position after every move and after the rewind, every piece at rest on a square
2. nothing is still moving when the next thing starts; check and mate flags are right; the fallen king has room
3. arrows start on a piece; marks from the mating beat on are exactly the king's escape squares, and all are covered
4. the narration never overlaps; captions are in order; every stamp shows as its own tile; every caption line fits
5. every move written in the post captions is legal in that position; title lengths
6. in the finished video: what's heard against the captions, the sync, loudness, and how clearly pieces read

The build itself checks every gag (scripts/gag-check.mjs, style.md "Gags"): in a shot of what it's about, on it, in
view for 1.1 s, clear of the big graphics, over before the comment sticker pops. It also places the sticker where it covers nothing
that matters (the mated king, the escape squares, a fighter's face), and stops if there's nowhere clear.

It can't judge taste. Look yourself, at full size, at: frame 1 (does it stop a scroll?), the hook, the rewind halfway,
every capture, both badges, both big letterings, the mate, the king falling, the last line, and the comment sticker
from its pop to the last frame. For each ask:
- Is every file a to h visible? Is the name on the edge readable and level?
- Is every gag plainly about its piece or its fighter, and does its sound land with it?
- Does anything cover a piece that matters? Is a badge clearly on its own piece?
- Any specks, streaks, banding, blobs, half-faded pieces, text touching its box?
- Does the caption say what the board shows at that moment?

Report honestly: what passed, what wasn't checked (the script says NOT CHECKED when whisper is missing), and that music
and voice need a human ear once.
