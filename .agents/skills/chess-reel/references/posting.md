# Post captions

`openings/<id>.captions.txt` has these headings, in this order (`verify` reads them): `TIKTOK`,
`INSTAGRAM / FACEBOOK REELS`, `YOUTUBE SHORTS TITLE` (100 characters at most), `YOUTUBE SHORTS DESCRIPTION`,
`PINNED COMMENT (ANY APP)`, `COMMENT TO DM (SET UP THE AUTO-DM BEFORE POSTING)` (the build writes this one), then the
reminder to label AI content and the `LINKS`.

- First line = the hook, again. It's what shows before "more". If the video asks for the trap's name, keep the name out
  of the first line (`openings/fishing-pole-trap.captions.txt`).
- Instagram/Facebook: the full game, one move pair per line, so people save it. Say what happens on the other defence.
- One question that's easy to answer ("Who played this in 1910?"). Know the answer.
- One link line, 4 or 5 hashtags, no more. TikTok and Instagram captions can't hold a working link: say "link in bio".
- Every link is tagged with where it was posted and which video it is, so the site can count what each video brought in:
  `https://blunderrep.com/start?src=reel&utm_source=<tiktok|instagram|youtube>&utm_medium=<social|shorts>&utm_campaign=reels&utm_content=<id>`.
  `/start` is the free scan. The `LINKS` block at the end of each captions file holds the three versions: put the one for
  the app in that app's bio while the video is the newest, and the YouTube one in the description and pinned comment.
- Lead with free ("Free scan. No password needed."). Never mention Pro or a price in a video or its caption.
- Mark errors and brilliancies in notation (`8.O-O-O Nxe4??`, `9.Qd8+!!`).
- The owner posts, or says yes to that exact post. Never promise anything on their behalf (prizes, replies, pins),
  except the comment DM below, which the owner's auto-DM keeps.

## The comment DM

Every video ends on a sticker asking for a keyword ("Comment EIGHT and I'll send you the trap, move by move 👇": the
script's `comment`, script.md "The ending"). The build writes the `COMMENT TO DM` section from the script: the keyword,
the promise, and the message itself (the game's moves with the badges, then the free scan's link, tagged
`utm_medium=dm`; the TikTok link; the YouTube one). It rewrites the section whenever the script changes, so never edit
it by hand.

- The TikTok and Instagram captions both ask for the same keyword with the same promise, in the same words as the
  sticker: "Comment EIGHT and I'll send you the trap, move by move 👇". The build stops until they do.
- Before posting, the owner sets up the auto-DM for that keyword on Instagram and TikTok (one keyword per video: the
  build makes sure no two videos share one). Without it the video promises something nobody sends.
- YouTube has no DMs: there the pinned comment is the DM message, with the YouTube link (YouTube pins one comment, so
  it replaces the `PINNED COMMENT` question there).
- The promise is always free: the moves, or the free scan. Never Pro, a trial or a price.
