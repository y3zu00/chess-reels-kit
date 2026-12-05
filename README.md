# Chess reels kit

Makes vertical 3D chess videos (1080×1920, for TikTok, Reels and Shorts) from a short script: real 3D board, narration,
a coach who says each line in a speech bubble, a camera that moves close to the action, music that lands on the checkmate, and checks that
catch mistakes before you post. Openings, traps (from either side of the board) and "your turn" puzzles.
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
   This downloads the free assets (about 220 MB) and makes a file called `elevenlabs.env`.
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
npm run draft -- queen-blunder     # a minute or two, grainy: check the timing
npm run video -- queen-blunder     # full quality, 10 to 20 minutes: videos/02 The Queen Blunder.mp4
```

A video is two files: `openings/<id>.json` (the script) and `openings/<id>.captions.txt` (the post captions).
Three examples to copy: `queen-blunder` (a queen sacrifice, opening on the dramatic moment and rewinding),
`mate-in-two` (a puzzle with a "your turn" timer) and `blackburne-trap` (a trap filmed from Black's side).
A one-minute narration costs about 800 ElevenLabs credits, and only once: it's cached until the words change.

**With an agent:** open this folder in it and ask for what you want, for example
*"Make a video about the Fried Liver. Hook: never fall for this opening trap."*
It reads [AGENTS.md](AGENTS.md) and the skill in [.agents/skills/chess-reel](.agents/skills/chess-reel/SKILL.md).

**With Codex, or low usage:** the agent only writes and checks two small files. You run the rest yourself in a normal
terminal in this folder, which uses none of your agent usage:

```
npm run draft -- <id>     # look at it
npm run video -- <id>     # the finished one
```

Codex's sandbox blocks the internet and the browser that renders, so those two (and `setup` and `sfx`) belong in your
own terminal anyway. Set the key up yourself too, so it never passes through the agent.

**ElevenLabs plan:** the free plan's 10,000 credits cover about a dozen videos a month, but it has no commercial license
and can't use Voice Library voices (like the example's) through the API: pick one of your account's default voices and
put its id in the script. Paid plans don't have those limits.

## Make it yours

Everything that says whose video it is lives in **`brand.json`**: name, colours (board, frame, captions), web address,
tagline, the coach's name and his moods (the tag and ring colour for each face). The name and address are printed on the
board's frame, and the end card shows the logo. The coach's drawing is `Avatar` in `src/Overlay.tsx`.
Put your square logo at `public/img/logo.png` (1024×1024; `logoCorner` is how round its corners are, 0 for square).
The example brand is BlunderRep's: please swap it for your own.

## What's inside

| | |
|---|---|
| `brand.json` | name, colours, logo, tagline, coach |
| `openings/` | one script and one captions file per video |
| `scripts/` | build (voice and timing), music, verify, render |
| `src/` | the 3D scene and the overlay (Remotion + three.js) |
| `.agents/skills/chess-reel/` | the knowledge: format, writing, voice, look, music, checks, mistakes to avoid |

Remotion is free for individuals and companies of up to three people; larger companies need
[a licence](https://remotion.dev/license). The code is [MIT](LICENSE); the BlunderRep name, logo and
Coach Rep [aren't part of that](NOTICE). Credits are in [CREDITS.md](CREDITS.md).
