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
const fname = (it, r) => `${mmdd()}_${it.key}.${extOf(r ? r.type : '')}`;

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
  if (it.part === 2) h += sceneSVG(it.scene) || `<div class="passage" style="font-size:16px">${esc(it.sceneText)}</div>`;
  if (it.part === 2 && it.scene) h += `<details><summary>장면 설명 보기</summary><p class="hint">${esc(it.sceneText)}</p></details>`;
  if (it.part === 4) h += infoHTML();
  if (it.ctx && it.part === 3) h += `<p class="hint">${esc(it.ctx)}</p>`;
  if (it.q && !(it.part === 4 && phase === 'read')) h += `<div class="qtext">${esc(it.q)}</div>`;
  return h;
}


function renderLists() {
  $('sub').textContent = `${SET.date} · ${SET.items.length === 11 ? '11문항 실전 모의고사' : `유형별 대표 ${SET.items.length}문항`} · 실제 시험 시간 그대로`;
  $('qlist').innerHTML = SET.items.map(it => `<li><span>${esc(it.title)}</span><span class="tag">준비 ${it.read ? it.read + '초 읽기 + ' : ''}${it.prep}초 · 답변 ${it.ans}초</span></li>`).join('');
  $('from').innerHTML = '<option value="">문항 골라서 시작</option>' + SET.items.map((it, i) => `<option value="${i}">${esc(it.title)}부터</option>`).join('');
  $('rlist').innerHTML = SET.items.map((it, i) => {
    const r = recs[it.key];
    return `<li><div style="flex:1 1 220px"><div>${esc(it.title)}</div><div class="tag">${esc(fname(it, r))}</div>${r ? `<audio controls preload="none" src="${URL.createObjectURL(r)}"></audio>` : ''}</div>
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
function say(text, sig) {
  if (!text || sig.aborted) return Promise.resolve();
  if (!('speechSynthesis' in window)) return wait(Math.max(3, text.split(/\s+/).length * 0.4), sig, '질문 읽기');
  return new Promise(res => {
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 0.95; if (voice) u.voice = voice;
      const guard = setTimeout(res, text.split(/\s+/).length * 700 + 4000);
      u.onend = u.onerror = () => { clearTimeout(guard); res(); };
      sig.addEventListener('abort', () => { speechSynthesis.cancel(); res(); }, {once: true});
      skipNow = () => { speechSynthesis.cancel(); res(); };
      speechSynthesis.speak(u);
    } catch { res(); }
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
  if (!stream) {
    try { stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}}); }
    catch (e) {
      $('modeHint').textContent = '마이크를 쓸 수 없어요. 주소창 왼쪽 자물쇠 아이콘 → 권한에서 마이크를 허용한 뒤 다시 시작해 주세요.';
      $('modeHint').className = 'msg err'; return;
    }
  }
  runFrom(i, only);
}
$('start').onclick = () => begin(0);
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

// ---------- 지난 문제 ----------
let INDEX = null;
async function renderPast() {
  const ids = (INDEX && (INDEX.sets && INDEX.sets.length ? INDEX.sets : [INDEX.latest])) || [];
  const sorted = [...new Set(ids)].filter(Boolean).sort().reverse();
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
  await loadRecs(); renderLists(); renderPast();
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
    await loadSet(INDEX.latest);
  } catch (e) { $('sub').textContent = '문제를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'; renderGrass(); return; }
  renderGrass();
})();
}
