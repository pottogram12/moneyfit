/* ===== 공휴일 (인터넷 없이 계산) =====
   설날·추석·부처님오신날은 기기에 들어 있는 음력 달력으로 구한다.
   노동절·제헌절은 2026년부터 공휴일이고 대체공휴일도 적용된다. 선거일과 임시공휴일은 미리 알 수 없어 넣지 않았다. */
const Holiday = (() => {
  const cache = {};
  let lunarFmt;
  function lunar(d) {
    if (lunarFmt === undefined) {
      lunarFmt = null;
      for (const c of ['dangi', 'chinese']) {
        try { const f = new Intl.DateTimeFormat('en-US-u-ca-' + c, { month: 'numeric', day: 'numeric' }); if (f.resolvedOptions().calendar === c) { lunarFmt = f; break; } } catch (e) { /* 지원하지 않는 기기 */ }
      }
    }
    if (!lunarFmt) return '';
    const p = {}; lunarFmt.formatToParts(d).forEach(x => { p[x.type] = x.value; });
    return `${p.month}/${p.day}`;
  }
  function build(y) {
    const h = {}, put = (d, n) => { h[d] = h[d] ? h[d] + ', ' + n : n; };
    const one = [['03-01', '삼일절'], ['05-05', '어린이날'], ['08-15', '광복절'], ['10-03', '개천절'], ['10-09', '한글날'], ['12-25', '성탄절']];
    if (y >= 2026) one.push(['05-01', '노동절'], ['07-17', '제헌절']);
    put(`${y}-01-01`, '새해 첫날'); put(`${y}-06-06`, '현충일');
    const subs = one.map(([d, n]) => { put(`${y}-${d}`, n); return [`${y}-${d}`, n]; }), feasts = [];
    for (let d = new Date(y, 0, 1, 12); d.getFullYear() === y; d.setDate(d.getDate() + 1)) {
      const m = d.getMonth(); if (!((m < 5) || (m > 7 && m < 10))) continue;
      const l = lunar(d), s = U.ymd(d);
      if (l === '4/8') { put(s, '부처님오신날'); subs.push([s, '부처님오신날']); }
      if (l === '1/1' || l === '8/15') { const n = l === '1/1' ? '설날' : '추석'; put(U.addDays(s, -1), n + ' 연휴'); put(s, n); put(U.addDays(s, 1), n + ' 연휴'); feasts.push([s, n]); }
    }
    if (y >= 2023) {     // 대체공휴일
      const next = d => { do d = U.addDays(d, 1); while (h[d] || [0, 6].includes(U.parse(d).getDay())); return d; };
      const list = feasts.filter(([s]) => [-1, 0, 1].some(i => { const d = U.addDays(s, i); return U.parse(d).getDay() === 0 || h[d].includes(','); })).map(([s, n]) => [U.addDays(s, 1), n])
        .concat(subs.filter(([s, n]) => [0, 6].includes(U.parse(s).getDay()) || (h[s].includes(',') && !/설날|추석/.test(h[s])))).sort((a, b) => a[0] < b[0] ? -1 : 1);
      list.forEach(([s, n]) => put(next(s), n + ' 대체공휴일'));
    }
    return h;
  }
  // 이름은 한국어로 만들어 두고, 보여줄 때 언어를 바꾼다
  const say = n => { const m = /^(.*) (연휴|대체공휴일)$/.exec(n); return !m ? $t(n) : m[2] === '연휴' ? $t`${$t(m[1])} 연휴` : $t`${$t(m[1])} 대체공휴일`; };
  const name = d => { const y = +d.slice(0, 4), n = (cache[y] || (cache[y] = build(y)))[d] || ''; return n && $t.code !== 'ko' ? n.split(', ').map(say).join(', ') : n; };
  return { name, year: y => cache[y] || (cache[y] = build(y)) };
})();
