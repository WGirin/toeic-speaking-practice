"""드라이브 download_file_content 결과(도구 출력이 파일로 저장된 JSON/텍스트)에서 base64를 꺼내 파일로 저장.
사용: python3 -I fetch_b64.py <저장된 도구 출력 파일> <출력 오디오 경로>"""
import sys, json, base64, re

src, out = sys.argv[1], sys.argv[2]
raw = open(src, encoding='utf-8', errors='replace').read()
cands = []
def walk(o):
    if isinstance(o, dict):
        for v in o.values(): walk(v)
    elif isinstance(o, list):
        for v in o: walk(v)
    elif isinstance(o, str):
        s = o.strip()
        if s.startswith('{') or s.startswith('['):
            try: walk(json.loads(s)); return
            except Exception: pass
        cands.append(s)
try:
    walk(json.loads(raw))
except Exception:
    cands.append(raw)
cands += re.findall(r'[A-Za-z0-9+/=_-]{2000,}', raw)
best = max(cands, key=len)
best = re.sub(r'\s+', '', best)
best = best.replace('-', '+').replace('_', '/')
best += '=' * (-len(best) % 4)
data = base64.b64decode(best)
open(out, 'wb').write(data)
print(out, len(data), 'bytes')
