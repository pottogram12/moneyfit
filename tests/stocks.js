// 종목 관리 시뮬레이션: 가상 투자자가 몇 년 동안 사고팔고, 고치고, 지운다. 앱과 따로 만든 정답 장부와 견준다
// 사용법: node tests/stocks.js [투자자 수] [한 사람의 동작 수]
const fs = require('fs'), vm = require('vm'), path = require('path'); process.env.TZ = 'Asia/Seoul';
const D = path.join(process.env.APP || path.join(__dirname, '..'), 'js') + '/', script = new vm.Script(['lang','util', 'holiday', 'term', 'store'].map(f => fs.readFileSync(D + f + '.js', 'utf8')).join('\n;\n') + ';globalThis.X={U,Store,Term,Bond};');
const N = +process.argv[2] || 200, OPS = +process.argv[3] || 300; let now = 0; class FD extends Date { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } }
let bad = 0, checks = 0, sells = 0, trades = 0; const say = (u, what, a, b) => { if (bad++ < 5) console.log(`FAIL 투자자 ${u}: ${what}  앱 ${JSON.stringify(a)}  정답 ${JSON.stringify(b)}`); };
const day = n => { const d = new Date(Date.UTC(2027, 0, 1 + n)); return d.toISOString().slice(0, 10); };
for (let u = 0; u < N; u++) {
  let seed = 7919 * (u + 1); const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, ri = (a, b) => a + Math.floor(R() * (b - a + 1)), usd = u % 4 === 3, P = usd ? 100 : 1, round = x => Math.round(Number((x * P).toPrecision(14))) / P;
  const mem = {}, el = {}, c = { localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; }, removeItem: k => { delete mem[k]; } }, setTimeout: () => 0, clearTimeout() {}, console, Intl, document: { querySelector: () => el, querySelectorAll: () => [] } }; now = Date.parse('2027-01-01T03:00:00Z'); vm.createContext(c); vm.runInContext('0', c); c.Date = FD; script.runInContext(c); const S = c.X.Store; S.load();
  const bank = S.addAccount({ name: '통장', opening: 1e8, currency: usd ? 'USD' : 'KRW', openingDate: '2027-01-01' }), a = S.addAccount({ name: '증권', type: 'invest', currency: usd ? 'USD' : 'KRW', opening: 5e6, openingDate: '2027-01-01' }); if (usd) S.setRate('USD', 1400);
  const book = [], sid = [0, 1, 2, 3].map(i => S.addStock(a.id, '종목' + i)), px = [ri(1000, 90000), ri(1000, 90000), ri(1000, 90000), ri(1000, 90000)].map(x => (usd ? x / 100 : x)); let n = 0, order = 0;
  // 정답: 날짜와 적은 순서대로 처음부터 다시 계산한다 (앱의 코드를 쓰지 않는다)
  const truth = until => {
    const h = {}, gains = {}; let cash = 5e6, sold = 0;
    book.filter(t => t.date <= until).sort((x, y) => (x.date === y.date ? x.o - y.o : x.date < y.date ? -1 : 1)).forEach(t => {
      const x = ['cash', 'price', 'set'].includes(t.k) ? null : h[t.s] || (h[t.s] = { q: 0, c: 0, p: 0, v: 0 });
      if (t.k === 'cash') cash = round(cash + t.m); else if (t.k === 'set') cash = round(t.m - Object.values(h).reduce((s, x) => s + x.v, 0)); else if (t.k === 'price') Object.entries(t.ps).forEach(([s, p]) => { if (h[s]) { h[s].p = p; h[s].v = round(h[s].q * p); } });
      else if (t.k === 'buy') { const m = round(t.q * t.p) + t.f; cash = round(cash - m); x.c = round(x.c + m); x.q = +(x.q + t.q).toFixed(9); x.p = t.p; x.v = round(x.q * t.p); }
      else if (t.k === 'hold') { const old = x.v; x.c = round(x.c + round(t.q * t.p)); x.q = +(x.q + t.q).toFixed(9); x.p = t.w; x.v = round(x.q * t.w); cash = round(cash - (x.v - old)); }
      else if (t.k === 'split') { x.q = +(x.q * t.r).toFixed(9); x.p /= t.r; }
      else { const part = Math.abs(t.q - x.q) < 1e-9 ? x.c : round(x.c * t.q / x.q), got = round(t.q * t.p) - t.f, g = round(got - part); cash = round(cash + got); x.c = round(x.c - part); x.q = +(x.q - t.q).toFixed(9); if (Math.abs(x.q) < 1e-9) { x.q = 0; x.c = 0; } x.p = t.p; x.v = round(x.q * t.p); gains[t.id] = g; sold = round(sold + g); }
    });
    return { h, cash, sold, gains, bal: round(cash + Object.values(h).reduce((s, x) => s + x.v, 0)) };
  };
  const held = (list, s) => { let q = 0, ok = true; list.filter(t => t.s === s && ['buy', 'hold', 'sell', 'split'].includes(t.k)).sort((x, y) => (x.date === y.date ? x.o - y.o : x.date < y.date ? -1 : 1)).forEach(t => { if (t.k === 'buy' || t.k === 'hold') q += t.q; else if (t.k === 'split') q *= t.r; else { if (t.q > q + 1e-9) ok = false; q -= t.q; } }); return ok; };
  for (let k = 0; k < OPS; k++) {
    n += ri(0, 6); now = Date.parse(day(n) + 'T03:00:00Z') + k; const d = R() < .85 ? day(n) : day(Math.max(0, n - ri(1, 60))), s = ri(0, 3), op = R(); px.forEach((p, i) => { px[i] = Math.max(usd ? .5 : 100, usd ? Math.round(p * (1 + (R() - .49) * .08) * 100) / 100 : Math.round(p * (1 + (R() - .49) * .08))); });
    const q = usd && R() < .5 ? ri(1, 400000) / 1e4 : ri(1, 60), f = R() < .5 ? 0 : usd ? ri(1, 300) / 100 : ri(1, 900), base = { accountId: a.id, date: d, createdAt: now, categoryId: null }, add = (e, tx) => { e.o = now; e.date = d; const t = S.addTx({ ...base, ...tx }); e.id = t.id; book.push(e); };
    if (op < .03) { const w = px[s], pp = usd ? Math.round(w * (.7 + R() * .6) * 100) / 100 : Math.round(w * (.7 + R() * .6)); add({ k: 'hold', s, q, p: pp, w }, { kind: 'hold', sid: sid[s], qty: q, price: pp, now: w, amount: q * w }); }
    else if (op < .05) { const m = round(ri(1, 900) * 10000 * (usd ? .01 : 1)); add({ k: 'set', m }, { kind: R() < .5 ? 'valuation' : 'adjust', amount: m, base: R() < .3 }); }
    else if (op < .36) { trades++; add({ k: 'buy', s, q, p: px[s], f }, { kind: 'buy', sid: sid[s], qty: q, price: px[s], fee: f, amount: q * px[s] + f }); }
    else if (op < .62) {
      const now0 = truth(day(99999)).h[s], qq = now0 && now0.q > 0 ? (R() < .25 ? now0.q : Math.min(q, now0.q)) : q, e = { k: 'sell', s, q: qq, p: px[s], f, date: d, o: now }, ok = held([...book, e], s), app = !S.shortOf(a.id, sid[s], { add: { kind: 'sell', date: d, qty: qq, createdAt: now } }); checks++;
      if (ok !== app) say(u, `${d}에 ${qq}주를 팔 수 있는지`, app, ok); if (!ok) continue; trades++; sells++; add({ k: 'sell', s, q: qq, p: px[s], f }, { kind: 'sell', sid: sid[s], qty: qq, price: px[s], fee: f, amount: 0 });
    } else if (op < .74) { const ps = {}, px2 = {}; sid.forEach((id, i) => { if (R() < .8) { ps[i] = px[i]; px2[id] = px[i]; } }); if (Object.keys(ps).length) add({ k: 'price', ps }, { kind: 'price', prices: px2, amount: 0 }); }
    else if (op < .82) { const m = ri(1, 900) * 1000; add({ k: 'cash', m }, { kind: 'transfer', accountId: bank.id, toAccountId: a.id, amount: m }); }
    else if (op < .86) { const m = ri(1, 300) * 10; add({ k: 'cash', m }, { kind: 'income', amount: m, sid: sid[s], categoryId: 'i_interest' }); }
    else if (op < .875) { const r = [2, 5, 10][ri(0, 2)], e = { k: 'split', s, r, date: d, o: now }; if (held([...book, e], s)) add({ k: 'split', s, r }, { kind: 'split', sid: sid[s], ratio: r, amount: 0 }); }
    else if (book.length) {                        // 지난 기록을 고치거나 지운다
      const i = ri(0, book.length - 1), e = book[i], rest = book.filter(x => x !== e);
      if (op < .94) { if (e.s != null && !held(rest, e.s)) { checks++; if (!S.shortOf(a.id, sid[e.s], { skip: e.id })) say(u, '지울 수 없는 기록을 지울 수 있다고 함', 1, 0); continue; } S.removeTx(e.id); book.splice(i, 1); }
      else if (e.k === 'buy' || e.k === 'sell') { const e2 = { ...e, q: Math.max(1, Math.round(e.q * (.5 + R()))), p: usd ? Math.round(e.p * (.8 + R() * .4) * 100) / 100 : Math.round(e.p * (.8 + R() * .4)) }; if (!held([...rest, e2], e.s)) continue; Object.assign(e, e2); S.updateTx(e.id, { qty: e.q, price: e.p }); }
    }
    if (k % 7 === 0 || k === OPS - 1) {
      const T = truth(day(n)), B = S.balances()[a.id], h = {}; checks += 6; Object.entries(B.h || {}).forEach(([id, x]) => { h[sid.indexOf(id)] = x; });
      if (Math.abs(B.bal - T.bal) > .005) say(u, `${k}번째 평가금액`, B.bal, T.bal); if (Math.abs((B.sold || 0) - T.sold) > .005) say(u, `${k}번째 판 이익`, B.sold, T.sold); if (Math.abs(B.bal - S.worth(B) - T.cash) > .005) say(u, `${k}번째 예수금`, B.bal - S.worth(B), T.cash);
      const un = Object.values(T.h).reduce((z, x) => z + x.v - x.c, 0); if (B.h && Math.abs(B.gain - un - T.sold) > .01) say(u, `${k}번째 들인 돈보다`, B.gain, un + T.sold);
      Object.keys(T.h).forEach(s2 => { const x = h[s2] || { qty: 0, cost: 0, val: 0 }; if (Math.abs(x.qty - T.h[s2].q) > 1e-7 || Math.abs(x.cost - T.h[s2].c) > .005 || Math.abs(x.val - T.h[s2].v) > .005) say(u, `${k}번째 종목${s2}`, x, T.h[s2]); });
      const G = truth(day(99999)).gains; S.get().txs.forEach(t => { if (t.kind === 'sell' && Math.abs(t.amount - G[t.id]) > .005) say(u, `${t.date} 매도 이익`, t.amount, G[t.id]); });
      // 총자산 변화 = 모은 돈 + 가격 변동 + 환율
      const from = day(Math.max(0, n - 90)), to = day(n), w = S.breakdown(from, to), fl = S.flow(from, to), d0 = S.totalKRWAt(c.X.U.addDays(from, -1)).total, d1 = S.totalKRWAt(to).total, sum = fl.net + w.valuation + w.fx + w.adjust + w.opening + w.move; if (Math.abs(d1 - d0 - sum) > 1 + Math.abs(d1) * 1e-9) say(u, `${from}~${to} 총자산 변화`, d1 - d0, sum);
    }
  }
  const j = S.exportJSON(), b0 = JSON.stringify(S.balances()[a.id]); S.reset(); S.importJSON(j); if (JSON.stringify(S.balances()[a.id]) !== b0) say(u, '백업에서 되살리기', 0, 1);
}
console.log(`투자자 ${N}명, 매수·매도 ${trades.toLocaleString()}건(매도 ${sells.toLocaleString()}건), 확인 ${checks.toLocaleString()}번, 틀린 것 ${bad}건`); process.exit(bad ? 1 : 0);
