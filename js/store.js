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
  cash:    { name: '통장·현금',   group: '통장·현금' },
  point:   { name: '페이·포인트', group: '통장·현금' },
  save:    { name: '예금·적금',   group: '예금·적금' },
  invest:  { name: '주식·펀드',   group: '주식·펀드', value: '평가금액', basis: '원금', sell: '주식 매도' },
  bond:    { name: '채권',        group: '채권',      value: '평가금액', basis: '산 금액', sell: '채권 매도' },
  estate:  { name: '부동산',      group: '부동산',    value: '시세', basis: '산 가격', sell: '부동산 매도' },
  pension: { name: '연금',        group: '연금',      value: '평가금액', basis: '넣은 돈', sell: '연금 정리' },
  other:   { name: '기타 자산',   group: '기타 자산', value: '평가금액', basis: '산 가격', sell: '자산 매도' },
  debt:    { name: '카드 대금·빚', group: '갚을 돈' },
};

const PALETTE = ['#7c6cf0','#e2789b','#2fa78c','#3d6ee0','#dfa42c','#e8734a','#5d8a4a','#b166cc','#4fb3a1','#d4646d','#8a7fa8','#c08457'];

const DEFAULT_SETTINGS = {
  fs: 'm',                // 글자 크기 m | l | xl
  wood: 'birch',          // 나무 색 birch | ash | oak | cherry | walnut
  weekStart: 1,           // 1 = 월요일
  monthStartDay: 1,       // 급여일 기준 월 시작일
  showKorean: true,       // 금액 한글 읽기
  hideAmounts: false,
  budgetTotal: 0,
  reminderDays: 14,       // 평가 갱신 알림 기준
  backupDays: 14,         // 백업 알림 기준 (0 = 끔)
  lastBackup: null,       // 마지막으로 백업한 날
  backupSnooze: null,     // 이 날까지 백업 알림을 쉰다
  homeSnooze: null,       // 아이폰: 홈 화면에 추가하라는 알림을 이 날까지 쉰다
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
      rates: { KRW: 1 },                 // 1단위당 원화 (현재)
      rateHistory: [],                   // {date, code, rate}
      budgets: {},                       // categoryId -> 월 예산(원)
      recurring: [],                     // 고정 지출·수입 규칙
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
    if (!['m', 'l', 'xl'].includes(d.settings.fs)) d.settings.fs = 'm';
    d.accounts.forEach(a => { if (a.term) a.term = Term.clean(a.term); });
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
      t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error || new Error('저장 실패'));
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
      const [meta, stored, info, snap] = await idbGet(['meta', 'db', 'info', 'snapshot']);
      backend = 'idb'; rev = (meta && meta.rev) || 0;
      snapInfo = snap ? { at: snap.at, count: snap.db.txs.length } : null;
      const raw = lsGet(KEY); let legacy = null;
      if (raw) { try { legacy = JSON.parse(raw); } catch (e) { lsSet(BROKEN, raw); lsDel(KEY); notice = 'broken'; } }
      if (stored) {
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
    const d = await conn();
    return new Promise((res, rej) => {
      const t = d.transaction('kv', 'readwrite', { durability: 'strict' }), os = t.objectStore('kv');
      let next = 0, merged = false;
      const put = cur => { next = Math.max(cur, rev) + 1; os.put(db, 'db'); os.put({ rev: next, savedAt: Date.now() }, 'meta'); touched = new Set(); removed = new Set(); metaDirty = false; replaceAll = false; };
      const undo = { touched, removed, metaDirty, replaceAll };
      const g = os.get('meta');
      g.onsuccess = () => {
        const cur = (g.result && g.result.rev) || 0;
        if (cur === rev) { put(cur); return; }
        const q = os.get('db');
        q.onsuccess = () => { if (q.result) { db = merge(q.result, db); merged = true; invalidate(); } put(cur); };
      };
      t.oncomplete = () => { rev = next; if (channel) channel.postMessage(rev); if (merged) externals.forEach(f => f()); res(); };
      t.onerror = t.onabort = () => {
        undo.touched.forEach(x => touched.add(x)); undo.removed.forEach(x => removed.add(x));
        metaDirty = metaDirty || undo.metaDirty; replaceAll = replaceAll || undo.replaceAll;
        rej(t.error || new Error('저장 실패'));
      };
    });
  }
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
    invalidate();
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
      const [meta] = await idbGet(['meta']);
      if (!meta || meta.rev === rev || dirty || writing) return;
      const [m2, d2] = await idbGet(['meta', 'db']);
      if (dirty || writing || !d2) return;
      db = normalize(d2); rev = m2.rev; invalidate(); externals.forEach(f => f());
    } catch (e) { idb = null; }
  }

  const onChange = f => listeners.push(f);
  const onExternal = f => externals.push(f);
  const onSaveError = f => failures.push(f);
  const takeNotice = () => { const n = notice; notice = null; return n; };
  const get = () => db;

  /* ===== 환율 ===== */
  function rate(code) {
    if (code === 'KRW') return 1;
    const r = db.rates[code];
    return (typeof r === 'number' && r > 0) ? r : 0;
  }
  function rateAt(code, date) {
    if (code === 'KRW') return 1;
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
    save();
  }
  function ratesUpdatedAt() {
    const dates = db.rateHistory.map(h => h.date).sort();
    return dates.length ? dates[dates.length - 1] : null;
  }
  function usedCurrencies() {
    const set = new Set(db.accounts.filter(a => !a.archived).map(a => a.currency));
    set.delete('KRW');
    return Array.from(set);
  }

  /* ===== 계좌 ===== */
  function addAccount(a) {
    const acc = {
      id: U.uid('a'), name: '', bank: '', type: 'cash', currency: 'KRW',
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
    if (off) metaDirty = true;
    put();
  }

  /* ===== 거래 ===== */
  function addTx(t) {
    const acc = account(t.accountId);
    const cur = acc ? acc.currency : 'KRW';
    const tx = {
      id: U.uid('t'), date: U.today(), kind: 'expense', amount: 0,
      currency: cur, rate: rate(cur), accountId: null, toAccountId: null,
      toAmount: null, categoryId: null, memo: '', createdAt: Date.now(), ...t,
    };
    tx.krw = tx.amount * (tx.rate || 1);
    db.txs.push(tx); touched.add(tx.id); put(); return tx;
  }
  function updateTx(id, patch) {
    const t = db.txs.find(x => x.id === id); if (!t) return;
    Object.assign(t, patch);
    t.krw = t.amount * (t.rate || 1);
    touched.add(id); put();
  }
  function removeTx(id) { db.txs = db.txs.filter(t => t.id !== id); removed.add(id); put(); }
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

  // 거래 하나를 적용한다. 평가 갱신·잔액 맞추기는 { before: 바로 직전 잔액, first: 처음 등록인지 }를 돌려준다
  function apply(state, t) {
    const s = state[t.accountId];
    if (t.kind === 'expense') { if (s) { s.bal -= t.amount; s.basis -= t.amount; } }
    else if (t.kind === 'income' || t.kind === 'refund') { if (s) { s.bal += t.amount; s.basis += t.amount; } }
    else if (t.kind === 'transfer') {
      if (s) { s.bal -= t.amount; s.basis -= t.amount; }
      const d = state[t.toAccountId], to = (t.toAmount != null ? t.toAmount : t.amount);
      if (d) { d.bal += to; d.basis += to; }
    } else if (t.kind === 'sell') { if (s) s.sold = (s.sold || 0) + t.amount; }     // 판 돈은 계좌에 남는다. 이익·손실만 센다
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
    for (const k in state) state[k].gain = state[k].bal - state[k].basis;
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
  // 그날 이미 적어 둔 평가금액 (이체를 나중에 적을 때 두 번 더해지지 않게 물어보려고)
  const valuedOn = (accId, date, exceptId) => { const a = account(accId); return a ? sorted().filter(t => t.kind === 'valuation' && t.accountId === accId && t.date === date && t.id !== exceptId).pop() : null; };
  // 잔액을 비워 두고 등록해서, 평가금액을 처음 적을 때 원래 있던 돈인지 번 돈인지 알 수 없는 계좌
  const unsure = id => { const a = account(id); return !!a && !a.opening && a.openingBasis == null && !db.txs.some(t => t.kind === 'valuation' && t.accountId === id); };
  // 이 평가 기록이 '원래 있던 돈'으로 처리됐는지
  function isFirstValue(id) { balanceBefore(id); return !!(_before[id] && _before[id].first); }
  const planned = (from, to) => { const d = U.today(); return db.txs.filter(t => t.date > d && (!from || t.date >= from) && (!to || t.date <= to)).length; };

  // 원화 환산 총자산 (특정 시점 / 해당 시점 환율). 숨긴 계좌도 돈이 남아 있으면 포함한다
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

  /* ===== 조회 헬퍼 ===== */
  const category = id => db.categories.find(c => c.id === id);
  function txsIn(from, to) {
    return db.txs.filter(t => t.date >= from && t.date <= to)
      .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : ord(b) - ord(a));
  }
  // 환급이 속한 달의 첫날 (한 달 시작일 설정을 따른다)
  const refDay = t => `${t.refMonth}-${U.pad(db.settings.monthStartDay || 1)}`;
  // 기간 흐름 요약 (원화, 기록 시점 환율 기준).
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
    const out = { valuation: 0, fx: 0, adjust: 0, opening: 0 };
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
      const a = before !== null && account(t.accountId);
      if (counted(a)) out[before.first ? 'opening' : t.kind] += (t.amount - before.before) * rateAt(a.currency, t.date);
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
        categoryId: r.kind === 'transfer' ? null : r.categoryId, memo: r.name, createdAt: Date.now() + i, rid: r.id };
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

  /* ===== 자주 쓰는 기록 =====  최근 90일에 같은 내용을 3번 이상 적었으면 한 번에 불러올 수 있게 한다 */
  function frequent(kind, max = 4) {
    const since = U.addDays(U.today(), -90), m = new Map();
    db.txs.forEach(t => {
      if (t.kind !== kind || t.rid || t.date < since) return;
      const k = [t.categoryId, t.accountId, t.amount, t.memo].join('|'), e = m.get(k) || { t, n: 0 };
      e.n++; if (t.date > e.t.date) e.t = t; m.set(k, e);
    });
    return [...m.values()].filter(e => e.n >= 3).sort((a, b) => b.n - a.n).slice(0, max).map(e => e.t);
  }

  /* ===== 백업 ===== */
  function exportJSON() { return JSON.stringify(db, null, 1); }
  // 백업 파일을 읽어 검사만 한다. 현재 기록은 건드리지 않는다
  function parseBackup(text) {
    const d = JSON.parse(text);
    const id = x => x && /^[\w.:-]{1,80}$/.test(String(x.id));
    const ok = d && Array.isArray(d.accounts) && Array.isArray(d.txs)
      && d.accounts.every(id) && (d.categories || []).every(id) && d.txs.every(t => id(t) && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && typeof t.amount === 'number' && isFinite(t.amount));
    if (!ok) throw new Error('형식이 올바르지 않습니다');
    return normalize(d);
  }
  // 불러오기 직전 상태를 하나 남겨 두었다가 되돌릴 수 있게 한다
  async function takeSnapshot() {
    if (backend !== 'idb') return;
    const at = Date.now();
    await idbPut([['snapshot', { at, db }]]); snapInfo = { at, count: db.txs.length };
  }
  async function restoreSnapshot() {
    const [snap] = await idbGet(['snapshot']); if (!snap) return false;
    db = normalize(snap.db); replaceAll = true; save(true); await flush();
    await idbPut([['snapshot', undefined]]); snapInfo = null; return true;
  }
  const snapshotInfo = () => snapInfo;
  function importJSON(text) { db = parseBackup(text); replaceAll = true; save(true); }
  function reset() { db = blank(); replaceAll = true; save(true); lsDel(BAK); lsDel(BROKEN); if (backend === 'idb') { snapInfo = null; idbPut([['snapshot', undefined]]).catch(() => {}); } }

  return {
    load, save, flush, sync, get, onChange, onExternal, onSaveError, takeNotice, backend: () => backend,
    rate, rateAt, setRate, ratesUpdatedAt, usedCurrencies,
    addAccount, account, updateAccount, removeAccount, startOf,
    addTx, updateTx, removeTx, tx, category, refDay, isFirstValue, unsure, valuedOn, orderOf: ord, stamp: () => _stamp, stampUp: () => { _stamp++; },
    dueDates, rule, saveRule, removeRule, toggleRule, pendingRules, runRules, upcoming, frequent,
    balances, balancesAt, balanceBefore, planned, totalKRWAt, txsIn, flow, breakdown, valuationGain, sales, fxGain,
    exportJSON, parseBackup, importJSON, takeSnapshot, restoreSnapshot, snapshotInfo, reset, blank,
  };
})();
