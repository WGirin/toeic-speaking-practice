# 토익스피킹 연습 (TOEIC Speaking practice)

휴대폰 홈 화면에 추가해 쓰는 연습 앱입니다. 실제 토익스피킹 11문항(Q1~Q11) 형식과 시간으로 문제를 보여 주고, 질문을 읽어 주며, 답변 시간에 휴대폰 마이크로 자동 녹음합니다. 녹음은 기기 안(IndexedDB)에만 저장되고, "녹음 보내기"로 원하는 앱(예: Google Drive)에 직접 올립니다.

- 문제 세트: `sets/YYYYMMDD.json`, 최신 세트는 `sets/index.json`의 `latest`
- 세트 구성: 토요일은 11문항 전체, 나머지 요일은 Q1, Q3, Q7, Q10, Q11 다섯 문항(Q7에 ctx, Q10에 read:45와 ctx, 일정표는 info)
- 녹음 파일 이름: `MMDD_q01.webm` ~ `MMDD_q11.webm` (세트에 `filePrefix`가 있으면 그 접두어). 같은 날 세트가 둘이면 새 세트에 `YYYYMMDDb`처럼 다른 id를 쓰고, `sets/index.json`의 `byPrefix`에 파일 접두어 → 세트 id를 적어요.
- 시간: Q1-2 준비 45/답변 45초, Q3-4 45/30초, Q5-7 질문 후 3초/15·15·30초, Q8-10 정보 45초 + 3초/15·15·30초(Q10 질문 두 번), Q11 45/60초

## 세트 JSON 형식
```json
{"id":"20261220","date":"2026-12-20",
 "items":[{"key":"q01","part":1,"title":"Q1 · 소리 내어 읽기","dir":"...","passage":"...","prep":45,"ans":45}, ...],
 "info":{"title":"...","sub":"...","rows":[{"t":"9:00 – 9:30","d":"..."}]}}
```
`part`: 1 읽기(passage), 2 사진(scene 또는 sceneText), 3 질문(q, Q5에 ctx), 4 정보(q, Q8에 read:45와 ctx, Q10에 twice:true), 5 의견(q).

### 모범 답안과 채점 포인트
각 문항에 `sample`(모범 답안 문자열)과 `points`(채점 포인트 문자열 배열)를 넣을 수 있어요. 앱은 그 문항을 녹음한 뒤나 지난 세트를 열었을 때만 보여 줘요.

## 채점 결과 (암호화)
`results/YYYYMMDD.enc.json`은 앱에서 만든 공개키로 잠근 결과예요(ECDH P-256 + HKDF-SHA256 + AES-256-GCM).
개인키는 사용자가 정한 비밀번호로 잠겨 휴대폰에만 있어서, 저장소의 결과 파일은 비밀번호 없이는 읽을 수 없어요.
```json
{"v":1,"alg":"ECDH-P256+HKDF-SHA256+AES-256-GCM","set":"20261220","epk":"<base64>","iv":"<base64>","ct":"<base64>"}
```
