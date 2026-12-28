/* ===== 예금·적금 만기 계산 =====
   계좌에 { term: { mode, start, end, rate, comp, tax, monthly, to, auto } }로 저장한다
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
  function calc(t, principal, digits = 0) {
    const r = t.rate / 100, m = months(t.start, t.end), P = 10 ** digits;
    const grow = (won, y) => (t.comp === 'compound' ? won * ((1 + r / 12) ** (y * 12) - 1) : won * r * y);
    let gross = 0, put = principal, count = 0;
    if (t.mode === 'saving') {
      put = 0;
      for (let k = 0; k < (m.whole ? m.n : m.n + 1); k++) { count++; put += t.monthly; gross += grow(t.monthly, m.whole ? (m.n - k) / 12 : U.daysBetween(U.addMonths(t.start, k), t.end) / 365); }
    } else gross = grow(principal, m.whole ? m.n / 12 : U.daysBetween(t.start, t.end) / 365);
    gross = Math.floor(gross * P + 1e-6) / P;
    const tax = taxOf(gross, t.tax, digits), net = Math.round((gross - tax) * P) / P;
    return { put, count, gross, tax, net, total: Math.round((put + net) * P) / P };
  }
  const digitsOf = a => (CURRENCIES[a.currency] || {}).digits || 0;
  const plan = (a, bal) => (a && a.term ? calc(a.term, Math.max(0, bal), digitsOf(a)) : null);
  const isDue = (a, bal) => !!(a && a.term && !a.archived && a.term.end <= U.today() && bal > 0);
  // 백업에서 온 값이 이상하면 만기 정보만 버린다
  const day = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s), num = (v, hi) => typeof v === 'number' && isFinite(v) && v >= 0 && v <= hi;
  const clean = t => (t && day(t.start) && day(t.end) && t.start < t.end && num(t.rate, 100) && num(t.tax, 100) && num(t.monthly || 0, 1e13)
    ? { mode: t.mode === 'saving' ? 'saving' : 'deposit', start: t.start, end: t.end, rate: t.rate, comp: t.comp === 'compound' ? 'compound' : 'simple', tax: t.tax, monthly: t.monthly || 0, to: typeof t.to === 'string' ? t.to : null, auto: !!t.auto } : null);
  return { calc, plan, isDue, clean, months };
})();
