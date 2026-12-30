/* ===== 예금·적금 만기 계산 =====
   계좌에 { term: { mode, start, end, rate, comp, tax, monthly, to, auto, rates } }로 저장한다
   end가 null이면 만기가 없는 통장(주택청약종합저축, 파킹통장), rate가 null이면 이율을 적지 않은 것이다
   rates: 이율이 바뀐 적이 있을 때만 [{ from: 이 날부터, rate }]. 맨 뒤의 이율이 rate와 같다
   mode: deposit(한 번에 맡김) | saving(다달이 넣음), comp: simple(단리) | compound(월복리), tax: 세율(%) */
const Term = (() => {
  // 시작일부터 만기일까지 꽉 찬 달 수. whole: 며칠 남지 않고 딱 떨어지는지
  function months(a, b) { let n = 0; while (n < 1200 && U.addMonths(a, n + 1) <= b) n++; return { n, whole: U.addMonths(a, n) === b }; }
  // 일반 과세는 소득세 14%와 지방소득세 1.4%를 따로 떼고, 각각 10원 아래는 버린다
  function taxOf(gross, rate, digits) {
    if (!(rate > 0) || !(gross > 0)) return 0;
    if (digits) return Math.round(gross * rate) / 100;
    if (Math.abs(rate - 15.4) < 1e-9) { const a = Math.floor(gross * .14 / 10 + 1e-6) * 10; return a + Math.floor(a * .1 / 10 + 1e-6) * 10; }
    return Math.floor(gross * rate / 100 / 10 + 1e-6) * 10;
  }
  const rateOn = (t, d) => { let r = t.rates ? t.rates[0].rate : t.rate; (t.rates || []).forEach(x => { if (x.from <= d) r = x.rate; }); return r || 0; };
  // a부터 b까지의 이율. 그 사이에 바뀌었으면 날수로 평균 낸다
  function between(t, a, b) {
    const n = t.rates ? U.daysBetween(a, b) : 0; if (n <= 0) return (t.rate || 0) / 100;
    return U.sum(t.rates.map((x, i) => { const from = i && x.from > a ? x.from : a, next = t.rates[i + 1], to = next && next.from < b ? next.from : b; return to > from ? x.rate * U.daysBetween(from, to) : 0; })) / n / 100;
  }
  // 이자를 계산할 만큼 적었는지. 다달이 넣는 돈이 정해지지 않은 적금은 계산할 수 없다
  const enough = t => !!t.end && t.rate > 0 && (t.mode !== 'saving' || t.monthly > 0);
  function calc(t, principal, digits = 0) {
    if (!enough(t)) return { put: principal, count: 0, gross: 0, tax: 0, net: 0, total: principal, known: false };
    const m = months(t.start, t.end), P = 10 ** digits;
    const grow = (won, y, from) => { const r = between(t, from, t.end); return t.comp === 'compound' ? won * ((1 + r / 12) ** (y * 12) - 1) : won * r * y; };
    let gross = 0, put = principal, count = 0;
    if (t.mode === 'saving') {
      put = 0;
      for (let k = 0; k < (m.whole ? m.n : m.n + 1); k++) { const d = U.addMonths(t.start, k); count++; put += t.monthly; gross += grow(t.monthly, m.whole ? (m.n - k) / 12 : U.daysBetween(d, t.end) / 365, d); }
    } else gross = grow(principal, m.whole ? m.n / 12 : U.daysBetween(t.start, t.end) / 365, t.start);
    gross = Math.floor(gross * P + 1e-6) / P;
    const tax = taxOf(gross, t.tax, digits), net = Math.round((gross - tax) * P) / P;
    return { put, count, gross, tax, net, total: Math.round((put + net) * P) / P, known: true };
  }
  const digitsOf = a => (CURRENCIES[a.currency] || {}).digits || 0;
  // 만기가 없을 때: 지금 잔액과 이율로 1년 두면 붙는 이자
  function yearly(a, bal) {
    const t = a.term, r = rateOn(t, U.today()) / 100, P = 10 ** digitsOf(a); if (!(r > 0) || !(bal > 0)) return null;
    const gross = Math.floor(bal * (t.comp === 'compound' ? (1 + r / 12) ** 12 - 1 : r) * P + 1e-6) / P, tax = taxOf(gross, t.tax, digitsOf(a)); return { gross, tax, net: Math.round((gross - tax) * P) / P };
  }
  const plan = (a, bal) => (a && a.term && a.term.end ? calc(a.term, Math.max(0, bal), digitsOf(a)) : null);
  const isDue = (a, bal) => !!(a && a.term && !a.archived && a.term.end && a.term.end <= U.today() && bal > 0);
  // 백업에서 온 값이 이상하면 만기 정보만 버린다
  const day = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s), num = (v, hi) => typeof v === 'number' && isFinite(v) && v >= 0 && v <= hi;
  function clean(t) {
    if (!t || !day(t.start) || !(t.end == null || t.end === '' || (day(t.end) && t.start < t.end)) || !(t.rate == null || num(t.rate, 100)) || !num(t.tax, 100) || !num(t.monthly || 0, 1e13)) return null;
    const rates = Array.isArray(t.rates) ? t.rates.filter(x => x && day(x.from) && num(x.rate, 100)).map(x => ({ from: x.from, rate: x.rate })).sort((a, b) => (a.from < b.from ? -1 : 1)) : [];
    const v = { mode: t.mode === 'saving' ? 'saving' : 'deposit', start: t.start, end: t.end || null, rate: t.rate > 0 ? t.rate : null, comp: t.comp === 'compound' ? 'compound' : 'simple', tax: t.tax, monthly: t.monthly || 0, to: typeof t.to === 'string' ? t.to : null, auto: !!t.auto };
    if (rates.length > 1 && v.rate) { v.rates = rates; v.rate = rates[rates.length - 1].rate; }
    return v;
  }
  return { calc, plan, isDue, clean, months, taxOf, rateOn, yearly, enough };
})();

/* ===== 채권의 이자와 만기 =====
   계좌에 { bond: { face, rate, every, end, tax, to, auto, paid } }로 저장한다
   face: 만기에 돌려받는 돈(액면), rate: 1년 이율(%), every: 몇 달마다 이자를 받는지(0이면 이자 없이 싸게 사서 만기에 액면을 받는 채권)
   paid: 이 날까지의 이자는 이미 처리했다 */
const Bond = (() => {
  // 만기일에서 거꾸로 세어 이자 받는 날을 구한다. from 다음 날부터 to까지
  function dates(b, from, to) {
    const out = []; if (!b || !b.every) return out;
    for (let k = 0; k < 1200; k++) { const d = U.addMonths(b.end, -b.every * k); if (d <= from) break; if (d <= to) out.push(d); }
    return out.reverse();
  }
  function coupon(b, digits = 0) { const P = 10 ** digits, gross = Math.floor(b.face * b.rate / 100 * b.every / 12 * P + 1e-6) / P, tax = Term.taxOf(gross, b.tax, digits); return { gross, tax, net: Math.round((gross - tax) * P) / P }; }
  const next = b => dates(b, b.paid > U.addDays(U.today(), -1) ? b.paid : U.addDays(U.today(), -1), b.end)[0] || null;
  // 오늘까지 받았어야 하는데 아직 적지 않은 이자와 만기
  const due = a => (!a || !a.bond || a.archived ? null : (x => (x.days.length || x.over ? x : null))({ days: dates(a.bond, a.bond.paid, U.today()), over: a.bond.end <= U.today() }));
  const day = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s), num = (v, hi) => typeof v === 'number' && isFinite(v) && v >= 0 && v <= hi;
  const clean = b => (b && day(b.end) && num(b.face, 1e14) && b.face > 0 && num(b.rate, 100) && num(b.tax, 100) && [0, 1, 3, 6, 12].includes(b.every)
    ? { face: b.face, rate: b.rate, every: b.every, end: b.end, tax: b.tax, to: typeof b.to === 'string' ? b.to : null, auto: !!b.auto, paid: day(b.paid) ? b.paid : U.addDays(U.today(), -1) } : null);
  return { dates, coupon, next, due, clean };
})();
