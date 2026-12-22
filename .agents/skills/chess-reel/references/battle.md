# Battle reels

The third format: an anime-style fight told as a chess game. Two characters face each other across a giant chess set in
a rainy park at night; every move is an attack (the piece lifts, flies, slams down with a shockwave); one of them has a
"power" moment, opens a domain (the board grows colossal in a green void), and finishes with the mate. Narration and the
fighters' own lines carry it, with word-by-word captions, name banners, technique cards, move badges, a rating counter
and a comment sticker at the end. **About 30 seconds, never more than 40** (see [Pace and JJK](#pace-and-jjk)): the first episode ran
58, and the owner saw the watch rate fall off on long reels.

`battles/wrong-grandma.json` is a complete, checked example: copy its shape.

## Steps

1. **Pick the line.** It has to end in a mate the viewer can see in one look (smothered mate, back-rank, a queen
   sacrifice) and fit 6 to 8 moves. `npm run line -- "e4 c6 …"` proves it, as for the other formats. No promotion or
   castling yet.
2. **Write the script** (fields below). The story shape that works: hook (who's fighting and why it's unfair) → the bet
   → the opening as trades of blows → the villain gloats at the trap move → the blunder (badge `??`) → the hero's
   quiet line ("Oh, sweetie.") with `power` + `hush` → `domain` → the rating counter → the mating move (badge `!!`,
   `drop` shot) → "Checkmate." with a `stamp` → the proof (`top` shot with `mark`, `pin` shot with `beam`) → `undomain`
   back in the park, the payoff line, which the video ends on, with the comment sticker ([The end](#the-end)).
3. **Write the post captions**: `battles/<id>.captions.txt`, the same headings as [posting.md](posting.md) plus
   `SOUND (ADD IN THE APP)` (below).
4. **Check for free.** `npm run battle:check -- <id>`: legal moves, known shot/pose/effect names, words to colour, and a
   length, close to the real one (the made-up word times are fitted to real takes). No voice, no internet.
5. **Build and look.** `npm run battle:build -- <id>` makes the voices and the timeline, then
   `npm run battle:stills -- <id> 0.4 3 6 …` renders a contact sheet (`out/<id>-stills.png`; about 2 s a frame).
   Look at every shot at least once: hook, both banners, each move, the gloat, the power, the domain reveal, the drop,
   the mate, the proof, the last line with the sticker. [What goes wrong](#lessons) is below.
6. **Sound.** `npm run battle:audio -- <id>` (5 seconds) writes the mixes. It prints the tempo it fitted.
7. **Render.** `npm run battle:draft -- <id>` for a quick look at timing; `npm run battle -- <id>` for the real one
   (16 samples a frame; about 3 minutes for 52 seconds on an Intel Arc A580). Results go to `videos/`, with the captions.
8. **Hand over** as for the other formats: what you checked, what you couldn't (the music needs a human ear), and that
   nothing is posted.

## Pace and JJK

The owner's notes after episode 6 ("The Wrong Grandma", 58 s): **shorter videos, faster pace, and more Jujutsu Kaisen
references worked right into the story**. For every new battle reel:

- **About 30 seconds, 40 at most**, the sticker's hold included. Watch rate drops with every extra second, so when in doubt cut.
  Fewer lines, not faster talking alone: cut the lines that only describe ("The wall nobody
  breaks"), say several moves in one line ("Knight c3. He takes. She takes back."), keep every line under about 8
  words, and use `pause` only before the domain and after the mate.
- **Fast voices.** With ElevenLabs, narrator `tempo` 1.3 or a little more (Adam), fighters 1.15 to 1.2. Check the
  length with `npm run battle:build` before rendering anything.
- **The hook in the first second**, the bet by second 3, the trap by about second 10, the domain by about 17, the last line by about 27.
- **JJK references in the words, the technique cards and the stamps**, each one tied to what happens on the board, so
  the anime fans get it and the chess still reads right:
  - the trap move, or a piece nobody can touch: "Infinity", or "Nah, I'd win" from the one about to lose;
  - a sacrifice: a "binding vow" (give something up to get stronger);
  - the mating move or a crushing hit: "Black Flash" on the `technique` card;
  - a swap of two pieces, or castling once the kit has it: "Boogie Woogie" (the clap);
  - the mating net: "Domain expansion", which the format already does; name the domain on its card, the way
    "Malevolent Shrine" or "Unlimited Void" are named;
  - a calm defence against a domain: "Simple domain";
  - the winner over the loser: "Stand proud. You're strong.", or "Throughout heaven and earth, I alone am the
    honored one" on the mate;
  - the gloat: "Are you strong because you're grandma, or are you grandma because you're strong?" style lines.
- References are words only: short, well known catchphrases and technique names. Characters stay original (no Gojo,
  Sukuna or other JJK looks, voices or footage), and nothing longer than a catchphrase is quoted.

## The script

```jsonc
{
  "id": "wrong-grandma", "number": 6, "title": "The Wrong Grandma",
  "line": "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6 Nd6#",
  "sound": { "inApp": "Delirious - Yoshimasa Terui (Jujutsu Kaisen soundtrack)", "note": "…" },
  "fighters": {                       // exactly two, one per side; "w" plays White
    "gloria": { "model": "gloria", "name": "Gloria", "title": "Grandma", "color": "#57e6a5", "side": "w",
                "props": ["glasses", "cane"], "voice": { "local": "bf_emma", "speed": 0.92,
                "eleven": { "id": "5u41aNhyCU6hXOcjPPv0", "name": "Carol", "model": "eleven_v4", "seed": 7, "tempo": 1.05 } } }
  },
  "narrator": { "voice": { "local": "am_michael", "speed": 1.12,
                "eleven": { "id": "pNInz6obpgDQGcFmaJgB", "name": "Adam", "model": "eleven_v4", "seed": 7, "tempo": 1.3 } } },
  "beats": [ { "say": "…", "by": "vince", "show": "…", "hot": { "word": "good|bad|gold" }, "pause": 0.3,
               "shots": [ … ], "poses": [ … ], "fx": [ … ], "moves": [ … ] } ],
  "comment": { "word": "GRANDMA", "gift": "the whole game" }   // the ending: script.md, "The ending"
}
```

- `model` is one of `public/opponents/*.glb` (gloria, vince, theo; make more with the README's MakeHuman steps).
  **Original characters only**: never a real streamer, player or celebrity, and nothing copied from another channel or
  from the reel that inspired the format (its characters, look or captions).
- A beat is one line. `by` is a fighter id (their voice, a name chip on the caption); leave it out for the narrator.
  `show` replaces the caption text when the words on screen should differ from the spoken ones ("Sixty-four" →
  "64"). `pause` is extra silence after the line.
- Anything that happens "at" a word takes `"at": "<word>"`, otherwise it happens at the line's start.
- `moves`: `{ "san": "Nd6#", "at": "Knight", "badge": "!!" }`, in game order across the beats. Badges: `!!` `!`
  `?!` `?` `??`.
- `shots` (the camera): `face` (`who`, `side` ±1, `close`, `low` for a bowed head), `hero` (low angle, full body),
  `over` (over `who`'s shoulder to the other), `board` (`focus` squares, `from` "w"/"b"), `clash` (side-on at two
  squares), `piece` (`square`), `reveal` (the domain opening), `drop` (the mating piece falling, `square`, `who` is
  the one getting mated), `top` (the mated king's corner from above), `pin` (down the e-file from behind the queen),
  `versus` (over the loser's shoulder to the winner).
- `poses`: `idle`, `cane`, `cross`, `point`, `cast`, `summon`, `laugh`, `shock`, `defeat`. A fighter casts by itself
  while its piece flies, and the mated one slumps after the mate.
- `fx`: `banner` (`who`), `technique` (`who`, `title`, `name`), `impact` (`square`, `big`), `mark` (`squares`, red),
  `power` (`who`: glowing eyes, glasses glint, aura), `hush`, `domain`, `undomain`, `counter` (`label`, `from`,
  `to`, `tag`), `stamp` (`text`), `beam` (`from`, `to`), `cta` (the comment sticker pops here instead of on the last
  line; once at most, and usually left out), `gag` (`icon`, and `square` for one on a piece or
  `who` for one beside a fighter's head; with neither it goes on the square the beat's last move lands on, as it
  lands: see style.md, "Gags"). A beat's effects with `at` words are listed in the order the words are said.

## Voices

With no ElevenLabs key the build uses **Kokoro**, a free voice that runs on this computer, and checks every line with
faster-whisper. Set up once: `npm run setup -- --kokoro` (about 340 MB) and
`pip install kokoro-onnx soundfile faster-whisper` (point `BATTLE_PYTHON` at that Python if it isn't the default
`python`). Good voices: `am_michael` (narrator), `am_puck` (a cocky young man), `bf_emma` (a calm older woman).
`am_fenrir` mumbles "Domain expansion" into "the main expansion": test new voices on the hardest line first.
With a key in `elevenlabs.env`, a speaker with an `eleven` voice uses ElevenLabs instead (credits are the owner's
money; a whole episode is about 650 characters, and only changed lines are made again). The episode-6 cast: **Adam**
(`pNInz6obpgDQGcFmaJgB`, a deep, firm narrator made for social media), **Callum** (`N2lVS1w4EtoT3dr4eOWO`, a husky
trickster, for the hustler) and **Carol** (`5u41aNhyCU6hXOcjPPv0`, the most used voice when you search the library for "grandma").
`eleven_v4` ignores the `speed` setting and Adam is slow for a reel, so `tempo` speeds a take up afterwards with the
pitch kept (1.3 for Adam, 1.18 for Callum). Tempo isn't part of the take, so changing it costs nothing. Either way
the voices are AI: the captions file ends with the label reminder.

## Sound

`scripts/battle-audio.mjs` makes everything in code, so there is nothing to license:

- effects on every event (lift, slam, shatter, badges, banners, power, glint, domain, counter, beam, the mate);
- an original phonk-style beat (808, cowbell riff, claps, hats) fitted to the story: the tempo is chosen so the domain
  drop and the mate both land on a downbeat; it cuts dead on the `power` line, drops on `domain`, breaks and rises
  into the mate, and ends with a hit on the last word (a swoosh brings the comment sticker in);
- the voices levelled line by line, with the music ducking under them.

Every render gives **two videos**: `<NN> <Title>.mp4` (with the beat) and `<NN> <Title> (for in-app sound).mp4`
(voices and effects only). **The owner wants "Delirious" by Yoshimasa Terui (Jujutsu Kaisen soundtrack) under every
battle reel**: baked in from the owner's own copy (below) as a third video, `<NN> <Title> (with Delirious).mp4`, and
named in the script's `sound.inApp` and the captions' `SOUND (ADD IN THE APP)` section (start at the drop, about
20-25% volume) for posting the in-app cut instead. Never download a song: the owner supplies the file. The apps can
mute label music; that risk is the owner's call.

**A track the owner has the rights to** can go in the file instead of the beat: put it in `own-music/` (ignored by
git) and set `"sound": { "file": "own-music/<file>", "start": <second of the track at the reel's first frame>,
"gain": 0.7 }`. `gain` is the level next to the beat (1 = as loud; 0.7 sits under the voices). Instead of `start`,
`"drop": <second>` puts that second of the track on the domain's drop. The track dips through the hush before the
domain, ducks under the voices and plays on under the sticker, fading out with the video. The agent never downloads a
song for this; the owner adds the file and decides about the rights and the muting risk. The in-app cut is made either
way.

**Delirious, the way the owner wants it:** from the very beginning, so its intro builds under the hook and its
beat drops on the first move. The owner's copy (2:30) drops at **7.20 s**, so `"start"` is 7.20 minus the second the
first move lands (`t0 + 0.88 × (t1 − t0)` of the first ply in `src/data/battles/<id>.json`): 0.28 for episode 6,
whose e4 lands at 6.92 s (use 0 if it comes out below 0). Use `"gain": 0.7`: at full level it was too loud. Not the later drop at 80.55 s: the
owner said the good part is the beginning.

To add the song to a video that is already rendered, mix it (`npm run battle:audio -- <id>` with `sound.file` set) and
lay it under the finished picture, so nothing renders again:
`ffmpeg -i "videos/<NN> <Title>.mp4" -i public/<id>/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -ar 48000 -shortest -movflags +faststart "videos/<NN> <Title> (with Delirious).mp4"`.
Then take `file` back out of the script, so the repository's copy still builds without the song.

## The end

A battle reel ends the way the other formats do ([script.md, "The ending"](script.md#the-ending)): on its payoff line,
never the site, with the comment sticker (`src/Ask.tsx`, in Nunito) asking for the script's `comment.word`. There's no
end card and no "comment a name" question: on the owner's numbers half of the viewers were still there when the card
came up, and three in four of them left during it.

- The sticker pops as the last line starts and holds 2.2 s at least; the end holds up to 1 s after the last word.
- It never pops under the white flash of `undomain`: then it waits for the flash to peak.
- It goes low (over the park) or high (in the sky); the build takes the first that covers no fighter's face from the
  moment it pops to the end, and stops if neither is clear.
- A hall promo keeps its own ending (the app's clip and the logo): that's its point, so it has no sticker.

## Promos in the hall

The same engine also tells a quieter story: two Grandmasters at a tournament table (`"set": "hall"`), seated, on a
real-size board, with the props a player touches, and a phone that opens BlunderRep and hands over to a recorded clip
of the app. `battles/gm-scoresheet-promo.json` (episode 7, "Why GMs Write Every Move") is the complete example.

- **The look.** A dark hall at night: rows of other tables under their own lamps, players bent over their games, the
  "OPEN CHAMPIONSHIP" banners. This table's lamp is the key light. Same toon characters and ink outlines as the park.
  Don't use real players' names or faces: the GMs are invented (theo and vince, with made-up names on the sheets).
- **`played`**: the moves made before the reel starts, as SAN (castling allowed). They're on the board at the first
  frame and written on both scoresheets. **`line`** is what the reel shows (one or two moves is plenty).
- **`flashback`**: `{ "played", "line", "after" }`, another game shown on the same board in memory colours (cold,
  drained, dark edges, no room, no players). Its moves go in the beats with `"flash": true`; the `??` one is circled
  in red on the old scoresheet. `after` is how that game went on, so the old sheet is complete (its `result` too). The
  flashback lasts exactly as long as the `flashback` shot.
- **`props`**: `sheet` (`who`, `header`, `white`, `black`: the game's scoresheet at the player's right; each move
  that player makes in the reel is written on it after the clock), `oldSheet` (the same, plus `result` and
  `mark: { "note" }`; the `review` pose picks it up), `clock` (`w`, `b`: seconds left; the side to move runs), `phone`
  (`who`; the `tap` effect opens the app).
- **Poses**: `sit` (the default), `write` (after their last move: tap the clock, then write the move), `think` (hand
  to the mouth, staring at the board), `review` (pick up the old sheet and hold it up until the next pose; give it
  `"lead": 0.8` so the sheet is already up when the `review` shot cuts in, or the arm lifting it fills the lens), `phone` (lean back, phone out of the
  pocket, up in front of the eyes), `slump`. Hands go to the piece, the clock, the pen, the sheet, the phone by
  themselves.
- **Shots**: `hand` (low, beside the move, the hand coming in), `clock`, `sheet` (the move being written),
  `review` (over the shoulder onto the red circle), `flashback` (`focus` squares, `from`), `medium` (chest up),
  `face` (`close` looks into the lens, `low` for a bowed head), `piece` (`square`, `from`, `side`: steep over the
  table, so the pawns in front stay small), `table`, `phone`
  (through the player's eyes at the phone, then the push into the screen).
- **Effects**: `resign` (`who`, `square`: the king is tipped over towards that empty square), `tap` (`at` a word, or
  `after` seconds after the line ends).
- **`clip`**: a 9:16 video in `public/clips/` (ignored by git: the owner puts it there) that takes over the end.
  `fill` is the word where the phone's screen fills the frame; `lead` is how long before that it's already playing on
  the phone (0.7 s, after the app's opening animation); `parts` are the pieces of the video: the first by `fillAt`
  (the second of the video shown as the screen fills), then each `at` a word or `after` seconds past the line, with
  `from` (its second in the video); `hold` is how long the last part plays, which sets the reel's length. The
  video's own sound is off: the voice, the captions and the -14 LUFS mix go on over it, and the captions move to
  the top, on a dark pill (the video has its own titles, and they would run into bare words). The build checks the file is there, is 9:16, and is long
  enough for every part.
- **Sound**: no phonk. Wood on wood for the pieces, the clock's click, the pen, paper, the chair, the phone's tap and
  the app opening, a whoosh into the screen and a hit as it fills; a quiet room. The score is tense (a ticking clock,
  a heartbeat, a low drone, a bell motif), cold and slowed in the flashback, a riser into the phone, then a bright
  groove under the app (its tempo is fitted so the screen fills on a downbeat) and a last hit on the logo.
  Delirious still goes on as the third cut, as for every battle reel.
- **Pace**: the promo is 26 s: four lines of narration, each with a beat of action after it. Write it the same way:
  one action per line, a pause only where the hands need the time (writing, the phone).
- **Before any voice**: `node scripts/battle-build.mjs <id> --dry --look` writes a timeline with made-up word times
  where the renderer reads it, so `npm run battle:stills` shows the look for free. The real build replaces it.

## Lessons

- A board frame whose top sits above the squares covers them: the board turns dark grey with a faint grid.
  The frame's top is at -1.2 cm, under the squares.
- Glow eats faces. The aura light sits behind the fighter (a rim, not a face light), and the aura shell and the
  glowing eyes stay small; check the `power` close-up and the domain face shot every time.
- A 9:16 frame is narrow: side-on shots need distance computed from the horizontal field of view
  (`clash`), and in the park the `hero` shot stands beside the fighter, since their own pieces are right in front.
- In the domain the pieces are giants and the loser stands among his own back rank: any camera behind him is inside a
  piece. The `drop` shot sits on the line from him through the mating square, low on the board.
- The hook is one caption of up to 50 characters, on screen whole from the very first frame, so the thumbnail and the
  first second carry the whole stake.
- The sticker popped mid-screen over Gloria's face in the `versus` shot, and under the white flash: it now picks low or
  high by the fighters' faces, and waits for the flash.
- Check the mix by ear if you can. If you can't, `python -I scripts/battle-hear.py public/<id>/mix.wav
  src/data/battles/<id>.json` must hear every line over the music.
- In the hall the camera is inches from people: anything on the player's side of a move is inside an arm. The `hand`
  shot sits on the side away from the moving hand, the `review` shot beside the head (behind it you only see hair),
  and a seated player's `face` needs the camera low, or a `close` shot that makes them look up into the lens.
- A rim light behind one player is a front light on the other: keep the hall's rims soft.
- Paper under a lamp blows out to white: the sheets are a little grey so the ink reads.
- A king tipped "towards the winner" falls onto its own pawns: name an empty square in the `resign` effect.
- The clip has to start after the app's opening animation (`tap` + 0.6 s), or the video covers the tap.
- A hand that reaches across the board fills any shot of the piece it reaches for: a player tips the king with the
  hand on the king's side.
- A pose starts as its shot cuts in, so the first half second is the arm on its way: if the shot is about the
  pose's prop, give the pose a `lead`.
