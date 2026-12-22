# Voice (ElevenLabs)

- `with-timestamps` returns when every character is spoken. That alignment places each word, move, arrow and caption, so
  nothing is timed by hand.
- The example uses Jesse (`4N8zjn9tVNuDEBFWVHAq`) on `eleven_v4`, seed 7, sped up 1.15× without changing pitch. If the
  voice isn't in your account, add it from the Voice Library, or compare some:
  `node scripts/audition.mjs <id> name=voiceId other=voiceId`. Pick by listening, on your real script. Conversational
  voices sound real; "narrator" and "epic" ones sound like ads.
- Same text + same voice settings = the cached take, free. Changing one word regenerates the whole narration, so finish
  the words first.
- Generate the script as one take: line-by-line takes change mood between sentences. `solo` is for rescuing one name.
- Spell names properly ("Légal's", not "Lay-gal's"). Years as words ("nineteen-ten") with `show` for the digits. Never
  say the site or its address: the board's frame shows it and the comment DM sends the link (the build stops on it).
- The build finds the real silences in the audio; alignment ends include trailing air, and cutting on them clips words.
- Check by transcribing the finished video, not by trusting the text: `verify` compares what's heard with the captions
  and measures the offset. A repeated word in whisper's output is often whisper, so check the audio before blaming it.
- TikTok wants AI-generated content labelled. The voice is AI: label it.
