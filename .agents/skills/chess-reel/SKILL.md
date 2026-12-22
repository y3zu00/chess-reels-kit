---
name: chess-reel
description: Make a vertical 3D chess video (opening trap, queen sacrifice, checkmate, tactic) with this repo: script, voice, music, render, checks, post captions. Use for any request to make, change or review a chess reel, short or TikTok here.
---

# Making a chess reel

One video is `openings/<id>.json` (script) and `openings/<id>.captions.txt` (post captions). The scripts do the rest.
`openings/queen-blunder.json` is a complete, checked example: copy its shape. `openings/mate-in-two.json` is a puzzle
with a "your turn" timer, `openings/blackburne-trap.json` is filmed from Black's side, and
`openings/fishing-pole-trap.json` is the second format, a duel.

The third format, a **battle** (an anime-style fight told as a chess game: two characters, a giant board, a domain
expansion, the mate as the final blow), has its own scripts and steps: [references/battle.md](references/battle.md),
example `battles/wrong-grandma.json`. Its videos come out twice, with and without music, because the owner adds a
trending sound in the app. The same engine makes **promos in a tournament hall** (seated Grandmasters, a scoresheet, a
clock, a flashback, a phone that hands over to a clip of the app): "Promos in the hall" in the same file, example
`battles/gm-scoresheet-promo.json`.

## Steps

1. **Pick the line.** A short forced finish (7 to 12 moves) with one shocking moment beats a deep theory line.
   `npm run line -- "e4 c6 d4 …"` proves every move is legal and shows Stockfish's view (from a position: add
   `--fen "<FEN>"`). Read it: know which move is the
   mistake, which replies are forced (`legal=1`), and what happens on every other reply. If the game is famous, confirm
   the players and year from two sources before saying them.
2. **Write the script.** Pick the format first: the coach (the default) or a duel ("you against him", word tiles, the
   opponent across the board); [references/script.md](references/script.md) has both, the fields and the writing rules and
   [references/style.md](references/style.md) (what makes these work). Say every line aloud in your head: one idea each.
   The hook and the ending decide the numbers: a short hook with a stake ("The hook" in script.md), and the video ends on
   its payoff with a comment sticker, its own keyword and promise in `comment` ("The ending"). Never the site's name.
   Two to four **gags** (a stink, a sizzle, a skull… with their own sounds) on the real moments, each a pun on the
   line: style.md, "Gags".
3. **Write the post captions.** [references/posting.md](references/posting.md). The TikTok and Instagram captions ask
   for the keyword with the sticker's promise; the build writes the DM message in.
4. **Check for free.** `npm run check -- <id>` must print `READY`: no key, no internet, no credits. It catches illegal
   moves, words that don't match, wrong escape squares and wrong moves in the captions. `npm run preview -- <id> 0.5 4 12`
   shows the look at those seconds without a voice (words timed by their length, no sound). Only then make the voice.
5. **Draft.** `npm run draft -- <id>` makes the voice (costs credits once) and a quick video. Then
   `npm run stills -- <id> 0.5 2 12 …` at the key moments; open the sheet once. What to look for:
   [references/checks.md](references/checks.md). Voice notes: [references/voice.md](references/voice.md).
6. **Render.** `npm run video -- <id>` (10 to 20 minutes). It stops if a check fails. The result is in `videos/`.
7. **Hand over.** Show the video, give ready-to-paste captions, say what was checked and what wasn't (you can't hear
   music: ask the owner to listen once), and remind the owner to set up the auto-DM for the keyword before posting
   (the captions file's `COMMENT TO DM` section). Don't post it.

## Running it from Codex, or with little usage left

Rendering costs no agent usage at all, so spend yours on the writing:

1. Read this file, [references/script.md](references/script.md) and `openings/queen-blunder.json`. Nothing else is needed
   for a normal video.
2. Do steps 1 to 4 yourself. They work inside Codex's sandbox.
3. Steps 5 and 6 need the internet and a browser, which the sandbox blocks. Give the owner one line to paste into their
   own terminal: `npm run draft -- <id>`, then `npm run stills -- <id> <seconds…>` for the sheet you look at, and once they
   like it `npm run video -- <id>`. Ask them to paste back only the
   last line or a `FAIL` line.
4. Don't run, watch or poll a render, don't print whole files, and look at one contact sheet, not single frames.

## When changing things

- Brand (name, colours, logo, tagline): `brand.json` only.
- Look, camera, lighting, arrows: [references/look.md](references/look.md) before touching `src/ChessScene.ts`.
- Music: [references/music.md](references/music.md).
- Gags: the emoji are `public/emoji` (Noto, OFL), animated in `src/Gag.tsx`; their sounds `scripts/gags.mjs`, how long
  each lasts `src/gags.json` (both read it, so a sound always matches its animation), where they go `src/gagSpot.ts`, and the build's check `scripts/gag-check.mjs`.
- Something looks wrong: [references/lessons.md](references/lessons.md) first; it's probably there.

## Limits today

No promotions yet (castling neither, in a battle's shown moves; a hall promo's `played` moves may castle), and two music pieces for the coach and duel formats. Say so instead of faking it, or add the feature properly with its own check in
`verify.mjs`.
