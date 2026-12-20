"""토익스피킹 녹음 분석 (전사 + 유창성 + 발음).

사용:
  python3 -I analyze.py <audio> [--part N] [--limit SEC] [--ref "기대 문장"] [--json out.json]

  --part   1~5. Part 1이면 --ref에 읽기 지문을 넣으세요.
  --limit  답변 제한 시간(초). 시간 안에 끝냈는지 봅니다.
  --ref    발음 비교의 기준 문장. 없으면 whisper 전사를 기준으로 씁니다.
           (Part 2~5: 먼저 --ref 없이 돌려 전사를 보고, 인식기가 잘못 들은 단어를
            말하려던 단어로 고친 문장을 --ref로 다시 돌리면 더 정확합니다.)

필요 (처음 한 번): python3 -m pip install faster-whisper espeakng-loader phonemizer-fork
모델: tools/의 상위 폴더 models/ 에 캐시(TOEIC_MODELS 환경 변수로 바꿀 수 있음) (없으면 huggingface.co 에서 받음).
결과는 추정치이며 공식 채점이 아닙니다.
"""
import sys, os, json, re, subprocess, argparse

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pron  # noqa: E402

MODELS = os.environ.get('TOEIC_MODELS', os.path.join(os.path.dirname(HERE), 'models'))
FILLERS = {'um', 'uh', 'er', 'ah', 'hmm', 'mm', 'erm', 'uhm'}


def load_audio(path):
    import numpy as np
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-f', 's16le',
                          '-ac', '1', '-ar', '16000', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768


def transcribe(audio):
    from faster_whisper import WhisperModel
    m = WhisperModel('small.en', device='cpu', compute_type='int8',
                     download_root=os.path.join(MODELS, 'whisper'))
    segs, info = m.transcribe(audio, word_timestamps=True, vad_filter=True,
                              initial_prompt="Um, uh, so, like, I mean...")
    return [w for s in segs for w in s.words], info.duration


def fluency(words, dur, limit):
    norm = lambda w: re.sub(r'[^a-z]', '', w.word.lower())
    fill = [w for w in words if norm(w) in FILLERS]
    content = [w for w in words if norm(w) not in FILLERS]
    pauses = [(a.end, b.start - a.end) for a, b in zip(words, words[1:]) if b.start - a.end >= 1.0]
    speak_t = (words[-1].end - words[0].start) if words else 0
    out = {
        'duration_sec': round(dur, 1), 'limit_sec': limit,
        'transcript': ''.join(w.word for w in words).strip(),
        'words': len(content),
        'wpm': round(len(content) / speak_t * 60, 1) if speak_t else 0,
        'fillers': len(fill), 'filler_words': [w.word.strip() for w in fill],
        'long_pauses_1s+': [(round(t, 1), round(p, 1)) for t, p in pauses],
        'first_word_at': round(words[0].start, 1) if words else None,
        'last_word_end': round(words[-1].end, 1) if words else None,
        'unclear_words_low_confidence': [(w.word.strip(), round(w.probability, 2))
                                         for w in content if w.probability < 0.6],
    }
    if limit and words:
        out['finished_within_limit'] = words[-1].end <= limit + 0.5
        out['unused_sec'] = round(max(0.0, limit - words[-1].end), 1)
    return out, ' '.join(re.sub(r"[^A-Za-z0-9']", '', w.word) for w in content).strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('audio')
    ap.add_argument('--part', type=int)
    ap.add_argument('--limit', type=float)
    ap.add_argument('--ref')
    ap.add_argument('--json')
    a = ap.parse_args()
    audio = load_audio(a.audio)
    words, dur = transcribe(audio)
    flu, plain = fluency(words, dur, a.limit)
    ref = (a.ref or '').strip() or plain
    result = {'part': a.part, 'reference_source': 'given' if a.ref else 'whisper_transcript',
              'reference': ref, **flu}
    if ref:
        result['pronunciation'] = pron.assess(audio, ref, os.path.join(MODELS, 'w2v'))
    if a.part == 1 and a.ref:
        result['reading_coverage'] = pron.coverage(a.ref, plain)
    result['note'] = '추정치이며 공식 채점이 아닙니다.'
    s = json.dumps(result, ensure_ascii=False, indent=1,
                   default=lambda o: o.item() if hasattr(o, 'item') else str(o))
    if a.json:
        open(a.json, 'w').write(s)
    print(s)


if __name__ == '__main__':
    main()
