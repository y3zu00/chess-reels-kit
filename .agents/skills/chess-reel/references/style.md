# What makes these videos work

From watching a popular chess channel's five biggest reels frame by frame (168K to 2.3M views on the page):

- **First second: a command or a shock.** "Don't ever take this pawn." "This looks like a blunder, but watch what
  happens." No title card, no logo, no greeting. Open on the most dramatic position, then rewind.
- **45 to 60 seconds**, one short sentence per move, and a reason for every move. "You" are the winner; the opponent is
  "Black". Don't name the opening up front: asking viewers to name it earns comments.
- **One wow.** A queen given away, then a forced mate. Everything before it is setup, everything after is proof.
- **Show the move before it happens.** An arrow draws, then the piece follows it (L-shaped for knights). Colour the
  from and to squares. Attacked pieces and kings in check turn red.
- **Mark the moments.** "??" on the blunder, "!!" on the brilliancy, colour drains to grey when the queen looks lost,
  big lettering for DOUBLE CHECK and CHECKMATE. Save these for the two or three real moments.
- **Prove it.** After mate, show why the king can't escape. If there's another defence, show that it loses too.
- **Bright and clear beats pretty.** Their frames are bright (median 133 to 152 of 255) and calm: plain background, no
  props, the camera close on the action so the pieces are big. A moody dark wooden set measured 90 and people said it
  was hard to see. Here, a bright board on the site's night floor under its green light: no props, the board is the only bright thing.
- **Puzzles: ask, then wait.** "Mate in 2. White to move. Can you find it?" then a 3-second "your turn" timer, then the
  answer. 20 to 30 seconds. People pause and comment.
- **Play either side.** When the trap is Black's, film from Black's side and say "you" for Black.
- **End on the payoff, then ask for a comment.** No end card and no sales line. On the owner's 29-second reel the
  watch line was flat through the middle, about half the viewers were still there when the end card came up, and three
  in four of them left during its five seconds. So the last line is the payoff, and a sticker pops on it: "Comment
  LIVER, I'll send you the whole trap 👇". The owner's auto-DM sends the moves and the free scan's link to everyone who
  comments the word, which also brings the comments the apps reward. The site is on the board's frame the whole video;
  it's never said. The rules: script.md, "The ending".
- **Sound:** voice on top, music clearly under it (about 18 to 25 dB), final loudness −14 LUFS, peaks under −1 dB.

## What the competition shows (researched December 2026)

Evidence, not guesses. Where it's inference it says so.

- **The lane is goofy animated chess, not a streamer's face.** Our closest peers are the cartoon channels where a
  character does the reacting: Top Chess (about 837K subscribers and some 250M views since February 2022, per
  thoughtleaders.io and favoree.io), Pip the Pawn (every piece a character, a Short a day), and pieces-as-characters
  skits like creibis_animation on TikTok. A plain teaching channel's best short in one sample was about 58K (vidIQ).
  So Rep is a cartoon, not a narrator: he jolts and shakes at a blunder, hops at a good move, tilts his head while he
  thinks, bobs as he talks (the overlay's `act()` does this from the beat's `mood`). Give every video a strong mood
  change so he has something to react to. His lines: short, cheeky, real chess words, smug about a mate, horrified by a
  hung queen. Never a chatbot voice.
- **The payoff in the first 1 to 3 seconds.** Over 63% of TikTok's highest click-through ads show the key message in 3
  seconds (TikTok's creative tips). Open on the shocking position with the hook already lit (the kit does), never a desk.
- **Real numbers beat made-up ones.** "347,995 Players Fell For This Trap" is Chess Vibes' top video (5.6M). Use a real
  count only (a Lichess puzzle's play count, a real scan). Never invent one; no "only 2000+ find this".
- **20 to 35 seconds for puzzles and traps.** TikTok counts finishing a video as strong interest; about 30 seconds gets
  the best engagement rate (Socialinsider). 45 to 60 for a full opening story.
- **Ask for a comment on TikTok.** TikTok averages 50 comments a video against 20 on Reels and 10 on Shorts. "Your turn"
  timers, "name this trap", "who played this?", and pin the answer.
- **Show the product working.** Chessigma (a free review site) says one creator's reel brought about 100K visitors in
  its first week. A video built on a real scanned game ("this blunder cost him 200 Elo", with the player's OK) sells the
  scan better than a famous trap. Only with a real game and the player's permission.
- **Rotate formats.** YouTube's "inauthentic content" rule (renamed July 2025) covers mass-produced template videos.
  Rotate: trap, your turn, roast a blunder, myth bust, a viewer's game. Vary the wording of the hook and the ending:
  the build stops on a hook or a last line too close to another video's, and the sticker's words and promise change
  from one video to the next.
- **Lead with free.** "Free scan. No password needed." Pro and prices never appear in a video.

Build your own look from this. Copying someone's board, caption boxes or logo makes you the cheap version of them.

## Gags

The goofy channels punctuate a moment with a reaction slapped on, meme-style. Ours are the real emoji everyone knows
(Google's Noto Emoji, free to use under the SIL Open Font License: public/emoji, animated in src/Gag.tsx) and their
sounds are made on this computer (scripts/gags.mjs), so they cost nothing:

| Gag | For | What you see and hear |
|---|---|---|
| `stink` | a move that stinks | 🤢 rises off the piece, two 🪰 circling it; a blorp, then buzzing |
| `sizzle` | a piece getting fried (the Fried Liver's f7) | 🍳 shaking on the piece, 💨 steam and spitting fat; a hiss and crackle |
| `skull` | a move that dies, a king that's lost | 💀 rattling on each click; bony clicks |
| `fire` | a sacrifice, a move that's on fire | 🔥 flickering, sparks flying off; a whoosh and a roar |
| `eyes` | something suspicious | 👀 glance one way, then the other, then blink; two blips |
| `salt` | whoever is salty | 🧂 tipped over them, shaken three times, salt falling; three shakes |
| `sweat` | whoever is nervous | 😰 trembling, with a gulp; a plink |

- **Two to four a video**, on the real moments, each one a pun on what's said ("Now fry it.", "That move stinks.").
  Never two at once, and never on a piece wearing a badge at the time: they'd fight for the eye.
- **On a piece** (the coach: `on`; a battle: `square`) it stands on the piece's top; the 🤢 and the steam rise off
  it. **On a fighter** (battles: `who`) it sits beside the head, or on its edge in a close-up.
- **The build makes sure each one is seen**, and stops with the reason and what to change if it isn't. It pops in a
  shot of what it's about (in a battle: that fighter's own shot, or a shot of the board for a piece); it sits on it,
  not pushed off it by the captions, the bubble or the apps' buttons; it stays in view for at least 1.1 s before the
  camera moves on or cuts; it never shares the screen with a stamp, a counter, a banner, a technique card or the
  comment sticker; and it's over before the sticker pops. The usual fix is an earlier `at` word, or another line.
  `node scripts/gag-check.mjs <id>` shows where each gag stands.

## Hooks that fit the format

The hook decides most of the numbers: on the owner's 29-second reel a quarter of the viewers were gone 2 seconds in and
40% by second 5, while almost nobody left in the middle. 12 words at most, the stake in it (a number, mate, the queen,
a trap), no greeting, and the board already moving on it. The build holds every hook to this (script.md, "The hook").
Each kind below is a shape: write your own words, never another video's hook again.

| Kind | Hook |
|---|---|
| Queen sacrifice | This looks like a blunder, but watch what happens. |
| Opening trap | Never fall for this. |
| Puzzle | Can you find mate in three? |
| Mistake | This is why you're stuck. |
| Challenge | Your opponent just blundered. Can you see it? |
| Duel | Give him a free knight. Mate him on move eight. |

## Layout (1080×1920)

- Top 180 px and bottom 380 px belong to the apps' own buttons and text: nothing important there.
- The coach's bubble runs from y 186 to 450 (one or two lines); the board's far edge sits under it, near y 580.
- A duel's word tiles start at y 196 (one or two rows); the board's far edge sits under them, near y 425.
- The right edge between y 850 and 1500 sits under TikTok's icons; keep text left of x 960 there.
