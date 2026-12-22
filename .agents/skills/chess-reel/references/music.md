# Music

- **Famous and safe = public domain, played by us.** A famous recording (even of old music) belongs to somebody; a famous
  pop song baked into the file gets muted or taken down. Trending songs can be added inside the app when posting.
- `scripts/music.mjs` writes "In the Hall of the Mountain King" as MIDI from the public-domain score and plays it with an
  open soundfont (fluidsynth). The tempo rises from about 130 to 200 bpm so the big chord lands on the word "checkmate",
  then the tune tiptoes back under the last lines, and its last chord rings under the comment sticker. Nothing is cut or faded to fit.
- `"music": "turca"` in a script plays Mozart's Rondo alla Turca instead (`scripts/music-turca.mjs`, solo piano, notes
  from Mutopia's public-domain edition no. 108), fitted the same way: it picks which strains to play so the tempo stays
  within 0.8 to 1.35 times the score's, and lands the march's closing chord on "checkmate".
- To add another piece: take the notes from a public-domain score (Mutopia, IMSLP), check them against its MIDI file note
  by note, and keep the phrase lengths exact (the script throws if a phrase isn't four bars).
- Your own track: put it at `public/music/<id>.wav` and render with `--keep-music`.
- Mix: music levelled to −18 LUFS, then ×0.25 between lines and ×0.135 under the voice (about 18 dB below it), with a
  held breath just before the mate. Change it in `Soundtrack` in `src/Reel.tsx`.
- The whole video is then set to −14 LUFS with one gain and a gentle limiter. Two-pass loudnorm pumps when peaks are high.
