// 2.0에서 새로 생긴 규칙만 하나씩 확인한다: 첫 평가금액, 환급, 고정 지출·수입, 백업
// 사용법: node tests/rules.js
const fs = require('fs'), vm = require('vm'), path = require('path'); process.env.TZ = 'Asia/Seoul';
const D = path.join(process.env.APP || path.join(__dirname, '..'), 'js') + '/', src = ['lang','util', 'holiday', 'term', 'store'].map(f => fs.readFileSync(D + f + '.js', 'utf8')).join('\n;\n') + ';globalThis.X={U,Store,Holiday,Term,Bond};', script = new vm.Script(src);
let ok = 0, bad = 0; const check = (n, a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) ok++; else { bad++; } console.log((x === y ? 'PASS ' : 'FAIL ') + n + (x === y ? '' : `  나온 값 ${x}  맞는 값 ${y}`)); };
function world(day, mem = {}) {
  let now = Date.parse(day + 'T20:00:00+09:00'); class FD extends Date { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } }
  const el = {}, c = { localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; }, removeItem: k => { delete mem[k]; } }, setTimeout: () => 0, clearTimeout() {}, console, Intl, document: { querySelector: () => el, querySelectorAll: () => [] }, fetch: () => Promise.reject() };
  vm.createContext(c); vm.runInContext('0', c); c.Date = FD; script.runInContext(c); const X = c.X; X.Store.load(); X.at = d => { now = Date.parse(d + 'T20:00:00+09:00'); }; X.mem = mem; return X;
}
// ---- 1-1 첫 평가금액 ----
{ const { Store: S, at } = world('2027-03-10'), a = S.addAccount({ name: '주식', type: 'invest', opening: 0 }); S.addTx({ kind: 'valuation', accountId: a.id, amount: 5000000 });
  check('1-1 처음 적은 평가금액은 손익이 아님', [S.balances()[a.id].gain, S.valuationGain('2027-03-01', '2027-03-31'), S.breakdown('2027-03-01', '2027-03-31').opening], [0, 0, 5000000]);
  at('2027-04-10'); S.addTx({ kind: 'valuation', accountId: a.id, amount: 5300000 }); check('1-1 두 번째부터는 손익', [S.balances()[a.id].gain, S.valuationGain('2027-04-01', '2027-04-30')], [300000, 300000]);
  const k = S.addAccount({ name: '통장', opening: 1000000 }), b = S.addAccount({ name: '증권', type: 'invest', opening: 0 }); S.addTx({ kind: 'transfer', accountId: k.id, toAccountId: b.id, amount: 400000 }); S.addTx({ kind: 'valuation', accountId: b.id, amount: 410000 });
  check('1-1 넣은 돈이 있으면 차이만 손익', S.balances()[b.id].gain, 10000); }
// ---- 1-3 이체와 평가금액의 순서 ----
{ const { Store: S } = world('2027-03-10'), k = S.addAccount({ name: '통장', opening: 1000000 }), b = S.addAccount({ name: '증권', type: 'invest', opening: 100000 }), v = S.addTx({ kind: 'valuation', accountId: b.id, amount: 500000 });
  check('1-3 같은 날 평가금액을 찾음', S.valuedOn(b.id, '2027-03-10').id, v.id); S.addTx({ kind: 'transfer', accountId: k.id, toAccountId: b.id, amount: 400000, seq: S.orderOf(v) - .5 });
  check('1-3 이미 들어 있는 돈이면 두 번 더하지 않음', [S.balances()[b.id].bal, S.balances()[b.id].gain], [500000, 0]); }
// ---- 1-2 환급 ----
{ const { Store: S } = world('2027-02-12'), k = S.addAccount({ name: '통장', opening: 100000, openingDate: '2027-01-01' }); S.addTx({ date: '2027-01-20', kind: 'expense', amount: 60000, categoryId: 'c_trans', accountId: k.id }); S.addTx({ date: '2027-02-10', kind: 'refund', refMonth: '2027-01', amount: 20000, categoryId: 'c_trans', accountId: k.id });
  const j = S.flow('2027-01-01', '2027-01-31'), f = S.flow('2027-02-01', '2027-02-28');
  check('1-2 쓴 달의 지출에서 빠짐', [j.expense, j.byCat.c_trans, j.refund, f.expense, f.income], [40000, 40000, 20000, 0, 0]); check('1-2 통장에는 받은 날 들어옴', [S.balancesAt('2027-02-09')[k.id].bal, S.balancesAt('2027-02-10')[k.id].bal], [40000, 60000]);
  check('1-2 환급은 평가손익이 아님', S.balances()[k.id].gain, 0); check('1-2 하루·일주일 통계에서는 빼 둠', S.flow('2027-01-01', '2027-01-07', { refund: false }).expense, 0);
  S.get().settings.monthStartDay = 25; S.save(); check('1-2 한 달 시작일이 25일이어도 그 달에 들어감', S.flow('2027-01-25', '2027-02-24').refund, 20000); }
// ---- 1-4 고정 지출·수입 ----
{ const { Store: S, at } = world('2027-01-10'), k = S.addAccount({ name: '통장', opening: 9e6 }), R = o => { S.saveRule({ kind: 'expense', amount: 1000, accountId: k.id, categoryId: 'c_home', freq: 'month', start: '2027-01-10', name: '규칙', ...o }); return S.get().recurring.slice(-1)[0]; };
  const last = R({ day: 31, name: '말일' }), today = R({ day: 10, name: '오늘' }), week = R({ freq: 'week', weekday: 1, name: '월요일' }), year = R({ freq: 'year', month: 2, day: 29, name: '윤년' }); const dates = r => S.get().txs.filter(t => t.rid === r.id).map(t => t.date).sort();
  S.runRules(); check('1-4 오늘이 정한 날이면 바로 기록', dates(today), ['2027-01-10']); S.runRules(); check('1-4 두 번 열어도 한 번만 기록', dates(today), ['2027-01-10']);
  at('2027-04-02'); S.runRules(); check('1-4 말일은 달마다 다르게', dates(last), ['2027-01-31', '2027-02-28', '2027-03-31']); check('1-4 매주 월요일', [dates(week).length, dates(week)[0]], [12, '2027-01-11']); check('1-4 2월 29일은 평년에 28일', dates(year), ['2027-02-28']);
  S.toggleRule(today.id, false); at('2027-06-15'); S.runRules(); check('1-4 끄면 기록하지 않음', dates(today).length, 3); S.toggleRule(today.id, true); S.runRules(); at('2027-07-11'); S.runRules(); check('1-4 다시 켜면 그때부터', dates(today).slice(-2), ['2027-03-10', '2027-07-10']);
  const n = S.get().txs.length; S.removeTx(S.get().txs.find(t => t.rid === last.id).id); S.runRules(); check('1-4 지운 기록은 다시 생기지 않음', S.get().txs.length, n - 1);
  check('1-4 앞으로 나갈 날', S.upcoming('2027-07-01', '2027-07-31').filter(u => u.r.id === last.id).map(u => u.d), ['2027-07-31']); S.removeAccount(k.id); check('1-4 계좌를 지우면 멈춤', S.get().recurring.some(r => r.on), false); }
// ---- 매도 ----
{ const { Store: S } = world('2027-03-10'), a = S.addAccount({ name: '증권', type: 'invest', opening: 1000000 }); S.addTx({ kind: 'valuation', accountId: a.id, amount: 1300000 }); const before = JSON.stringify([S.balances()[a.id].bal, S.totalKRWAt('2027-03-31').total, S.breakdown('2027-03-01', '2027-03-31')]);
  S.addTx({ kind: 'sell', accountId: a.id, amount: 200000 }); const l = S.addTx({ kind: 'sell', accountId: a.id, amount: -50000 }); check('매도는 잔액과 총자산을 바꾸지 않음', JSON.stringify([S.balances()[a.id].bal, S.totalKRWAt('2027-03-31').total, S.breakdown('2027-03-01', '2027-03-31')]) === before, true);
  check('매도 이익과 손실을 따로 셈', S.sales('2027-03-01', '2027-03-31'), { win: 200000, lose: 50000, count: 2 }); const f = S.flow('2027-03-01', '2027-03-31'); check('매도는 수입·지출·순저축에 없음', [f.income, f.expense, f.net], [0, 0, 0]);
  S.updateAccount(a.id, { include: false }); check('합계에서 뺀 계좌의 매도는 세지 않음', S.sales('2027-03-01', '2027-03-31').count, 0); S.updateAccount(a.id, { include: true }); S.removeTx(l.id); check('매도 기록을 지우면 되돌아감', S.balances()[a.id].sold, 200000); }
// ---- 예금·적금 만기 ----
{ const { Term: T, Store: S } = world('2027-03-10'), t = (o = {}) => ({ mode: 'deposit', start: '2026-03-02', end: '2027-03-02', rate: 3, comp: 'simple', tax: 15.4, monthly: 0, ...o }), c = (o, p = 1e7) => { const r = T.calc(t(o), p); return [r.gross, r.tax, r.net, r.total]; };
  check('만기 1년 단리', c(), [300000, 46200, 253800, 10253800]); check('만기 10원 아래 세금은 버림', c({ rate: 3.1 }, 1234567), [38271, 5880, 32391, 1266958]);
  check('만기 월복리', c({ comp: 'compound' }), [304159, 46830, 257329, 10257329]); check('만기 비과세', c({ tax: 0 }), [300000, 0, 300000, 10300000]); check('만기 세율 직접', c({ tax: 5 }), [300000, 15000, 285000, 10285000]);
  check('만기 6개월', c({ end: '2026-09-02' }), [150000, 23100, 126900, 10126900]); check('만기 날수로 계산', c({ end: '2026-06-10' })[0], 82191); check('만기 말일끼리도 꽉 찬 달', T.months('2027-08-31', '2028-02-29'), { n: 6, whole: true });
  { const r = T.calc(t({ mode: 'saving', rate: 4, monthly: 300000 }), 0); check('적금 12번 단리', [r.count, r.put, r.gross, r.tax, r.total], [12, 3600000, 78000, 12010, 3665990]); }
  { const r = T.calc(t(), 1000, 2); check('외화 예금은 센트까지', [r.gross, r.tax, r.total], [30, 4.62, 1025.38]); }
  check('이상한 만기 정보는 버림', [T.clean({ start: '<img>', end: '2027-01-01', rate: 3, tax: 0 }), T.clean({ ...t(), rate: 'x' }), T.clean({ ...t(), end: '2026-01-01' }), T.clean({ ...t(), mode: '<b>', x: 1 }).mode], [null, null, null, 'deposit']);
  const a = S.addAccount({ name: '예금', type: 'save', opening: 1e7, term: t() }); check('만기가 지나면 알림', T.isDue(a, 1e7), true); S.updateAccount(a.id, { term: t({ end: '2027-03-11' }) }); check('만기 전에는 알리지 않음', T.isDue(S.account(a.id), 1e7), false);
  const j = S.exportJSON(), was = { ...S.get().accounts[0].term }; S.reset(); S.importJSON(j); const now = S.get().accounts[0].term; check('백업에 만기 정보가 담김', Object.keys(was).map(k => now[k]), Object.values(was)); }
// ---- 백업 ----
{ const X = world('2027-03-01'), { Store: S } = X, k = S.addAccount({ name: '통장', opening: 1e6 }); for (let i = 0; i < 8; i++) { X.at(X.U.addDays('2027-03-01', i)); S.addTx({ kind: 'expense', amount: 1000, accountId: k.id, categoryId: 'c_food' }); }
  S.saveRule({ name: '월세', kind: 'expense', amount: 1, accountId: k.id, categoryId: 'c_home', freq: 'month', day: 5, start: '2027-03-09' }); const j = S.exportJSON(), st = JSON.stringify(S.get()); S.reset(); S.importJSON(j); check('백업에 기록과 고정 지출이 담김', [S.balances()[k.id].bal, S.get().recurring.length, JSON.stringify(S.get()) === st], [992000, 1, true]);
  const old = JSON.parse(j); old.game = { on: true, cats: [{ id: 'cat1', name: '치즈' }], led: [], closes: {}, items: [], show: [] }; old.txs.forEach(t => { t.n = 12; t.nd = t.date; }); S.importJSON(JSON.stringify(old)); check('고양이가 담긴 2.0 백업도 기록은 그대로 읽음', [S.balances()[k.id].bal, S.get().txs.length], [992000, 8]);
  const Y = world('2027-03-10', { 'moneyfit.v1': JSON.stringify({ version: 1, accounts: [{ id: 'a', name: '옛 통장', type: 'cash', currency: 'KRW', opening: 5000 }], txs: [{ id: 't', date: '2027-01-01', kind: 'expense', amount: 1000, accountId: 'a', krw: 1000, currency: 'KRW', rate: 1 }], settings: { theme: 'mint', fs: 's', weekStart: 1 } }) }); check('1.0 데이터를 그대로 읽음', [Y.Store.balances().a.bal, Y.Store.get().settings.fs, Y.Store.get().recurring], [4000, 'm', []]); }
// ---- 공휴일 ----
{ const { Holiday: H } = world('2027-01-01'), g = d => H.name(d); check('공휴일', [g('2026-09-25'), g('2027-02-07'), g('2027-02-09'), g('2028-01-27'), g('2027-05-03'), g('2027-03-02')], ['추석', '설날', '설날 대체공휴일', '설날', '노동절 대체공휴일', '']); }
// ---- 2.3.0 종목 ----
{ const { Store: S } = world('2027-03-10'), a = S.addAccount({ name: '증권', type: 'invest', opening: 1000000, openingDate: '2027-01-01' }), k = S.addStock(a.id, '가'), T = (kind, date, o) => S.addTx({ kind, date, accountId: a.id, sid: k, amount: 0, ...o }), h = () => { const x = S.balances()[a.id]; return [x.bal, x.h[k].qty, x.h[k].cost, x.sold]; };
  const b1 = T('buy', '2027-02-01', { qty: 10, price: 10000, fee: 100 }); check('매수하면 수수료만큼만 줄어듦', h(), [999900, 10, 100100, 0]);
  T('buy', '2027-02-02', { qty: 10, price: 12000, fee: 0 }); check('평균 가격은 섞어서 구함', h(), [999900 + 20000, 20, 220100, 0]);
  const s1 = T('sell', '2027-02-03', { qty: 5, price: 15000, fee: 300 }); check('판 이익 = 받은 돈 - 산 금액의 몫', [s1.amount, h()[2]], [75000 - 300 - 55025, 165075]);
  check('투자수익이고 수입이 아님', [S.flow('2027-02-01', '2027-02-28').income, S.sales('2027-02-01', '2027-02-28').win], [0, 19675]);
  S.updateTx(b1.id, { price: 11000 }); check('지난 매수를 고치면 판 이익도 바뀜', S.tx(s1.id).amount, 75000 - 300 - (110100 + 120000) / 4);
  check('산 날보다 앞선 날짜로는 못 팖', !!S.shortOf(a.id, k, { add: { kind: 'sell', date: '2027-01-31', qty: 1, createdAt: 1 } }), true); check('남은 수량이 충분하면 매수를 지울 수 있음', !!S.shortOf(a.id, k, { skip: b1.id }), false);
  const bal = S.balances()[a.id].bal; T('split', '2027-02-04', { ratio: 10 }); check('분할해도 금액은 그대로', [S.balances()[a.id].bal, h()[1]], [bal, 150]); T('hold', '2027-02-05', { qty: 1, price: 900, now: 1500 }); check('가진 종목을 등록해도 계좌 금액은 그대로', S.balances()[a.id].bal, bal);
  const j = JSON.parse(S.exportJSON()), n = S.get().txs.length; j.txs[0].qty = 'x'; let e = ''; try { S.importJSON(JSON.stringify(j)); } catch (x) { e = x.message; } check('수량이 망가진 백업은 받지 않음', [e, S.get().txs.length], ['형식이 올바르지 않습니다', n]); }
// ---- 2.3.0 채권 ----
{ const { Store: S, Bond: B, at } = world('2027-03-10'), a = S.addAccount({ name: '채권', type: 'bond', opening: 1e7, openingDate: '2027-01-01' }), b = B.clean({ face: 1e7, rate: 3.5, every: 3, end: '2028-08-31', tax: 15.4, to: null, auto: false, paid: '2027-03-09' });
  check('이자 받는 날은 만기일에서 거꾸로', B.dates(b, '2027-03-09', '2028-08-31'), ['2027-05-31', '2027-08-31', '2027-11-30', '2028-02-29', '2028-05-31', '2028-08-31']); check('이자와 세금 (소득세 14%, 지방세 1.4%, 10원 아래 버림)', B.coupon(b), { gross: 87500, tax: 13470, net: 74030 });
  check('이자 없는 채권', [B.dates({ ...b, every: 0 }, '2027-03-09', '2028-08-31').length, B.next({ ...b, every: 0 })], [0, null]); S.updateAccount(a.id, { bond: b }); check('받는 날 전에는 알리지 않음', B.due(a), null); at('2027-09-01'); check('밀린 이자 두 번', B.due(a).days, ['2027-05-31', '2027-08-31']); check('잘못된 값은 버림', [B.clean({ ...b, every: 2 }), B.clean({ ...b, face: 'x' }), B.clean({ ...b, end: 'x' })], [null, null, null]); }
// ---- 2.3.0 부동산 ----
{ const { Store: S } = world('2027-03-10'), p = S.addAccount({ name: '통장', opening: 1e6 }), e = S.addAccount({ name: '집', type: 'estate', opening: 3e8 }); S.addTx({ kind: 'expense', accountId: p.id, amount: 1000, asset: e.id, date: '2027-02-01', categoryId: 'c_home' }); S.addTx({ kind: 'income', accountId: p.id, amount: 5000, asset: e.id, date: '2027-02-02', categoryId: 'i_etc' }); S.addTx({ kind: 'expense', accountId: p.id, amount: 7, date: '2027-02-02' });
  const f = S.assetFlow(e.id, '2027-01-01', '2027-03-10'); check('그 집에 오간 돈만 모음', [f.in, f.out, f.list.length], [5000, 1000, 2]); }
console.log(`\n${ok}/${ok + bad} 통과`); process.exit(bad ? 1 : 0);
