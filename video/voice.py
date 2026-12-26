"""Speaks script.md and times every word: out/voice/<chapter>.wav and .json. See README.md."""
import hashlib, json, re, sys, difflib
from pathlib import Path
import numpy as np, soundfile as sf

HERE = Path(__file__).parent
OUT = HERE / 'out' / 'voice'
MODELS = Path(sys.argv[1])
ONLY = sys.argv[2:]
VOICE, SPEED, SR = 'af_heart', 0.93, 24000
LEAD, SENTENCE, BEAT, TAIL = 1.4, 0.24, 0.6, 1.0  # seconds of silence
SAY = {'Hanga': 'Hahnga', 'Erg': 'Urg'}  # spelt for the voice


def chapters():
    out, beat = {}, None
    for line in (HERE / 'script.md').read_text().splitlines():
        if line.startswith('# '): cur = out[line[2:].strip()] = {}
        elif line.startswith('## '): beat = cur[line[3:].strip()] = []
        elif line.startswith('...'): beat.append(float(line[3:]))  # a pause, in seconds
        elif line.strip(): beat += re.split(r'(?<=[.!?])\s+', line.strip())
    return out


plain = lambda w: re.sub(r'[^a-z0-9]', '', w.lower())
kokoro = whisper = None


def speak(text):
    """Sound of one sentence and [start, end] of each word, cached by its text."""
    global kokoro, whisper
    key = OUT / 'cache' / hashlib.sha1(f'{VOICE}{SPEED}{SAY}{text}'.encode()).hexdigest()[:16]
    if not key.with_suffix('.json').exists():
        if not kokoro:
            from kokoro_onnx import Kokoro
            from faster_whisper import WhisperModel
            kokoro = Kokoro(str(MODELS / 'kokoro-v1.0.onnx'), str(MODELS / 'voices-v1.0.bin'))
            whisper = WhisperModel('base.en', device='cpu', compute_type='int8')
        said = ' '.join(re.sub(r'^\w+', lambda m: SAY.get(m[0], m[0]), w) for w in text.split())
        a, _ = kokoro.create(said, voice=VOICE, speed=SPEED, lang='en-us')
        low = np.interp(np.arange(0, len(a), SR / 16000), np.arange(len(a)), a).astype('float32')
        heard = [w for s in whisper.transcribe(low, word_timestamps=True)[0] for w in s.words]
        words, times = text.split(), {}
        match = difflib.SequenceMatcher(None, [plain(w) for w in words], [plain(w.word) for w in heard], False)
        for i, j, n in match.get_matching_blocks():
            for k in range(n): times[i + k] = [heard[j + k].start, heard[j + k].end]
        known = sorted(times)
        for i in range(len(words)):  # words it misheard sit between their neighbours
            if i in times: continue
            a0 = max((times[k][1] for k in known if k < i), default=0)
            b0 = min((times[k][0] for k in known if k > i), default=len(a) / SR)
            times[i] = [a0, max(a0, b0)]
        key.parent.mkdir(parents=True, exist_ok=True)
        sf.write(key.with_suffix('.wav'), a, SR)
        key.with_suffix('.json').write_text(json.dumps({'heard': ''.join(w.word for w in heard).strip(), 'times': [[round(float(x), 3) for x in times[i]] for i in range(len(words))]}))
    return sf.read(key.with_suffix('.wav'), dtype='float32')[0], json.loads(key.with_suffix('.json').read_text())


for name, beats in chapters().items():
    if ONLY and name not in ONLY: continue
    sound, t = [np.zeros(int(LEAD * SR), 'float32')], LEAD
    info = {'beats': {}, 'sentences': [], 'words': []}
    for b, (beat, sentences) in enumerate(beats.items()):
        if b: sound.append(np.zeros(int(BEAT * SR), 'float32')); t += BEAT
        info['beats'][beat] = round(t, 3)
        for s in sentences:
            if isinstance(s, float): sound.append(np.zeros(int(s * SR), 'float32')); t += s; continue
            a, timing = speak(s)
            info['sentences'].append({'text': s, 'start': round(t, 3), 'end': round(t + len(a) / SR, 3)})
            info['words'] += [{'w': w, 'start': round(t + x, 3), 'end': round(t + y, 3)} for w, (x, y) in zip(s.split(), timing['times'])]
            if [plain(w) for w in timing['heard'].split()] != [plain(w) for w in s.split()]: print(f'  {name}: "{s}"\n    heard "{timing["heard"]}"')
            sound += [a, np.zeros(int(SENTENCE * SR), 'float32')]
            t += len(a) / SR + SENTENCE
    info['duration'] = round(t + TAIL, 3)
    sound.append(np.zeros(int(TAIL * SR), 'float32'))
    sf.write(OUT / f'{name}.wav', np.concatenate(sound), SR)
    (OUT / f'{name}.json').write_text(json.dumps(info))
    print(f'{name:9} {info["duration"]:5.1f}s  {len(info["words"])} words')
