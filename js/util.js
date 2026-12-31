/* ===== 공용 유틸 ===== */
const U = (() => {

  const uid = (p='id') => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* --- 숫자 포맷: 1,000,000 --- */
  function comma(n, digits = 0) {
    if (n === null || n === undefined || isNaN(n)) return '0';
    const neg = n < 0;
    const v = Math.abs(n);
    const s = v.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return (neg ? '-' : '') + s;
  }
  // 기본 화폐: 합계와 달력, 예산을 이 화폐로 보여준다. 설정에서 바꾼다 (Store.setBase)
  let BASE = 'KRW';
  const setBase = c => { BASE = CURRENCIES[c] ? c : 'KRW'; }, base = () => BASE, digits = (c = BASE) => (CURRENCIES[c] || { digits: 2 }).digits, toBase = n => +(n || 0).toFixed(digits()) || 0;
  const scale = (c = BASE) => (CURRENCIES[c] || { s: 1 }).s;      // 만 원쯤 되는 돈을 그 화폐로 셀 때 곱하는 수
  // 원화 표시 (소수점 없음)
  const KO = $t.code === 'ko', sign$ = s => (KO ? s : s.replace(/^([+-]?)/, '$1₩'));      // 한국어는 1,000원, 다른 언어는 ₩1,000
  const krw = n => sign$(comma(Math.round(n || 0))) + (KO ? '원' : ''), won = n => (BASE === 'KRW' ? krw(n) : fx(n || 0, BASE));      // won: 기본 화폐로
  const wonS = n => comma(toBase(n), digits());
  // 부호 포함
  function signed(n, suffix = '원') {
    if (BASE !== 'KRW' && suffix === '원') { const v = toBase(n); return (v > 0 ? '+' : v < 0 ? '-' : '') + fx(Math.abs(v), BASE); }
    const r = Math.round(n || 0);
    const s = (r > 0 ? '+' : r < 0 ? '-' : '') + comma(Math.abs(r)); return suffix === '원' && !KO ? sign$(s) : s + suffix;
  }
  // 외화 표시
  function fx(n, code) {
    if (code === 'KRW') return krw(n);
    const c = CURRENCIES[code] || { symbol: '', digits: 2 };
    const d = c.digits;
    return (n < 0 && Math.round(-n * 10 ** d) ? '-' : '') + c.symbol + comma(Math.abs(n), d);      // -$12.30
  }
  // 축약 (그래프 축)
  function abbr(n) {
    const v = Math.abs(n); const s = n < 0 ? '-' : '';
    if (v >= 1e8) return s + (v / 1e8).toFixed(v >= 1e9 ? 0 : 1).replace(/\.0$/, '') + '억';
    if (v >= 1e4) return s + (v / 1e4).toFixed(v >= 1e6 ? 0 : 0).replace(/\.0$/, '') + '만';
    if (v >= 1000) return s + comma(Math.round(v / 1000)) + '천';
    return s + comma(Math.round(v));
  }
  const K3 = { en: ['K', 'M', 'B'], vi: ['K', 'tr', 'tỷ'] }[$t.code], WAN = { ja: ['万', '億', '兆', 'ウォン'], zh: ['万', '亿', '万亿', '韩元'] }[$t.code] || ['만', '억', '조', '원'];
  // 달력 칸처럼 좁은 곳: 9,500 / 10.8만 / 212만 / 1235만 / 1.2억 (글자를 아주 크게 볼 때는 10만부터 소수점을 뺀다)
  function short(n, big = false) {
    if (digits() && Math.abs(n || 0) < 1000) { const x = Math.abs(n || 0); return String(+x.toFixed(x < 10 ? 2 : x < 100 ? 1 : 0)); }      // 4.5, 12.8, 134
    const v = Math.abs(Math.round(n || 0));
    if (v < 1e4) return comma(v);
    if (K3) { const [d, u] = v < 999500 ? [1e3, K3[0]] : v < 999.5e6 ? [1e6, K3[1]] : [1e9, K3[2]], x = v / d; return (x >= (big ? 10 : 100) ? Math.round(x) : +x.toFixed(1)) + u; }
    const man = v >= (big ? 1e5 : 1e6) ? Math.round(v / 1e4) : +(v / 1e4).toFixed(1);
    if (man < 1e4) return man + WAN[0];
    const eok = v / 1e8;
    return (eok >= 100 ? comma(Math.round(eok)) : +eok.toFixed(1)) + WAN[1];
  }
  // 글자 폭 어림(글자 크기의 몇 배인지): 숫자 .6, 쉼표·점 .28, 한글 .9
  const wide = s => [...String(s)].reduce((a, c) => a + (/[.,]/.test(c) ? .28 : /[\d•]/.test(c) ? .6 : /[a-z]/i.test(c) ? .7 : .9), 0);
  // 입력창용: 숫자만 남기고 콤마 삽입 (소수점 허용)
  function maskNumber(str, allowDecimal = false, allowMinus = false) {
    if (str == null) return '';
    const sign = allowMinus && /^\s*-/.test(String(str)) ? '-' : '';
    let s = String(str).replace(/[^\d.]/g, '');
    if (!allowDecimal) s = s.replace(/\./g, '');
    const parts = s.split('.');
    let int = parts[0].replace(/^0+(?=\d)/, '');
    const out = int === '' ? '' : Number(int).toLocaleString('en-US');
    if (allowDecimal && parts.length > 1) return sign + out + '.' + parts.slice(1).join('').slice(0, 4);
    return sign + out;
  }
  const unmask = s => { const v = parseFloat(String(s == null ? '' : s).replace(/,/g, '')); return isNaN(v) ? 0 : v; };
  // 금액 한글 읽기 (1,530,000 → 153만)
  function korean(n) {
    n = Math.round(Math.abs(n || 0)); if (!n || K3) return '';
    const u = [[1e12, WAN[2]], [1e8, WAN[1]], [1e4, WAN[0]]]; let out = '', rest = n;
    for (const [d, name] of u) { const q = Math.floor(rest / d); if (q) { out += comma(q) + name + ' '; rest -= q * d; } }
    if (rest) out += comma(rest);
    return out.trim() + WAN[3];
  }

  /* --- 날짜 --- */
  const pad = n => String(n).padStart(2, '0');
  const today = () => ymd(new Date());
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); }
  function addDays(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); }
  function addMonths(s, n) { const d = parse(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, daysInMonth(d.getFullYear(), d.getMonth()))); return ymd(d); }
  function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
  const WD = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], ja: ['日', '月', '火', '水', '木', '金', '土'], zh: ['日', '一', '二', '三', '四', '五', '六'], vi: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] }[$t.code] || ['일', '월', '화', '수', '목', '금', '토'];
  function weekday(s) { return WD[parse(s).getDay()]; }
  function fmtDate(s) { const d = parse(s); return $t`${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`; }
  // 요일 없이. 올해가 아니면 연도까지 적는다
  function fmtDay(s) { const d = parse(s), y = d.getFullYear(); return y === parse(today()).getFullYear() ? $t`${d.getMonth() + 1}월 ${d.getDate()}일` : $t`${y}년 ${d.getMonth() + 1}월 ${d.getDate()}일`; }
  function fmtDateShort(s) { const d = parse(s); return $t.code === 'en' ? `${d.getMonth() + 1}/${d.getDate()}` : $t.code === 'vi' ? `${d.getDate()}/${d.getMonth() + 1}` : `${d.getMonth() + 1}.${d.getDate()}`; }
  function monthStart(s) { const d = parse(s); d.setDate(1); return ymd(d); }
  function monthEnd(s) { const d = parse(s); d.setMonth(d.getMonth() + 1, 0); return ymd(d); }
  function yearStart(s) { return parse(s).getFullYear() + '-01-01'; }
  function yearEnd(s) { return parse(s).getFullYear() + '-12-31'; }
  function weekStart(s, startDow = 1) { const d = parse(s); const diff = (d.getDay() - startDow + 7) % 7; d.setDate(d.getDate() - diff); return ymd(d); }
  function weekEnd(s, startDow = 1) { return addDays(weekStart(s, startDow), 6); }
  function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  function relDays(s) {
    const n = daysBetween(s, today());
    if (n <= 0) return $t('오늘'); if (n === 1) return $t('어제');
    if (n < 7) return $t`${n}일 전`; if (n < 30) return $t`${Math.floor(n / 7)}주 전`;
    if (n < 365) return $t`${Math.floor(n / 30)}개월 전`;
    return $t`${Math.floor(n / 365)}년 전`;
  }
  // 주차 라벨
  function weekLabel(s, startDow = 1) {
    const ws = weekStart(s, startDow), we = weekEnd(s, startDow);
    const d = parse(ws); const nth = Math.ceil((d.getDate() + 6) / 7);
    return $t`${d.getMonth() + 1}월 ${nth}주 (${fmtDateShort(ws)}~${fmtDateShort(we)})`;
  }

  /* --- DOM --- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function download(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sum = arr => arr.reduce((a, b) => a + b, 0);

  return { base, setBase, scale, digits, toBase, uid, comma, won, wonS, signed, fx, abbr, short, wide, maskNumber, unmask, korean, today, ymd, parse, addDays, addMonths, daysInMonth, weekday, WD, bigWords: !K3, fmtDate, fmtDay, fmtDateShort, monthStart, monthEnd, yearStart, yearEnd, weekStart, weekEnd, daysBetween, relDays, weekLabel, $, $$, esc, download, clamp, sum, pad };
})();

/* 통화 정의. per = 입력 편의 단위 (엔은 100엔당), s = 금액 크기 (만 원 × s가 그 화폐의 비슷한 자릿수), near = 어림 환율(원). 예시와 입력 방향을 정할 때만 쓴다 */
const CURRENCIES = {
  KRW: { name: $t('원화'), symbol: '₩', digits: 0, per: 1, s: 1, near: 1 },
  USD: { name: $t('미국 달러'), symbol: '$', digits: 2, per: 1, s: .001, near: 1400 },
  JPY: { name: $t('일본 엔'), symbol: '¥', digits: 0, per: 100, s: .1, near: 9.3 },
  EUR: { name: $t('유로'), symbol: '€', digits: 2, per: 1, s: .001, near: 1500 },
  CNY: { name: $t('위안'), symbol: '¥', digits: 2, per: 1, s: .01, near: 195 },
  GBP: { name: $t('파운드'), symbol: '£', digits: 2, per: 1, s: .001, near: 1800 },
  HKD: { name: $t('홍콩 달러'), symbol: 'HK$', digits: 2, per: 1, s: .01, near: 180 },
  VND: { name: $t('동'), symbol: '₫', digits: 0, per: 100, s: 20, near: .055 },
};
