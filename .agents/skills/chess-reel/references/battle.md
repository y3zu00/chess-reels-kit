# Battle reels

The third format: an anime-style fight told as a chess game. Two characters face each other across a giant chess set in
a rainy park at night; every move is an attack (the piece lifts, flies, slams down with a shockwave); one of them has a
"power" moment, opens a domain (the board grows colossal in a green void), and finishes with the mate. Narration and the
fighters' own lines carry it, with word-by-word captions, name banners, technique cards, move badges, a rating counter
and an end card. **About 30 seconds, never more than 40** (see [Pace and JJK](#pace-and-jjk)): the first episode ran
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
   back in the park, the payoff line → the `cta` question → the card.
3. **Write the post captions**: `battles/<id>.captions.txt`, the same headings as [posting.md](posting.md) plus
   `SOUND (ADD IN THE APP)` (below).
4. **Check for free.** `npm run battle:check -- <id>`: legal moves, known shot/pose/effect names, words to colour, and a
   rough length. No voice, no internet.
5. **Build and look.** `npm run battle:build -- <id>` makes the voices and the timeline, then
   `npm run battle:stills -- <id> 0.4 3 6 …` renders a contact sheet (`out/<id>-stills.png`; about 2 s a frame).
   Look at every shot at least once: hook, both banners, each move, the gloat, the power, the domain reveal, the drop,
   the mate, the proof, the CTA, the card. [What goes wrong](#lessons) is below.
6. **Sound.** `npm run battle:audio -- <id>` (5 seconds) writes the mixes. It prints the tempo it fitted.
7. **Render.** `npm run battle:draft -- <id>` for a quick look at timing; `npm run battle -- <id>` for the real one
   (16 samples a frame; about 3 minutes for 52 seconds on an Intel Arc A580). Results go to `videos/`, with the captions.
8. **Hand over** as for the other formats: what you checked, what you couldn't (the music needs a human ear), and that
   nothing is posted.

## Pace and JJK

The owner's notes after episode 6 ("The Wrong Grandma", 58 s): **shorter videos, faster pace, and more Jujutsu Kaisen
references worked right into the story**. For every new battle reel:

- **About 30 seconds, 40 at most**, card included. Watch rate drops with every extra second, so when in doubt cut.
  Fewer lines, not faster talking alone: cut the lines that only describe ("The wall nobody
  breaks"), say several moves in one line ("Knight c3. He takes. She takes back."), keep every line under about 8
  words, and use `pause` only before the domain and after the mate.
- **Fast voices.** With ElevenLabs, narrator `tempo` 1.3 or a little more (Adam), fighters 1.15 to 1.2. Check the
  length with `npm run battle:build` before rendering anything.
- **The hook in the first second**, the bet by second 3, the trap by about second 10, the domain by about 17, the card by about 27.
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
               "shots": [ … ], "poses": [ … ], "fx": [ … ], "moves": [ … ], "card": true } ]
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
  `to`, `tag`), `stamp` (`text`), `beam` (`from`, `to`), `cta`.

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
  into the mate, and ends with a hit on the card;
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
domain, ducks under the voices and plays on under the card, fading out with the video. The agent never downloads a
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

## The end card

A battle reel ends on the same hero card as the other formats (`EndCard` in `src/Overlay.tsx`, in Nunito): the logo
and the name, Rep, "Turn your blunders into Elo" with the `??` and the `!!`, the `cta` button, the url and the
tagline, all from `brand.json`. The button comes up on "at" in the closing line, so the last beat says
"Turn your blunders into Elo. Free, at Blunder Rep dot com." like the openings do.

## Lessons

- A board frame whose top sits above the squares covers them: the board turns dark grey with a faint grid.
  The frame's top is at -1.2 cm, under the squares.
- Glow eats faces. The aura light sits behind the fighter (a rim, not a face light), and the aura shell and the
  glowing eyes stay small; check the `power` close-up and the domain face shot every time.
- A 9:16 frame is narrow: side-on shots need distance computed from the horizontal field of view
  (`clash`), and in the park the `hero` shot stands beside the fighter, since their own pieces are right in front.
- In the domain the pieces are giants and the loser stands among his own back rank: any camera behind him is inside a
  piece. The `drop` shot sits on the line from him through the mating square, low on the board.
- The first caption phrase is allowed to be longer (28 characters) so the very first frame carries the hook.
- Check the mix by ear if you can. If you can't, `python -I scripts/battle-hear.py public/<id>/mix.wav
  src/data/battles/<id>.json` must hear every line over the music.
