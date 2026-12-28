/* ===== 차트 (외부 라이브러리 없음) ===== */
const Charts = (() => {
  // 한 가지 색의 농도로만 구분한다. 큰 것부터 진하게
  const RAMP = ['var(--d1)', 'var(--d2)', 'var(--d3)', 'var(--d4)'], REST = 'var(--gray)';

  /* 꺾은선: 점을 누르면 그 달의 값과 앞 달과의 차이가 나온다 */
  function line(id, pts, sel, fmt, word) {
    if (!pts.length) return '';
    const i = U.clamp(sel == null ? pts.length - 1 : sel, 0, pts.length - 1), v = pts.map(p => p.value);
    const lo = Math.min(...v), hi = Math.max(...v), y = v.map(x => hi === lo ? 45 : 78 - (x - lo) / (hi - lo) * 58), n = pts.length, X = k => (k + .5) / n * 100;
    const path = y.map((q, k) => `${k ? 'L' : 'M'}${(X(k) * 6).toFixed(1)} ${q.toFixed(1)}`).join(' ');
    const d = i ? v[i] - v[i - 1] : null;
    return `<div class="between lhead"><b>${U.esc(pts[i].label)} ${fmt(v[i])}</b><span>${d === null ? '' : `${U.esc(pts[i - 1].label)}보다 ${d >= 0 ? '+' : '-'}${fmt(Math.abs(d))}`}</span></div>
      <div class="line" role="group" aria-label="${U.esc(word)}"><svg aria-hidden="true" viewBox="0 0 600 100" preserveAspectRatio="none"><path d="${path} L${(X(n - 1) * 6).toFixed(1)} 100 L${(X(0) * 6).toFixed(1)} 100 Z" fill="var(--m0)"/><path d="${path}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
      ${y.map((q, k) => `<i class="${k === i ? 'on' : ''}" style="left:${X(k).toFixed(2)}%;top:${(q * .72).toFixed(1)}px"></i>`).join('')}
      <div class="taps" style="grid-template-columns:repeat(${n},minmax(0,1fr))">${pts.map((p, k) => `<button data-act="point" data-c="${id}" data-i="${k}" aria-pressed="${k === i}" aria-label="${U.esc(p.label)} ${fmt(p.value)}"><span class="${k === i ? 'on' : ''}">${U.esc(p.short || p.label)}</span></button>`).join('')}</div></div>`;
  }
  // 큰 순서대로 네 개까지 농도를 주고, 나머지는 하나로 묶는다
  function group(items, max = 4) {
    const a = items.filter(x => x.value > 0).sort((x, y) => y.value - x.value), top = a.slice(0, a.length === max + 1 ? max + 1 : max), rest = a.slice(top.length);
    const out = top.map((x, i) => ({ ...x, color: RAMP[i] || REST }));
    if (rest.length) out.push({ label: `그 외 ${rest.length}개`, value: U.sum(rest.map(x => x.value)), color: REST });
    return out;
  }
  function donut(items) {
    const total = U.sum(items.map(x => x.value)); if (!total) return '';
    const R = 50, C = 2 * Math.PI * R; let at = 0;
    const gap = items.length > 1 ? 2.2 : 0;
    return `<div class="donut"><svg aria-hidden="true" viewBox="0 0 140 140">${items.map(x => { const L = x.value / total * C, s = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${x.color}" stroke-width="32" stroke-dasharray="${Math.max(.6, L - gap).toFixed(2)} ${(C - Math.max(.6, L - gap)).toFixed(2)}" stroke-dashoffset="${(-at).toFixed(2)}" transform="rotate(-90 70 70)"/>`; at += L; return s; }).join('')}</svg>
      <ul>${items.map(x => `<li><i style="background:${x.color}"></i><span class="ellip">${U.esc(x.label)}</span><b class="num">${(x.value / total * 100).toFixed(1)}%</b></li>`).join('')}</ul></div>`;
  }
  const bar = (v, max, over) => `<div class="bar" role="img" aria-label="${max > 0 ? Math.round(v / max * 100) : 0}퍼센트"><i class="${over ? 'over' : ''}" style="width:${max > 0 ? U.clamp(v / max * 100, 0, 100).toFixed(1) : 0}%"></i></div>`;
  return { line, group, donut, bar };
})();
