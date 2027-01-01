/* ===== 이정표 =====
   얼마나 왔고 얼마나 남았는지: 목표, 달마다 한 문장, 지난달·작년과 비교, 한 해 결산, 지나온 길(전체 기간), 쉬었다 돌아온 날.
   남과 견주거나 아껴 쓰라는 말은 하지 않는다. 내 기록에 있는 사실만 말하고, 견줄 달을 다 적지 않았으면 견주지 않는다 */
const firstDay = () => S.txs.reduce((m, t) => (t.date < m ? t.date : m), U.today());
const ownTx = t => !t.feeOf && !t.rid;                    // 손으로 적은 기록
const sumWord = n => (hidden() ? '•••••' : (U.base() === 'KRW' && U.korean(n)) || U.won(n));
const monthsBetween = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + +b.slice(5, 7) - +a.slice(5, 7);
const ymWord = d => $t`${d.slice(0, 4)}년 ${+d.slice(5, 7)}월`;

/* ---------- 목표 ---------- */
const goalAcc = g => (g.src === 'total' ? null : Store.account(g.src));
const goalsOf = () => (S.goals || []).filter(g => g.src === 'total' || goalAcc(g));
const goalF = (g, n) => (hidden() ? '•••••' : U.fx(n, (goalAcc(g) || { currency: U.base() }).currency));
const nowTotal = () => { const b = Store.balances(); return U.sum(S.accounts.filter(a => a.include !== false).map(a => b[a.id].bal * (Store.rate(a.currency) || 0))); };
const srcNow = src => (src === 'total' ? nowTotal() : (Store.balances()[src] || { bal: 0 }).bal);
const goalNow = g => srcNow(g.src) - (g.base || 0);
// 지금 속도로 언제 닿는지. 최근 석 달 동안 늘어난 만큼으로 센다. 적은 지 한 달이 안 됐거나 늘지 않았으면 말하지 않는다
function goalPace(g, left) {
  const t = U.today(), a = goalAcc(g), from = [U.addDays(t, -90), a ? Store.startOf(a) : firstDay()].sort().pop(), days = U.daysBetween(from, t); if (days < 30) return null;
  const then = a ? Store.balancesAt(from)[a.id].bal : Store.totalKRWAt(from).total, grown = a ? 0 : U.sum(Store.track().filter(x => x.date > from).map(x => x.opened)), v = (srcNow(g.src) - then - grown) / days;
  const n = v > 0 ? Math.ceil(left / v) : 0; return n > 0 && n < 365 * 40 ? { date: U.addDays(t, n), month: v * 365 / 12 } : null;
}
// 이룬 날을 적어 둔다. 잘못 적어서 넘겼다가 그날 고치면 다시 되돌린다
function goalsMet() {
  const t = U.today(), met = []; let moved = false;
  goalsOf().forEach(g => { const on = goalNow(g) >= g.amount - 1e-6; if (on && !g.done) { g.done = t; met.push(g.name); moved = true; } else if (!on && g.done === t) { g.done = null; moved = true; } });
  if (moved) Store.save(true); if (met.length) App.news = $t`‘${met[0]}’ 목표를 이뤘어요`;
}
const newsOr = msg => { const n = App.news; App.news = ''; return n || msg; };
function goalRow(g) {
  const v = goalNow(g), left = Math.max(0, g.amount - v), pct = U.clamp(Math.floor(v / g.amount * 100 + 1e-9), 0, 100), t = U.today(), debt = (goalAcc(g) || {}).type === 'debt', lines = [];
  if (g.done) lines.push($t`${U.fmtDay(g.done)}에 이뤘어요`);
  else {
    lines.push(debt ? $t`${goalF(g, left)} 더 갚으면 돼요` : $t`${goalF(g, left)} 남았어요`);
    if (g.due) lines.push(g.due < t ? $t`${U.fmtDay(g.due)}까지였어요` : $t`${ymWord(g.due)}까지 한 달에 ${goalF(g, Math.ceil(left / Math.max(1, monthsBetween(t, g.due))))}씩`);
    const p = goalPace(g, left); if (p) lines.push($t`지금 속도면 ${ymWord(p.date)}`);
  }
  return `<button class="bud goal" data-act="goal" data-id="${esc(g.id)}"><span class="t"><span class="between"><b class="ellip">${esc(g.name)}</b><span class="a num">${pct}%</span></span>${Charts.bar(Math.max(0, v), g.amount)}<small class="num">${lines.join('<br>')}</small></span></button>`;
}
function goalForm(id) {
  if (!S.accounts.length) { needAccount(() => goalForm()); return; }
  const g = id ? goalsOf().find(x => x.id === id) : null; if (id && !g) return; let all = !(g && g.base);
  const src0 = g ? g.src : (S.accounts.find(a => !a.archived && a.type === 'save') || { id: 'total' }).id;
  openSheet(g ? $t('목표 고치기') : $t('목표 추가'), $t`<div class="field" style="margin-top:8px"><label for="g_name">이름</label><input id="g_name" autocomplete="off" maxlength="30" placeholder="${eg($t('여행, 비상금'))}" value="${g ? esc(g.name) : ''}"></div>
    <div class="field"><label for="g_src">모으는 곳</label><select id="g_src"><option value="total" ${src0 === 'total' ? 'selected' : ''}>총자산</option>${accountsFor(src0 === 'total' ? null : src0)}</select></div>
    <div class="field"><label for="g_amt" id="g_amtl"></label><div class="sfx"><input id="g_amt" class="num" autocomplete="off" value="${g ? U.maskNumber(String(g.amount), true) : ''}"><span class="u" id="g_unit"></span></div></div>
    <div class="set" id="g_allbox"><span class="t">지금 있는 돈도 넣기<small id="g_allh"></small></span><button class="toggle" id="g_all" role="switch" aria-label="지금 있는 돈도 넣기"></button></div>
    <div class="field"><label for="g_due">언제까지</label><input type="date" id="g_due" data-clear value="${g && g.due ? g.due : ''}"><p class="hint">정하지 않아도 돼요.</p></div>
    <div class="foot"><div class="row">${g ? $t('<button class="btn red" data-x="del" style="flex:.5 1 0">삭제</button>') : ''}<button class="btn cta wood" data-x="save">저장</button></div></div>`, box => {
    const q = s => box.querySelector(s), src = q('#g_src'), amt = q('#g_amt'), debt = () => (Store.account(src.value) || {}).type === 'debt';
    if (src0 !== 'total') src.value = src0;
    const paint = () => {
      const a = Store.account(src.value), cur = a ? a.currency : U.base(), d = debt(), now = srcNow(src.value);
      q('#g_unit').textContent = unitOf(cur); amt.inputMode = modeOf(cur); q('#g_amtl').textContent = d ? $t('갚을 금액') : $t('목표 금액'); q('#g_allbox').hidden = d;
      if (d && !amt.value && now < 0) amt.value = U.maskNumber(String(+(-now).toFixed(2)), true);
      q('#g_all').classList.toggle('on', all); q('#g_all').setAttribute('aria-checked', all); q('#g_allh').textContent = all ? $t`지금 ${hidden() ? '•••••' : U.fx(now, cur)}이 있어요` : $t('지금부터 모은 돈만 세요');
    };
    src.onchange = paint; q('#g_all').onclick = () => { all = !all; paint(); }; bindAmount(amt); paint();
    q('[data-x="save"]').onclick = () => {
      const name = q('#g_name').value.trim(), amount = U.unmask(amt.value), t = U.today(), due = q('#g_due').value || null;
      if (!name) { toast($t('이름을 적어 주세요')); q('#g_name').focus(); return; } if (!(amount > 0)) { toast($t('금액을 적어 주세요')); amt.focus(); return; }
      if (due && due < t && !(g && g.due === due)) { toast($t('이미 지난 날이에요')); return; }
      const same = g && g.src === src.value, base = !debt() && all ? 0 : same && g.base ? g.base : srcNow(src.value), x = { name, amount, src: src.value, base, due, start: g ? g.start : t };
      if (srcNow(x.src) - base >= amount && !(g && g.done)) { toast($t('이미 그만큼 있어요. 더 큰 금액을 적어 주세요.')); amt.focus(); return; }
      if (g && g.done && srcNow(x.src) - base < amount && (amount !== g.amount || !same)) x.done = null;
      Store.saveGoal(g ? { ...x, id: g.id } : { ...x, done: null }); closeSheet(); render(); savedToast($t('저장했어요'));
    };
    if (g) q('[data-x="del"]').onclick = () => confirmSheet($t('목표를 지울까요?'), $t('계좌와 기록은 그대로 남아요.'), () => { Store.removeGoal(g.id); closeSheets(); render(); savedToast($t('지웠어요')); });
  });
}

/* ---------- 비교 ---------- */
// 그 기간을 빠짐없이 적은 편인지: 첫 기록이 시작 무렵이고, 두 주 넘게 비어 있지 않아야 견준다
function wellKept(from, to) {
  if (firstDay() > U.addDays(from, Math.max(3, Math.round(U.daysBetween(from, to) * .05)))) return false;
  const ds = [...new Set(S.txs.filter(t => ownTx(t) && t.date >= from && t.date <= to).map(t => t.date))].sort(); if (ds.length < Math.min(4, U.daysBetween(from, to) / 4)) return false;
  return [U.addDays(from, -1), ...ds, U.addDays(to, 1)].every((d, i, a) => !i || U.daysBetween(a[i - 1], d) <= 14);
}
// 견줄 기간: 진행 중이면 같은 날수까지만
function backThen(unit, p, to, n) {
  const x = periodRange(unit, shiftPeriod(unit === 'year' ? 'year' : 'month', p.from, n)), live = to < p.to, end = live ? [x.to, U.addDays(x.from, U.daysBetween(p.from, to))].sort()[0] : x.to;
  return { from: x.from, to: end, live, x };
}
// 통계의 월·년 화면에 붙는 줄. 지출이 얼마나 다른지만 말한다
function compareRows(unit, p, to, f) {
  if (unit !== 'month' && unit !== 'year') return [];
  const at = unit === 'year' ? [[-1, l => (l ? $t('작년 이맘때보다') : $t('작년보다'))]] : [[-1, l => (l ? $t('지난달 이맘때보다') : $t('지난달보다'))], [-12, l => (l ? $t('작년 이맘때보다') : $t('작년 같은 달보다'))]];
  if (!wellKept(p.from, to)) return [];
  return at.map(([n, word]) => { const b = backThen(unit, p, to, n); if (!wellKept(b.from, b.to)) return null; const d = f.expense - Store.flow(b.from, b.to).expense; return [word(b.live), Math.abs(d) < 1 ? $t('같아요') : d < 0 ? $t`${won(-d)} 덜 썼어요` : $t`${won(d)} 더 썼어요`]; });
}

/* ---------- 달마다 한 문장 ---------- */
const STEPS = [1e6, 5e6, 1e7, 3e7, 5e7, 1e8, 2e8, 3e8, 5e8, 1e9, 2e9, 3e9, 5e9, 1e10, 2e10, 5e10, 1e11];
// 지나온 자리: 첫 기록, N번째 기록, 총자산이 처음 넘은 금액, 이룬 목표, 기록 N년. 계좌를 등록해서 넘은 것은 세지 않는다
let markKey = '', markList = [];
function marks() {
  const t = U.today(), key = `${Store.stamp()}|${t}|${hidden()}|${Store.book()}|${JSON.stringify(S.goals || [])}`; if (key === markKey) return markList;
  const out = [], ds = S.txs.filter(x => ownTx(x) && x.date <= t).map(x => x.date).sort(), first = ds[0]; markKey = key; if (!first) return (markList = out);
  out.push({ d: first, k: 'first', s: $t('첫 기록') });
  [100, 500, 1000, 2000, 3000, 5000, 1e4, 2e4, 3e4, 5e4, 1e5].forEach(n => { if (ds.length >= n) out.push({ d: ds[n - 1], k: 'count', s: $t`${U.comma(n)}번째 기록` }); });
  for (let y = 1; ; y++) { const d = U.addMonths(first, y * 12); if (d > t) break; out.push({ d, k: 'year', s: $t`기록한 지 ${y}년` }); }
  const calm = U.addDays(first, 31); let top = -Infinity;
  Store.track().forEach(x => {
    if (x.total > top) { if (x.date > calm) STEPS.map(n => n * U.scale()).filter(n => n > top && n <= x.total && x.total - x.opened >= n).slice(-1).forEach(n => out.push({ d: x.date, k: 'total', n, s: $t`총자산 ${sumWord(n)}` })); top = x.total; }
  });
  goalsOf().filter(g => g.done).forEach(g => out.push({ d: g.done, k: 'goal', s: $t`‘${g.name}’ 목표 이룸` , name: g.name }));
  return (markList = out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)));
}
const more = (d, a, b) => (d < 0 ? $t`${a}보다 지출이 ${b} 적어요.` : $t`${a}보다 지출이 ${b} 많아요.`), moreCat = (d, a, c, b) => (d < 0 ? $t`${c} 지출이 ${a}보다 ${b} 적어요.` : $t`${c} 지출이 ${a}보다 ${b} 많아요.`);
// 그달에 할 말 하나를 고른다. 앞 달과 같은 이야기는 되도록 피한다
function monthSay(r, was) {
  const t = U.today(), live = r.from <= t && t < r.to, to = live ? t : r.to, f = Store.flow(r.from, to), own = S.txs.filter(x => ownTx(x) && x.date >= r.from && x.date <= to), at = k => marks().filter(m => m.k === k && m.d >= r.from && m.d <= to).pop();
  if (!own.length) return { k: 'none', s: $t('적은 기록이 없어요.') };
  const goal = at('goal'), step = at('total'), can = []; if (goal) return { k: 'goal', s: $t`‘${esc(goal.name)}’ 목표를 이뤘어요.` }; if (step) return { k: 'total', s: $t`총자산이 처음으로 ${sumWord(step.n)}을 넘었어요.` };
  const b = backThen('month', r, to, -1), y = backThen('month', r, to, -12), kept = wellKept(r.from, to) && U.daysBetween(r.from, to) >= 4, K = U.scale(), w = n => (K === 1 ? won(Math.round(n / 1000) * 1000) : won(Math.round(n)).replace(/\.00$/, '')), F = x => Store.flow(x.from, x.to);
  if (kept && wellKept(b.from, b.to)) {
    const p = F(b), d = f.expense - p.expense, name = live ? $t('지난달 이맘때') : periodRange('month', b.from).label; if (p.expense > 0 && Math.abs(d) >= Math.max(3e4 * K, p.expense * .1)) can.push({ k: 'all', s: more(d, name, w(Math.abs(d))) });
    const cs = S.categories.filter(c => c.type === 'expense').map(c => ({ c, d: (f.byCat[c.id] || 0) - (p.byCat[c.id] || 0), was: p.byCat[c.id] || 0 })).filter(x => Math.abs(x.d) >= Math.max(3e4 * K, x.was * .3)).sort((x, z) => Math.abs(z.d) - Math.abs(x.d))[0]; if (cs) can.push({ k: 'cat', s: moreCat(cs.d, name, esc(catName(cs.c)), w(Math.abs(cs.d))) });
  }
  if (kept && wellKept(y.from, y.to)) { const p = F(y), d = f.expense - p.expense; if (p.expense > 0 && Math.abs(d) >= Math.max(3e4 * K, p.expense * .1)) can.push({ k: 'year', s: more(d, live ? $t('작년 이맘때') : $t('작년 같은 달'), w(Math.abs(d))) }); }
  if (!live && f.income > 0 && f.net / f.income >= .05) can.push({ k: 'save', s: $t`수입의 ${Math.round(f.net / f.income * 100)}%를 남겼어요.` });
  const top = S.categories.filter(c => c.type === 'expense' && f.byCat[c.id] > 0).sort((a, z) => f.byCat[z.id] - f.byCat[a.id])[0]; can.push({ k: 'count', s: top ? $t`${U.comma(own.length)}건을 적었고, ${esc(catName(top))}에 가장 많이 썼어요.` : $t`${U.comma(own.length)}건을 적었어요.` });
  return can.find(x => x.k !== was) || can[0];
}
function monthSays(n = 12) {
  const out = [], first = firstDay(); let r = periodRange('month', U.today()); while (out.length < n && r.to >= first) { out.push(r); r = periodRange('month', shiftPeriod('month', r.from, -1)); }
  let was = ''; return out.reverse().map(x => { const s = monthSay(x, was); was = s.k; return { r: x, ...s }; }).reverse();
}

/* ---------- 지나온 길: 전체 기간 총자산 ---------- */
const MAX_PTS = 60;
function roadPts() {
  const t = U.today(), tr = Store.track(), from = [firstDay(), tr[0].date].sort().pop(), n = U.daysBetween(from, t), k = Math.min(MAX_PTS, n + 1); let j = 0;
  return Array.from({ length: k }, (_, i) => { const d = k < 2 ? t : U.addDays(from, Math.round(i * n / (k - 1))); while (j + 1 < tr.length && tr[j + 1].date <= d) j++; return { d, v: tr[j].total }; });
}
const roadHead = (p, first) => `<span>${U.fmtDay(p.d)}</span><b class="num">${won(p.v)}</b>${p.d === first.d ? '' : `<span class="num">${signed(p.v - first.v)}</span>`}`;
function road(pts) {
  const v = pts.map(p => p.v), lo = Math.min(...v), hi = Math.max(...v), n = pts.length, X = i => (n < 2 ? 50 : 2 + i / (n - 1) * 96), Y = x => (hi === lo ? 50 : 92 - (x - lo) / (hi - lo) * 80), path = pts.map((p, i) => `${i ? 'L' : 'M'}${(X(i) * 6).toFixed(1)} ${Y(p.v).toFixed(1)}`).join(' '), e = n - 1;
  return `<div class="roadh" id="roadh">${roadHead(pts[e], pts[0])}</div><div class="road" id="road" data-p="${pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ')}"><svg aria-hidden="true" viewBox="0 0 600 100" preserveAspectRatio="none"><path d="${path} L${(X(e) * 6).toFixed(1)} 100 L${(X(0) * 6).toFixed(1)} 100 Z" fill="var(--m0)"/><path d="${path}" fill="none" stroke="var(--m2)" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
    <i style="left:${X(e)}%;top:${Y(pts[e].v)}%"></i>${n > 1 ? $t`<input type="range" min="0" max="${e}" value="${e}" aria-label="날짜 고르기" aria-valuetext="${U.fmtDay(pts[e].d)} ${won(pts[e].v)}">` : ''}</div><div class="between ends num"><span>${U.fmtDay(pts[0].d)}</span><span>${$t('오늘')}</span></div>`;
}
document.addEventListener('input', e => {
  const el = e.target, box = el.closest && el.closest('#road'); if (!box) return;
  const pts = roadPts(), p = pts[+el.value], [x, y] = box.dataset.p.split(' ')[+el.value].split(','), dot = box.querySelector('i'); dot.style.left = x + '%'; dot.style.top = y + '%'; $('#roadh').innerHTML = roadHead(p, pts[0]); el.setAttribute('aria-valuetext', `${U.fmtDay(p.d)} ${won(p.v)}`);
});

/* ---------- 화면: 이정표 ---------- */
const yearsKept = () => { const a = +firstDay().slice(0, 4), b = +U.today().slice(0, 4); return Array.from({ length: b - a + 1 }, (_, i) => b - i); };
PAGES.mile = p => {
  const has = S.txs.some(t => t.date <= U.today()), gs = goalsOf(), open = gs.filter(g => !g.done), done = gs.filter(g => g.done), ms = has ? marks().slice().reverse() : [], says = has ? monthSays() : [], days = has ? U.daysBetween(firstDay(), U.today()) + 1 : 0;
  return subTop($t('이정표')) + $t`<div class="blk"><div class="between"><h2>목표</h2>${gs.length ? $t('<button class="lnk" data-act="goal">추가</button>') : ''}</div>${gs.length ? [...open, ...done].map(goalRow).join('') : $t('<p class="dim" style="padding:8px 0 16px">모으고 싶은 금액을 정하면 얼마나 왔고 얼마나 남았는지 보여드려요.</p><button class="btn cta wood" data-act="goal">목표 정하기</button>')}</div>
    ${has ? $t`<div class="blk"><h2>지나온 길</h2><p class="dim num">총자산, ${U.comma(days)}일 동안</p>${road(roadPts())}<div class="marks">${ms.slice(0, p.all ? 999 : 5).map(m => `<div class="li"><span class="t">${esc(m.s)}</span><span class="v num">${U.fmtDay(m.d)}</span></div>`).join('')}</div>${!p.all && ms.length > 5 ? $t`<button class="lnk" data-act="mileAll">나머지 ${ms.length - 5}개</button>` : ''}</div>
    <div class="blk"><h2>달마다 한 문장</h2>${says.map(x => `<button class="li say1" data-act="toMonth" data-v="${x.r.from}"><span class="v num">${x.r.label}${x.r.from.slice(0, 4) !== U.today().slice(0, 4) ? `<small>${x.r.from.slice(0, 4)}</small>` : ''}</span><span class="t">${x.s}</span></button>`).join('')}</div>
    <div class="blk"><h2>한 해 결산</h2>${yearsKept().map(y => `<button class="li nav" data-act="year" data-v="${y}"><span class="t">${$t`${y}년`}</span>${Icon.svg('next', 18, 2)}</button>`).join('')}</div>` : ''}
    ${has ? $t`<div class="blk"><h2>오래 쉬었다면</h2><p class="dim" style="padding-bottom:14px">그동안 못 적은 것은 두고, 지금 잔액부터 이어서 적을 수 있어요.</p><button class="btn line" style="width:100%" data-act="restart">지금 잔액부터 다시 시작</button></div>` : ''}`;
};

/* ---------- 화면: 한 해 결산 ---------- */
PAGES.year = p => {
  const y = p.y, t = U.today(), r = periodRange('year', `${y}-01-01`), live = r.from <= t && t < r.to, to = live ? t : r.to, f = Store.flow(r.from, to), list = S.txs.filter(x => x.date >= r.from && x.date <= to && !x.feeOf), sold = Store.sales(r.from, to), gain = sold.win - sold.lose, ys = yearsKept();
  const tr = Store.track().filter(x => x.date <= to), base = tr.filter(x => x.date < r.from).pop() || tr[0], grew = tr[tr.length - 1].total - base.total - U.sum(tr.filter(x => x.date > base.date && x.date >= r.from).map(x => x.opened)), inc = x => (Store.account(x.accountId) || {}).include !== false, spent = S.txs.filter(x => x.kind === 'expense' && x.date >= r.from && x.date <= to && inc(x)), start = [firstDay(), r.from].sort().pop(), whole = start > to ? 0 : U.daysBetween(start, to) + 1, spentDays = new Set(spent.map(x => x.date)).size;
  const cats = S.categories.filter(c => c.type === 'expense' && f.byCat[c.id] > 0).sort((a, b) => f.byCat[b.id] - f.byCat[a.id]).slice(0, 3), months = []; for (let m = periodRange('month', r.from); m.from <= to; m = periodRange('month', shiftPeriod('month', m.from, 1))) if (m.from >= r.from && m.to <= to && wellKept(m.from, m.to)) months.push({ m, v: Store.flow(m.from, m.to).expense });
  months.sort((a, b) => b.v - a.v); const big = spent.slice().sort((a, b) => (b.krw || 0) - (a.krw || 0))[0], names = {}; spent.filter(ownTx).forEach(x => { const n = (x.memo || '').trim(); if (n) names[n] = (names[n] || 0) + 1; });
  const often = Object.entries(names).filter(x => x[1] >= 3).sort((a, b) => b[1] - a[1]).slice(0, 3), met = goalsOf().filter(g => g.done && g.done >= r.from && g.done <= to), li = (a, b, act = '') => (act ? `<button class="li" ${act}>` : '<div class="li">') + `<span class="t ellip">${a}</span><span class="a num">${b}</span>` + (act ? '</button>' : '</div>');
  const head = $t`<div class="blk"><div class="between mnav">${ys.includes(y - 1) ? ib('yearMove', 'left', $t('이전 해'), 'data-v="-1"') : '<span class="ib"></span>'}<h2>${y}년</h2>${ys.includes(y + 1) ? ib('yearMove', 'right', $t('다음 해'), 'data-v="1"') : '<span class="ib"></span>'}</div>`;
  if (!list.length) return subTop($t('한 해 결산')) + head + $t('<p class="empty">적은 기록이 없어요.</p></div>');
  return subTop($t('한 해 결산')) + head + $t`<div class="hero"><span>${f.income > 0 ? $t('남긴 돈') : $t('지출')}</span><b class="big num ${f.income > 0 && f.net < 0 ? 'red' : ''}">${f.income > 0 ? signed(f.net) : won(f.expense)}</b>${live ? $t`<p class="say">오늘까지 센 금액이에요.</p>` : ''}</div>
      ${facts([f.income > 0 && [$t('수입'), won(f.income)], f.income > 0 && [$t('지출'), won(f.expense)], sold.count && [$t('투자수익'), signed(gain), gain < 0 ? 'red' : ''], [$t('총자산 변화'), signed(grew), grew < 0 ? 'red' : ''], ...compareRows('year', r, to, f)])}${tr.some(x => x.date > base.date && x.date >= r.from && Math.abs(x.opened) >= 1) ? $t('<p class="hint">총자산 변화에서 새로 등록한 계좌는 뺐어요.</p>') : ''}</div>
    <div class="blk"><h2>기록</h2>${facts([[$t('적은 기록'), $t`${U.comma(list.length)}건`], [$t('기록한 날'), $t`${U.comma(new Set(list.map(x => x.date)).size)}일`], whole > 0 && [$t('돈을 쓰지 않은 날'), $t`${U.comma(Math.max(0, whole - spentDays))}일`]])}</div>
    ${cats.length ? $t`<div class="blk"><h2>가장 많이 쓴 곳</h2>${cats.map(c => li(esc(catName(c)), won(f.byCat[c.id]), `data-act="catList" data-id="${esc(c.id)}" data-from="${r.from}" data-to="${to}"`)).join('')}</div>` : ''}
    ${big ? $t`<div class="blk"><h2>눈에 띄는 것</h2>${months.length > 1 ? li($t`많이 쓴 달, ${months[0].m.label}`, won(months[0].v)) + li($t`적게 쓴 달, ${months[months.length - 1].m.label}`, won(months[months.length - 1].v)) : ''}${li($t`가장 큰 지출, ${esc(big.memo || catName(Store.category(big.categoryId)))}`, won(big.krw), `data-act="tx" data-id="${esc(big.id)}"`)}</div>` : ''}
    ${often.length ? $t`<div class="blk"><h2>자주 적은 이름</h2>${often.map(([n, k]) => li(esc(n), $t`${U.comma(k)}번`)).join('')}</div>` : ''}
    ${met.length ? $t`<div class="blk"><h2>이룬 목표</h2>${met.map(g => li(esc(g.name), U.fmtDay(g.done))).join('')}</div>` : ''}`;
};

/* ---------- 쉬었다 돌아온 날 ---------- */
const REST = 14;
// 손으로 적은 마지막 날부터 며칠 지났는지
const restDays = () => { const t = U.today(), l = S.txs.filter(x => ownTx(x) && x.date <= t).reduce((m, x) => { const c = x.createdAt ? U.ymd(new Date(x.createdAt)) : '', d = c > x.date && c <= t ? c : x.date; return d > m ? d : m; }, ''); return l ? U.daysBetween(l, t) : 0; };
const rested = () => !S.settings.sample && restDays() >= REST && !(S.settings.restSnooze >= U.today());
// 잔액 하나로 맞출 수 있는 계좌만. 만기가 있는 예금, 종목을 적는 계좌, 부동산, 채권은 그 계좌 화면에서 고친다
const restList = () => S.accounts.filter(a => !a.archived && !hasLots(a) && !(a.term && a.term.end) && ['cash', 'point', 'debt', 'save', 'invest', 'pension'].includes(a.type) && !Store.unsure(a.id));
function restartForm() {
  const list = restList(); if (!list.length) { toast($t('잔액을 맞출 계좌가 없어요')); return; }
  const bal = Store.balances(), sign = a => (a.type === 'debt' ? -1 : 1), F = (a, n) => (hidden() ? '•••••' : U.fx(n, a.currency));
  openSheet($t('지금 잔액부터 다시 시작'), $t`<p class="dim" style="margin:2px 0 6px">은행 앱에 보이는 금액을 적어 주세요. 비워 둔 계좌는 그대로 둬요. 달라진 금액은 수입·지출에 넣지 않아요.</p>
    ${list.map((a, i) => `<div class="field"><label for="n_${i}">${esc(a.name)}</label><div class="sfx"><input id="n_${i}" class="num" data-i="${i}" autocomplete="off" inputmode="${a.type === 'cash' && bal[a.id].bal < 0 ? 'text' : modeOf(a.currency)}" placeholder="${hidden() ? '•••••' : U.maskNumber(String(+(bal[a.id].bal * sign(a)).toFixed(2)), true, true)}"><span class="u">${unitOf(a.currency)}</span></div><p class="hint num" id="n_h${i}" hidden></p></div>`).join('')}
    <div class="foot"><button class="btn cta wood" data-x="save">저장</button></div>`, box => {
    const els = U.$$('[data-i]', box), diff = el => { const a = list[+el.dataset.i]; return U.unmask(el.value) * sign(a) - bal[a.id].bal; };
    els.forEach(el => bindAmount(el, { minus: () => list[+el.dataset.i].type === 'cash', on: () => { const h = box.querySelector('#n_h' + el.dataset.i), a = list[+el.dataset.i], d = diff(el); h.hidden = !el.value.trim(); h.textContent = Math.abs(d) < .005 ? $t('적어 둔 금액과 같아요') : $t`달라진 금액 ${d >= 0 ? '+' : ''}${F(a, d)}`; } }));
    box.querySelector('[data-x="save"]').onclick = () => {
      const on = els.filter(el => el.value.trim()); if (!on.length) { toast($t('금액을 적어 주세요')); els[0].focus(); return; } const t = U.today(); let n = 0;
      on.forEach((el, i) => { const a = list[+el.dataset.i]; if (Math.abs(diff(el)) < .005) return; n++; Store.addTx({ kind: ['invest', 'pension'].includes(a.type) ? 'valuation' : 'adjust', amount: U.unmask(el.value) * sign(a) || 0, currency: a.currency, rate: Store.rateAt(a.currency, t) || 1, accountId: a.id, date: t, memo: $t('다시 시작'), categoryId: null, toAccountId: null, createdAt: Date.now() + i }); });
      S.settings.restSnooze = U.addDays(t, REST); Store.save(true); closeSheet(); render(); savedToast(n ? $t`계좌 ${n}개의 잔액을 맞췄어요` : $t('잔액이 모두 맞아요'));
    };
  });
}
// 시작 화면과 달력에 보이는 한 줄
function helloMile() {
  const t = U.today(), gap = restDays(); if (!S.txs.some(x => x.date <= t)) return '';
  const md = t.slice(5), y = md >= '12-25' ? +t.slice(0, 4) : md <= '01-31' ? +t.slice(0, 4) - 1 : 0, g = goalsOf().find(x => !x.done), r = periodRange('month', t), m = U.daysBetween(r.from, t) < 5 && firstDay() < r.from ? periodRange('month', shiftPeriod('month', r.from, -1)) : r;
  const row = (act, title, value = '', bar = '') => `<button class="li" ${act}><span class="t">${title}${bar}</span>${value ? `<span class="v num">${value}</span>` : ''}${Icon.svg('next', 18, 2)}</button>`;
  return `<div class="hmile">${rested() ? row('data-act="restart"', $t`${gap}일 만이에요. 지금 잔액부터 이어서 적을 수 있어요.`) : row('data-act="page" data-v="mile"', `<small>${m.label}</small>${monthSay(m).s}`)}${g ? row('data-act="page" data-v="mile"', esc(g.name), `${U.clamp(Math.floor(goalNow(g) / g.amount * 100), 0, 100)}%`, Charts.bar(Math.max(0, goalNow(g)), g.amount)) : ''}${y && yearsKept().includes(y) ? row(`data-act="year" data-v="${y}"`, $t`${y}년 결산 보기`) : ''}</div>`;
}
Object.assign(ACTIONS, {
  goal: el => goalForm(el.dataset.id), restart: () => restartForm(), restLater: () => { S.settings.restSnooze = U.addDays(U.today(), 7); Store.save(true); render(); }, mileAll: () => { App.pages[App.pages.length - 1].all = true; render(); },
  toMonth: el => { App.unit = 'month'; App.dcursor = el.dataset.v; App.pts.stats = null; home('stats'); }, year: el => go('year', { y: +el.dataset.v }), yearMove: el => { App.pages[App.pages.length - 1].y += +el.dataset.v; render(); },
});
