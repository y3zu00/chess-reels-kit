# The script file

```json
{
  "id": "queen-blunder", "number": 2, "title": "The Queen Blunder",
  "voice": { "id": "<ElevenLabs voice id>", "name": "Jesse", "model": "eleven_v4", "seed": 7 },
  "tempo": 1.15,
  "line": "e4 c6 d4 d5 …",
  "hookPly": 16,
  "beats": [ … ]
}
```

`line` is the whole game in exact SAN (checks and mates included). `hookPly` opens the video after that many half-moves:
either a `rewind` beat takes it back to the start (a hook), or the beats play on from there (a puzzle from a famous
game). Leave both out to start from move one. Other optional fields: `fen` starts from any position (then `line` is the
moves from there, and caption move numbers follow the FEN), `side: "b"` films from Black's side (the viewer's moves stay
green), `music` ("mountain-king", the default, or "turca"), `tail` (seconds after the last line, default 0.7), `format`
("coach", the default, or "duel": see [Two formats](#two-formats)), and for a duel `opponent` (a person across the desk:
"vince", "gloria", "theo", or one you make; see the README).
`openings/mate-in-two.json` is a puzzle and `openings/blackburne-trap.json` is played from Black's side.

Each beat is one spoken line:

| Field | What it does |
|---|---|
| `say` | the narration, and the captions unless `show` is given |
| `show` | captions when they should differ ("1910" for "nineteen-ten"); same number of words |
| `moves` | `[{ "san": "Qd8+", "at": "give", "badge": "!!" }]`: the move starts on the word `at`; badges "!!", "!", "?", "??". The camera gives a "!!" or "??" move a small punch as it lands; `"punch": true` gives one to another move, `false` takes it away |
| `gags` | `[{ "icon": "stink", "on": "g8", "at": "stinks" }]`: a cartoon sticker with its own sound (style.md, "Gags"). `on` is the square, the one the beat's last move lands on if it's left out; it pops as that move lands, or on its `at` word |
| `arrows` | `[{ "from": "d1", "to": "d8", "at": "rook", "tone": "white" }]`: white (you), black (them), danger |
| `marks` | `[{ "squares": ["b6","d6"], "at": "no" }]`: red squares; from the mating beat on, exactly the king's escape squares |
| `rewind` | the word on which the board rewinds |
| `mood` | the coach's face and tag: idle, good, great, blunder, thinking, inaccuracy (the keys of `moods` in brand.json); it carries on until a beat changes it |
| `hot` | `{ "mistake": "bad" }`: colours a word good, bad or gold |
| `stamp` | a phrase shown as a big tilted tile ("Checkmate!"); must match what's shown exactly; `stampTone: "bad"` makes it red |
| `countdown` | seconds of "YOUR TURN" timer after this beat, before the answer (puzzles: 3) |
| `grey`, `greyEnd` | colour drains from one word to another |
| `topple` | the king falls after this beat (give it `"pause": 1.25`) |
| `card` | the end card shows during this beat (last one) |
| `pause` | extra silence after, in seconds |
| `cam` | `focus` (square, "center", or "opponent": close on his face), `az`, `el`, `d`, `push`, `ease`, `wide` (the wide shot of the desk): overrides the camera; usually leave it out |
| `solo` | its own voice take, for a name that's mispronounced in the full one |

`at` words are matched in order, ignoring case and punctuation. The build fails loudly on a wrong word, an illegal move,
beats that don't follow the line, or a value it doesn't know (a mood, tone, badge or music name), before any voice is made.

`voice` is `{ id, name, model, seed }`, plus `settings` if you want ElevenLabs voice settings. Any change to it, even
the name, makes a new take of the whole narration, which costs its credits again.

## Two formats

**The coach** (the default) explains the game in his speech bubble; `mood` sets his face. Any hook works.

**A duel** (`"format": "duel"`) is you against him. Word tiles at the top instead of the bubble; the camera opens on a
wide shot of the desk while the hook plays, swoops into the board for the first move, and pulls back to the wide shot
for the last line before the card. `openings/fishing-pole-trap.json` is one. Write it like this:

- **Hook: a strange instruction and a payoff with a move number.** "Give him a free knight on move four, and you can
  mate him on move eight." No moves in the hook: it plays over the wide shot, so the start position is on screen.
- **You against him,** one short sentence per move. Name the moment: "That is the mistake."
- **One comment line, early:** "Know the name of this trap? Drop it in the comments." Then keep the name out of the
  post's first line.
- **A twist line after the proof, just before the card:** "He took the knight. You took the king." It plays over the
  pull-back.
- **Seat an opponent** (`"opponent": "vince"`): the wide shots face him, he looks at you during the hook and puts his head
  in his hands for the last line. Match the words to him: "her" for Gloria. One face close-up can sell a moment
  (`"cam": { "focus": "opponent" }` on "He can't believe his luck"), but keep the moves on the board.
- `mood` does nothing in a duel. A caption line holds 24 characters (the coach's bubble: 28).

## Writing

- One sentence per move, 4 to 9 words, about 130 to 150 words in all for 55 seconds.
- Put the move's word early ("Knight c3.") when the viewer needs it, late when you want suspense ("Now, give up your
  queen!").
- Say the piece and square as spoken: "Bishop g5", "d4". Capture: "takes". Never read "Nxe4" aloud.
- Every claim must be true on the board: "attacked twice" means two attackers, "has to take" means one legal move.
- Two moves in one line is the limit. After a capture the next move waits half a second by itself.
- Give the key moment air: `pause` 0.3 before and after, 0.75 after the mate.
- Last line: what to do next, with the address as it's spoken (`spoken` in brand.json).
