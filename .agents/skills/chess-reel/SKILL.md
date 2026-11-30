---
name: chess-reel
description: Make a vertical 3D chess video (opening trap, queen sacrifice, checkmate, tactic) with this repo: script, voice, music, render, checks, post captions. Use for any request to make, change or review a chess reel, short or TikTok here.
---

# Making a chess reel

One video is `openings/<id>.json` (script) and `openings/<id>.captions.txt` (post captions). The scripts do the rest.
`openings/queen-blunder.json` is a complete, checked example: copy its shape.

## Steps

1. **Pick the line.** A short forced finish (7 to 12 moves) with one shocking moment beats a deep theory line.
   `npm run line -- "e4 c6 d4 …"` proves every move is legal and shows Stockfish's view. Read it: know which move is the
   mistake, which replies are forced (`legal=1`), and what happens on every other reply. If the game is famous, confirm
   the players and year from two sources before saying them.
2. **Write the script.** [references/script.md](references/script.md) (format and writing rules) and
   [references/style.md](references/style.md) (what makes these work). Say every line aloud in your head: one idea each.
3. **Write the post captions.** [references/posting.md](references/posting.md). `verify` checks their moves too.
4. **Build.** `npm run build -- <id>` makes the voice (costs credits once) and prints the timeline. Then
   `node scripts/verify.mjs <id>` must say `0 failed`. Voice notes: [references/voice.md](references/voice.md).
5. **Look.** `npm run stills -- <id> 0.5 2 12 …` at every key moment, then open the sheet. `npm run draft -- <id>` for
   the whole thing. What to look for: [references/checks.md](references/checks.md).
6. **Render.** `npm run video -- <id>` (10 to 20 minutes; run it in the background). It stops if a check fails. The
   result is in `videos/`.
7. **Hand over.** Show the video, give ready-to-paste captions, say what was checked and what wasn't (you can't hear
   music: ask the owner to listen once). Don't post it.

## When changing things

- Brand (name, colours, logo, tagline): `brand.json` only.
- Look, camera, lighting, arrows: [references/look.md](references/look.md) before touching `src/ChessScene.ts`.
- Music: [references/music.md](references/music.md).
- Something looks wrong: [references/lessons.md](references/lessons.md) first; it's probably there.

## Limits today

Games start from the normal starting position (no FEN), the camera is on White's side, no promotions, one music piece.
Say so instead of faking it, or add the feature properly with its own check in `verify.mjs`.
