"""채점 요청 한 건을 한 번에 분석.
사용: python3 -I grade_set.py <payload.json> <오디오 폴더> [--refs refs.json] [--scores scores.json] > result.json
  문항 점수를 매긴 뒤 --scores로 다시 돌리거나, estimate.py q01=3 q03=2 ... 로 예상 점수 범위를 계산하세요.

payload.json: 연습 페이지가 채점 요청 때 보내는 JSON
  {set, date, recordings:[{file, drive_id, text_only, transcript, part, key, answer_sec, question, passage, ...}], info_table}
  key는 문항 번호 q01~q11, part는 유형(1 읽기, 2 사진, 3 질문, 4 정보, 5 의견)
오디오 폴더: payload의 file 이름 그대로 받아 둔 녹음 파일들
refs.json (선택): {"q05": "고친 문장", ...}  Q3~Q11에서 인식기가 잘못 들은 단어를 고친 기준 문장
"""
import sys, os, json, argparse
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import analyze, pron, estimate  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument('payload'); ap.add_argument('audio_dir'); ap.add_argument('--refs')
ap.add_argument('--scores', help='문항 점수 JSON {"q01":3,...}: 주면 예상 점수 범위(estimate)를 함께 냄')
a = ap.parse_args()
P = json.load(open(a.payload, encoding='utf-8'))
refs = json.load(open(a.refs, encoding='utf-8')) if a.refs else {}
out = {'set': P.get('set'), 'date': P.get('date'), 'items': [],
       'note': '추정치이며 공식 채점이 아닙니다.'}
for r in P.get('recordings', []):
    path = os.path.join(a.audio_dir, r['file'])
    item = {'key': r.get('key'), 'part': r.get('part'), 'file': r['file'], 'question': r.get('question')}
    if r.get('text_only') or r['file'].endswith('.txt'):
        # 페이지의 '이 화면에서 바로 말하기'(받아쓰기)로 남긴 글: 내용·문법만 평가, 발음·유창성 수치 없음
        txt = open(path, encoding='utf-8').read().strip() if os.path.exists(path) else (r.get('transcript') or '')
        item.update({'text_only': True, 'transcript': txt, 'words': len(txt.split()),
                     'note': '받아쓰기 글만 있어 발음·유창성은 평가하지 않음'})
        out['items'].append(item); continue
    if not os.path.exists(path):
        item['error'] = '파일 없음'; out['items'].append(item); continue
    try:
        audio = analyze.load_audio(path)
        words, dur = analyze.transcribe(audio)
        flu, plain = analyze.fluency(words, dur, r.get('answer_sec'))
        ref = r.get('passage') if r.get('part') == 1 and r.get('passage') else refs.get(r.get('key')) or plain
        item.update(flu)
        item['reference_source'] = 'passage' if r.get('part') == 1 and r.get('passage') else ('corrected' if r.get('key') in refs else 'whisper_transcript')
        item['reference'] = ref
        if ref:
            item['pronunciation'] = pron.assess(audio, ref, os.path.join(analyze.MODELS, 'w2v'))
        if r.get('part') == 1 and r.get('passage'):
            item['reading_coverage'] = pron.coverage(r['passage'], plain)
    except Exception as e:
        item['error'] = f'{type(e).__name__}: {e}'
    out['items'].append(item)
keys = sorted(i['key'] for i in out['items'] if i.get('key'))
out['set_coverage'] = {'n_items': len(keys), 'keys': keys,
                       'mode': 'full_11' if len(keys) == 11 else 'partial',
                       'note': '11문항 전체' if len(keys) == 11 else f'{len(keys)}문항 기준 추정: 예상 점수 범위를 넓게(±20) 잡으세요'}
if a.scores:
    out['estimate'] = estimate.estimate(json.load(open(a.scores, encoding='utf-8')))
print(json.dumps(out, ensure_ascii=False, indent=1, default=lambda o: o.item() if hasattr(o, 'item') else str(o)))
