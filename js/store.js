/* ===== 데이터 저장소 ===== */
const KEY = 'moneyfit.v1';

const DEFAULT_CATEGORIES = [
  // 지출
  { id: 'c_food', name: '식비', type: 'expense', icon: '🍚', color: '#e8734a' },
  { id: 'c_cafe', name: '카페/간식', type: 'expense', icon: '☕', color: '#c08457' },
  { id: 'c_trans', name: '교통/차량', type: 'expense', icon: '🚌', color: '#4a8fe0' },
  { id: 'c_home', name: '주거/통신', type: 'expense', icon: '🏠', color: '#6d7ce0' },
  { id: 'c_life', name: '생활용품', type: 'expense', icon: '🧻', color: '#7fa25c' },
  { id: 'c_health', name: '의료/건강', type: 'expense', icon: '💊', color: '#4fb3a1' },
  { id: 'c_fun', name: '문화/여가', type: 'expense', icon: '🎬', color: '#b166cc' },
  { id: 'c_shop', name: '쇼핑/의류', type: 'expense', icon: '🛍️', color: '#e0699b' },
  { id: 'c_edu', name: '교육/자기계발', type: 'expense', icon: '📚', color: '#4a9ac4' },
  { id: 'c_gift', name: '경조사/선물', type: 'expense', icon: '🎁', color: '#d4646d' },
  { id: 'c_travel', name: '여행/숙박', type: 'expense', icon: '✈️', color: '#3fa9c9' },
  { id: 'c_pet', name: '반려동물', type: 'expense', icon: '🐾', color: '#b08a4f' },
  { id: 'c_insu', name: '보험/세금', type: 'expense', icon: '🧾', color: '#7d8896' },
  { id: 'c_fee', name: '수수료/이자', type: 'expense', icon: '🏦', color: '#8a7fa8' },
  { id: 'c_etc_e', name: '기타 지출', type: 'expense', icon: '📦', color: '#98a0a8' },
  // 수입
  { id: 'i_salary', name: '급여', type: 'income', icon: '💼', color: '#2f9e7a' },
  { id: 'i_bonus', name: '상여/보너스', type: 'income', icon: '🎉', color: '#3fb08a' },
  { id: 'i_side', name: '부수입', type: 'income', icon: '💡', color: '#5cbf9a' },
  { id: 'i_pocket', name: '용돈', type: 'income', icon: '👛', color: '#79c9a8' },
  { id: 'i_interest', name: '이자/배당', type: 'income', icon: '🪙', color: '#c9a83f' },
  { id: 'i_refund', name: '환급/환불', type: 'income', icon: '↩️', color: '#7f9fc4' },
  { id: 'i_sell', name: '중고판매', type: 'income', icon: '🏷️', color: '#9fb04f' },
  { id: 'i_etc', name: '기타 수입', type: 'income', icon: '➕', color: '#98a0a8' },
];

// value: 값이 오르내려서 금액을 가끔 고치는 자산에서 그 금액을 부르는 말, basis: 거기에 들인 돈을 부르는 말
const ACCT_TYPES = {
  cash:    { name: $t('통장·현금'),   group: $t('통장·현금') },
  point:   { name: $t('페이·포인트'), group: $t('통장·현금') },
  save:    { name: $t('예금·적금'),   group: $t('예금·적금') },
  invest:  { name: $t('주식·펀드'),   group: $t('주식·펀드'), value: $t('평가금액'), basis: $t('원금'), sell: $t('주식 매도'), lots: true },
  bond:    { name: $t('채권'),        group: $t('채권'),      value: $t('평가금액'), basis: $t('산 금액'), sell: $t('채권 매도') },
  estate:  { name: $t('부동산'),      group: $t('부동산'),    value: $t('시세'), basis: $t('산 가격'), sell: $t('부동산 매도') },
  pension: { name: $t('연금'),        group: $t('연금'),      value: $t('평가금액'), basis: $t('넣은 돈'), sell: $t('연금 정리'), lots: true },
  other:   { name: $t('기타 자산'),   group: $t('기타 자산'), value: $t('평가금액'), basis: $t('산 가격'), sell: $t('자산 매도') },
  debt:    { name: $t('카드 대금·빚'), group: $t('갚을 돈') },
};

const PALETTE = ['#7c6cf0','#e2789b','#2fa78c','#3d6ee0','#dfa42c','#e8734a','#5d8a4a','#b166cc','#4fb3a1','#d4646d','#8a7fa8','#c08457'];

const DEFAULT_SETTINGS = {
  fs: 'm',                // 글자 크기 m | l | xl
  wood: 'birch',          // 테마 (app.js의 THEMES)
  hello: 2,               // 앱을 열 때 시작 화면 2 = 늘 | 1 = 하루에 한 번 | 0 = 보지 않기
  weekStart: 1,           // 1 = 월요일
  monthStartDay: 1,       // 급여일 기준 월 시작일
  showKorean: true,       // 금액 한글 읽기
  hideAmounts: false,
  budgetTotal: 0,
  base: 'KRW',            // 기본 화폐. 바꿀 때는 setBase를 쓴다 (환율과 지난 기록도 함께 바뀐다)
  budView: 'left',        // 카테고리별 예산에서 left 남은 금액, used 지출한 금액
  begun: false,           // 첫 화면의 '시작하기'를 눌렀는지
  favs: [],               // 즐겨찾기한 기록 이름 [{k: 종류, n: 메모}]. 고칠 때는 새 배열로 바꾼다
  reminderDays: 14,       // 평가 갱신 알림 기준
  backupDays: 14,         // 백업 알림 기준 (0 = 끔)
  lastBackup: null,       // 마지막으로 백업한 날 (파일이든 구글이든)
  gAt: null,              // 마지막으로 구글 드라이브에 백업한 시각
  backupSnooze: null,     // 이 날까지 백업 알림을 쉰다
  homeSnooze: null,       // 아이폰: 홈 화면에 추가하라는 알림을 이 날까지 쉰다
  catSet: false,          // 맨 끝에 붙던 카테고리를 제자리로 옮겼는지 (2.4.4)
  catMine: null,          // 카테고리 순서를 직접 정한 종류 { expense: true }. 2.4.3보다 옛 기록을 처음 열 때만 본다 (settleCats)
  refundAsked: false,     // 옛 환급 기록을 옮길지 물어봤는지
  sample: false,          // 예시 데이터를 보고 있는지
};

const Store = (() => {
  let db = null;
  const listeners = [], externals = [], failures = [];

  function blank() {
    return {
      version: 2,
      accounts: [],
      txs: [],
      categories: DEFAULT_CATEGORIES.map(c => ({ ...c })),
      rates: { KRW: 1 },                 // 1단위가 기본 화폐로 얼마인지 (현재)
      rateHistory: [],                   // {date, code, rate}
      budgets: {},                       // categoryId -> 월 예산(기본 화폐)
      recurring: [],                     // 고정 지출·수입 규칙
      goals: [],                         // 목표 {id, name, amount, src: 'total'|계좌, base, start, due, done}
      settings: { ...DEFAULT_SETTINGS },
      createdAt: U.today(),
    };
  }
  // 빠진 항목을 기본값으로 채운다 (옛 버전 데이터·백업 공통)
  function normalize(d) {
    const b = blank();
    for (const k of Object.keys(b)) if (d[k] === undefined || (d[k] === null && b[k] !== null)) d[k] = b[k];
    d.settings = { ...DEFAULT_SETTINGS, ...d.settings };
    if (!d.rates.KRW) d.rates.KRW = 1;
    delete d.books;                    // 장부 목록은 기록 안에 두지 않는다
    if (!['m', 'l', 'xl'].includes(d.settings.fs)) d.settings.fs = 'm';
    d.accounts.forEach(a => {
      if (a.term) a.term = Term.clean(a.term); if (a.bond) a.bond = Bond.clean(a.bond);
      if (a.stocks) a.stocks = Array.isArray(a.stocks) ? a.stocks.filter(x => x && okId(x.id)).map(x => ({ id: String(x.id), name: String(x.name || $t('종목')).slice(0, 40) })) : [];
      if (a.est) a.est = { kind: a.est.kind === 'deposit' ? 'deposit' : 'own', end: /^\d{4}-\d{2}-\d{2}$/.test(a.est.end) ? a.est.end : null, loans: Array.isArray(a.est.loans) ? a.est.loans.filter(okId).map(String) : [] };
    });
    d.version = 2;
    return d;
  }

  /* ===== 저장소 =====
     기본은 IndexedDB(용량이 넉넉함). 쓸 수 없는 환경에서만 localStorage로 돌아간다.
     1.0의 localStorage 데이터는 처음 열 때 한 번 옮기고, 원본은 BAK 이름으로 남겨 둔다. */
  const BAK = KEY + '.bak', BROKEN = KEY + '.broken';
  let backend = 'ls', idb = null, rev = 0, channel = null, notice = null, snapInfo = null;
  let dirty = false, writing = null, lastError = null, saveTimer = null;
  let touched = new Set(), removed = new Set(), metaDirty = false, replaceAll = false;

  /* ===== 장부 =====
     장부마다 계좌·기록·카테고리·예산을 통째로 나눠 둔다. 처음 쓰던 장부는 'db' 자리에 그대로 있고, 나머지는 'db:번호' 자리에 따로 저장한다.
     books가 null이면 장부를 나눈 적이 없는 것이고, 2.0과 똑같이 움직인다 */
  const SHARED = ['base', 'fs', 'hello', 'showKorean', 'hideAmounts', 'weekStart', 'backupDays', 'lastBackup', 'gAt', 'backupSnooze', 'homeSnooze'];      // 모든 장부가 함께 쓰는 설정
  let book = 'main', books = null, others = {}, foreign = [], wipe = false, quiet = false;
  const dbKey = id => (id === 'main' ? 'db' : 'db:' + id), metaKey = id => (id === 'main' ? 'meta' : 'meta:' + id);
  const pickShared = s => Object.fromEntries(SHARED.map(k => [k, s[k]]));
  const okId = x => /^[\w.:-]{1,80}$/.test(String(x));
  function cleanBooks(b) {
    if (!b || !Array.isArray(b.list)) return null;
    const list = b.list.filter(x => x && okId(x.id)).map(x => ({ id: String(x.id), name: String(x.name || $t('장부')).slice(0, 20), at: x.at || null })); if (!list.length) return null;
    return { v: 1, active: list.some(x => x.id === b.active) ? b.active : list[0].id, list, shared: b.shared || {} };
  }
  function applyShared() { if (books && db) SHARED.forEach(k => { if (books.shared[k] !== undefined) db.settings[k] = books.shared[k]; }); }
  function swap(id, d, r) { book = id; db = normalize(d); rev = r; touched = new Set(); removed = new Set(); metaDirty = replaceAll = false; applyShared(); invalidate(); }

  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const lsDel = k => { try { localStorage.removeItem(k); } catch (e) { /* 무시 */ } };

  function openIDB() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('moneyfit', 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv'); };
      r.onsuccess = () => { const d = r.result; d.onclose = () => { idb = null; }; d.onversionchange = () => { d.close(); idb = null; }; res(d); };
      r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked'));
    });
  }
  async function conn() { if (!idb) idb = await openIDB(); return idb; }
  async function idbGet(keys) {
    const d = await conn();
    return new Promise((res, rej) => {
      const t = d.transaction('kv', 'readonly'), os = t.objectStore('kv');
      const rs = keys.map(k => os.get(k));
      t.oncomplete = () => res(rs.map(r => r.result)); t.onerror = t.onabort = () => rej(t.error);
    });
  }
  async function idbPut(entries) {
    const d = await conn();
    return new Promise((res, rej) => {
      const t = d.transaction('kv', 'readwrite'), os = t.objectStore('kv');
      entries.forEach(([k, v]) => v === undefined ? os.delete(k) : os.put(v, k));
      t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error || new Error($t('저장 실패')));
    });
  }

  function loadLS() {
    backend = 'ls';
    const raw = lsGet(KEY) || lsGet(BAK);
    try { db = normalize(raw ? JSON.parse(raw) : blank()); }
    catch (e) { lsSet(BROKEN, raw); db = blank(); notice = 'broken'; }
    invalidate();
  }
  async function load() {
    if (typeof indexedDB === 'undefined' || !indexedDB) { loadLS(); return; }
    try {
      const [meta, stored, info, snap, bk] = await idbGet(['meta', 'db', 'info', 'snapshot', 'books']);
      backend = 'idb'; rev = (meta && meta.rev) || 0; books = cleanBooks(bk);
      snapInfo = snap ? { at: snap.at, count: snapCount(snap) } : null;
      const noMain = !!books && !books.list.some(x => x.id === 'main'), raw = noMain ? null : lsGet(KEY); let legacy = null;
      if (raw) { try { legacy = JSON.parse(raw); } catch (e) { lsSet(BROKEN, raw); lsDel(KEY); notice = 'broken'; } }
      if (noMain) { /* 처음 장부를 지웠다. 아래에서 남은 장부를 연다 */ } else if (stored) {
        db = normalize(stored); invalidate();
        if (legacy) {     // 옮긴 뒤에도 1.0 화면이 켜져 있었다면 그때 쓴 기록만 더한다
          const have = new Set(db.txs.map(t => t.id)), since = (info && info.migratedAt) || 0;
          const extra = (legacy.txs || []).filter(t => !have.has(t.id) && (t.createdAt || 0) > since);
          extra.forEach(t => { db.txs.push(t); touched.add(t.id); });
          if (extra.length) { invalidate(); await commit(); }
          lsDel(KEY);
        }
      } else if (legacy) {
        db = normalize(legacy); invalidate(); replaceAll = true;
        await idbPut([['info', { migratedAt: Date.now() }]]);
        await commit();                       // 새 저장소에 확실히 쓴 다음에만 옛 자리를 정리
        lsDel(KEY); lsSet(BAK, raw);
      } else {
        const bak = lsGet(BAK);
        if (bak) { try { db = normalize(JSON.parse(bak)); notice = 'bak'; replaceAll = true; invalidate(); await commit(); } catch (e) { db = blank(); } }
        else db = blank();
        invalidate();
      }
      if (books && (noMain || books.active !== 'main')) { const id = books.active, [m, d] = await idbGet([metaKey(id), dbKey(id)]); swap(id, d || blank(), (m && m.rev) || 0); }
      applyShared();
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('moneyfit');
        channel.onmessage = () => { sync(); };
      }
    } catch (e) { loadLS(); }
  }

  // 다른 창에서 먼저 저장했다면, 내가 바꾼 것만 얹어서 합친다
  function merge(theirs, mine) {
    if (replaceAll) return mine;
    normalize(theirs);
    const mix = (a, b) => {
      const mineBy = new Map(b.map(x => [x.id, x])), seen = new Set(), out = [];
      a.forEach(x => { seen.add(x.id); if (removed.has(x.id)) return; out.push(touched.has(x.id) && mineBy.has(x.id) ? mineBy.get(x.id) : x); });
      b.forEach(x => { if (!seen.has(x.id) && touched.has(x.id)) out.push(x); });
      return out;
    };
    const base = metaDirty ? mine : theirs;
    return { ...base, accounts: mix(theirs.accounts, mine.accounts), txs: mix(theirs.txs, mine.txs) };
  }
  async function writeOnce() {
    const d = await conn(), jobs = foreign, clean = wipe, done = {}; foreign = []; wipe = false;
    return new Promise((res, rej) => {
      const t = d.transaction('kv', 'readwrite', { durability: 'strict' }), os = t.objectStore('kv'), kD = dbKey(book), kM = metaKey(book);
      const shared = books && (metaDirty || replaceAll) ? pickShared(db.settings) : null;
      let next = 0, merged = false;
      const put = cur => { next = Math.max(cur, rev) + 1; os.put(db, kD); os.put({ rev: next, savedAt: Date.now() }, kM); touched = new Set(); removed = new Set(); metaDirty = false; replaceAll = false;
        if (clean) { const r = os.getAllKeys(); r.onsuccess = () => r.result.forEach(k => { if (k !== kD && k !== kM && /^(books|snapshot|(db|meta)(:.*)?)$/.test(k)) os.delete(k); }); }
        else if (shared) { const r = os.get('books'); r.onsuccess = () => { if (r.result) os.put({ ...r.result, shared }, 'books'); }; }
        runJobs(os, clean ? [] : jobs, done); };
      const undo = { touched, removed, metaDirty, replaceAll };
      const g = os.get(kM);
      g.onsuccess = () => {
        const cur = (g.result && g.result.rev) || 0;
        if (cur === rev) { put(cur); return; }
        const q = os.get(kD);
        q.onsuccess = () => { if (q.result) { db = merge(q.result, db); merged = true; invalidate(); } put(cur); };
      };
      t.oncomplete = () => { rev = next; if (shared && books) books.shared = shared; Object.assign(others, done); if (channel) channel.postMessage(rev); if (merged) externals.forEach(f => f()); res(); };
      t.onerror = t.onabort = () => {
        undo.touched.forEach(x => touched.add(x)); undo.removed.forEach(x => removed.add(x));
        metaDirty = metaDirty || undo.metaDirty; replaceAll = replaceAll || undo.replaceAll; foreign = jobs.concat(foreign); wipe = wipe || clean;
        rej(t.error || new Error($t('저장 실패')));
      };
    });
  }
  // 다른 장부에 할 일을 같은 저장 안에서 처리한다. 하나라도 실패하면 이 장부의 변경까지 함께 되돌아간다
  function runJobs(os, jobs, done) {
    const by = new Map(); jobs.forEach(j => { if (!by.has(j.id)) by.set(j.id, []); by.get(j.id).push(j.fn); });
    by.forEach((fns, id) => {
      const g = os.get(dbKey(id));
      g.onsuccess = () => {
        if (!g.result) return;                       // 그 사이 지운 장부
        const x = normalize(g.result); fns.forEach(f => f(x)); os.put(x, dbKey(id)); done[id] = x;
        const m = os.get(metaKey(id)); m.onsuccess = () => { os.put({ rev: ((m.result && m.result.rev) || 0) + 1, savedAt: Date.now() }, metaKey(id)); };
      };
    });
  }
  const later = (id, fn) => { if (id !== book) foreign.push({ id, fn }); };
  async function drain() {
    while (dirty) {
      dirty = false;
      try { await writeOnce(); }
      catch (e) { idb = null; try { await writeOnce(); } catch (e2) { dirty = true; throw e2; } }   // 연결이 끊겼을 수 있으니 한 번 더
    }
  }
  function writeLS() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); lastError = null; dirty = false; }
    catch (e) { lastError = e; failures.forEach(f => f(e)); }
  }
  function commit() {
    dirty = true;
    if (backend === 'ls') { clearTimeout(saveTimer); writeLS(); return lastError ? Promise.reject(lastError) : Promise.resolve(); }
    if (!writing) {
      writing = Promise.resolve().then(drain).then(() => { lastError = null; }, e => { lastError = e; failures.forEach(f => f(e)); throw e; });
      const done = () => { writing = null; if (dirty && !lastError) commit().catch(() => {}); };
      writing.then(done, done);
    }
    return writing;
  }
  function put(immediate) {
    invalidate(); if (quiet) return;
    if (backend === 'ls' && !immediate) { dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(writeLS, 0); }
    else commit().catch(() => {});
    listeners.forEach(f => f());
  }
  // 설정·카테고리·예산처럼 목록이 아닌 것을 바꿨을 때
  function save(immediate) { metaDirty = true; put(immediate); }
  // 지금까지의 변경이 실제로 저장될 때까지 기다린다. 실패하면 reject
  function flush() { return writing || (dirty ? commit() : lastError ? Promise.reject(lastError) : Promise.resolve()); }

  // 다른 창에서 바뀐 내용 가져오기
  async function sync() {
    if (backend !== 'idb' || dirty || writing) return;
    try {
      const [meta, bk] = await idbGet([metaKey(book), 'books']); if (dirty || writing) return;
      const b2 = cleanBooks(bk), moved = JSON.stringify(b2 && [b2.list, b2.shared]) !== JSON.stringify(books && [books.list, books.shared]);
      if (moved) { books = b2 && { ...b2, active: b2.list.some(x => x.id === book) ? book : b2.active }; }
      const id = !books ? 'main' : books.list.some(x => x.id === book) ? book : books.active;     // 보던 장부를 다른 창에서 지웠으면 남은 장부를 연다
      if (id !== book || (meta && meta.rev !== rev)) {
        const [m2, d2] = await idbGet([metaKey(id), dbKey(id)]);
        if (dirty || writing || !d2) return;
        swap(id, d2, (m2 && m2.rev) || 0);
      } else if (!moved) { await refreshOthers(); return; }
      applyShared(); await refreshOthers(); externals.forEach(f => f());
    } catch (e) { idb = null; }
  }

  /* ----- 장부 열기·만들기·지우기 ----- */
  const bookList = () => (books ? books.list : [{ id: 'main', name: $t('개인') }]);
  const bookOf = id => bookList().find(x => x.id === id) || null;
  async function refreshOthers() {
    const ids = bookList().map(x => x.id).filter(x => x !== book); if (!ids.length || backend !== 'idb') { others = {}; return; }
    const ds = await idbGet(ids.map(dbKey)), o = {}; ids.forEach((id, i) => { if (ds[i]) o[id] = normalize(ds[i]); }); others = o;
  }
  // 'books' 자리를 읽고 고쳐 쓴다. fn(books, os)에서 장부 자체도 함께 쓰거나 지울 수 있다
  async function editBooks(fn) {
    const d = await conn();
    return new Promise((res, rej) => {
      const t = d.transaction('kv', 'readwrite', { durability: 'strict' }), os = t.objectStore('kv'), g = os.get('books'); let next = null;
      g.onsuccess = () => { next = cleanBooks(g.result) || { v: 1, active: book, list: [{ id: book, name: $t('개인'), at: U.today() }], shared: pickShared(db.settings) }; fn(next, os); os.put(next, 'books'); };
      t.oncomplete = () => { books = next; if (channel) channel.postMessage('books'); res(); }; t.onerror = t.onabort = () => rej(t.error || new Error($t('저장 실패')));
    });
  }
  async function openBook(id) {
    if (id === book) return;
    let m, d; do { await flush(); [m, d] = await idbGet([metaKey(id), dbKey(id)]); } while (dirty || writing);      // 앞 장부가 다 저장된 뒤에만 바꾼다
    if (!d) throw new Error($t('없는 장부'));
    swap(id, d, (m && m.rev) || 0); await editBooks(b => { b.active = id; }); await refreshOthers();
  }
  async function createBook({ name, categories, wood, first, data }) {
    await flush();
    const id = U.uid('b'), d = data || blank(); if (categories) d.categories = categories.map(c => ({ ...c }));
    if (!data) { d.rates = { ...db.rates }; d.rateHistory = db.rateHistory.map(h => ({ ...h })); }
    d.settings = { ...d.settings, ...pickShared(db.settings), ...(wood ? { wood } : {}) };
    await editBooks((b, os) => { const me = b.list.find(x => x.id === book); if (first && me) me.name = first; b.list.push({ id, name, at: U.today() }); os.put(d, dbKey(id)); os.put({ rev: 1, savedAt: Date.now() }, metaKey(id)); });
    await openBook(id); return id;
  }
  const renameBook = (id, name) => editBooks(b => { const x = b.list.find(y => y.id === id); if (x) x.name = name; });
  async function removeBook(id) {
    const left = bookList().filter(x => x.id !== id); if (!left.length) throw new Error($t('마지막 장부'));
    if (id === book) await openBook(left[0].id);
    await editBooks((b, os) => { b.list = b.list.filter(x => x.id !== id); os.delete(dbKey(id)); os.delete(metaKey(id)); }); await refreshOthers();
  }
  // 잠깐 다른 장부를 펼쳐 계산한다. 저장은 하지 않는다
  function withBook(d, fn) {
    const k = [db, touched, removed, metaDirty, quiet]; db = d; touched = new Set(); removed = new Set(); quiet = true; invalidate();
    try { return fn(); } finally { [db, touched, removed, metaDirty, quiet] = k; invalidate(); }
  }
  // 열지 않은 장부를 고친다 (밀린 고정 지출, 나무 색)
  function tend(id, fn) { later(id, d => withBook(d, () => fn(d))); return commit(); }

  /* ----- 장부 사이의 이동 -----
     양쪽 장부에 kind 'move' 기록이 하나씩 생기고 peer로 서로를 가리킨다. amount는 나간 돈이면 음수. 수입·지출이 아니다 */
  function sendTo(to, acctId, p) {
    const a = account(p.accountId), od = others[to], b = od && od.accounts.find(x => x.id === acctId); if (!a || !b) return null;
    const id = U.uid('t'), id2 = U.uid('t'), at = Date.now(), inAmt = p.toAmount != null ? p.toAmount : p.amount, r2 = b.currency === baseCur() ? 1 : b.currency === a.currency ? p.rate : (od.rates[b.currency] || rate(b.currency) || 1);
    const twin = { id: id2, date: p.date, kind: 'move', amount: inAmt, currency: b.currency, rate: r2, krw: inAmt * r2, accountId: b.id, toAccountId: null, toAmount: null, categoryId: null, memo: p.memo || '', createdAt: at, peer: { book, name: bookOf(book).name, acct: a.id, acctName: a.name, tx: id } };
    later(to, d => { d.txs.push({ ...twin }); });
    return addTx({ id, date: p.date, kind: 'move', amount: -p.amount, currency: a.currency, rate: p.rate, accountId: a.id, memo: p.memo || '', createdAt: at, ...(p.seq != null ? { seq: p.seq } : {}), peer: { book: to, name: bookOf(to).name, acct: b.id, acctName: b.name, tx: id2 } });
  }
  // 한쪽을 고치면 반대쪽도 함께 고친다. mine, theirs는 부호 없는 금액
  function updateMove(id, { date, mine, theirs, memo }) {
    const t = tx(id); if (!t || !t.peer) return; const s = t.amount < 0 ? -1 : 1, p = t.peer;
    later(p.book, d => { const x = d.txs.find(y => y.id === p.tx); if (x) { x.date = date; x.memo = memo; x.amount = -s * theirs; x.krw = x.amount * (x.rate || 1); } });
    updateTx(id, { date, memo, amount: s * mine });
  }
  const twinOf = t => { const d = t.peer && others[t.peer.book]; return (d && d.txs.find(x => x.id === t.peer.tx)) || null; };
  // 계좌를 기록과 함께 다른 장부로 옮긴다. 남는 계좌와 주고받은 이체는 장부 사이의 이동으로 바꾼다
  function moveAccount(id, to) {
    const a = account(id), here = bookOf(book), there = bookOf(to); if (!a || !there || to === book) return null;
    const gone = new Set(), carry = [], back = [], rt = (c, t) => (c === t.currency ? t.rate : rateAt(c, t.date)) || 1;
    db.txs.forEach(t => {
      const src = t.accountId === id, dst = t.toAccountId === id; if (!src && !dst) return;
      const o = t.kind === 'transfer' && src !== dst ? account(src ? t.toAccountId : t.accountId) : null;
      if (o) {
        const out = -t.amount, into = t.toAmount != null ? t.toAmount : t.amount, id2 = t.id + '.m', mine = src ? into : out, his = src ? out : into, r1 = rt(o.currency, t), r2 = rt(a.currency, t);
        carry.push({ ...t, id: id2, rid: undefined, kind: 'move', accountId: a.id, toAccountId: null, toAmount: null, categoryId: null, amount: his, currency: a.currency, rate: r2, krw: his * r2, peer: { book, name: here.name, acct: o.id, acctName: o.name, tx: t.id } });
        Object.assign(t, { kind: 'move', accountId: o.id, toAccountId: null, toAmount: null, categoryId: null, amount: mine, currency: o.currency, rate: r1, krw: mine * r1, peer: { book: to, name: there.name, acct: a.id, acctName: a.name, tx: id2 } }); touched.add(t.id);
        return;
      }
      gone.add(t.id);
      if (t.kind === 'move' && t.peer && t.peer.book === to) { back.push(t); return; }           // 옮긴 곳과 주고받은 돈은 그 장부 안의 이체가 된다
      if (t.kind === 'move' && t.peer) later(t.peer.book, d => { const x = d.txs.find(y => y.id === t.peer.tx); if (x && x.peer) x.peer = { ...x.peer, book: to, name: there.name }; });
      carry.push(t);
    });
    const goals = db.goals.filter(g => g.src === id), rules = db.recurring.filter(r => r.kind !== 'transfer' && r.accountId === id), cut = db.recurring.filter(r => r.kind === 'transfer' && (r.accountId === id || r.toAccountId === id)), used = new Set([...carry, ...rules].map(x => x.categoryId)), cats = db.categories.filter(c => used.has(c.id));
    const acc = { ...a }, hist = db.rateHistory.filter(h => h.code === a.currency), now = db.rates[a.currency]; if (acc.term) acc.term = { ...acc.term, to: null, auto: false }; if (acc.bond) acc.bond = { ...acc.bond, to: null, auto: false }; if (acc.est) acc.est = { ...acc.est, loans: [] };
    later(to, d => {
      cats.forEach(c => { if (!d.categories.some(x => x.id === c.id)) d.categories.push({ ...c }); });
      if (a.currency !== baseCur() && !d.rates[a.currency]) { if (now) d.rates[a.currency] = now; hist.forEach(h => d.rateHistory.push({ ...h })); }
      d.accounts.push({ ...acc, order: d.accounts.length }); rules.forEach(r => d.recurring.push({ ...r })); goals.forEach(g => (d.goals = d.goals || []).push({ ...g })); carry.forEach(t => d.txs.push({ ...t }));
      back.forEach(t => {
        const i = d.txs.findIndex(x => x.id === t.peer.tx); if (i < 0) { d.txs.push({ ...t }); return; }
        const p = d.txs[i], [o, n] = t.amount < 0 ? [t, p] : [p, t], same = o.currency === n.currency;
        d.txs[i] = { ...o, id: p.id, kind: 'transfer', accountId: o.accountId, toAccountId: n.accountId, amount: Math.abs(o.amount), toAmount: same && Math.abs(o.amount) === Math.abs(n.amount) ? null : Math.abs(n.amount), krw: Math.abs(o.krw), peer: undefined };
      });
    });
    db.accounts.forEach(x => { ['term', 'bond'].forEach(k => { if (x[k] && x[k].to === id) { x[k] = { ...x[k], to: null, auto: false }; touched.add(x.id); } }); if (x.est && x.est.loans.includes(id)) { x.est = { ...x.est, loans: x.est.loans.filter(y => y !== id) }; touched.add(x.id); } });
    db.txs = db.txs.filter(t => !gone.has(t.id)); gone.forEach(x => removed.add(x)); removed.add(id); db.accounts = db.accounts.filter(x => x.id !== id);
    if (rules.length || cut.length) { db.recurring = db.recurring.filter(r => !rules.includes(r) && !cut.includes(r)); metaDirty = true; }
    if (goals.length) { db.goals = db.goals.filter(g => g.src !== id); metaDirty = true; }
    put(true); return { count: gone.size, cut: cut.length };
  }

  const onChange = f => listeners.push(f);
  const onExternal = f => externals.push(f);
  const onSaveError = f => failures.push(f);
  const takeNotice = () => { const n = notice; notice = null; return n; };
  const get = () => db;

  /* ===== 환율 ===== */
  const baseCur = () => (db && db.settings.base) || 'KRW';
  function rate(code) {
    if (code === baseCur()) return 1;
    const r = db.rates[code];
    return (typeof r === 'number' && r > 0) ? r : 0;
  }
  function rateAt(code, date) {
    if (code === baseCur()) return 1;
    const hist = db.rateHistory.filter(h => h.code === code).sort((a, b) => a.date < b.date ? -1 : 1);
    if (!hist.length) return rate(code);
    let picked = null;
    for (const h of hist) { if (h.date <= date) picked = h; else break; }
    return picked ? picked.rate : hist[0].rate;   // 기록 이전 구간은 최초 기록 환율 사용
  }
  function setRate(code, value) {
    db.rates[code] = value;
    const d = U.today();
    const i = db.rateHistory.findIndex(h => h.code === code && h.date === d);
    if (i >= 0) db.rateHistory[i].rate = value; else db.rateHistory.push({ date: d, code, rate: value });
    db.rates._updatedAt = d;
    if (!quiet) bookList().forEach(x => later(x.id, o => {
      if (!o.rates[code] && !o.accounts.some(a => a.currency === code)) return;
      o.rates[code] = value; o.rates._updatedAt = d; const h = o.rateHistory.find(y => y.code === code && y.date === d); if (h) h.rate = value; else o.rateHistory.push({ date: d, code, rate: value });
    }));
    save();
  }
  function ratesUpdatedAt() {
    const dates = db.rateHistory.map(h => h.date).sort();
    return dates.length ? dates[dates.length - 1] : null;
  }
  function usedCurrencies() {
    const set = new Set(db.accounts.filter(a => !a.archived).map(a => a.currency));
    set.delete(baseCur());
    return Array.from(set);
  }
  // 장부 하나의 기본 화폐를 to로 바꾼다. r: to 1단위가 지금 화폐로 얼마인지(적어 둔 환율이 없을 때). 지난 기록은 그날 환율로, 예산과 총자산 목표는 지금 환율로 바꾼다
  function rebase(d, to, r) {
    const from = d.settings.base || 'KRW'; if (from === to) return; const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    const of = c => d.rateHistory.filter(h => h.code === c).sort(byDate), look = (H, day, or) => { let p = null; for (const h of H) if (h.date <= day) p = h; else break; return (p || H[0] || { rate: or }).rate; };
    const H = of(to), now = d.rates[to] > 0 ? d.rates[to] : r; if (!(now > 0)) throw new Error($t('환율을 먼저 적어 주세요')); const memo = {}, R = day => memo[day] || (memo[day] = look(H, day, now));
    const hist = [], codes = new Set(d.rateHistory.map(h => h.code)); codes.delete(to); codes.add(from);
    codes.forEach(c => { const own = c === from ? [] : of(c), days = [...new Set([...own, ...H].map(h => h.date))].sort(); (days.length ? days : [U.today()]).forEach(day => hist.push({ date: day, code: c, rate: (c === from ? 1 : look(own, day, d.rates[c] || 0)) / R(day) })); });
    d.rateHistory = hist.filter(h => h.rate > 0).sort(byDate); const rates = {}; Object.entries(d.rates).forEach(([c, v]) => { if (c === to || c === from) return; rates[c] = c[0] === '_' ? v : v / now; }); if (to === 'KRW') rates.KRW = 1; d.rates = { ...rates, [from]: 1 / now };
    // 되돌릴 때 처음 환율 그대로 돌아오도록, 바꾸기 전 환율을 기록에 남겨 둔다
    d.txs.forEach(t => { const old = t.rate || 1, was = t.was; t.rate = t.currency === to ? 1 : was && was.b === to ? was.r : old / R(t.date); t.was = { b: from, r: old }; t.krw = t.amount * t.rate; });
    const cut = v => +(v / now).toFixed(6); d.settings.budgetTotal = cut(d.settings.budgetTotal || 0); Object.keys(d.budgets || {}).forEach(k => { d.budgets[k] = cut(d.budgets[k]); }); (d.goals || []).forEach(g => { if (g.src === 'total') { g.amount = cut(g.amount); g.base = cut(g.base || 0); } });
    d.settings.base = to;
  }
  function setBase(to, r) { rebase(db, to, r); bookList().forEach(x => later(x.id, o => rebase(o, to, r))); replaceAll = true; save(true); }

  /* ===== 계좌 ===== */
  function addAccount(a) {
    const acc = {
      id: U.uid('a'), name: '', bank: '', type: 'cash', currency: baseCur(),
      opening: 0, openingBasis: null, openingDate: U.today(), include: true,
      color: PALETTE[db.accounts.length % PALETTE.length], memo: '',
      order: db.accounts.length, archived: false, lastValued: null, ...a,
    };
    db.accounts.push(acc); touched.add(acc.id); put(); return acc;
  }
  const account = id => db.accounts.find(a => a.id === id);
  function updateAccount(id, patch) { const a = account(id); if (a) { Object.assign(a, patch); touched.add(id); } put(); }
  // 계좌 삭제: 그 계좌의 수입·지출은 함께 지우지만, 다른 계좌와의 이체는 남겨서 상대 계좌 잔액을 지킨다
  function removeAccount(id) {
    const gone = new Set();
    db.txs.forEach(t => {
      if (t.accountId !== id && t.toAccountId !== id) return;
      const other = t.kind === 'transfer' ? account(t.accountId === id ? t.toAccountId : t.accountId) : null;
      if (!other || other.id === id) gone.add(t.id);
    });
    db.txs = db.txs.filter(t => !gone.has(t.id));
    gone.forEach(x => removed.add(x)); removed.add(id);
    db.accounts = db.accounts.filter(a => a.id !== id);
    let off = false;                       // 이 계좌를 쓰던 고정 지출·수입은 멈춘다
    db.recurring.forEach(r => { if (r.on && (r.accountId === id || r.toAccountId === id)) { r.on = false; off = true; } });
    if (db.goals.some(g => g.src === id)) { db.goals = db.goals.filter(g => g.src !== id); off = true; }      // 이 계좌에 모으던 목표도 함께 지운다
    if (off) metaDirty = true;
    put();
  }

  /* ===== 거래 ===== */
  function addTx(t) {
    const acc = account(t.accountId);
    const cur = acc ? acc.currency : baseCur();
    const tx = {
      id: U.uid('t'), date: U.today(), kind: 'expense', amount: 0,
      currency: cur, rate: rate(cur), accountId: null, toAccountId: null,
      toAmount: null, categoryId: null, memo: '', createdAt: Date.now(), ...t,
    };
    tx.krw = tx.amount * (tx.rate || 1);
    db.txs.push(tx); touched.add(tx.id); if (tx.sid && STOCK.includes(tx.kind)) regain(tx.accountId); put(); return tx;
  }
  function updateTx(id, patch) {
    const t = db.txs.find(x => x.id === id); if (!t) return;
    if (t.was && ['rate', 'date', 'currency'].some(k => k in patch && patch[k] !== t[k])) delete t.was;
    Object.assign(t, patch);
    t.krw = t.amount * (t.rate || 1);
    touched.add(id); if (t.sid && STOCK.includes(t.kind)) regain(t.accountId); put();
  }
  // 이체에 딸린 수수료: 따로 적은 지출이고, feeOf가 그 이체를 가리킨다. 이체를 고치거나 지우면 함께 바뀐다
  const feeOf = id => db.txs.find(t => t.feeOf === id) || null;
  const feeCat = () => { const has = f => db.categories.find(c => c.type === 'expense' && f(c)); return (has(c => c.id === 'c_fee') || has(c => /수수료/.test(c.name)) || has(c => c.id === 'c_etc_e') || has(() => true) || {}).id || null; };
  function setFee(id, amount, accId, name = '', word = $t('수수료')) {
    const t = tx(id), old = feeOf(id), a = account(accId); if (!t || !a || !(amount > 0)) { if (old) removeTx(old.id); return null; }
    const p = { date: t.date, kind: 'expense', amount, currency: a.currency, rate: (a.currency === t.currency ? t.rate : rateAt(a.currency, t.date)) || 1, accountId: a.id, toAccountId: null, memo: `${t.memo || name} ${word}`.trim(), categoryId: old && category(old.categoryId) ? old.categoryId : feeCat(), createdAt: (t.createdAt || Date.now()) - 1, seq: t.seq != null ? t.seq : null, feeOf: id };
    if (old) { updateTx(old.id, p); return old; } return addTx(p);
  }
  function removeTx(id) { const old = tx(id), fee = old && feeOf(id); if (fee) removeTx(fee.id); if (old && old.kind === 'move' && old.peer) later(old.peer.book, d => { d.txs = d.txs.filter(x => x.id !== old.peer.tx); }); db.txs = db.txs.filter(t => t.id !== id); removed.add(id); if (old && old.sid && STOCK.includes(old.kind)) regain(old.accountId); put(); }
  const tx = id => db.txs.find(t => t.id === id);

  /* ===== 잔액 계산 (기초잔액 + 거래 재생) ===== */
  let _sorted = null, _starts = null, _before = null, _bal = null, _balDay = null;
  let _stamp = 0;                          // 내용이 바뀔 때마다 1씩 늘어난다 (다른 모듈의 계산 보관용)
  function invalidate() { _sorted = _starts = _before = _bal = null; _stamp++; }
  const ord = t => (t.seq != null ? t.seq : t.createdAt || 0);
  function sorted() {
    if (!_sorted) _sorted = db.txs.slice().sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : ord(x) - ord(y));
    return _sorted;
  }
  // 계좌가 총자산에 들어오기 시작하는 날: 등록일과 첫 기록일 중 빠른 날
  function startOf(a) {
    if (!_starts) {
      _starts = {};
      db.accounts.forEach(x => { _starts[x.id] = x.openingDate || ''; });
      const seen = (id, d) => { if (id in _starts && d < _starts[id]) _starts[id] = d; };
      db.txs.forEach(t => { seen(t.accountId, t.date); if (t.toAccountId) seen(t.toAccountId, t.date); });
    }
    return _starts[a.id];
  }
  const openingState = a => ({ bal: a.opening || 0, basis: (a.openingBasis === undefined || a.openingBasis === null) ? (a.opening || 0) : a.openingBasis });

  /* ----- 종목 -----
     종목이 있는 계좌의 금액 = 예수금(남은 현금) + 종목마다 수량 × 마지막 가격. 이체와 배당은 예수금을 바꾸고, 사고팔면 예수금과 종목이 자리를 바꾼다
     buy { sid, qty, price, fee } · sell { sid, qty, price, fee, amount: 이익 } · price { prices: { sid: 가격 } } · split { sid, ratio } · hold { sid, qty, price: 평균 가격, now: 지금 가격 } (이미 가진 종목 등록. 금액은 그대로)
     평균 가격은 살 때마다 섞어서 구하고(이동평균), 수수료는 산 금액에 넣는다 */
  const STOCK = ['buy', 'sell', 'split', 'hold'], fin = v => (typeof v === 'number' && isFinite(v) ? v : 0);
  const cash = (cur, n) => { const P = 10 ** ((CURRENCIES[cur] || {}).digits || 0); return Math.round(n * P * (1 + 2 * Number.EPSILON)) / P; };   // 끝자리 5는 올린다 (소수 계산의 작은 오차를 더해 줌)
  const worth = s => { let v = 0; for (const k in s.h || {}) v += s.h[k].val; return v; };
  function trade(s, t, cur) {
    const before = s.bal; let c = before - worth(s); s.h = s.h || {};
    if (t.kind === 'price') { for (const k in t.prices || {}) { const x = s.h[k]; if (x) { x.price = fin(t.prices[k]); x.val = cash(cur, x.qty * x.price); } } s.lastValued = t.date; }
    else {
      const x = s.h[t.sid] || (s.h[t.sid] = { qty: 0, cost: 0, price: 0, val: 0, sold: 0 }), q = fin(t.qty), p = fin(t.price), fee = fin(t.fee);
      if (t.kind === 'buy') { const paid = cash(cur, q * p) + fee; c -= paid; x.cost = cash(cur, x.cost + paid); x.qty += q; x.price = p; x.val = cash(cur, x.qty * p); }
      else if (t.kind === 'hold') { const v = cash(cur, q * fin(t.now)), was = x.val; x.cost = cash(cur, x.cost + cash(cur, q * p)); x.qty += q; x.price = fin(t.now); x.val = was ? cash(cur, x.qty * x.price) : v; c -= x.val - was; s.lastValued = t.date; }
      else if (t.kind === 'split') { const r = fin(t.ratio) || 1; x.qty *= r; x.price /= r; }
      else { const part = x.qty > 0 ? (q >= x.qty - 1e-9 ? x.cost : cash(cur, x.cost * q / x.qty)) : 0; c += cash(cur, q * p) - fee; s.sold = (s.sold || 0) + t.amount; x.sold += t.amount; x.gain = cash(cur, cash(cur, q * p) - fee - part); x.cost = cash(cur, x.cost - part); x.qty -= q; if (Math.abs(x.qty) < 1e-9) { x.qty = 0; x.cost = 0; } x.price = p; x.val = cash(cur, x.qty * p); }
      x.qty = +x.qty.toFixed(9);
    }
    s.bal = cash(cur, c + worth(s));
    return { before, after: s.bal, as: 'valuation' };
  }
  // 이 계좌의 매도 이익을 처음부터 다시 계산해, 적혀 있는 값과 다르면 고친다
  function regain(accId) {
    const a = account(accId); if (!a || !db.txs.some(t => t.accountId === accId && t.kind === 'sell' && t.sid)) return;
    _sorted = null; const s = { bal: 0, basis: 0 };
    for (const t of sorted()) {
      if (t.accountId !== accId || !t.sid || !STOCK.includes(t.kind)) continue;
      trade(s, t, a.currency);
      if (t.kind === 'sell' && Math.abs(s.h[t.sid].gain - t.amount) > 1e-9) { t.amount = s.h[t.sid].gain; t.krw = t.amount * (t.rate || 1); touched.add(t.id); }
    }
  }
  // 기록을 하나 빼거나 더했을 때 가진 수량이 모자라는 날이 있는지. 있으면 { date, qty: 그때 가지고 있던 수량 }
  function shortOf(accId, sid, { add, skip } = {}) {
    const list = db.txs.filter(t => t.accountId === accId && t.sid === sid && STOCK.includes(t.kind) && t.id !== skip); if (add) list.push({ createdAt: Date.now(), ...add });
    let q = 0; for (const t of list.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : ord(x) - ord(y)))) { if (t.kind === 'sell') { if (t.qty > q + 1e-9) return { date: t.date, qty: +q.toFixed(9) }; q -= t.qty; } else if (t.kind === 'split') q *= fin(t.ratio) || 1; else q += fin(t.qty); }
    return null;
  }
  function addStock(accId, name) { const a = account(accId), x = { id: U.uid('s'), name }; a.stocks = [...(a.stocks || []), x]; touched.add(accId); return x.id; }
  // 자산(집, 채권)에 딸린 수입과 지출. 기록의 asset이 그 계좌를 가리킨다
  function assetFlow(id, from, to) {
    const r = { out: 0, in: 0, byCat: {}, list: [] };
    db.txs.forEach(t => { if (t.asset !== id || t.date < from || t.date > to || !['expense', 'income'].includes(t.kind)) return; const v = t.krw != null ? t.krw : t.amount * (t.rate || 1); r.list.push(t); if (t.kind === 'expense') { r.out += v; r.byCat[t.categoryId] = (r.byCat[t.categoryId] || 0) + v; } else r.in += v; });
    return r;
  }

  // 거래 하나를 적용한다. 평가 갱신·잔액 맞추기는 { before: 바로 직전 잔액, first: 처음 등록인지 }를 돌려준다
  function apply(state, t) {
    const s = state[t.accountId];
    if (t.kind === 'expense') { if (s) { s.bal -= t.amount; s.basis -= t.amount; } }
    else if (t.kind === 'income' || t.kind === 'refund') { if (s) { s.bal += t.amount; s.basis += t.amount; } }
    else if (t.kind === 'transfer') {
      if (s) { s.bal -= t.amount; s.basis -= t.amount; }
      const d = state[t.toAccountId], to = (t.toAmount != null ? t.toAmount : t.amount);
      if (d) { d.bal += to; d.basis += to; }
    } else if (t.kind === 'move') { if (s) { s.bal += t.amount; s.basis += t.amount; } }
    else if (s && (t.kind === 'price' || (t.sid && STOCK.includes(t.kind)))) return trade(s, t, (account(t.accountId) || {}).currency);
    else if (t.kind === 'sell') { if (s) s.sold = (s.sold || 0) + t.amount; }     // 판 돈은 계좌에 남는다. 이익·손실만 센다
    else if (s) {
      const before = s.bal;
      // 돈이 들어온 적 없는 계좌의 첫 평가금액은 '원래 있던 돈'이다. 손익이 아니라 원금으로 본다
      // (base: 넣은 돈이 조금 있었어도 '원래 있던 돈'이라고 답한 경우)
      const first = t.kind === 'valuation' && (!!t.base || (Math.abs(s.bal) < 1e-9 && Math.abs(s.basis) < 1e-9));
      s.bal = t.amount;
      if (t.kind === 'valuation') { s.lastValued = t.date; if (first) s.basis = t.amount; }       // gain = bal - basis (원금과의 차이)
      else s.basis += t.amount - before;
      return { before, first };
    }
    return null;
  }
  // 반환: { [accountId]: { bal, basis, gain, lastValued } }  (모두 계좌 통화 기준)
  function balancesAt(date) {
    const state = {};
    for (const a of db.accounts) {
      const on = !date || startOf(a) <= date;
      state[a.id] = { ...(on ? openingState(a) : { bal: 0, basis: 0 }), sold: 0, lastValued: null, acc: a };
    }
    for (const t of sorted()) { if (date && t.date > date) break; apply(state, t); }
    for (const k in state) {
      const s = state[k];
      // 종목을 관리하는 계좌는 종목의 산 금액으로 손익을 안다: 아직 안 판 종목의 차이 + 판 이익
      if (s.h) { let d = s.sold; for (const i in s.h) d += s.h[i].val - s.h[i].cost; s.basis = cash(s.acc.currency, s.bal - d); }
      s.gain = s.bal - s.basis;
    }
    return state;
  }
  // 오늘 잔액. 미래 날짜로 적어 둔 기록은 그날이 되면 반영된다
  function balances() {
    const d = U.today();
    if (!_bal || _balDay !== d) { _bal = balancesAt(d); _balDay = d; }
    return _bal;
  }
  // 평가 갱신·잔액 맞추기 기록 바로 직전의 잔액
  function balanceBefore(id) {
    if (!_before) {
      _before = {}; const st = {};
      db.accounts.forEach(a => { st[a.id] = openingState(a); });
      sorted().forEach(t => { const b = apply(st, t); if (b !== null) _before[t.id] = b; });
    }
    return _before[id] ? _before[id].before : 0;
  }
  const balanceAfter = id => { balanceBefore(id); const b = _before[id]; return b && b.after !== undefined ? b.after : null; };
  // 그날 이미 적어 둔 평가금액 (이체를 나중에 적을 때 두 번 더해지지 않게 물어보려고)
  const valuedOn = (accId, date, exceptId) => { const a = account(accId); return a ? sorted().filter(t => t.kind === 'valuation' && t.accountId === accId && t.date === date && t.id !== exceptId).pop() : null; };
  // 잔액을 비워 두고 등록해서, 평가금액을 처음 적을 때 원래 있던 돈인지 번 돈인지 알 수 없는 계좌
  const unsure = id => { const a = account(id); return !!a && !a.opening && a.openingBasis == null && !db.txs.some(t => t.kind === 'valuation' && t.accountId === id); };
  // 이 평가 기록이 '원래 있던 돈'으로 처리됐는지
  function isFirstValue(id) { balanceBefore(id); return !!(_before[id] && _before[id].first); }
  const planned = (from, to) => { const d = U.today(); return db.txs.filter(t => t.date > d && (!from || t.date >= from) && (!to || t.date <= to)).length; };

  // 기본 화폐로 환산한 총자산 (특정 시점 / 해당 시점 환율). 숨긴 계좌도 돈이 남아 있으면 포함한다
  function totalKRWAt(date) {
    const st = balancesAt(date);
    let total = 0, byType = {}, byAcc = {};
    for (const a of db.accounts) {
      if (a.include === false) continue;
      const r = date ? rateAt(a.currency, date) : rate(a.currency);
      const v = (st[a.id] ? st[a.id].bal : 0) * (r || 0);
      total += v; byAcc[a.id] = v;
      byType[a.type] = (byType[a.type] || 0) + v;
    }
    return { total, byType, byAcc, state: st };
  }

  // 총자산이 바뀐 날마다 [{date, total, opened}]. 처음부터 한 번만 훑어서 전체 기간 그래프와 '처음 넘은 날'을 구한다
  // opened: 그날 계좌를 등록하거나 원래 있던 돈을 처음 적어서 늘어난 금액 (번 돈이 아니다)
  let _track = null, _trackKey = '';
  function track() {
    const now = U.today(), key = `${_stamp}|${now}`; if (_track && _trackKey === key) return _track;
    const st = {}, krw = {}, by = {}, on = db.accounts.filter(a => a.include !== false), out = [], fx = {}, days = new Set([now]);
    const add = (d, k, v) => { if (d > now) return; const b = by[d] || (by[d] = { open: [], tx: [], fx: false }); if (k === 'fx') b.fx = true; else b[k].push(v); days.add(d); };
    db.accounts.forEach(a => { st[a.id] = { bal: 0, basis: 0, sold: 0, acc: a }; krw[a.id] = 0; add(startOf(a), 'open', a); });
    sorted().forEach(t => add(t.date, 'tx', t)); const used = new Set(on.map(a => a.currency)); db.rateHistory.forEach(h => { if (used.has(h.code)) add(h.date, 'fx'); });
    let total = 0; const val = (a, d) => st[a.id].bal * (fx[a.currency] === undefined ? (fx[a.currency] = rateAt(a.currency, d) || 0) : fx[a.currency]);
    [...days].sort().forEach(d => {
      const b = by[d], hit = new Set(); let opened = 0;
      if (b) {
        if (b.fx) { Object.keys(fx).forEach(k => delete fx[k]); on.forEach(a => hit.add(a.id)); }
        b.open.forEach(a => { Object.assign(st[a.id], openingState(a)); hit.add(a.id); if (a.include !== false) opened += val(a, d); });
        b.tx.forEach(t => { const x = apply(st, t); hit.add(t.accountId); if (t.toAccountId) hit.add(t.toAccountId); if (x && x.first && st[t.accountId].acc.include !== false) opened += (t.amount - x.before) * (rateAt(st[t.accountId].acc.currency, d) || 0); });
      }
      on.forEach(a => { if (hit.has(a.id)) { const v = val(a, d); total += v - krw[a.id]; krw[a.id] = v; } });
      out.push({ date: d, total, opened });
    });
    _track = out.filter(x => x.date); _trackKey = key; return _track;       // 날짜를 모르는 계좌('')는 처음부터 있던 것으로 본다
  }

  /* ===== 목표 ===== */
  function saveGoal(g) { const old = g.id && db.goals.find(x => x.id === g.id); if (old) Object.assign(old, g); else db.goals.push({ ...g, id: U.uid('g') }); save(); }
  function removeGoal(id) { db.goals = db.goals.filter(g => g.id !== id); save(); }

  /* ===== 조회 헬퍼 ===== */
  const category = id => db.categories.find(c => c.id === id);
  function txsIn(from, to) {
    return db.txs.filter(t => t.date >= from && t.date <= to)
      .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : ord(b) - ord(a));
  }
  // 환급이 속한 달의 첫날 (한 달 시작일 설정을 따른다)
  const refDay = t => `${t.refMonth}-${U.pad(db.settings.monthStartDay || 1)}`;
  // 기간 흐름 요약 (기본 화폐, 기록 시점 환율 기준).
  // 환급은 받은 날이 아니라 돈을 쓴 달의 지출에서 뺀다. 하루·일주일처럼 달보다 짧은 기간에는 refund:false로 빼 둔다
  function flow(from, to, opt = {}) {
    let income = 0, expense = 0, refund = 0;
    const byCat = {}, seen = {};
    for (const t of db.txs) {
      const back = t.kind === 'refund';
      if (back && opt.refund === false) continue;
      const d = back ? refDay(t) : t.date;
      if (d < from || d > to) continue;
      const acc = t.accountId in seen ? seen[t.accountId] : (seen[t.accountId] = account(t.accountId));
      if (acc && acc.include === false) continue;
      const krw = t.krw != null ? t.krw : t.amount * (t.rate || 1);
      if (t.kind === 'expense') { expense += krw; byCat[t.categoryId] = (byCat[t.categoryId] || 0) + krw; }
      else if (t.kind === 'income') { income += krw; byCat[t.categoryId] = (byCat[t.categoryId] || 0) + krw; }
      else if (back) { expense -= krw; refund += krw; byCat[t.categoryId] = (byCat[t.categoryId] || 0) - krw; }
    }
    return { income, expense, refund, net: income - expense, byCat };
  }
  // 기간 중 자산이 바뀐 이유 (원화): 평가손익 · 환차손익 · 잔액 맞추기 · 새로 등록한 계좌
  function breakdown(from, to) {
    const out = { valuation: 0, fx: 0, adjust: 0, opening: 0, move: 0 };
    const counted = a => a && a.include !== false;
    const state = balancesAt(U.addDays(from, -1));
    const ev = [];                                             // 같은 날에는 환율 → 새 계좌 → 거래 순서
    const last = {};
    db.rateHistory.slice().sort((a, b) => a.date < b.date ? -1 : 1).forEach(h => {
      if (h.date < from) return;
      if (h.date > to) return;
      if (!(h.code in last)) last[h.code] = rateAt(h.code, U.addDays(from, -1));
      ev.push({ d: h.date, o: 0, code: h.code, diff: h.rate - last[h.code] }); last[h.code] = h.rate;
    });
    db.accounts.forEach(a => { const s = startOf(a); if (s >= from && s <= to) ev.push({ d: s, o: 1, a }); });
    let i = 0;
    const list = sorted();
    let j = list.findIndex(t => t.date >= from); if (j < 0) j = list.length;
    ev.sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : x.o - y.o);
    const step = e => {
      if (e.o === 0) db.accounts.forEach(a => { if (counted(a) && a.currency === e.code) out.fx += state[a.id].bal * e.diff; });
      else { Object.assign(state[e.a.id], openingState(e.a)); if (counted(e.a)) out.opening += (e.a.opening || 0) * rateAt(e.a.currency, e.d); }
    };
    for (; j < list.length && list[j].date <= to; j++) {
      const t = list[j];
      while (i < ev.length && ev[i].d <= t.date) step(ev[i++]);
      const before = apply(state, t);
      if (t.kind === 'move') { const m = account(t.accountId); if (counted(m)) out.move += t.amount * rateAt(m.currency, t.date); }
      const a = before !== null && account(t.accountId);
      if (counted(a)) out[before.as || (before.first ? 'opening' : t.kind)] += ((before.after !== undefined ? before.after : t.amount) - before.before) * rateAt(a.currency, t.date);
    }
    while (i < ev.length) step(ev[i++]);
    return out;
  }
  const valuationGain = (from, to) => breakdown(from, to).valuation;
  // 주식을 팔아서 난 이익과 손실 (원화). 수입·지출·순저축에는 넣지 않는다
  function sales(from, to) {
    const r = { win: 0, lose: 0, count: 0 };
    db.txs.forEach(t => {
      if (t.kind !== 'sell' || t.date < from || t.date > to) return;
      const a = account(t.accountId); if (!a || a.include === false) return;
      const v = t.krw != null ? t.krw : t.amount * (t.rate || 1); r.count++; if (v >= 0) r.win += v; else r.lose -= v;
    });
    return r;
  }
  const fxGain = (from, to) => breakdown(from, to).fx;

  /* ===== 고정 지출·수입 =====
     규칙: { id, name, kind, amount, accountId, toAccountId, categoryId, freq: month|week|year, day, weekday, month, start, end, on, lastRun }
     정한 날이 되면 앱을 열 때 기록을 만든다. 기록의 id를 규칙과 날짜로 정해서 두 번 만들어지지 않는다 */
  function dueDates(r, from, to) {
    const out = [], a = r.start && r.start > from ? r.start : from, b = r.end && r.end < to ? r.end : to;
    if (a > b) return out;
    if (r.freq === 'week') {
      let d = U.addDays(a, (r.weekday - U.parse(a).getDay() + 7) % 7);
      for (; d <= b; d = U.addDays(d, 7)) out.push(d);
      return out;
    }
    const x = U.parse(a); let y = x.getFullYear(), m = x.getMonth();
    for (let guard = 0; guard < 1300; guard++) {
      if (r.freq !== 'year' || m === r.month - 1) {
        const d = `${y}-${U.pad(m + 1)}-${U.pad(Math.min(r.day, U.daysInMonth(y, m)))}`;
        if (d > b) break;
        if (d >= a) out.push(d);
      } else if (`${y}-${U.pad(m + 1)}-01` > b) break;
      if (++m > 11) { m = 0; y++; }
    }
    return out;
  }
  const rule = id => db.recurring.find(r => r.id === id);
  function saveRule(r) {
    const t = U.today(), old = r.id && rule(r.id);
    if (old) Object.assign(old, r);
    else db.recurring.push({ on: true, end: null, lastRun: U.addDays(r.start < t ? r.start : t, -1), ...r, id: U.uid('q') });
    save();
  }
  function removeRule(id) { db.recurring = db.recurring.filter(r => r.id !== id); save(); }
  // 다시 켜면 꺼 둔 동안의 기록은 만들지 않고 오늘부터 시작한다
  function toggleRule(id, on) { const r = rule(id); if (!r) return; r.on = on; if (on) r.lastRun = U.addDays(U.today(), -1); save(); }
  function pendingRules() {
    const t = U.today(), have = new Set(), out = [];
    if (!db.recurring.some(r => r.on)) return out;
    db.txs.forEach(x => { if (x.rid) have.add(x.id); });
    db.recurring.forEach(r => {
      if (!r.on || !account(r.accountId) || (r.kind === 'transfer' && !account(r.toAccountId))) return;
      dueDates(r, U.addDays(r.lastRun || U.addDays(t, -1), 1), t).forEach(d => { const id = `r_${r.id}_${d}`; if (!have.has(id)) out.push({ id, d, r }); });
    });
    return out;
  }
  function runRules(list) {
    const t = U.today(), items = list || pendingRules();
    items.forEach(({ id, d, r }, i) => {
      const cur = account(r.accountId).currency, rt = rate(cur) || 1;
      const x = { id, date: d, kind: r.kind, amount: r.amount, currency: cur, rate: rt, krw: r.amount * rt, accountId: r.accountId, toAccountId: r.kind === 'transfer' ? r.toAccountId : null, toAmount: null,
        categoryId: r.kind === 'transfer' ? null : r.categoryId, memo: r.name, createdAt: Date.now() + i, rid: r.id, ...(r.asset ? { asset: r.asset } : {}) };
      db.txs.push(x); touched.add(id);
    });
    let moved = false;
    db.recurring.forEach(r => { if (r.on && r.lastRun !== t) { r.lastRun = t; moved = true; } });
    if (items.length || moved) save();
    return items;
  }
  // 앞으로 나갈 고정 지출·수입 (아직 기록이 아님)
  function upcoming(from, to) {
    const t = U.today(), a = from > t ? from : U.addDays(t, 1), out = [];
    db.recurring.forEach(r => { if (r.on && account(r.accountId)) dueDates(r, a, to).forEach(d => out.push({ d, r })); });
    return out.sort((x, y) => x.d < y.d ? -1 : 1);
  }

  /* ===== 백업 ===== */
  function exportJSON() { return JSON.stringify(db, null, 1); }
  // 모든 장부를 한 파일에 담는다. 첫 장부는 예전과 같은 자리에 두어서 2.0에서도 그 장부는 읽을 수 있다
  async function exportAll() {
    if (!books) return exportJSON();
    try { await flush(); await refreshOthers(); } catch (e) { /* 저장이 안 되는 상황이면 지금 들고 있는 내용이라도 담는다 */ }
    const list = books.list, data = Object.fromEntries(list.map(x => [x.id, x.id === book ? db : others[x.id]]).filter(x => x[1])), first = data[list[0].id] ? list[0].id : book, head = data[first]; delete data[first];
    return JSON.stringify({ ...head, books: { v: 1, first, active: book, list, shared: pickShared(db.settings), data } }, null, 1);
  }
  // 백업 파일을 읽어 검사만 한다. 현재 기록은 건드리지 않는다. 장부가 여럿이면 결과의 books에 나머지가 담긴다
  function parseBackup(text) {
    const id = x => x && okId(x.id), fine = v => v === undefined || v === null || (typeof v === 'number' && isFinite(v)), ref = v => v === undefined || v === null || okId(v);
    const lot = t => [t.qty, t.price, t.fee, t.now, t.ratio].every(fine) && ref(t.sid) && ref(t.asset) && (t.prices == null || (typeof t.prices === 'object' && Object.values(t.prices).every(fine)));      // 종목 기록의 수량과 가격
    const check = d => {
      const ok = d && Array.isArray(d.accounts) && Array.isArray(d.txs)
        && d.accounts.every(id) && (d.categories || []).every(id) && d.txs.every(t => id(t) && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && typeof t.amount === 'number' && isFinite(t.amount) && lot(t));
      if (!ok) throw new Error($t('형식이 올바르지 않습니다'));
      return normalize(d);
    };
    const d = JSON.parse(text), bk = d && d.books; if (d) delete d.books; check(d);
    const b = bk && cleanBooks(bk); if (!b || b.list.length < 2) return d;
    if (!b.list.some(x => x.id === bk.first) || !bk.data || typeof bk.data !== 'object') throw new Error($t('형식이 올바르지 않습니다'));
    const data = { [bk.first]: d }; b.list.forEach(x => { if (x.id !== bk.first) data[x.id] = check(bk.data[x.id]); });
    return { ...d, books: { ...b, data } };
  }
  const snapCount = s => (s.data ? U.sum(Object.values(s.data).map(d => d.txs.length)) : s.db.txs.length);
  // 불러오기 직전 상태를 하나 남겨 두었다가 되돌릴 수 있게 한다
  async function takeSnapshot() {
    if (backend !== 'idb') return;
    await flush(); await refreshOthers(); const snap = { at: Date.now(), books, active: book, data: { ...others, [book]: db } };
    await idbPut([['snapshot', snap]]); snapInfo = { at: snap.at, count: snapCount(snap) };
  }
  // 모든 장부를 통째로 바꾼다. bk가 null이면 장부가 하나인 상태로 돌아간다
  async function replaceState(bk, data, active) {
    await flush().catch(() => {}); const d = await conn(), r = Date.now();
    await new Promise((res, rej) => {
      const t = d.transaction('kv', 'readwrite', { durability: 'strict' }), os = t.objectStore('kv'), g = os.getAllKeys();
      g.onsuccess = () => { g.result.forEach(k => { if (/^(books|(db|meta)(:.*)?)$/.test(k)) os.delete(k); }); Object.keys(data).forEach(k => { os.put(data[k], dbKey(k)); os.put({ rev: r, savedAt: r }, metaKey(k)); }); if (bk) os.put({ v: 1, active, list: bk.list, shared: bk.shared || {} }, 'books'); };
      t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error || new Error($t('저장 실패')));
    });
    books = bk ? cleanBooks({ ...bk, active }) : null; foreign = []; swap(active, data[active], r); if (channel) channel.postMessage('all'); await refreshOthers();
  }
  async function restoreSnapshot() {
    const [snap] = await idbGet(['snapshot']); if (!snap) return false;
    if (snap.data) await replaceState(snap.books, snap.data, snap.active); else await replaceState(null, { main: normalize(snap.db) }, 'main');
    await idbPut([['snapshot', undefined]]); snapInfo = null; return true;
  }
  const snapshotInfo = () => snapInfo;
  // 파일에 장부가 여럿이면 모든 장부를 바꾸고, 하나면 지금 장부만 바꾼다
  async function importBackup(d) {
    if (d.books) { const { books: bk, ...first } = d, data = { ...bk.data }; if (backend !== 'idb') { importDb(data[bk.list[0].id]); return; } await replaceState(bk, data, bk.active); return first; }
    importDb(d); await flush();
  }
  function importDb(d) {
    const keep = books && pickShared(db.settings), next = normalize(d), b0 = next.settings.base || 'KRW'; if (keep && (keep.base || 'KRW') !== b0) rebase(next, keep.base || 'KRW', 1 / (rate(b0) || 0));
    db = next; if (keep) Object.assign(db.settings, keep); replaceAll = true; save(true);
  }
  function importJSON(text) { importDb(parseBackup(text)); }
  // 이 장부만 비운다 (예시를 넣거나 지울 때)
  function clearBook() { const keep = pickShared(db.settings), wood = db.settings.wood; db = blank(); Object.assign(db.settings, keep, { wood, lastBackup: books ? keep.lastBackup : null }); replaceAll = true; save(true); }
  // 모든 장부를 지우고 처음으로 돌아간다
  function reset() { db = blank(); book = 'main'; books = null; others = {}; foreign = []; wipe = true; snapInfo = null; replaceAll = true; save(true); lsDel(BAK); lsDel(BROKEN); }

  return {
    load, save, flush, sync, get, onChange, onExternal, onSaveError, takeNotice, backend: () => backend,
    rate, rateAt, setRate, setBase, ratesUpdatedAt, usedCurrencies,
    addAccount, account, updateAccount, removeAccount, startOf,
    addTx, updateTx, removeTx, tx, feeOf, setFee, category, refDay, isFirstValue, unsure, valuedOn, orderOf: ord, stamp: () => _stamp, stampUp: () => { _stamp++; },
    dueDates, rule, saveRule, removeRule, toggleRule, pendingRules, runRules, upcoming,
    addStock, shortOf, assetFlow, balanceAfter, worth,
    balances, balancesAt, balanceBefore, planned, totalKRWAt, track, startOf, saveGoal, removeGoal, txsIn, flow, breakdown, valuationGain, sales, fxGain,
    exportJSON, exportAll, parseBackup, importBackup, importJSON, takeSnapshot, restoreSnapshot, snapshotInfo, reset, clearBook, blank,
    canBooks: () => backend === 'idb', book: () => book, bookList, bookOf, others: () => others, refreshOthers, openBook, createBook, renameBook, removeBook, withBook, tend, sendTo, updateMove, twinOf, moveAccount,
  };
})();
