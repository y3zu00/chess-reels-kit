# Promos

The kit's second kind of video, next to the Coach Rep reels: a short promo for BlunderRep told at a tournament table.
Two Grandmasters sit at a real-size board in a dark hall, with the props a player touches (the clock, the
scoresheets, a pen, a phone); a narrator tells the story over them; a flashback can show an old game on the same board;
and the end hands over to the app: the phone opens BlunderRep and a recorded clip of the app takes the screen.
`promos/gm-scoresheet-promo.json` (episode 7, "Why GMs Write Every Move", 26 s) is a complete, checked example: copy
its shape.

(The kit used to have two more formats: a duel with a person across the board, and anime battles in a rainy park. Both
were retired in December 2026; the builds stop on their fields. Their episode numbers, 5 and 6, stay taken.)

## Steps

1. **Pick the story.** One idea, told in four or five lines, with one or two moves on the board (`line`) and, if it
   helps, an old game in a flashback. `npm run line -- "e4 c6 …"` proves a line, as for the coach reels.
2. **Write the script** (fields below), and the post captions: `promos/<id>.captions.txt`, the same headings as
   [posting.md](posting.md) plus `SOUND (ADD IN THE APP)` (below).
3. **Check for free.** `npm run promo:check -- <id>`: legal moves, known shot/pose/effect names, words to colour, the
   props and the clip, and a length close to the real one (the made-up word times are fitted to real takes). No voice,
   no internet.
4. **Look before any voice.** `node scripts/promo-build.mjs <id> --dry --look` writes that made-up timeline where the
   renderer reads it, so `npm run promo:stills -- <id> 0.4 3 6 …` renders a contact sheet (`out/<id>-stills.png`;
   about 2 s a frame) for free. The real build replaces it.
5. **Build.** `npm run promo:build -- <id>` makes the voices (credits: ask the owner first) and the timeline. Look at
   every shot again with `npm run promo:stills`. [What goes wrong](#lessons) is below.
6. **Sound.** `npm run promo:audio -- <id>` (a few seconds) writes the mixes. It prints the tempo it fitted.
7. **Render.** `npm run promo:draft -- <id>` for a quick look at timing; `npm run promo -- <id>` for the real one.
   Results go to `videos/`, with the captions.
8. **Hand over** as for the coach reels: what you checked, what you couldn't (the music needs a human ear), and that
   nothing is posted.

## The script

```jsonc
{
  "id": "gm-scoresheet-promo", "number": 7, "title": "Why GMs Write Every Move",
  "played": "d4 d5 c4 e6 Nc3 Nf6 …",          // on the board (and the scoresheets) at the first frame
  "line": "Bxd8",                              // what the reel plays
  "flashback": { "played": "e4 c6 …", "line": "Qxd5 Nxd5", "after": "Rfe1 Qd8 …" },
  "props": { "sheet": { … }, "oldSheet": { … }, "clock": { … }, "phone": { "who": "theo" } },
  "clip": { "src": "clips/<file>.mp4", "fill": "Just", "lead": 0.7, "parts": [ … ], "hold": 3.3 },
  "sound": { "inApp": "…", "note": "…" },
  "fighters": {                                // exactly two players, one per side; "w" plays White
    "theo": { "model": "theo", "name": "Theo", "title": "Grandmaster", "color": "#57e6a5", "side": "w" },
    "vince": { "model": "vince", "name": "Vince", "title": "Grandmaster", "color": "#ff8a3d", "side": "b" }
  },
  "narrator": { "voice": { "local": "am_michael", "speed": 1.12,
                "eleven": { "id": "pNInz6obpgDQGcFmaJgB", "name": "Adam", "model": "eleven_v4", "seed": 7, "tempo": 1.2 } } },
  "beats": [ { "say": "…", "by": "theo", "show": "…", "hot": { "word": "good|bad|gold" }, "pause": 0.3,
               "shots": [ … ], "poses": [ … ], "fx": [ … ], "moves": [ … ] } ]
}
```

- `number` is the episode's own number, the next after the last video posted (scripts/comment.mjs checks it against
  every coach reel and promo; 5 and 6 belonged to the retired formats). There's no `comment`: a promo ends on the app.
- `model` is one of `public/opponents/*.glb` (theo, vince, gloria; make more with the README's MakeHuman steps).
  **Invented people only**: never a real player's name or face (the sheets carry made-up names too), and nothing
  copied from another channel.
- A beat is one line. `by` is a player's id (their own `voice`, and a name chip on the caption); leave it out for the
  narrator. `show` replaces the caption text when the words on screen should differ from the spoken ones (said
  "Blunder-Rep" and "ee-lo" so the voice gets them right, shown "BlunderRep" and "Elo"). `pause` is extra silence
  after the line.
- Anything that happens "at" a word takes `"at": "<word>"`, otherwise it happens at the line's start.
- **`played`**: the moves made before the reel starts, as SAN (castling allowed). They're on the board at the first
  frame and written on both scoresheets. **`line`** is what the reel shows (one or two moves is plenty).
- **`moves`**: `{ "san": "Qxd5", "at": "every", "flash": true, "badge": "??" }`, in game order across the beats;
  a flashback's moves have `"flash": true`. Badges: `!!` `!` `?!` `?` `??`, pinned over the piece as it lands.
- **`flashback`**: `{ "played", "line", "after" }`, another game shown on the same board in memory colours (cold,
  drained, dark edges, no room, no players). Its moves go in the beats with `"flash": true`; the `??` one is circled
  in red on the old scoresheet and its squares light up red. `after` is how that game went on, so the old sheet is
  complete (its `result` too). The flashback lasts exactly as long as the `flashback` shot; its captures burst, with
  sparks and a ring on the board.
- **`props`**: `sheet` (`who`, `header`, `white`, `black`: the game's scoresheet at the player's right; each move
  that player makes in the reel is written on it after the clock), `oldSheet` (the same, plus `result` and
  `mark: { "note" }`; the `review` pose picks it up), `clock` (`w`, `b`: seconds left; the side to move runs), `phone`
  (`who`; the `tap` effect opens the app).
- **`poses`**: `sit` (the default), `write` (after their last move: tap the clock, then write the move), `think` (hand
  to the mouth, staring at the board), `review` (pick up the old sheet and hold it up until the next pose; give it
  `"lead": 0.8` so the sheet is already up when the `review` shot cuts in, or the arm lifting it fills the lens),
  `phone` (lean back, phone out of the pocket, up in front of the eyes), `slump`. Hands go to the piece, the clock,
  the pen, the sheet, the phone by themselves.
- **`shots`** (the camera): `hand` (low, beside the move, the hand coming in), `clock`, `sheet` (the move being
  written), `review` (over the shoulder onto the red circle), `flashback` (`focus` squares, `from`), `medium` (chest
  up), `face` (`close` looks into the lens, `low` for a bowed head), `piece` (`square`, `from`, `side`: steep over
  the table, so the pawns in front stay small), `table`, `phone` (through the player's eyes at the phone, then the
  push into the screen).
- **`fx`**: `resign` (`who`, `square`: the king is tipped over towards that empty square), `tap` (`at` a word, or
  `after` seconds after the line ends).
- **`clip`**: a 9:16 video in `public/clips/` (ignored by git: the owner puts it there) that takes over the end.
  `fill` is the word where the phone's screen fills the frame; `lead` is how long before that it's already playing on
  the phone (0.7 s, after the app's opening animation); `parts` are the pieces of the video: the first by `fillAt`
  (the second of the video shown as the screen fills), then each `at` a word or `after` seconds past the line, with
  `from` (its second in the video); `hold` is how long the last part plays, which sets the reel's length. The
  video's own sound is off: the voice, the captions and the -14 LUFS mix go on over it, and the captions move to
  the top, on a dark pill (the video has its own titles, and they would run into bare words). The build checks the
  file is there, is 9:16, and is long enough for every part.

## Pace and the hook

The promo is 26 s: four lines of narration, each with a beat of action after it. Write new ones the same way: one
action per line, a pause only where the hands need the time (writing, the phone), and **about 30 seconds, 40 at most**
(the owner saw the watch rate fall off on long reels). The hook rules (style.md, "Hooks") only advise here, since a
promo follows its brief, but it must not repeat another video's hook.

## Voices

With no ElevenLabs key the build uses **Kokoro**, a free voice that runs on this computer, and checks every line with
faster-whisper. Set up once: `npm run setup -- --kokoro` (about 340 MB) and
`pip install kokoro-onnx soundfile faster-whisper` (point `PROMO_PYTHON` at that Python if it isn't the default
`python`). Good voices: `am_michael` (narrator), `am_puck` (a cocky young man), `bf_emma` (a calm older woman).
With a key in `elevenlabs.env`, a speaker with an `eleven` voice uses ElevenLabs instead (credits are the owner's
money: ask first; only changed lines are made again). The narrator is **Adam** (`pNInz6obpgDQGcFmaJgB`, a deep, firm
voice made for social media). `eleven_v4` ignores the `speed` setting and Adam is slow for a reel, so `tempo` speeds a
take up afterwards with the pitch kept (1.2 here). Tempo isn't part of the take, so changing it costs nothing. Either
way the voices are AI: the captions file ends with the label reminder.

## Sound

`scripts/promo-audio.mjs` makes everything in code, so there is nothing to license: wood on wood for the pieces, the
clock's click, the pen, paper, the chair, the phone's tap and the app opening, a whoosh into the screen and a hit as it
fills; a quiet room. The score is tense (a ticking clock, a heartbeat, a low drone, a bell motif), cold and slowed in
the flashback, a riser into the phone, then a bright groove under the app (its tempo is fitted so the screen fills on
a downbeat) and a last hit. The voices are levelled line by line, with the music ducking under them.

Every render gives **two videos**: `<NN> <Title>.mp4` (with the score) and `<NN> <Title> (for in-app sound).mp4`
(voices and effects only), to post with a song added in the app. The script's `sound.inApp` names that song and the
captions' `SOUND (ADD IN THE APP)` section says where to start it and how loud (for episode 7: "Delirious" by Yoshimasa
Terui, from its start, about 20-25%). Never download a song: the owner supplies any file. The apps can mute label
music; that risk is the owner's call.

**A track the owner has the rights to** can go in the file instead of the score: put it in `own-music/` (ignored by
git) and set `"sound": { "file": "own-music/<file>", "start": <second of the track at the reel's first frame>,
"gain": 0.7 }`. `gain` is the level next to the score (1 = as loud; 0.7 sits under the voices). The track ducks under
the voices and plays on to the end, fading out with the video. To add it to a video that is already rendered, mix it
(`npm run promo:audio -- <id>` with `sound.file` set) and lay it under the finished picture, so nothing renders again:
`ffmpeg -i "videos/<NN> <Title>.mp4" -i public/<id>/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -ar 48000 -shortest -movflags +faststart "videos/<NN> <Title> (with <song>).mp4"`.
Then take `file` back out of the script, so the repository's copy still builds without the song.

## The end

A promo ends on the app: the phone, the clip of BlunderRep, and the last hit. It has no comment sticker and no end
card (the coach reels end on a sticker instead: script.md, "The ending"). Its last line may name the app: a promo is
about it.

## Lessons

- A board frame whose top sits above the squares covers them: the board turns dark grey with a faint grid.
  The frame's top is at -1.2 cm, under the squares.
- The camera is inches from people: anything on the player's side of a move is inside an arm. The `hand` shot sits on
  the side away from the moving hand, the `review` shot beside the head (behind it you only see hair), and a seated
  player's `face` needs the camera low, or a `close` shot that makes them look up into the lens.
- A rim light behind one player is a front light on the other: keep the rims soft.
- Paper under a lamp blows out to white: the sheets are a little grey so the ink reads.
- A king tipped "towards the winner" falls onto its own pawns: name an empty square in the `resign` effect.
- The clip has to start after the app's opening animation (`tap` + 0.6 s), or the video covers the tap.
- A hand that reaches across the board fills any shot of the piece it reaches for: a player tips the king with the
  hand on the king's side.
- A pose starts as its shot cuts in, so the first half second is the arm on its way: if the shot is about the
  pose's prop, give the pose a `lead`.
- Check the mix by ear if you can. If you can't, `python -I scripts/promo-hear.py public/<id>/mix.wav
  src/data/promos/<id>.json` must hear every line over the music.
