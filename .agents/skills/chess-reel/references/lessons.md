# Mistakes already made, so you don't

| What went wrong | Fix |
|---|---|
| White specks all over | the dome light had highlights: diffuse only (look.md) |
| Dark, moody, hard to see | measure contrast; a bright board under the light, a calm desk (props only in the corners), outlined pieces |
| White pieces vanished on cream | outline, plus slightly darker cream |
| The fallen king landed inside another piece | it picks the side with the most room, and verify measures it |
| The move played before the camera got there | the camera leads by 0.5 s |
| A captured piece was still flying when the next move began | 0.5 s gap after a capture |
| Pieces too small on a phone with the whole board always in view | frame each beat's squares; whole board only for overviews |
| The name on the board's edge looked pasted on | print it on the frame's top with the coordinates, lit like the frame |
| The coach's bubble covered the board | the board's far edge sits under the bubble (`FAR_Y` in anim.ts) |
| Pieces on the far rank hidden under the bubble | the far edge drops lower when the action is on the far two ranks |
| The mated king fell straight away from the camera and looked like it was standing | prefer falling on the board or diagonally |
| "??" sat between two pieces | pin it above the head of its own piece |
| The thumbnail showed the first line faded | the hook's line is lit from the first frame |
| The last line flashed back for a moment after the "your turn" timer | a line ends where a timer starts |
| A rook's arrow down the whole file went under the word tiles | a duel steps back until the whole file fits |
| The wide shot showed the desk's edge and a black void | the desk fades into a dark room far out |
| A typo in a mood or a tone passed the check and crashed the render | the build checks every field before the voice is made |
| A stamp passed the check but never showed | verify cuts the captions with the video's own code and looks for it |
| The opponent's hair and eyes stayed put while his head moved (bald top, empty eyes) | add the rig before the clothes, hair and eyes |
| His hand showed at the top of a close-up | his forearms rest wide, near him, not by the board |
| Confetti shadows looked like dirt on the board | confetti casts no shadow |
| Outlines exploded across the screen | child mesh, no copied transform |
| An emoji looked wrong | skip emoji; draw badges |
| Name mispronounced | real spelling, then a `solo` take |
| A square behind the king counted as uncovered | remove the king before asking what attacks it |
| Loudness pumping around the big hit | one gain and a limiter, not two-pass loudnorm |
| Owner asked "can you…?" and the agent started building | a question gets an answer first |
| Project folder too messy to find the video | `videos/` holds finished videos and captions only |
| A gag floated up and to the side of its piece, and looked like it was about the piece behind | on a tipped board "above" on screen is the square behind: a sticker stands on its piece |
| A gag was left behind when the camera moved on, and slid off its piece | it's pinned to its piece and goes with it; the build wants 1.1 s in view first |
| Gags on a fighter in a board shot: far away, hidden behind the giant pieces | a gag on a fighter goes in that fighter's own shot (the build checks) |
| Gags drawn in our own style looked like clip art; the owner wanted the emoji people know | real emoji, as images from `public/emoji` (Noto, OFL), never typed characters: the render machine's emoji font may differ or be missing |
