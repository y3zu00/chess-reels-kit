# Chess reels kit

Makes vertical 3D chess videos (1080×1920, for TikTok, Reels and Shorts) from a short script: real 3D board, narration
by a coach who says each line in a speech bubble, a camera that moves close to the action, music that lands on the
checkmate, real emoji gags with their own sounds (🤢 off a bad move, a sizzling 🍳, a 💀…), and checks that catch
mistakes before you post. Openings, traps (from either side of the board) and "your turn" puzzles. It also makes short
[promos in a tournament hall](#promos).
It also includes a skill that teaches an AI agent (Claude Code, Codex, Cursor, …) to make them.

![Frames from a finished video](docs/preview.jpg)

## Set up (once)

1. Install [Node 20+](https://nodejs.org), then the free tools:
   - Mac: `brew install ffmpeg fluid-synth stockfish whisper-cpp`
   - Linux / Windows: `npm run doctor` prints the command for each one that's missing
2. Get the kit ready:
   ```
   npm install
   npm run setup
   ```
   This downloads the free assets (about 230 MB) and makes a file called `elevenlabs.env`.
3. **Put your ElevenLabs API key in `elevenlabs.env`:**
   ```
   ELEVENLABS_API_KEY=paste-your-key-here
   ```
   [Get a key here](https://elevenlabs.io/app/settings/api-keys). It needs Text to Speech, Sound Effects and Voices (read).
   Git ignores that file, so the key stays on your computer. Don't paste it in a chat, commit it, or move it to `.env`
   (Remotion would load that into its preview page).
4. Make the sound effects (once, a few hundred credits): `npm run sfx`
5. Check everything: `npm run doctor`

## Make a video

```
npm run check -- queen-blunder     # a second, free: catches wrong moves and typos before any credits are spent
npm run preview -- queen-blunder 0.5 20 45   # free: the look at those seconds, no voice yet
npm run draft -- queen-blunder     # a minute or two, grainy: check the timing
npm run video -- queen-blunder     # full quality, 10 to 20 minutes: videos/02 The Queen Blunder.mp4
```

A video is two files: `openings/<id>.json` (the script) and `openings/<id>.captions.txt` (the post captions).
Three examples to copy: `queen-blunder` (a queen sacrifice, opening on the dramatic moment and rewinding),
`mate-in-two` (a puzzle with a "your turn" timer) and `blackburne-trap` (a trap filmed from Black's side). Every video
ends on its last line with a comment sticker ("Comment EIGHT and I'll send you the trap, move by
move 👇"), never an end card or the site's name: set up the auto-DM for the keyword before posting (the captions file's
`COMMENT TO DM` section has the keyword and the message).
A one-minute narration costs about 800 ElevenLabs credits, and only once: it's cached until the words change.

**With an agent:** open this folder in it and ask for what you want, for example
*"Make a video about the Fried Liver. Hook: never fall for this opening trap."*
It reads [AGENTS.md](AGENTS.md) and the skill in [.agents/skills/chess-reel](.agents/skills/chess-reel/SKILL.md).

**With Codex, or low usage:** the agent only writes and checks two small files. You run the rest yourself in a normal
terminal in this folder, which uses none of your agent usage:

```
npm run draft -- <id>                # look at it
npm run stills -- <id> 1 8 20 30      # a contact sheet at those seconds, for the agent to check: out/<id>-stills.png
npm run video -- <id>                # the finished one
```

Codex's sandbox blocks the internet and the browser that renders, so those three (and `setup` and `sfx`) belong in your
own terminal anyway. Set the key up yourself too, so it never passes through the agent.

**ElevenLabs plan:** the free plan's 10,000 credits cover about a dozen videos a month, but it has no commercial license
and can't use Voice Library voices (like the example's) through the API: pick one of your account's default voices and
put its id in the script. Paid plans don't have those limits.

## Promos

Short promos for the app, told at a tournament table: two seated Grandmasters, a real board, a scoresheet the moves get
written on, a chess clock, a flashback to an old blunder, and a phone that opens BlunderRep and hands over to a clip of
the app (`public/clips/`, which you add yourself). Example: `promos/gm-scoresheet-promo.json` (the clip it uses is
`public/clips/blunderrep-trailer-v2-9x16.mp4`). The voices can be free and local (Kokoro, no key:
`npm run setup -- --kokoro`, then `pip install kokoro-onnx soundfile faster-whisper`), and the music and effects are made
in code, so nothing needs a licence.

```
npm run promo:check  -- gm-scoresheet-promo           # free: the line, the props, the length
npm run promo:build  -- gm-scoresheet-promo           # voices and timeline
npm run promo:stills -- gm-scoresheet-promo 0.4 6 20  # a contact sheet of those moments
npm run promo:audio  -- gm-scoresheet-promo           # effects, an original score fitted to the story, the mix
npm run promo        -- gm-scoresheet-promo --samples=4   # → videos/07 Why GMs Write Every Move.mp4, and the in-app sound cut
```

The script format and the lessons are in [`.agents/skills/chess-reel/references/promo.md`](.agents/skills/chess-reel/references/promo.md).
(The kit used to make two more formats, a duel with a person across the board and anime battles in a rainy park. They
were retired in December 2026; the git history still has them.)

### The players

The promos' players (`vince`, `gloria`, `theo` in `public/opponents/`) are 3D people made with
[MakeHuman](http://www.makehumancommunity.org)'s CC0 assets, posed in code (`src/promo/Fighter.ts`), so they're free to
use. To make another one:

1. Install [Blender](https://www.blender.org) 4.2 or newer (`brew install --cask blender` on a Mac).
2. Add MakeHuman's add-on, [MPFB](https://extensions.blender.org/add-ons/mpfb/), and load its CC0 asset pack once:
   ```
   blender --command extension install-file -r user_default -e add-on-mpfb-v2.0.18.zip
   blender --background --python-expr "import bpy; bpy.ops.mpfb.load_pack(filepath='makehuman_system_assets_cc0.zip')"
   ```
   ([the asset pack](https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip), about 280 MB)
3. Add a recipe to `scripts/opponents.json` (body, skin, hair, clothes, eyes), then
   `blender --background --python scripts/make-opponent.py -- <name>` writes `public/opponents/<name>.glb`.

## Make it yours

Everything that says whose video it is lives in **`brand.json`**: `name` (in coloured parts), `domain` (printed after the
name, like ".com"), `url` (the site the comment DM's links go to), `spoken` (how the address sounds, so the checks can
catch it in a transcript: the videos never say it), `logo`, the coach's name and his `moods` (the tag and ring colour for
each face), `look` ("plain", the default, or "coach" for the mascot, his bubble and the gags), and every colour. The board's frame prints the logo, the name and the domain. The coach is drawn from
`public/rep/<mood>.svg` (one file per face; `moods` in `brand.json` picks which face each script mood uses).
Put your square logo at `public/img/logo.png` (1024×1024; `logoCorner` is how round its corners are, 0 for square).
The example brand is BlunderRep's: please swap it for your own.

## What's inside

| | |
|---|---|
| `brand.json` | name, colours, logo, tagline, coach |
| `openings/` | one script and one captions file per video |
| `promos/` | the same for the promos |
| `scripts/` | build (voice and timing), music, verify, render |
| `src/` | the 3D scene and the overlay (Remotion + three.js) |
| `.agents/skills/chess-reel/` | the knowledge: format, writing, voice, look, music, checks, mistakes to avoid |

Remotion is free for individuals and companies of up to three people; larger companies need
[a licence](https://remotion.dev/license). The code is [MIT](LICENSE); the BlunderRep name, logo and
Coach Rep [aren't part of that](NOTICE). Credits are in [CREDITS.md](CREDITS.md).
