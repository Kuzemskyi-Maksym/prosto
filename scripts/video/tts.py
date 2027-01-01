"""Narrates narration.json with Kokoro-82M (Apache-2.0), a local open-source voice.

pip install kokoro-onnx soundfile
python scripts/video/tts.py <folder with kokoro-v1.0.onnx and voices-v1.0.bin> <output folder> [--live]
"""
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

models, out = Path(sys.argv[1]), Path(sys.argv[2])
live = "--live" in sys.argv
segments = json.loads((Path(__file__).parent / "narration.json").read_text(encoding="utf-8"))
kokoro = Kokoro(str(models / "kokoro-v1.0.onnx"), str(models / "voices-v1.0.bin"))
out.mkdir(parents=True, exist_ok=True)

SENTENCE_GAP, SEGMENT_GAP, RATE = 0.5, 1.2, 24000
timeline, audio, clock = [], [], 0.0


def silence(seconds: float) -> np.ndarray:
    return np.zeros(round(seconds * RATE), dtype=np.float32)


def say(text: str) -> np.ndarray:
    """Each sentence is kept on disk, so an edit re-narrates only what changed."""
    file = out / f"{hashlib.sha256(text.encode()).hexdigest()[:16]}.wav"
    if not file.exists():
        samples, rate = kokoro.create(text, voice="af_heart", speed=0.95, lang="en-us")
        assert rate == RATE
        sf.write(file, samples, RATE)
    return sf.read(file, dtype="float32")[0]


for seg in segments:
    start, cues = clock, []
    for text in seg["live"] if live and "live" in seg else seg["sentences"]:
        samples = say(text)
        length = len(samples) / RATE
        cues.append({"text": text, "start": clock, "end": clock + length})
        audio += [samples, silence(SENTENCE_GAP)]
        clock += length + SENTENCE_GAP
    audio.append(silence(SEGMENT_GAP))
    clock += SEGMENT_GAP
    timeline.append({"id": seg["id"], "part": seg["part"], "heading": seg["heading"], "start": start, "end": clock, "cues": cues})

sf.write(out / "voice.wav", np.concatenate(audio), RATE)
(out / "timeline.json").write_text(json.dumps({"live": live, "segments": timeline}, indent=1), encoding="utf-8")
print(f"{clock:.1f} s")
for seg in timeline:
    print(f"{seg['start']:6.1f}  {seg['end'] - seg['start']:5.1f} s  {seg['id']}")
