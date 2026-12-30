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
  // 원화 표시 (소수점 없음)
  const won = n => comma(Math.round(n || 0)) + '원';
  const wonS = n => comma(Math.round(n || 0));
  // 부호 포함
  function signed(n, suffix = '원') {
    const r = Math.round(n || 0);
    return (r > 0 ? '+' : r < 0 ? '-' : '') + comma(Math.abs(r)) + suffix;
  }
  // 외화 표시
  function fx(n, code) {
    if (code === 'KRW') return won(n);
    const c = CURRENCIES[code] || { symbol: '', digits: 2 };
    const d = code === 'KRW' ? 0 : c.digits;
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
  // 달력 칸처럼 좁은 곳: 9,500 / 10.8만 / 212만 / 1235만 / 1.2억 (글자를 아주 크게 볼 때는 10만부터 소수점을 뺀다)
  function short(n, big = false) {
    const v = Math.abs(Math.round(n || 0));
    if (v < 1e4) return comma(v);
    const man = v >= (big ? 1e5 : 1e6) ? Math.round(v / 1e4) : +(v / 1e4).toFixed(1);
    if (man < 1e4) return man + '만';
    const eok = v / 1e8;
    return (eok >= 100 ? comma(Math.round(eok)) : +eok.toFixed(1)) + '억';
  }
  // 글자 폭 어림(글자 크기의 몇 배인지): 숫자 .6, 쉼표·점 .28, 한글 .9
  const wide = s => [...String(s)].reduce((a, c) => a + (/[.,]/.test(c) ? .28 : /[\d•]/.test(c) ? .6 : .9), 0);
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
    n = Math.round(Math.abs(n || 0)); if (!n) return '';
    const u = [[1e12, '조'], [1e8, '억'], [1e4, '만']]; let out = '', rest = n;
    for (const [d, name] of u) { const q = Math.floor(rest / d); if (q) { out += comma(q) + name + ' '; rest -= q * d; } }
    if (rest) out += comma(rest);
    return out.trim() + '원';
  }

  /* --- 날짜 --- */
  const pad = n => String(n).padStart(2, '0');
  const today = () => ymd(new Date());
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); }
  function addDays(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); }
  function addMonths(s, n) { const d = parse(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, daysInMonth(d.getFullYear(), d.getMonth()))); return ymd(d); }
  function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  function weekday(s) { return WD[parse(s).getDay()]; }
  function fmtDate(s) { const d = parse(s); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`; }
  // 요일 없이. 올해가 아니면 연도까지 적는다
  function fmtDay(s) { const d = parse(s), y = d.getFullYear(); return `${y === parse(today()).getFullYear() ? '' : `${y}년 `}${d.getMonth() + 1}월 ${d.getDate()}일`; }
  function fmtDateShort(s) { const d = parse(s); return `${d.getMonth() + 1}.${d.getDate()}`; }
  function monthStart(s) { const d = parse(s); d.setDate(1); return ymd(d); }
  function monthEnd(s) { const d = parse(s); d.setMonth(d.getMonth() + 1, 0); return ymd(d); }
  function yearStart(s) { return parse(s).getFullYear() + '-01-01'; }
  function yearEnd(s) { return parse(s).getFullYear() + '-12-31'; }
  function weekStart(s, startDow = 1) { const d = parse(s); const diff = (d.getDay() - startDow + 7) % 7; d.setDate(d.getDate() - diff); return ymd(d); }
  function weekEnd(s, startDow = 1) { return addDays(weekStart(s, startDow), 6); }
  function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  function relDays(s) {
    const n = daysBetween(s, today());
    if (n <= 0) return '오늘'; if (n === 1) return '어제';
    if (n < 7) return n + '일 전'; if (n < 30) return Math.floor(n / 7) + '주 전';
    if (n < 365) return Math.floor(n / 30) + '개월 전';
    return Math.floor(n / 365) + '년 전';
  }
  // 주차 라벨
  function weekLabel(s, startDow = 1) {
    const ws = weekStart(s, startDow), we = weekEnd(s, startDow);
    const d = parse(ws); const nth = Math.ceil((d.getDate() + 6) / 7);
    return `${d.getMonth() + 1}월 ${nth}주 (${fmtDateShort(ws)}~${fmtDateShort(we)})`;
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

  return { uid, comma, won, wonS, signed, fx, abbr, short, wide, maskNumber, unmask, korean, today, ymd, parse, addDays, addMonths, daysInMonth, weekday, WD, fmtDate, fmtDay, fmtDateShort, monthStart, monthEnd, yearStart, yearEnd, weekStart, weekEnd, daysBetween, relDays, weekLabel, $, $$, esc, download, clamp, sum, pad };
})();

/* 통화 정의: rate = 1단위당 원화. per = 입력 편의 단위 (엔은 100엔당) */
const CURRENCIES = {
  KRW: { name: '원화', symbol: '₩', digits: 0, per: 1 },
  USD: { name: '미국 달러', symbol: '$', digits: 2, per: 1 },
  JPY: { name: '일본 엔', symbol: '¥', digits: 0, per: 100 },
  EUR: { name: '유로', symbol: '€', digits: 2, per: 1 },
  CNY: { name: '위안', symbol: '¥', digits: 2, per: 1 },
  GBP: { name: '파운드', symbol: '£', digits: 2, per: 1 },
  HKD: { name: '홍콩 달러', symbol: 'HK$', digits: 2, per: 1 },
  VND: { name: '동', symbol: '₫', digits: 0, per: 100 },
};
