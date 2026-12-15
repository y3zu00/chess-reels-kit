# Hear a finished battle mix and compare it with the script, word by word (can every line be heard over the music?):
#   python -I scripts/battle-hear.py public/<id>/mix.wav src/data/battles/<id>.json
# Spelling differences show up as "missed" ("caro can" for Caro-Kann, "10" for "ten"): read the list, don't just count.
import json, re, sys
from faster_whisper import WhisperModel
audio, timeline = sys.argv[1], sys.argv[2]
tl = json.load(open(timeline, encoding="utf8"))
norm = lambda s: re.sub(r"[^a-z0-9 ]", " ", s.lower().replace("-", " ")).split()
want = [w for b in tl["beats"] for w in norm(b["say"] if "say" in b else " ".join(x["text"] for x in b["words"]))]
m = WhisperModel("small.en", device="cpu", compute_type="int8")
segs, _ = m.transcribe(audio, language="en", beam_size=5, vad_filter=False)
heard_text = " ".join(s.text.strip() for s in segs)
heard = norm(heard_text)
# longest common subsequence: how much of the script came through, in order
n, k = len(want), len(heard)
L = [[0] * (k + 1) for _ in range(n + 1)]
for i in range(n - 1, -1, -1):
    for j in range(k - 1, -1, -1):
        L[i][j] = L[i + 1][j + 1] + 1 if want[i] == heard[j] else max(L[i + 1][j], L[i][j + 1])
print("heard:", heard_text)
print(f"script words heard in order: {L[0][0]}/{n} ({100 * L[0][0] / n:.0f}%)")
i = j = 0; missed = []
while i < n and j < k:
    if want[i] == heard[j]: i += 1; j += 1
    elif L[i + 1][j] >= L[i][j + 1]: missed.append(want[i]); i += 1
    else: j += 1
missed += want[i:]
print("missed:", missed)
