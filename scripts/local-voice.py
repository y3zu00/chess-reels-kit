# The free, offline voice for battle reels when there's no ElevenLabs key: Kokoro (Apache-2.0) speaks each line, then
# faster-whisper (MIT) finds when every word is said, so the captions and moves can be placed on the words.
#   python scripts/local-voice.py <jobs.json> <kokoro dir>
# jobs.json: [{ "text": "...", "words": ["...", ...], "voice": "am_michael", "speed": 1.1, "out": "voice-cache/x/abc" }]
# writes <out>.wav (24 kHz) and <out>.json: { "duration": s, "words": [[t0, t1], ...] } with one pair per script word.
import json, os, re, sys
import numpy as np
import soundfile as sf

jobs = json.load(open(sys.argv[1], encoding="utf8"))
todo = [j for j in jobs if not os.path.exists(j["out"] + ".json")]
if not todo:
    sys.exit(0)

from kokoro_onnx import Kokoro
from faster_whisper import WhisperModel

kdir = sys.argv[2]
tts = Kokoro(os.path.join(kdir, "kokoro-v1.0.onnx"), os.path.join(kdir, "voices-v1.0.bin"))
asr = WhisperModel("small.en", device="cpu", compute_type="int8")

NUM = {"0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten", "64": "sixtyfour"}
def norm(w):
    w = w.lower().replace("-", "")
    w = re.sub(r"[^a-z0-9]", "", w)
    return NUM.get(w, w)

def align(script, heard):
    """script: words of the line; heard: [(word, t0, t1)] from whisper. Edit-distance alignment on the normalised words;
    script words that weren't matched get times shared out between their matched neighbours by length."""
    a = [norm(w) for w in script]; b = [norm(h[0]) for h in heard]
    n, m = len(a), len(b)
    cost = [[0.0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1): cost[i][0] = i
    for j in range(1, m + 1): cost[0][j] = j
    def sub(x, y):
        if x == y: return 0
        if x and y and (x.startswith(y) or y.startswith(x)): return 0.4
        return 1.2
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            cost[i][j] = min(cost[i - 1][j] + 1, cost[i][j - 1] + 1, cost[i - 1][j - 1] + sub(a[i - 1], b[j - 1]))
    i, j, pairs = n, m, {}
    while i > 0 and j > 0:
        if cost[i][j] == cost[i - 1][j - 1] + sub(a[i - 1], b[j - 1]):
            if sub(a[i - 1], b[j - 1]) < 1: pairs[i - 1] = j - 1
            i, j = i - 1, j - 1
        elif cost[i][j] == cost[i - 1][j] + 1: i -= 1
        else: j -= 1
    times = [None] * n
    for k, h in pairs.items(): times[k] = [heard[h][1], heard[h][2]]
    # fill gaps by length
    k = 0
    while k < n:
        if times[k] is not None: k += 1; continue
        e = k
        while e < n and times[e] is None: e += 1
        start = times[k - 1][1] if k > 0 else (heard[0][1] if heard else 0.0)
        end = times[e][0] if e < n else (heard[-1][2] if heard else start + 0.3 * (e - k))
        if end <= start: end = start + 0.12 * (e - k)
        lens = [max(1, len(script[q])) for q in range(k, e)]
        tot, run = sum(lens), start
        for q, L in zip(range(k, e), lens):
            d = (end - start) * L / tot
            times[q] = [run, run + d]; run += d
        k = e
    return times

for j in todo:
    samples, sr = tts.create(j["text"], voice=j["voice"], speed=float(j.get("speed", 1.0)), lang="en-us")
    samples = np.asarray(samples, dtype=np.float32)
    # trim the silence around the line, keeping a few milliseconds of air
    loud = np.where(np.abs(samples) > 0.01)[0]
    if len(loud):
        a, b = max(0, loud[0] - int(0.02 * sr)), min(len(samples), loud[-1] + int(0.06 * sr))
        samples = samples[a:b]
    os.makedirs(os.path.dirname(j["out"]), exist_ok=True)
    sf.write(j["out"] + ".wav", samples, sr)
    segs, _ = asr.transcribe(j["out"] + ".wav", word_timestamps=True, initial_prompt=j["text"])
    heard = [(w.word.strip(), w.start, w.end) for s in segs for w in s.words]
    times = align(j["words"], heard)
    dur = len(samples) / sr
    times = [[round(max(0.0, min(t0, dur)), 3), round(max(0.0, min(t1, dur)), 3)] for t0, t1 in times]
    json.dump({"duration": round(dur, 3), "words": times, "heard": " ".join(h[0] for h in heard)}, open(j["out"] + ".json", "w", encoding="utf8"))
    print(f"voice {j['voice']:>11}  {dur:5.2f}s  {j['text']}")
