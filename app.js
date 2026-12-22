'use strict';
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let SET = null, recs = {}, stream = null, abort = null, skipNow = null, actx = null, voice = null;

// ---------- 저장 (IndexedDB) ----------
const DBN = 'toeic-speaking', ST = 'recs';
const idb = new Promise((res, rej) => { try { const r = indexedDB.open(DBN, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });
idb.catch(() => {});
const tx = (mode, fn) => idb.then(db => new Promise((res, rej) => { const t = db.transaction(ST, mode); const out = fn(t.objectStore(ST)); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }));
const putRec = (k, v) => tx('readwrite', s => s.put(v, k)).catch(() => {});
const delRec = k => tx('readwrite', s => s.delete(k)).catch(() => {});
async function loadRecs() {
  recs = {};
  try {
    const db = await idb;
    await new Promise(res => { const t = db.transaction(ST, 'readonly'); const c = t.objectStore(ST).openCursor(); c.onsuccess = () => { const cur = c.result; if (!cur) return res(); if (String(cur.key).startsWith(SET.id + '/')) recs[String(cur.key).split('/')[1]] = cur.value; cur.continue(); }; c.onerror = () => res(); });
  } catch {}
}

const mmdd = () => SET.date.slice(5).replace('-', '');
const extOf = t => /webm/.test(t) ? 'webm' : /ogg/.test(t) ? 'ogg' : /wav/.test(t) ? 'wav' : /mpeg/.test(t) ? 'mp3' : 'm4a';
const fname = (it, r) => `${SET.filePrefix || mmdd()}_${it.key}.${extOf(r ? r.type : '')}`;

function sceneSVG(key) {
  if (key === 'street') return `<svg class="scene" viewBox="0 0 640 380" role="img" aria-label="길거리 장면">
  <rect width="640" height="380" fill="#cfe8f3"/><rect x="0" y="60" width="150" height="230" fill="#d8c3a5"/><rect x="160" y="30" width="170" height="260" fill="#b9a38a"/><rect x="500" y="80" width="140" height="210" fill="#c9b6a0"/>
  ${[0,1,2].map(r=>[0,1].map(c=>`<rect x="${20+c*65}" y="${80+r*55}" width="40" height="35" fill="#8fc1d6"/>`).join('')).join('')}
  ${[0,1,2,3].map(r=>[0,1,2].map(c=>`<rect x="${175+c*52}" y="${50+r*52}" width="34" height="32" fill="#8fc1d6"/>`).join('')).join('')}
  <rect y="290" width="640" height="90" fill="#8a8f96"/><rect y="282" width="640" height="10" fill="#b5b9be"/><rect x="0" y="334" width="640" height="4" fill="#e8e8e8" stroke-dasharray="20 14"/>
  <rect x="345" y="120" width="8" height="165" fill="#6b4a2f"/><circle cx="349" cy="110" r="42" fill="#4aa35a"/><circle cx="330" cy="125" r="28" fill="#3f8f4e"/>
  <polygon points="20,170 140,170 150,195 10,195" fill="#e2574c"/><rect x="20" y="195" width="8" height="90" fill="#555"/><rect x="132" y="195" width="8" height="90" fill="#555"/>
  <rect x="25" y="240" width="110" height="45" fill="#8a5a2b"/>${[0,1,2,3,4].map(i=>`<circle cx="${38+i*21}" cy="236" r="9" fill="${['#f0a020','#d93b2b','#f6d32d','#7cbf3a','#f08a24'][i]}"/>`).join('')}
  <circle cx="170" cy="200" r="15" fill="#e7b58f"/><path d="M155 196q15-22 30 0" fill="#3a2a1a"/><rect x="155" y="215" width="32" height="45" rx="8" fill="#2f6f5e"/><rect x="185" y="225" width="18" height="8" rx="4" fill="#e7b58f"/><rect x="158" y="260" width="12" height="25" fill="#2d3a4a"/><rect x="174" y="260" width="12" height="25" fill="#2d3a4a"/>
  <rect x="430" y="160" width="6" height="125" fill="#555"/><rect x="408" y="140" width="50" height="26" rx="4" fill="#2d6fb6"/><rect x="415" y="148" width="36" height="8" fill="#fff"/>
  <rect x="465" y="230" width="90" height="8" fill="#555"/><rect x="470" y="238" width="6" height="47" fill="#555"/><rect x="544" y="238" width="6" height="47" fill="#555"/>
  <circle cx="505" cy="190" r="15" fill="#c98e66"/><path d="M490 186q15-22 30 0" fill="#1f1f1f"/><rect x="490" y="205" width="32" height="40" rx="8" fill="#6a5a8c"/><rect x="480" y="208" width="50" height="34" fill="#f4f1e8" stroke="#999"/><line x1="505" y1="208" x2="505" y2="242" stroke="#999"/><rect x="493" y="245" width="11" height="40" fill="#2d3a4a"/><rect x="508" y="245" width="11" height="40" fill="#2d3a4a"/>
  <circle cx="250" cy="335" r="26" fill="none" stroke="#222" stroke-width="5"/><circle cx="330" cy="335" r="26" fill="none" stroke="#222" stroke-width="5"/><path d="M250 335l30-40h40l10 40M280 295l-10-12h-12M310 295l10-14" fill="none" stroke="#d93b2b" stroke-width="6"/>
  <circle cx="300" cy="240" r="14" fill="#f0c7a0"/><path d="M286 236q14-24 28 0v10h-4v-8q-10-12-20 0v8h-4z" fill="#8a5a2b"/><path d="M293 254l-6 30 20 10M300 254l20 38" stroke="#e3a83b" stroke-width="14" stroke-linecap="round" fill="none"/>
  </svg>`;
  if (key !== 'cafe') return '';
  return `<svg class="scene" viewBox="0 0 640 380" role="img" aria-label="카페 안 장면">
  <rect width="640" height="380" fill="#f3e6d3"/><rect y="290" width="640" height="90" fill="#b98b5e"/>
  <rect x="380" y="40" width="230" height="170" rx="6" fill="#bfe3ee" stroke="#6b4a2f" stroke-width="8"/><line x1="495" y1="40" x2="495" y2="210" stroke="#6b4a2f" stroke-width="6"/>
  <rect x="400" y="150" width="26" height="40" fill="#c4643a"/><ellipse cx="413" cy="140" rx="24" ry="22" fill="#3f8f4e"/>
  <rect x="560" y="150" width="26" height="40" fill="#c4643a"/><ellipse cx="573" cy="138" rx="26" ry="24" fill="#4aa35a"/>
  <rect x="20" y="70" width="170" height="10" fill="#6b4a2f"/><rect x="40" y="40" width="20" height="30" fill="#c4643a"/><ellipse cx="50" cy="34" rx="18" ry="14" fill="#3f8f4e"/>
  <rect x="90" y="48" width="26" height="22" fill="#fff"/><rect x="130" y="48" width="26" height="22" fill="#fff"/>
  <rect x="10" y="190" width="250" height="100" fill="#6b4a2f"/><rect x="10" y="182" width="250" height="14" fill="#3b2a1c"/>
  <rect x="160" y="130" width="70" height="52" rx="6" fill="#9aa3a8"/><rect x="172" y="168" width="14" height="14" fill="#333"/><rect x="200" y="168" width="14" height="14" fill="#333"/>
  <circle cx="110" cy="112" r="20" fill="#e7b58f"/><path d="M90 104q20-26 40 0" fill="#2b2b2b"/><rect x="86" y="132" width="48" height="52" rx="10" fill="#2f6f5e"/><rect x="96" y="140" width="28" height="44" fill="#f2f2f2"/>
  <rect x="132" y="150" width="34" height="10" rx="5" fill="#e7b58f"/><rect x="150" y="150" width="14" height="18" rx="2" fill="#fff"/>
  <circle cx="300" cy="150" r="20" fill="#d9a07a"/><path d="M280 146q20-30 40 0v-6q-20-18-40 0z" fill="#6b3d22"/><rect x="278" y="170" width="46" height="80" rx="12" fill="#c94f3d"/><rect x="284" y="250" width="14" height="40" fill="#2d3a4a"/><rect x="304" y="250" width="14" height="40" fill="#2d3a4a"/><rect x="318" y="200" width="18" height="26" rx="4" fill="#4a3a2a"/>
  <rect x="400" y="262" width="200" height="12" fill="#3b2a1c"/><rect x="420" y="274" width="10" height="70" fill="#3b2a1c"/><rect x="570" y="274" width="10" height="70" fill="#3b2a1c"/>
  <rect x="455" y="232" width="74" height="30" fill="#555"/><polygon points="455,262 529,262 540,268 444,268" fill="#777"/><rect x="545" y="248" width="14" height="14" rx="2" fill="#fff"/><rect x="420" y="250" width="14" height="12" rx="2" fill="#fff"/>
  <circle cx="400" cy="214" r="18" fill="#f0c7a0"/><path d="M382 210q18-28 36 0" fill="#1f1f1f"/><rect x="380" y="232" width="40" height="62" rx="10" fill="#3d6fb6"/><rect x="384" y="294" width="34" height="50" fill="#2d3a4a"/>
  <circle cx="610" cy="214" r="18" fill="#c98e66"/><path d="M592 214q18-34 36 0v14h-6v-10q-12-16-24 0v10h-6z" fill="#8a5a2b"/><rect x="590" y="232" width="40" height="62" rx="10" fill="#e3a83b"/><rect x="594" y="294" width="34" height="50" fill="#2d3a4a"/>
  </svg>`;
}

function infoHTML() {
  const i = SET.info; if (!i) return '';
  return `<div class="card" style="margin:0"><div style="font-weight:800">${esc(i.title)}</div><div class="hint">${esc(i.sub)}</div>
  <table><tbody>${(i.rows||[]).map(r => Array.isArray(r) ? r : [r.t, r.d]).map(r => `<tr><th style="white-space:nowrap">${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join('')}</tbody></table></div>`;
}

function bodyHTML(it, phase) {
  let h = '';
  if (it.part === 1) h += `<div class="passage">${esc(it.passage)}</div>`;
  // 실제 시험처럼 사진만 보여 주고, 장면 설명은 답변 뒤(복습)에만 보여 줘요
  if (it.part === 2 && it.photo) h += `<img class="scene photo" src="${esc(it.photo.src)}" alt="묘사할 사진"><div class="credit">${esc(it.photo.credit || '')}</div>`;
  else if (it.part === 2) h += sceneSVG(it.scene) || `<div class="passage" style="font-size:16px">${esc(it.sceneText)}</div>`;
  if (it.part === 2 && it.scene && !it.photo) h += `<details><summary>장면 설명 보기</summary><p class="hint">${esc(it.sceneText)}</p></details>`;
  if (it.part === 4) h += infoHTML();
  if (it.ctx && it.part === 3) h += `<p class="hint">${esc(it.ctx)}</p>`;
  // 실제 시험처럼 Q8-10 질문은 소리로만 들려주고 글은 답변 뒤(복습)에만 보여 줘요
  if (it.q && it.part !== 4) h += `<div class="qtext">${esc(it.q)}</div>`;
  if (it.part === 4 && phase === 'listen') h += `<p class="hint">질문은 소리로만 들려줘요. 일정표를 보고 답하세요.</p>`;
  return h;
}


function renderLists() {
  $('sub').textContent = `${SET.date} · ${SET.items.length === 11 ? '11문항 실전 모의고사' : `유형별 대표 ${SET.items.length}문항`} · 실제 시험 시간 그대로`;
  $('qlist').innerHTML = SET.items.map(it => `<li><span>${esc(it.title)}</span><span class="tag">준비 ${it.read ? it.read + '초 읽기 + ' : ''}${it.prep}초 · 답변 ${it.ans}초</span></li>`).join('');
  $('from').innerHTML = '<option value="">문항 골라서 시작</option>' + SET.items.map((it, i) => `<option value="${i}">${esc(it.title)}부터</option>`).join('');
  $('rlist').innerHTML = SET.items.map((it, i) => {
    const r = recs[it.key];
    const g = RESULT && RESULT.items && RESULT.items[it.key];
    const showAns = (r || isPast() || g) && (it.sample || (it.points && it.points.length));
    return `<li><div style="flex:1 1 220px"><div>${esc(it.title)}${g ? ` <b>· ${esc(g.score)}/${esc(g.max || (it.key === 'q11' ? 5 : 3))}점</b>` : ''}</div><div class="tag">${esc(fname(it, r))}</div>${r ? `<audio controls preload="none" src="${URL.createObjectURL(r)}"></audio>` : ''}
      ${(r || isPast()) && it.q ? `<div class="tx">질문: ${esc(it.q)}</div>` : ''}
      ${(r || isPast()) && it.photo ? `<img class="thumb" src="${esc(it.photo.src)}" alt=""><div class="tx">사진: ${esc(it.photo.desc || it.sceneText || '')}</div>${it.sceneText && it.sceneText !== it.photo.desc ? `<div class="tx">처음 낸 장면 설명: ${esc(it.sceneText)}</div>` : ''}` : ''}
      ${g && g.feedback ? `<div class="fb">${esc(g.feedback)}</div>` : ''}${g && g.transcript ? `<div class="tx">내 답: “${esc(g.transcript)}”</div>` : ''}
      ${showAns ? `<details class="ans"><summary>모범 답안과 채점 포인트</summary>${it.photo && it.photo.sample ? `<p><b>사진 묘사 예:</b> ${esc(it.photo.sample)}</p>` : ''}${it.sample && !(it.photo && it.photo.sample && it.photo.desc === it.sceneText) ? `<p>${it.photo && it.photo.sample ? '<b>장면 설명 기준:</b> ' : ''}${esc(it.sample)}</p>` : ''}${it.points && it.points.length ? `<ul>${it.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}</details>` : ''}</div>
      <div class="row">${r ? '<span class="st ok">녹음됨</span>' : '<span class="st">녹음 없음</span>'}<button class="sec" data-redo="${i}">${r ? '다시 풀기' : '풀기'}</button></div></li>`;
  }).join('');
}
document.addEventListener('click', e => { const i = e.target.dataset && e.target.dataset.redo; if (i != null) begin(+i, true); });

// ---------- 소리 ----------
function beep() {
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = 880; g.gain.setValueAtTime(0.25, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.45);
    o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.5); } catch {}
}
function pickVoice() {
  try { const vs = speechSynthesis.getVoices(); voice = vs.find(v => /en[-_]US/i.test(v.lang) && /google/i.test(v.name)) || vs.find(v => /en[-_]US/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null; } catch {}
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
// 안드로이드에서는 음성 엔진이 조용히 실패할 수 있어서, 말하기가 실제로 시작됐는지(onstart) 확인하고
// 3초 안에 시작하지 않으면 '탭해서 듣기' 버튼을 보여 줘요(탭은 사용자 동작이라 대부분 그때는 재생돼요).
function speakOnce(text) {
  return new Promise(res => {
    if (!('speechSynthesis' in window)) return res('unsupported');
    let started = false, done = false;
    const fin = r => { if (!done) { done = true; clearTimeout(t1); clearTimeout(t2); res(r); } };
    try {
      speechSynthesis.cancel(); speechSynthesis.resume();
      const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 0.95; if (voice) u.voice = voice;
      u.onstart = () => { started = true; };
      u.onend = () => fin(started ? 'ok' : 'silent');
      u.onerror = e => fin('error:' + (e && e.error || ''));
      var t1 = setTimeout(() => { if (!started) { speechSynthesis.cancel(); fin('silent'); } }, 3000);
      var t2 = setTimeout(() => fin(started ? 'ok' : 'silent'), text.split(/\s+/).length * 800 + 8000);
      speechSynthesis.speak(u);
    } catch (e) { fin('error'); }
  });
}
let ttsOk = null;  // 이번 실행에서 음성이 한 번이라도 나왔는지
async function say(text, sig, opts = {}) {
  if (!text || sig.aborted) return;
  const area = $('recArea');
  let stopRequested = false;
  skipNow = () => { stopRequested = true; try { speechSynthesis.cancel(); } catch {} };
  const r = await speakOnce(text);
  if (r === 'ok' || stopRequested || sig.aborted) { if (r === 'ok') ttsOk = true; skipNow = null; return; }
  // 음성이 안 나옴: 탭해서 듣기 / 글로 보고 계속
  await new Promise(res => {
    const show = msg => {
      area.innerHTML = `<div class="msg err">${esc(msg)}</div><div class="row" style="margin-top:8px"><button id="ttsTap">▶ 탭해서 질문 듣기</button><button class="sec" id="ttsText">글로 보고 계속</button></div><div id="ttsShown" class="qtext"></div>`;
      $('ttsTap').onclick = async () => {
        $('ttsTap').disabled = true; $('ttsTap').textContent = '듣는 중…';
        const r2 = await speakOnce(text);
        if (r2 === 'ok') { ttsOk = true; area.innerHTML = ''; res(); }
        else show('이 휴대폰에서는 영어 음성이 나오지 않아요. 아래 "음성 테스트" 안내를 확인하거나, 글로 보고 계속해 주세요.');
      };
      $('ttsText').onclick = () => { $('ttsShown').textContent = text; $('ttsText').textContent = '다 읽었어요, 계속'; $('ttsText').onclick = () => { area.innerHTML = ''; res(); }; };
    };
    show('질문 음성이 나오지 않았어요.');
    skipNow = () => { area.innerHTML = ''; res(); };
    sig.addEventListener('abort', () => { area.innerHTML = ''; res(); }, {once: true});
  });
  skipNow = null;
}
function soundTest() {
  const vs = ('speechSynthesis' in window) ? speechSynthesis.getVoices() : [];
  const en = vs.filter(v => /^en/i.test(v.lang));
  const out = $('soundMsg');
  out.className = 'msg'; out.textContent = '영어 문장을 읽어 볼게요…';
  speakOnce('This is a sound test. If you can hear this, question audio is working.').then(r => {
    out.className = 'msg' + (r === 'ok' ? '' : ' err');
    out.textContent = r === 'ok'
      ? `음성이 잘 나와요. (영어 음성 ${en.length}개, 쓰는 음성: ${voice ? voice.name : '기본'})`
      : `음성이 나오지 않았어요(${r}). 영어 음성 ${en.length}개를 찾았어요. 휴대폰 설정 → 일반 → 텍스트 음성 변환(TTS)에서 기본 엔진을 Google로 바꾸고 영어(미국) 음성 데이터를 설치한 뒤, 미디어 볼륨을 올리고 다시 눌러 보세요.`;
  });
}

// ---------- 타이머 ----------
function wait(sec, sig, label, sub) {
  return new Promise(res => {
    const t0 = Date.now(), arc = $('arc');
    $('pName').textContent = label; $('pSub').textContent = sub || '';
    let iv;
    const done = () => { clearInterval(iv); skipNow = null; res(); };
    const tick = () => {
      if (sig.aborted) return done();
      const left = Math.max(0, sec - (Date.now() - t0) / 1000);
      $('num').textContent = Math.ceil(left);
      arc.style.strokeDashoffset = String(326.7 * (1 - left / sec));
      if (left <= 0) done();
    };
    iv = setInterval(tick, 200); tick(); skipNow = done;
  });
}

async function recordWindow(it, sig) {
  const area = $('recArea');
  // 답변 시간에만 마이크를 열어요(마이크가 열려 있으면 일부 휴대폰에서 질문 음성이 작아지거나 안 나와요)
  try { stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}}); }
  catch (e) { area.innerHTML = '<div class="msg err">마이크를 열지 못했어요.</div>'; await wait(it.ans, sig, '답변', '말하세요'); return; }
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  let rec, chunks = [];
  try { rec = new MediaRecorder(stream, type ? {mimeType: type} : undefined); } catch (e) { area.innerHTML = '<div class="msg err">녹음을 시작하지 못했어요.</div>'; await wait(it.ans, sig, '답변', '말하세요'); return; }
  rec.ondataavailable = e => e.data && e.data.size && chunks.push(e.data);
  const stopped = new Promise(r => rec.onstop = r);
  rec.start(1000);
  area.innerHTML = '<div class="msg rec">● 녹음 중이에요. 지금 말하세요.</div>';
  await wait(it.ans, sig, '답변', '말하세요');
  try { rec.stop(); } catch {}
  await stopped;
  try { stream.getTracks().forEach(t => t.stop()); } catch {}
  stream = null;
  area.innerHTML = '';
  if (chunks.length && !sig.aborted) {
    const blob = new Blob(chunks, {type: (rec.mimeType || type || 'audio/webm').split(';')[0]});
    recs[it.key] = blob; await putRec(SET.id + '/' + it.key, blob);
    logAct(it.key);
  }
}

async function runFrom(start, only) {
  abort = new AbortController(); const sig = abort.signal;
  $('home').style.display = 'none'; $('run').style.display = 'block'; scrollTo(0, 0);
  try { await navigator.wakeLock?.request('screen'); } catch {}
  const end = only ? start + 1 : SET.items.length;
  for (let i = start; i < end && !sig.aborted; i++) {
    const it = SET.items[i];
    $('rTitle').textContent = it.title; $('rDir').textContent = it.dir; $('recArea').innerHTML = '';
    if (it.read) { $('rBody').innerHTML = bodyHTML(it, 'read'); await wait(it.read, sig, '정보 읽기', '일정표를 읽으세요'); }
    if (sig.aborted) break;
    $('rBody').innerHTML = bodyHTML(it);
    if (it.part >= 3) {
      $('pName').textContent = '질문 듣기'; $('pSub').textContent = ''; $('num').textContent = '♪'; $('arc').style.strokeDashoffset = '0';
      const intro = (it.part === 3 || it.part === 4) && it.ctx ? it.ctx + ' ' : '';
      await say(intro + it.q, sig);
      if (it.twice && !sig.aborted) await say(it.q, sig);
      if (it.part === 4) $('rBody').innerHTML = bodyHTML(it, 'listen');
    }
    if (sig.aborted) break;
    await wait(it.prep, sig, '준비', it.part === 1 ? '소리 내지 말고 지문을 훑어보세요' : '답을 생각하세요');
    if (sig.aborted) break;
    beep();
    await recordWindow(it, sig);
  }
  try { speechSynthesis.cancel(); } catch {}
  $('run').style.display = 'none'; $('home').style.display = 'block';
  renderLists(); renderGrass(); $('review').scrollIntoView({behavior: 'smooth'});
}

async function begin(i, only) {
  if (!SET) return;
  beep();
  // 이 탭(사용자 동작) 안에서 음성 엔진을 깨워 둬요
  try { pickVoice(); speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'en-US'; speechSynthesis.speak(u); } catch {}
  {
    try { const s0 = await navigator.mediaDevices.getUserMedia({audio: true}); s0.getTracks().forEach(t => t.stop()); }
    catch (e) {
      $('modeHint').textContent = '마이크를 쓸 수 없어요. 주소창 왼쪽 자물쇠 아이콘 → 권한에서 마이크를 허용한 뒤 다시 시작해 주세요.';
      $('modeHint').className = 'msg err'; return;
    }
  }
  runFrom(i, only);
}
$('start').onclick = () => begin(0);
$('soundTest').onclick = soundTest;
$('from').onchange = e => { const v = e.target.value; e.target.value = ''; if (v !== '') begin(+v); };
$('skip').onclick = () => { skipNow && skipNow(); };
$('stop').onclick = () => { abort && abort.abort(); try { speechSynthesis.cancel(); } catch {} skipNow && skipNow(); };

// ---------- 보내기 ----------
const msg = (t, err) => { $('smsg').innerHTML = `<div class="msg${err ? ' err' : ''}">${esc(t)}</div>`; };
const filesNow = () => SET.items.filter(it => recs[it.key]).map(it => new File([recs[it.key]], fname(it, recs[it.key]), {type: recs[it.key].type || 'audio/webm'}));
$('share').onclick = async () => {
  const files = filesNow();
  if (!files.length) return msg('아직 녹음이 없어요.', true);
  if (navigator.canShare && navigator.canShare({files})) {
    try {
      await navigator.share({files, title: `토익스피킹 ${SET.date} 녹음`});
      msg(`${files.length}개 녹음을 보냈어요. 드라이브의 토익스피킹 폴더에 올렸다면, Claude 토익스피킹 채널에 "올렸어"라고 보내 주세요.`);
    } catch (e) { if (e && e.name !== 'AbortError') msg('보내기 창을 열지 못했어요. "파일로 저장"을 눌러 주세요.', true); }
  } else msg('이 브라우저는 여러 파일 보내기를 지원하지 않아요. "파일로 저장"을 눌러 주세요.', true);
};
$('dl').onclick = async () => {
  const files = filesNow();
  if (!files.length) return msg('아직 녹음이 없어요.', true);
  for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); await new Promise(r => setTimeout(r, 400)); }
  msg(`${files.length}개 파일을 다운로드 폴더에 저장했어요. 드라이브 앱에서 토익스피킹 폴더에 올린 뒤 Claude 채널에 "올렸어"라고 보내 주세요.`);
};
$('clear').onclick = async () => {
  if ($('clear').dataset.sure !== '1') { $('clear').dataset.sure = '1'; $('clear').textContent = '정말 지우기'; setTimeout(() => { $('clear').dataset.sure = ''; $('clear').textContent = '이 세트 녹음 지우기'; }, 4000); return; }
  for (const it of SET.items) await delRec(SET.id + '/' + it.key);
  recs = {}; $('clear').dataset.sure = ''; $('clear').textContent = '이 세트 녹음 지우기'; renderLists(); msg('이 세트 녹음을 지웠어요.');
};

// ---------- 설치 ----------
let deferred = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('installCard').style.display = 'block'; $('install').style.display = 'inline-block'; });
$('install').onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('installCard').style.display = 'none'; };
if (!matchMedia('(display-mode: standalone)').matches) $('installCard').style.display = 'block';
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});


// ---------- 연습 기록 (이 휴대폰에만 저장) ----------
const ACT = 'toeic-activity-v1';
const pad2 = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const readAct = () => { try { return JSON.parse(localStorage.getItem(ACT) || '{}'); } catch { return {}; } };
function logAct(key) {
  const a = readAct(), day = dstr(new Date());
  const d = a[day] = a[day] || {};
  const e = d[SET.id] = d[SET.id] || {keys: [], total: SET.items.length};
  if (!e.keys.includes(key)) e.keys.push(key);
  e.total = SET.items.length;
  try { localStorage.setItem(ACT, JSON.stringify(a)); } catch {}
}
function dayLevel(a, day) {
  const d = a[day]; if (!d) return 0;
  let lv = 0;
  for (const e of Object.values(d)) {
    if (!e || !e.keys || !e.keys.length) continue;
    const full = e.keys.length >= e.total;
    lv = Math.max(lv, full ? (e.total >= 11 ? 3 : 2) : 1);
  }
  return lv;
}
function renderGrass() {
  const a = readAct(), today = new Date(); today.setHours(0, 0, 0, 0);
  const WEEKS = 18;
  const start = new Date(today); start.setDate(start.getDate() - today.getDay() - (WEEKS - 1) * 7);
  let cells = '', months = '', lastM = -1;
  for (let w = 0; w < WEEKS; w++) {
    const wk = new Date(start); wk.setDate(start.getDate() + w * 7);
    const m = wk.getMonth();
    months += `<span>${m !== lastM ? (m + 1) + '월' : ''}</span>`; lastM = m;
    for (let d = 0; d < 7; d++) {
      const day = new Date(wk); day.setDate(wk.getDate() + d);
      if (day > today) { cells += '<i class="pad"></i>'; continue; }
      const ds = dstr(day), lv = dayLevel(a, ds);
      cells += `<i class="g${lv}${ds === dstr(today) ? ' today' : ''}" title="${ds}"></i>`;
    }
  }
  $('grass').innerHTML = cells; $('months').innerHTML = months;
  // 연속 일수: 오늘 다 했으면 오늘부터, 아니면 어제부터 거꾸로
  let streak = 0; const cur = new Date(today);
  if (dayLevel(a, dstr(cur)) < 2) cur.setDate(cur.getDate() - 1);
  while (dayLevel(a, dstr(cur)) >= 2) { streak++; cur.setDate(cur.getDate() - 1); }
  let month = 0; const md = new Date(today.getFullYear(), today.getMonth(), 1);
  while (md <= today) { if (dayLevel(a, dstr(md)) >= 2) month++; md.setDate(md.getDate() + 1); }
  $('streak').textContent = streak; $('monthDone').textContent = month;
  const tl = dayLevel(a, dstr(today));
  $('todayHint').textContent = tl >= 2 ? '오늘 연습을 마쳤어요.' : tl === 1 ? '오늘 일부 문항을 녹음했어요. 남은 문항까지 하면 진하게 칠해져요.' : '오늘은 아직 연습 전이에요. 기록은 이 휴대폰에만 저장돼요.';
  const g = $('grass').parentElement; g.scrollLeft = g.scrollWidth;
}


// ---------- 채점 결과 잠금 (비밀번호는 이 휴대폰 밖으로 나가지 않음) ----------
// 키 쌍(ECDH P-256)을 휴대폰에서 만들고, 개인키는 비밀번호(PBKDF2)로 잠가 보관.
// 채점 쪽은 공개키로만 결과를 잠가(results/YYYYMMDD.enc.json) 올리므로, 비밀번호 없이는 아무도 못 읽음.
const KEYSTORE = 'toeic-key-v1', ENC = new TextEncoder(), DEC = new TextDecoder();
const b64 = buf => { let s = ''; for (const c of new Uint8Array(buf)) s += String.fromCharCode(c); return btoa(s); };
const ub64 = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
let RESULT = null, privKey = null;
const isPast = () => !!(INDEX && SET && INDEX.latest !== SET.id);
const readKeyRec = () => { try { return JSON.parse(localStorage.getItem(KEYSTORE) || 'null'); } catch { return null; } };
async function pwKey(pw, salt) {
  const base = await crypto.subtle.importKey('raw', ENC.encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256'}, base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}
async function createKeys(pw) {
  const kp = await crypto.subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
  const pub = await crypto.subtle.exportKey('raw', kp.publicKey), pk = await crypto.subtle.exportKey('pkcs8', kp.privateKey);
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await pwKey(pw, salt), pk);
  const rec = {v: 1, pub: b64(pub), salt: b64(salt), iv: b64(iv), ct: b64(ct)};
  localStorage.setItem(KEYSTORE, JSON.stringify(rec));
  return rec;
}
async function unlockKey(pw, rec, keep) {
  rec = rec || readKeyRec();
  const pk = await crypto.subtle.decrypt({name: 'AES-GCM', iv: ub64(rec.iv)}, await pwKey(pw, ub64(rec.salt)), ub64(rec.ct));
  privKey = await crypto.subtle.importKey('pkcs8', pk, {name: 'ECDH', namedCurve: 'P-256'}, false, ['deriveBits']);
  if (keep) await putRec('__privkey__', privKey);
}
async function decryptEnvelope(env) {
  const epk = await crypto.subtle.importKey('raw', ub64(env.epk), {name: 'ECDH', namedCurve: 'P-256'}, false, []);
  const bits = await crypto.subtle.deriveBits({name: 'ECDH', public: epk}, privKey, 256);
  const hk = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  const aes = await crypto.subtle.deriveKey({name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: ENC.encode('toeic-results-v1')}, hk, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  return JSON.parse(DEC.decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: ub64(env.iv)}, aes, ub64(env.ct))));
}
const pubText = rec => 'toeic-pub-v1:' + rec.pub;
const backupText = rec => 'toeic-key-v1:' + btoa(JSON.stringify(rec));
async function copy(text, okMsg) {
  try { await navigator.clipboard.writeText(text); resNote(okMsg); }
  catch { resNote('복사하지 못했어요. 아래 글을 길게 눌러 복사해 주세요.'); $('resBody').insertAdjacentHTML('beforeend', `<textarea readonly>${esc(text)}</textarea>`); }
}
const resNote = t => { $('resBody').querySelector('.msg')?.remove(); $('resBody').insertAdjacentHTML('beforeend', `<div class="msg">${esc(t)}</div>`); };

async function loadResult() {
  RESULT = null;
  if (!SET || !privKey) return;
  try {
    const r = await fetch(`results/${encodeURIComponent(SET.id)}.enc.json`, {cache: 'no-cache'});
    if (r.ok) RESULT = await decryptEnvelope(await r.json());
  } catch (e) { RESULT = {error: true}; }
}
function renderRes() {
  const rec = readKeyRec(), B = $('resBody');
  if (!rec) {
    B.innerHTML = `<p class="hint">점수와 내 답 받아쓰기는 비밀번호로 잠가서 저장해요. 먼저 이 휴대폰에서 쓸 비밀번호를 정해 주세요. 비밀번호는 Claude에게도 보내지 않고, 잊으면 결과를 다시 열 수 없어요.</p>
      <div class="stack"><input type="password" id="pw1" autocomplete="new-password" placeholder="새 비밀번호 (8자 이상)"><input type="password" id="pw2" autocomplete="new-password" placeholder="비밀번호 다시 입력"><button id="mkKey">잠금 만들기</button></div>
      <details class="ans"><summary>다른 휴대폰에서 만든 잠금 가져오기</summary><div class="stack"><textarea id="bk" placeholder="백업 코드 붙여 넣기"></textarea><input type="password" id="pw3" autocomplete="current-password" placeholder="그때 정한 비밀번호"><button class="sec" id="restore">가져오기</button></div></details>`;
    return;
  }
  if (!privKey) {
    B.innerHTML = `<p class="hint">비밀번호를 넣으면 이 세트의 점수와 피드백을 볼 수 있어요.</p>
      <div class="stack"><input type="password" id="pwU" autocomplete="current-password" placeholder="비밀번호"><label class="hint"><input type="checkbox" id="keep" checked> 이 휴대폰에서는 계속 열어 두기</label><button id="unlock">잠금 풀기</button></div>
      <div class="row" style="margin-top:8px"><button class="sec" id="cpPub">공개키 복사</button><button class="sec" id="cpBk">백업 코드 복사</button></div>`;
    return;
  }
  let h = '';
  if (!RESULT) h = `<p class="hint">${esc(SET ? SET.date : '')} 세트는 아직 채점 결과가 없어요. 녹음을 드라이브에 올리고 Claude 채널에 "올렸어"라고 보내면, 채점이 끝난 뒤 여기에 보여요.</p>`;
  else if (RESULT.error) h = '<p class="msg err">결과를 열지 못했어요. 이 휴대폰의 잠금과 다른 공개키로 잠긴 결과일 수 있어요.</p>';
  else {
    h = `<div class="res-head">예상 ${esc(RESULT.score_low)}~${esc(RESULT.score_high)}점 · 레벨 ${esc(RESULT.level)}</div><div class="tag">${esc(RESULT.basis || '')}</div>`;
    if (RESULT.summary) h += `<p class="fb">${esc(RESULT.summary)}</p>`;
    if (RESULT.pronunciation) h += `<p class="fb"><b>발음</b> ${esc(RESULT.pronunciation)}</p>`;
    if (RESULT.fluency) h += `<p class="fb"><b>유창성</b> ${esc(RESULT.fluency)}</p>`;
    h += '<p class="hint">문항별 점수와 피드백은 아래 "녹음 확인과 제출"에 함께 보여요.</p>';
  }
  h += `<div class="row" style="margin-top:8px"><button class="sec" id="cpPub">공개키 복사</button><button class="sec" id="cpBk">백업 코드 복사</button><button class="sec" id="lock">잠그기</button></div>`;
  B.innerHTML = h;
}
async function refreshResult() { await loadResult(); renderRes(); renderLists(); }
document.addEventListener('click', async e => {
  const id = e.target.id;
  if (id === 'mkKey') {
    const a = $('pw1').value, b = $('pw2').value;
    if (a.length < 8) return resNote('비밀번호는 8자 이상으로 정해 주세요.');
    if (a !== b) return resNote('두 비밀번호가 달라요.');
    e.target.disabled = true;
    const rec = await createKeys(a); await unlockKey(a, rec, true);
    renderRes();
    resNote('잠금을 만들었어요. "공개키 복사"를 눌러 Claude 토익스피킹 채널에 붙여 넣어 주세요. "백업 코드"도 따로 보관해 두면 휴대폰을 바꿔도 결과를 열 수 있어요.');
  } else if (id === 'unlock') {
    try { await unlockKey($('pwU').value, null, $('keep').checked); await refreshResult(); }
    catch { resNote('비밀번호가 맞지 않아요.'); }
  } else if (id === 'restore') {
    try {
      const rec = JSON.parse(atob($('bk').value.trim().replace(/^toeic-key-v1:/, '')));
      await unlockKey($('pw3').value, rec, true);
      localStorage.setItem(KEYSTORE, JSON.stringify(rec)); await refreshResult();
    } catch { resNote('백업 코드나 비밀번호가 맞지 않아요.'); }
  } else if (id === 'cpPub') { copy(pubText(readKeyRec()), '공개키를 복사했어요. Claude 토익스피킹 채널에 붙여 넣어 주세요.'); }
  else if (id === 'cpBk') { copy(backupText(readKeyRec()), '백업 코드를 복사했어요. 비밀번호와 따로, 안전한 곳에 보관해 주세요.'); }
  else if (id === 'lock') { privKey = null; RESULT = null; await delRec('__privkey__'); renderRes(); renderLists(); }
});
async function restoreKept() {
  try { const k = await tx('readonly', st => st.get('__privkey__')); if (k) privKey = k; } catch {}
}

// ---------- 지난 문제 ----------
let INDEX = null;
async function renderPast() {
  const ids = (INDEX && (INDEX.sets && INDEX.sets.length ? INDEX.sets : [INDEX.latest])) || [];
  const sorted = [...new Set(ids)].filter(Boolean);
  $('plist').innerHTML = sorted.map(id => `<li data-set="${esc(id)}" class="${SET && SET.id === id ? 'cur' : ''}"><span>${esc(id.slice(0, 4) + '-' + id.slice(4, 6) + '-' + id.slice(6, 8))} <span class="tag" data-n="${esc(id)}"></span></span>
    <button class="sec" data-open="${esc(id)}">${SET && SET.id === id ? '지금 세트' : '이 세트 풀기'}</button></li>`).join('') || '<li class="hint">아직 지난 문제가 없어요.</li>';
  for (const id of sorted) {
    getSet(id).then(s => { const t = [...document.querySelectorAll('[data-n]')].find(x => x.dataset.n === id); if (t) t.textContent = s.items.length === 11 ? '11문항 실전' : `유형별 ${s.items.length}문항`; }).catch(() => {});
  }
}
const setCache = {};
const getSet = id => setCache[id] || (setCache[id] = fetch(`sets/${encodeURIComponent(id)}.json`, {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }));
async function loadSet(id) {
  const s = await getSet(id);
  SET = Object.assign({}, s, {id: s.id || id});
  await loadRecs(); await loadResult(); renderLists(); renderPast(); renderRes();
}
document.addEventListener('click', e => {
  const id = e.target.dataset && e.target.dataset.open;
  if (!id || (SET && SET.id === id)) return;
  loadSet(id).then(() => { scrollTo({top: 0, behavior: 'smooth'}); }).catch(() => msg('그 세트를 불러오지 못했어요.', true));
});

// ---------- 문제 세트 ----------
(async () => {
  try {
    INDEX = await (await fetch('sets/index.json', {cache: 'no-cache'})).json();
    await restoreKept();
    await loadSet(INDEX.latest);
  } catch (e) { $('sub').textContent = '문제를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'; renderGrass(); return; }
  renderGrass();
})();
}
