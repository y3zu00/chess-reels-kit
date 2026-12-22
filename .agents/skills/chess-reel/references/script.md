# The script file

```json
{
  "id": "queen-blunder", "number": 2, "title": "The Queen Blunder",
  "voice": { "id": "<ElevenLabs voice id>", "name": "Jesse", "model": "eleven_v4", "seed": 7 },
  "tempo": 1.15,
  "line": "e4 c6 d4 d5 …",
  "hookPly": 16,
  "comment": { "word": "QUEEN", "gift": "the whole game" },
  "beats": [ … ]
}
```

`number` is the episode's number, the next one after the last video posted: no two scripts share one. `comment` is the
ending: [The ending](#the-ending).

`line` is the whole game in exact SAN (checks and mates included). `hookPly` opens the video after that many half-moves:
either a `rewind` beat takes it back to the start (a hook), or the beats play on from there (a puzzle from a famous
game). Leave both out to start from move one. Other optional fields: `fen` starts from any position (then `line` is the
moves from there, and caption move numbers follow the FEN), `side: "b"` films from Black's side (the viewer's moves stay
green), `music` ("mountain-king", the default, or "turca"), `tail` (seconds after the last line, default 0.5, 1 at most), `format`
("coach", the default, or "duel": see [Two formats](#two-formats)), and for a duel `opponent` (a person across the desk:
"vince", "gloria", "theo", or one you make; see the README).
`openings/mate-in-two.json` is a puzzle and `openings/blackburne-trap.json` is played from Black's side.

Each beat is one spoken line:

| Field | What it does |
|---|---|
| `say` | the narration, and the captions unless `show` is given |
| `show` | captions when they should differ ("1910" for "nineteen-ten"); same number of words |
| `moves` | `[{ "san": "Qd8+", "at": "give", "badge": "!!" }]`: the move starts on the word `at`; badges "!!", "!", "?", "??". The camera gives a "!!" or "??" move a small punch as it lands; `"punch": true` gives one to another move, `false` takes it away |
| `gags` | `[{ "icon": "stink", "on": "g8", "at": "stinks" }]`: an emoji with its own sound (style.md, "Gags"). `on` is the square, the one the beat's last move lands on if it's left out; it pops as that move lands, or on its `at` word |
| `arrows` | `[{ "from": "d1", "to": "d8", "at": "rook", "tone": "white" }]`: white (you), black (them), danger |
| `marks` | `[{ "squares": ["b6","d6"], "at": "no" }]`: red squares; from the mating beat on, exactly the king's escape squares |
| `rewind` | the word on which the board rewinds |
| `mood` | the coach's face and tag: idle, good, great, blunder, thinking, inaccuracy (the keys of `moods` in brand.json); it carries on until a beat changes it |
| `hot` | `{ "mistake": "bad" }`: colours a word good, bad or gold |
| `stamp` | a phrase shown as a big tilted tile ("Checkmate!"); must match what's shown exactly; `stampTone: "bad"` makes it red |
| `countdown` | seconds of "YOUR TURN" timer after this beat, before the answer (puzzles: 3) |
| `grey`, `greyEnd` | colour drains from one word to another |
| `topple` | the king falls after this beat (give it `"pause": 1.25`) |
| `ask` | `true`: the comment sticker pops as this line starts, instead of on the last line; one beat at most. Usually leave it out ([The ending](#the-ending)) |
| `pause` | extra silence after, in seconds |
| `cam` | `focus` (square, "center", or "opponent": close on his face), `az`, `el`, `d`, `y`, `push`, `ease`, `wide` (the wide shot of the desk): overrides the camera; usually leave it out |
| `solo` | its own voice take, left out of the take of the rest: for a name that's mispronounced in the full one, or a new hook on a video that's already voiced (only the hook's characters cost credits) |

`at` words are matched in order, ignoring case and punctuation. The build fails loudly on a wrong word, an illegal move,
beats that don't follow the line, or a value it doesn't know (a mood, tone, badge or music name), before any voice is made.

`voice` is `{ id, name, model, seed }`, plus `settings` if you want ElevenLabs voice settings. Any change to it, even
the name, makes a new take of the whole narration, which costs its credits again.

## Two formats

**The coach** (the default) explains the game in his speech bubble; `mood` sets his face. Any hook works.

**A duel** (`"format": "duel"`) is you against him. Word tiles at the top instead of the bubble; with an opponent the
camera opens on his head and shoulders over the board, already pushing in, while the hook plays, swoops into the board
for the first move, and pulls back to a wide shot of the desk for the last line. `openings/fishing-pole-trap.json` is
one. Write it like this:

- **Hook: a strange instruction and a payoff with a move number.** "Give him a free knight. Mate him on move eight."
  No moves in the hook: it plays over his face and the start position. Without an opponent the hook needs an arrow or a
  mark on one of its first four words, like a coach's ([The hook](#the-hook)).
- **You against him,** one short sentence per move. Name the moment: "That is the mistake."
- **One comment line, early:** "Know the name of this trap? Drop it in the comments." Then keep the name out of the
  post's first line.
- **A twist line to end on, after the proof:** "He took the knight. You took the king." It plays over the pull-back,
  and the comment sticker pops on it.
- **Seat an opponent** (`"opponent": "vince"`): the opening and closing shots face him, he looks at you during the hook
  and puts his head in his hands for the last line. Match the words to him: "her" for Gloria. One face close-up can sell
  a moment (`"cam": { "focus": "opponent" }` on "He can't believe his luck"), but keep the moves on the board.
- `mood` does nothing in a duel. A caption line holds 24 characters (the coach's bubble: 28).

## Writing

- One sentence per move, 4 to 9 words, about 130 to 150 words in all for 55 seconds.
- Put the move's word early ("Knight c3.") when the viewer needs it, late when you want suspense ("Now, give up your
  queen!").
- Say the piece and square as spoken: "Bishop g5", "d4". Capture: "takes". Never read "Nxe4" aloud.
- Every claim must be true on the board: "attacked twice" means two attackers, "has to take" means one legal move.
- Two moves in one line is the limit. After a capture the next move waits half a second by itself.
- Give the key moment air: `pause` 0.3 before and after, 0.75 after the mate.
- Last line: the payoff, 12 words at most, and never the site. The video ends on it.

## The hook

The first line. On the owner's 29-second reel a quarter of the viewers were gone 2 seconds in and 40% by second 5, while
almost nobody left in the middle: the hook decides most of a video's numbers. Kinds of hooks that work: style.md,
"Hooks". The build (`scripts/hooks.mjs`) stops on a hook that:

- is over 12 words (about 3 seconds), or shows more than fits on screen at once: 52 characters in the coach's bubble, 48
  in a duel's tiles, 50 in a battle's captions. The whole hook is on screen from the first frame;
- opens with a greeting or throat-clearing ("Hey", "So", "Today", "In this video", "Did you know");
- says the site;
- is too close to another video's hook (the same first three words, or mostly the same words);
- in the coach format, or a duel without an opponent, has no arrow, move or mark on one of its first four words. The
  board moves in the first second.

It notes a hook with no stake in it (a number, mate, a trap, the queen…). The story gets going straight after: the
rewind by 5 seconds and the story's first move by 8 (a puzzle has no first-move limit). Before the voice is made these
stop the build; after, they only warn.

To change the hook of a video that's already voiced, give the hook beat `"solo": true`: the rest reuses the old take, and
only the new hook's characters cost credits.

## The ending

No end card and no sales line: the owner's numbers showed half of the viewers still watching when the card came up and
three in four of them gone by its end. A video ends on its payoff, and a sticker asks for a comment:

```json
"comment": { "word": "LIVER", "gift": "the whole trap" }
```

| Field | What it does |
|---|---|
| `word` | the keyword people comment, in capitals: 3 to 12 letters or digits, starting with a letter. Every video has its own, so the auto-DMs never cross |
| `gift` | what the DM sends, as it reads in "I'll send you …": 5 to 24 characters, lower case (a name's "Morphy's" is fine), no full stop, always free. The videos within two episode numbers of each other promise different things ("the whole trap", "the trap, move by move", "every move of it", "Morphy's whole game", "a free blunder scan") |
| `send` | "line" (the default: the game's moves, then the free scan's link) or "scan" (only the link) |
| `style` | the sticker's wording: "a" ("Comment LIVER / I'll send you the whole trap 👇"), "b" ("Want the whole trap? / 💬 Comment LIVER 👇") or "c" ("Type LIVER below / and get the whole trap 👇"). Leave it out: it turns with `number`, so neighbouring videos never end in the same words |
| `place` | "low" (under the board) or "high". Leave it out: the build picks the first that covers nothing |

The sticker pops as the last line starts (or on the beat with `"ask": true`) and stays to the end, 2.2 seconds at least:
the end holds up to 1 second after the last word for it, and only if that's still short does it pop a line earlier. The
last line can't be another video's last line, and every gag is over before the sticker pops.

The build writes a "COMMENT TO DM" section into the captions file (the keyword, the promise and the message, with the
moves and the tagged links), and stops until the TikTok and Instagram captions both ask for the keyword with the same
promise: "Comment LIVER and I'll send you the whole trap 👇". The owner sets up the auto-DM for the keyword before posting
(posting.md).
