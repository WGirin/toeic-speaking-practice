"""무료 오픈소스 발음 평가 (GOP 방식).

- 음소 인식: onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX (int8, CTC, espeak IPA 음소)
- 기대 음소: espeak-ng (espeakng-loader + phonemizer-fork), 미국 영어
- 기대 음소열을 CTC 강제 정렬한 뒤, 각 음소 구간에서
  score = exp(평균(log P(기대 음소) - log P(가장 그럴듯한 기호)))  (0~1, 높을수록 좋음)
  점수가 낮으면 그 구간에서 실제로 가장 많이 들린 음소를 함께 보고합니다.
참고용 추정치입니다. 원어민 녹음에서도 몇몇 음소가 낮게 나올 수 있습니다.
"""
import os, json, re, difflib
import numpy as np

REPO = 'onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX'
FILES = {'vocab.json': 'vocab.json', 'model_quantized.onnx': 'onnx/model_quantized.onnx'}
FRAME_SEC = 0.02
FLAG = 0.30      # 음소 점수가 이보다 낮으면 문제로 표시
WORD_FLAG = 0.55  # 단어 평균이 이보다 낮으면 문제로 표시

# 같은 소리로 봐 줄 변이 (미국식 약모음/탄설음 등). 학습자 대비(ɪ/iː, l/ɹ, f/p 등)는 묶지 않음.
ALT = {
    'ɾ': {'ɾ', 't', 'd'}, 'ə': {'ə', 'ʌ', 'ɐ', 'ɪ', 'ᵻ'}, 'ᵻ': {'ᵻ', 'ɪ', 'ə'}, 'ɐ': {'ɐ', 'ə', 'ʌ'},
    'ɚ': {'ɚ', 'ɜ'}, 'iː': {'iː', 'i'}, 'i': {'i', 'iː', 'ɪ'}, 'ɑː': {'ɑː', 'ɑ', 'ɔ'},
    'ɑ': {'ɑ', 'ɑː', 'ɔ'}, 'ɔ': {'ɔ', 'ɑ', 'ɑː', 'ɔː'}, 'ʌ': {'ʌ', 'ə', 'ɐ'}, 'oʊ': {'oʊ', 'o', 'oː'},
    'eɪ': {'eɪ', 'e', 'eː'}, 'ɹ': {'ɹ', 'r', 'ɻ'}, 'ʔ': {'ʔ', 't'}, 'ɡ': {'ɡ', 'g'},
    't': {'t', 'ɾ', 'ʔ'}, 'd': {'d', 'ɾ'}, 'n̩': {'n̩', 'n', 'ə'}, 'əl': {'əl', 'l', 'ə'},
    'ʊ': {'ʊ', 'ə', 'u'}, 'uː': {'uː', 'u', 'ə'},
    'ɪɹ': {'ɪɹ', 'iː', 'ɪ'}, 'ʊɹ': {'ʊɹ', 'uː', 'ʊ', 'oː'}, 'ɛɹ': {'ɛɹ', 'ɛ', 'e'},
}

# (기대, 들린 소리) → 한국어 팁
TIPS = {
    ('θ', 's'): 'th(θ)를 s처럼 냈어요. 혀끝을 윗니 사이에 살짝 물고 바람을 내보내세요.',
    ('θ', 't'): 'th(θ)를 t처럼 냈어요. 혀끝을 이 사이에 두고 바람을 길게 내보내세요.',
    ('ð', 'd'): 'th(ð)를 d처럼 냈어요. 혀끝을 이 사이에 두고 목을 울리며 내세요.',
    ('ð', 'z'): 'th(ð)를 z처럼 냈어요. 혀끝을 이 사이로 조금 내미세요.',
    ('f', 'p'): 'f를 p(ㅍ)처럼 냈어요. 윗니를 아랫입술에 대고 바람을 내세요.',
    ('f', 'h'): 'f를 h처럼 냈어요. 윗니를 아랫입술에 대세요.',
    ('v', 'b'): 'v를 b(ㅂ)처럼 냈어요. 윗니를 아랫입술에 대고 목을 울리세요.',
    ('ɹ', 'l'): 'r을 l처럼 냈어요. 혀끝이 입천장에 닿지 않게 뒤로 말아 주세요.',
    ('l', 'ɹ'): 'l을 r처럼 냈어요. 혀끝을 윗잇몸에 확실히 붙이세요.',
    ('z', 'dʒ'): 'z를 j(ㅈ)처럼 냈어요. 혀를 떼고 벌이 붕 하듯 이어서 내세요.',
    ('z', 's'): 'z를 s처럼 냈어요. 목을 울려 주세요.',
    ('ʒ', 'dʒ'): 'ʒ(vision의 s)를 j처럼 냈어요. 막지 말고 이어서 내세요.',
    ('iː', 'ɪ'): '긴 이(iː)를 짧게 냈어요. 입꼬리를 옆으로 당기고 길게 내세요.',
    ('ɪ', 'iː'): '짧은 이(ɪ)를 길게 냈어요. 힘을 빼고 짧게, 에에 가깝게 내세요.',
    ('æ', 'ɛ'): 'æ(cat의 a)를 에처럼 냈어요. 입을 더 크게 벌리고 애로 내세요.',
    ('æ', 'e'): 'æ(cat의 a)를 에처럼 냈어요. 입을 더 크게 벌리세요.',
    ('ʊ', 'uː'): '짧은 우(ʊ)를 길게 냈어요. 힘을 빼고 짧게 내세요.',
    ('oʊ', 'ɔ'): 'oʊ(go의 o)를 오로만 냈어요. 오우로 끝을 올려 주세요.',
    ('ɔ', 'oʊ'): 'ɔ를 오우처럼 냈어요. 입을 둥글게 벌린 짧은 아/오로 내세요.',
    ('ʃ', 's'): 'sh(ʃ)를 s처럼 냈어요. 입술을 내밀고 혀를 조금 뒤로 빼세요.',
    ('s', 'ʃ'): 's를 sh처럼 냈어요. si를 시가 아니라 씨에 가깝게 내세요.',
    ('w', 'ʊ'): 'w가 약해요. 입술을 더 동그랗게 모았다가 펴세요.',
    ('dʒ', 'z'): 'j(dʒ)를 z처럼 냈어요. 혀를 입천장에 붙였다 떼세요.',
}


def _ensure(model_dir):
    os.makedirs(model_dir, exist_ok=True)
    for local, remote in FILES.items():
        p = os.path.join(model_dir, local)
        if not os.path.exists(p):
            from huggingface_hub import hf_hub_download
            src = hf_hub_download(REPO, remote)
            import shutil
            shutil.copyfile(src, p)
    return os.path.join(model_dir, 'model_quantized.onnx'), os.path.join(model_dir, 'vocab.json')


_SESS = {}


def _model(model_dir):
    if model_dir not in _SESS:
        import onnxruntime as ort
        mp, vp = _ensure(model_dir)
        so = ort.SessionOptions()
        so.intra_op_num_threads = os.cpu_count() or 2
        sess = ort.InferenceSession(mp, so, providers=['CPUExecutionProvider'])
        vocab = json.load(open(vp, encoding='utf-8'))
        _SESS[model_dir] = (sess, vocab)
    return _SESS[model_dir]


def _logprobs(audio, model_dir):
    sess, vocab = _model(model_dir)
    x = (audio - audio.mean()) / (audio.std() + 1e-7)
    name = sess.get_inputs()[0].name
    logits = sess.run(None, {name: x[None, :].astype(np.float32)})[0][0]
    m = logits.max(-1, keepdims=True)
    lp = logits - m - np.log(np.exp(logits - m).sum(-1, keepdims=True))
    return lp, vocab


_BACKEND = None


def _g2p_backend():
    global _BACKEND
    if _BACKEND is None:
        import espeakng_loader
        from phonemizer.backend.espeak.wrapper import EspeakWrapper
        EspeakWrapper.set_library(espeakng_loader.get_library_path())
        EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
        from phonemizer.backend import EspeakBackend
        _BACKEND = EspeakBackend('en-us', with_stress=False, preserve_punctuation=False)
    return _BACKEND


def _split(tok, vocab):
    """espeak 음소 하나를 모델 어휘 토큰으로 (가장 긴 일치 우선)."""
    out, i = [], 0
    while i < len(tok):
        for j in range(len(tok), i, -1):
            if tok[i:j] in vocab:
                out.append(tok[i:j]); i = j; break
        else:
            i += 1  # 어휘에 없는 기호(강세 등)는 버림
    return out


def word_phones(text, vocab):
    from phonemizer.separator import Separator
    words = re.findall(r"[A-Za-z0-9']+", text)
    if not words:
        return []
    b = _g2p_backend()
    sep = Separator(phone=' ', word=' | ')
    joined = b.phonemize([' '.join(words)], separator=sep)[0]
    groups = [g.split() for g in joined.split('|') if g.strip()]
    if len(groups) != len(words):  # 숫자 등으로 단어 수가 어긋나면 단어별로
        groups = [b.phonemize([w], separator=sep)[0].replace('|', ' ').split() for w in words]
    res = []
    for w, g in zip(words, groups):
        toks = [t for p in g for t in _split(p, vocab)]
        if toks:
            res.append((w, toks))
    return res


def _align(em, same=None):
    """em: [T, N] 각 기대 토큰의 로그확률, blank는 별도. CTC 비터비 → 토큰별 프레임 목록."""
    T, N = em.shape[0], em.shape[1] - 1  # 마지막 열 = blank
    S = 2 * N + 1
    NEG = -1e9
    def emit(t):
        e = np.full(S, em[t, N])
        e[1::2] = em[t, :N]
        return e
    dp = np.full(S, NEG); bp = np.zeros((T, S), np.int8)
    e0 = emit(0); dp[0] = e0[0]
    if S > 1: dp[1] = e0[1]
    # 같은 토큰이 연달아 나오면 blank를 건너뛸 수 없음 (여기선 토큰 id가 아닌 위치 기준이라 집합 비교)
    can_skip = np.zeros(S, bool)
    for s in range(3, S, 2):
        can_skip[s] = not (same is not None and same[s // 2])
    for t in range(1, T):
        stay = dp
        prev1 = np.concatenate([[NEG], dp[:-1]])
        prev2 = np.concatenate([[NEG, NEG], dp[:-2]])
        prev2 = np.where(can_skip, prev2, NEG)
        stack = np.stack([stay, prev1, prev2])
        arg = stack.argmax(0)
        dp = stack.max(0) + emit(t)
        bp[t] = arg
    s = int(S - 1 if S == 1 or dp[S - 1] >= dp[S - 2] else S - 2)
    frames = [[] for _ in range(N)]
    for t in range(T - 1, -1, -1):
        if s % 2 == 1:
            frames[s // 2].append(t)
        s -= int(bp[t, s])
    for f in frames:
        f.reverse()
    return frames


def assess(audio, ref_text, model_dir):
    if len(audio) < 16000 * 0.5:
        return {'error': '녹음이 너무 짧아요'}
    lp, vocab = _logprobs(audio, model_dir)
    id2 = {v: k for k, v in vocab.items()}
    blank = vocab.get('<pad>', 0)
    wp = word_phones(ref_text, vocab)
    seq = [(wi, p) for wi, (_, ps) in enumerate(wp) for p in ps]
    if not seq:
        return {'error': '기준 문장에서 음소를 만들 수 없어요'}
    if len(seq) > lp.shape[0]:
        return {'error': '녹음보다 기준 문장이 너무 길어요 (Part 1 지문이 맞는지 확인)'}
    sets = [[vocab[a] for a in ALT.get(p, {p}) if a in vocab] for _, p in seq]
    em = np.stack([np.logaddexp.reduce(lp[:, ids], axis=1) for ids in sets] + [lp[:, blank]], 1)
    same = [False] + [seq[i][1] == seq[i - 1][1] for i in range(1, len(seq))]
    frames = _align(em, same)
    best = lp.max(1)
    nonblank = lp.copy(); nonblank[:, blank] = -1e9
    words = []
    for wi, (w, ps) in enumerate(wp):
        words.append({'word': w, 'phones': [], 'start': None, 'end': None})
    for k, ((wi, p), fr) in enumerate(zip(seq, frames)):
        if not fr:
            sc, heard = 0.0, None
        else:
            sc = float(min(1.0, np.exp(np.mean(np.minimum(0.0, em[fr, k] - best[fr])))))
            ids = set(sets[k])
            nb = nonblank[fr].sum(0)
            order = [i for i in np.argsort(-nb) if i not in ids]
            heard = id2.get(int(order[0])) if order else None
            if lp[fr, blank].mean() > np.max(nonblank[fr], axis=1).mean() and sc < FLAG:
                heard = '(빠짐)'
        W = words[wi]
        if fr:
            W['start'] = fr[0] * FRAME_SEC if W['start'] is None else W['start']
            W['end'] = (fr[-1] + 1) * FRAME_SEC
        W['phones'].append({'p': p, 'score': round(sc, 2), 'heard': heard if sc < FLAG else None})
    problems = []
    for W in words:
        scs = [x['score'] for x in W['phones']]
        W['score'] = round(float(np.mean(scs)), 2) if scs else 0
        W['start'] = round(W['start'], 2) if W['start'] is not None else None
        W['end'] = round(W['end'], 2) if W['end'] is not None else None
        bad = [x for x in W['phones'] if x['score'] < FLAG]
        if bad or W['score'] < WORD_FLAG:
            tips = [TIPS[(x['p'], x['heard'])] for x in bad if (x['p'], x['heard']) in TIPS]
            problems.append({'word': W['word'], 'at_sec': W['start'], 'word_score': W['score'],
                             'expected': '/' + ' '.join(x['p'] for x in W['phones']) + '/',
                             'weak_sounds': [f"{x['p']}→{x['heard'] or '?'}" for x in bad],
                             'tips': sorted(set(tips))})
    allp = [x['score'] for W in words for x in W['phones']]
    weak = {}
    for W in words:
        for x in W['phones']:
            if x['score'] < FLAG:
                key = f"{x['p']}→{x['heard'] or '?'}"
                weak[key] = weak.get(key, 0) + 1
    return {
        'model': REPO,
        'overall_score_0_100': round(100 * float(np.mean(allp)), 1),
        'phones_ok_ratio': round(float(np.mean([s >= FLAG for s in allp])), 2),
        'n_words': len(words),
        'problem_words': problems,
        'frequent_weak_sounds': sorted(weak.items(), key=lambda kv: -kv[1])[:8],
        'words': [{'w': W['word'], 's': W['score'], 't': W['start']} for W in words],
    }


def coverage(ref, said):
    r = re.findall(r"[a-z0-9']+", ref.lower())
    s = re.findall(r"[a-z0-9']+", said.lower())
    sm = difflib.SequenceMatcher(a=r, b=s, autojunk=False)
    missing, extra, changed = [], [], []
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == 'delete':
            missing += r[i1:i2]
        elif op == 'insert':
            extra += s[j1:j2]
        elif op == 'replace':
            changed.append((' '.join(r[i1:i2]), ' '.join(s[j1:j2])))
    matched = sum(b.size for b in sm.get_matching_blocks())
    return {'read_ratio': round(matched / max(1, len(r)), 2), 'missing_words': missing,
            'extra_words': extra, 'changed': changed}
