# For the agent

This repo makes vertical 3D chess videos. Before making or changing one, read
`.agents/skills/chess-reel/SKILL.md`; it links to the rest.

Rules that always hold:
- **The key.** The ElevenLabs key is in `elevenlabs.env`. Never print it, commit it, or copy it anywhere (not to `.env`
  either: Remotion serves that to its preview page). To see if
  it's set, run `npm run doctor`. If it's missing, ask the owner to paste it into `elevenlabs.env` themselves, not into the chat.
- **Credits are the owner's money.** Finish the script before generating the voice: each new narration costs about one
  credit per character. Cached text is free.
- **Nothing is posted or published without the owner's clear yes** for that exact thing.
- **Chess must be right.** `npm run line -- "e4 e5 …"` before writing, `npm run check -- <id>` before spending anything.
  Never ship a failed check.
- **Look before you say it's done.** Render stills, open them, and read every one.
- **Keep usage low.** Renders run in the owner's terminal, not in the agent. Don't poll them. Read only what the step needs.
- Original look only: don't copy another channel's board, logo, captions or footage.
- Famous pop songs never go in the file (muting, takedowns). Public-domain pieces we play ourselves are fine.
- Finished work goes in `videos/`: the video and its captions, nothing else.
