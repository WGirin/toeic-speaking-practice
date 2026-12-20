"""채점 결과 JSON을 사용자 앱의 공개키로 잠그기 (ECDH P-256 + HKDF-SHA256 + AES-256-GCM).
비밀번호나 개인키는 필요 없고, 잠근 결과는 사용자 휴대폰(비밀번호)으로만 열 수 있어요.

사용: python3 -I encrypt_result.py --pub <공개키 문자열 또는 파일> --in result.json --out results/YYYYMMDD.enc.json
공개키: 앱의 "공개키 복사"로 받은 'toeic-pub-v1:...' 문자열 (비밀이 아님). 보관 위치: 저장소 keys/results_pub.txt

result.json (평문, 저장소에 절대 올리지 말 것) 형식:
{"set":"YYYYMMDD","date":"YYYY-MM-DD","score_low":140,"score_high":180,"level":7,"basis":"5문항 기준 추정",
 "summary":"한두 문장 총평","pronunciation":"반복된 소리와 팁","fluency":"속도·멈춤·남긴 시간",
 "items":{"q01":{"score":3,"max":3,"feedback":"가장 중요한 고칠 점","transcript":"받아쓰기"}, ...}}
"""
import sys, os, json, base64, argparse
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ap = argparse.ArgumentParser()
ap.add_argument('--pub', required=True); ap.add_argument('--in', dest='inp', required=True); ap.add_argument('--out', required=True)
a = ap.parse_args()
pub_s = open(a.pub).read().strip() if os.path.exists(a.pub) else a.pub.strip()
if not pub_s.startswith('toeic-pub-v1:'):
    raise SystemExit("공개키는 'toeic-pub-v1:'로 시작해야 해요")
raw = base64.b64decode(pub_s.split(':', 1)[1])
pub = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), raw)
data = json.load(open(a.inp, encoding='utf-8'))
eph = ec.generate_private_key(ec.SECP256R1())
key = HKDF(algorithm=hashes.SHA256(), length=32, salt=b'\0' * 32, info=b'toeic-results-v1').derive(eph.exchange(ec.ECDH(), pub))
iv = os.urandom(12)
ct = AESGCM(key).encrypt(iv, json.dumps(data, ensure_ascii=False).encode('utf-8'), None)
epk = eph.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
env = {'v': 1, 'alg': 'ECDH-P256+HKDF-SHA256+AES-256-GCM', 'set': data.get('set'),
       'epk': base64.b64encode(epk).decode(), 'iv': base64.b64encode(iv).decode(), 'ct': base64.b64encode(ct).decode()}
os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
json.dump(env, open(a.out, 'w'))
print(a.out, len(ct), 'bytes encrypted')
